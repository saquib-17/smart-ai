import { prisma } from '../../lib/prisma';
import { User, RefreshToken, MembershipStatus } from '@prisma/client';

export class AuthRepository {
  /**
   * Find user by case-insensitive email address.
   * Includes memberships, institutions, roles, and granular permissions.
   */
  async findUserByEmail(email: string) {
    return await prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: 'insensitive',
        },
        deletedAt: null,
      },
      include: {
        memberships: {
          include: {
            institution: true,
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Find user by ID.
   */
  async findUserById(id: string) {
    return await prisma.user.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        memberships: {
          include: {
            institution: true,
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Create a new user record.
   */
  async createUser(data: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }): Promise<User> {
    return await prisma.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash: data.passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
      },
    });
  }

  /**
   * Update the user's updatedAt timestamp on login.
   */
  async updateLastLogin(userId: string): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { updatedAt: new Date() },
    });
  }

  /**
   * Save an opaque refresh token hash in the database.
   */
  async createRefreshToken(data: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<RefreshToken> {
    return await prisma.refreshToken.create({
      data: {
        userId: data.userId,
        tokenHash: data.tokenHash,
        familyId: data.familyId,
        expiresAt: data.expiresAt,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
    });
  }

  /**
   * Find refresh token record by its SHA-256 hash.
   */
  async findRefreshTokenByHash(tokenHash: string) {
    return await prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: {
        user: {
          include: {
            memberships: {
              where: { status: MembershipStatus.ACTIVE },
              include: {
                institution: true,
                role: {
                  include: {
                    permissions: {
                      include: {
                        permission: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Mark a refresh token as revoked.
   */
  async revokeRefreshToken(id: string): Promise<void> {
    await prisma.refreshToken.update({
      where: { id },
      data: { isRevoked: true },
    });
  }

  /**
   * Revoke all refresh tokens in a rotation family (remediation for replay attacks).
   */
  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { familyId },
      data: { isRevoked: true },
    });
  }
}

export const authRepository = new AuthRepository();
export default authRepository;
