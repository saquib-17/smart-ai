import { authRepository, AuthRepository } from './auth.repository';
import { hashPassword, verifyPassword } from '../../lib/password';
import { signAccessToken, generateOpaqueRefreshToken, hashOpaqueToken, UserTokenPayload } from '../../lib/jwt';
import { AppError } from '../../middleware/errorHandler';
import { env } from '../../config/env';
import { RegisterInput, LoginInput } from './auth.validation';
import { LoginResponse, RegisterResponse, UserSummary, MembershipSummary } from './auth.types';
import { UserStatus, MembershipStatus } from '@prisma/client';
import * as crypto from 'crypto';

export class AuthService {
  constructor(private repo: AuthRepository = authRepository) {}

  /**
   * Register a new global user.
   */
  async register(input: RegisterInput): Promise<RegisterResponse> {
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw new AppError('User with this email already exists', 409);
    }

    const passwordHash = await hashPassword(input.password);

    const user = await this.repo.createUser({
      email: input.email,
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
    });

    const safeUser: UserSummary = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      isSuperAdmin: user.isSuperAdmin,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      createdAt: user.createdAt,
    };

    return {
      user: safeUser,
      message: 'User registered successfully. You may now log in.',
    };
  }

  /**
   * Authenticate user with email and password, returning JWT access token and opaque refresh token.
   */
  async login(
    input: LoginInput,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<LoginResponse> {
    // 1. Fetch user by email
    const user = await this.repo.findUserByEmail(input.email);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    // 2. Verify password with timing-safe comparison
    const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401);
    }

    // 3. Verify user status
    if (user.status === UserStatus.SUSPENDED) {
      throw new AppError('Account is suspended. Please contact administrator.', 403);
    }
    if (user.status === UserStatus.INACTIVE) {
      throw new AppError('Account is inactive. Please contact administrator.', 403);
    }

    // 4. Map active institution memberships
    const allMemberships: MembershipSummary[] = user.memberships
      .filter((m) => m.status === MembershipStatus.ACTIVE)
      .map((m) => ({
        id: m.id,
        institutionId: m.institutionId,
        institutionName: m.institution.name,
        institutionCode: m.institution.code,
        memberNumber: m.memberNumber,
        roleId: m.roleId,
        roleCode: m.role.code,
        roleName: m.role.name,
        roleScope: m.role.scope,
        status: m.status,
        permissions: m.role.permissions.map((rp) => rp.permission.code),
      }));

    // 5. Resolve active membership context if institutionId specified
    let activeMembership: MembershipSummary | undefined;
    if (input.institutionId) {
      activeMembership = allMemberships.find((m) => m.institutionId === input.institutionId);
      if (!activeMembership) {
        throw new AppError('No active membership found for the specified institution', 403);
      }
    } else if (allMemberships.length === 1) {
      // Auto-select single membership context
      activeMembership = allMemberships[0];
    }

    // 6. Generate JWT Access Token
    const tokenPayload: UserTokenPayload = {
      sub: user.id,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
      ...(activeMembership && {
        membershipId: activeMembership.id,
        institutionId: activeMembership.institutionId,
        roleCode: activeMembership.roleCode,
        permissions: activeMembership.permissions,
      }),
    };

    const accessToken = signAccessToken(tokenPayload);

    // 7. Generate Opaque Refresh Token with rotation family
    const { rawToken, tokenHash } = generateOpaqueRefreshToken();
    const familyId = crypto.randomUUID();
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await this.repo.createRefreshToken({
      userId: user.id,
      tokenHash,
      familyId,
      expiresAt: refreshExpiresAt,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    // 8. Update last login timestamp asynchronously
    await this.repo.updateLastLogin(user.id).catch(() => {});

    const safeUser: UserSummary = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      isSuperAdmin: user.isSuperAdmin,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      createdAt: user.createdAt,
    };

    return {
      tokens: {
        accessToken,
        refreshToken: rawToken,
        tokenType: 'Bearer',
        expiresIn: env.JWT_EXPIRES_IN,
      },
      user: safeUser,
      activeMembership,
      memberships: allMemberships,
    };
  }

  /**
   * Refresh session using opaque refresh token with automatic token rotation and replay attack mitigation.
   */
  async refreshToken(
    rawToken: string,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: string }> {
    const tokenHash = hashOpaqueToken(rawToken);
    const storedToken = await this.repo.findRefreshTokenByHash(tokenHash);

    if (!storedToken) {
      throw new AppError('Invalid refresh token', 401);
    }

    // Replay attack detection: If an already-revoked token is presented, compromise is assumed
    if (storedToken.isRevoked) {
      await this.repo.revokeRefreshTokenFamily(storedToken.familyId);
      throw new AppError('Invalid or compromised refresh token. All family sessions terminated.', 401);
    }

    // Expiry check
    if (storedToken.expiresAt < new Date()) {
      await this.repo.revokeRefreshToken(storedToken.id);
      throw new AppError('Refresh token has expired. Please log in again.', 401);
    }

    // Revoke current token as consumed
    await this.repo.revokeRefreshToken(storedToken.id);

    // Issue new rotated refresh token under the same family
    const { rawToken: newRawToken, tokenHash: newTokenHash } = generateOpaqueRefreshToken();
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.repo.createRefreshToken({
      userId: storedToken.userId,
      tokenHash: newTokenHash,
      familyId: storedToken.familyId,
      expiresAt: refreshExpiresAt,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    // Issue new access token
    const tokenPayload: UserTokenPayload = {
      sub: storedToken.user.id,
      email: storedToken.user.email,
      isSuperAdmin: storedToken.user.isSuperAdmin,
    };

    const accessToken = signAccessToken(tokenPayload);

    return {
      accessToken,
      refreshToken: newRawToken,
      expiresIn: env.JWT_EXPIRES_IN,
    };
  }

  /**
   * Log out by revoking the refresh token.
   */
  async logout(rawToken: string): Promise<void> {
    const tokenHash = hashOpaqueToken(rawToken);
    const storedToken = await this.repo.findRefreshTokenByHash(tokenHash);
    if (storedToken) {
      await this.repo.revokeRefreshToken(storedToken.id);
    }
  }

  /**
   * Get current authenticated user profile and memberships.
   */
  async getCurrentUser(userId: string): Promise<{ user: UserSummary; memberships: MembershipSummary[] }> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    const safeUser: UserSummary = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      isSuperAdmin: user.isSuperAdmin,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      createdAt: user.createdAt,
    };

    const memberships: MembershipSummary[] = user.memberships
      .filter((m) => m.status === MembershipStatus.ACTIVE)
      .map((m) => ({
        id: m.id,
        institutionId: m.institutionId,
        institutionName: m.institution.name,
        institutionCode: m.institution.code,
        memberNumber: m.memberNumber,
        roleId: m.roleId,
        roleCode: m.role.code,
        roleName: m.role.name,
        roleScope: m.role.scope,
        status: m.status,
        permissions: m.role.permissions.map((rp) => rp.permission.code),
      }));

    return { user: safeUser, memberships };
  }
}

export const authService = new AuthService();
export default authService;
