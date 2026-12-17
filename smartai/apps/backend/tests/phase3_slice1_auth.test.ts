import { PrismaClient, UserStatus, MembershipStatus, RoleScope } from '@prisma/client';
import { createApp } from '../src/app';
import { env, parseEnv } from '../src/config/env';
import { hashPassword, verifyPassword } from '../src/lib/password';
import {
  signAccessToken,
  verifyAccessToken,
  generateOpaqueRefreshToken,
  hashOpaqueToken,
} from '../src/lib/jwt';
import { requirePermission } from '../src/middleware/authorize';
import { authenticate } from '../src/middleware/authenticate';
import { Request, Response } from 'express';
import * as http from 'http';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
  durationMs: number;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void>) {
  const start = Date.now();
  try {
    await fn();
    const durationMs = Date.now() - start;
    results.push({ name, passed: true, durationMs });
    console.log(`  ✅ PASS: ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Date.now() - start;
    results.push({ name, passed: false, error: err?.message || String(err), durationMs });
    console.error(`  ❌ FAIL: ${name} (${durationMs}ms)`);
    console.error(`     Reason: ${err?.message || err}`);
  }
}

async function main() {
  console.log('\n================================================================');
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 1: AUTHENTICATION & RBAC TESTS');
  console.log('================================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];
  let testInstAId: string | null = null;
  let testInstBId: string | null = null;
  let server: http.Server | null = null;
  let baseUrl = '';

  try {
    // -------------------------------------------------------------
    // FIXTURE SETUP
    // -------------------------------------------------------------
    // 1. Start test Express server on an ephemeral port
    const app = createApp();

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server!.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    console.log(`✓ Test HTTP server active at ${baseUrl}`);

    // 2. Create isolated test institutions
    const instA = await prisma.institution.create({
      data: {
        name: `P3 Auth Inst A ${testSuffix}`,
        slug: `p3-auth-a-${testSuffix}`,
        code: `P3A_${testSuffix.slice(-3)}`,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `P3 Auth Inst B ${testSuffix}`,
        slug: `p3-auth-b-${testSuffix}`,
        code: `P3B_${testSuffix.slice(-3)}`,
      },
    });
    testInstBId = instB.id;

    // 3. Roles and Permissions
    const roleTeacherA = await prisma.role.create({
      data: { institutionId: testInstAId, code: 'TEACHER', name: 'Teacher', scope: RoleScope.INSTITUTION },
    });
    const roleStudentA = await prisma.role.create({
      data: { institutionId: testInstAId, code: 'STUDENT', name: 'Student', scope: RoleScope.INSTITUTION },
    });

    // Grant ATTENDANCE_RECORD_VERIFY to TEACHER
    const permVerify = await prisma.permission.findUnique({
      where: { code: 'ATTENDANCE_RECORD_VERIFY' },
    });
    if (permVerify) {
      await prisma.rolePermission.create({
        data: {
          roleId: roleTeacherA.id,
          permissionId: permVerify.id,
        },
      });
    }

    // 4. Test Users & Memberships
    // Normal Teacher in Inst A
    const passwordHashA = await hashPassword('TeacherPass@123');
    const uTeacherA = await prisma.user.create({
      data: {
        email: `p3.teacher.a.${testSuffix}@smartai.test`,
        passwordHash: passwordHashA,
        firstName: 'Teresa',
        lastName: 'Teacher',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherA.id);

    const memTeacherA = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uTeacherA.id,
        roleId: roleTeacherA.id,
        memberNumber: `TCH-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });

    // Normal Student in Inst A
    const passwordHashStudent = await hashPassword('StudentPass@123');
    const uStudentA = await prisma.user.create({
      data: {
        email: `p3.student.a.${testSuffix}@smartai.test`,
        passwordHash: passwordHashStudent,
        firstName: 'Sam',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA.id);

    await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA.id,
        roleId: roleStudentA.id,
        memberNumber: `STU-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });

    // Suspended User in Inst A
    const uSuspended = await prisma.user.create({
      data: {
        email: `p3.suspended.${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuspendedPass@123'),
        firstName: 'Susan',
        lastName: 'Suspended',
        status: UserStatus.SUSPENDED,
      },
    });
    createdUserIds.push(uSuspended.id);

    // User with suspended membership
    const uSuspendedMem = await prisma.user.create({
      data: {
        email: `p3.susp.mem.${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuspMemPass@123'),
        firstName: 'Seth',
        lastName: 'SuspendedMem',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uSuspendedMem.id);

    await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uSuspendedMem.id,
        roleId: roleStudentA.id,
        memberNumber: `SUS-${testSuffix}`,
        status: MembershipStatus.SUSPENDED,
      },
    });

    // Global Super Admin
    const uSuperAdmin = await prisma.user.create({
      data: {
        email: `p3.superadmin.${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuperAdminPass@123'),
        firstName: 'Supreme',
        lastName: 'Admin',
        isSuperAdmin: true,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uSuperAdmin.id);

    console.log('✓ Test fixtures initialized successfully.\n');

    // =========================================================================
    // SECTION 1: ENVIRONMENT & CONFIGURATION (Tests 1 - 3)
    // =========================================================================
    console.log('--- SECTION 1: ENVIRONMENT & CONFIGURATION ---');

    await runTest('Test 1: Environment schema validates required variables at startup', async () => {
      const validConfig = {
        NODE_ENV: 'test',
        PORT: '5000',
        DATABASE_URL: 'postgresql://test:test@localhost:5432/test_db',
        JWT_SECRET: 'super_secret_jwt_key_at_least_16_characters',
        JWT_EXPIRES_IN: '15m',
        JWT_REFRESH_SECRET: 'super_secret_refresh_key_16_chars_min',
      };

      const parsed = parseEnv(validConfig);
      if (parsed.PORT !== 5000 || parsed.JWT_SECRET !== validConfig.JWT_SECRET) {
        throw new Error('Valid configuration was not parsed correctly');
      }
    });

    await runTest('Test 2: Environment validation fails safely when required variables are missing', async () => {
      let rejected = false;
      try {
        parseEnv({
          NODE_ENV: 'production',
          // Missing DATABASE_URL and JWT_SECRET
        });
      } catch (err: any) {
        rejected = err?.message?.includes('DATABASE_URL is required') || err?.message?.includes('Invalid environment');
      }

      if (!rejected) {
        throw new Error('Expected environment validation to throw on missing DATABASE_URL');
      }
    });

    await runTest('Test 3: Reject weak or short JWT secret (< 16 characters)', async () => {
      let rejected = false;
      try {
        parseEnv({
          DATABASE_URL: 'postgresql://test:test@localhost:5432/test_db',
          JWT_SECRET: 'too_short', // Less than 16 chars
        });
      } catch (err: any) {
        rejected = err?.message?.includes('JWT_SECRET must be at least 16 characters long');
      }

      if (!rejected) {
        throw new Error('Expected environment validation to reject short JWT_SECRET');
      }
    });

    // =========================================================================
    // SECTION 2: PASSWORD HASHING & CRYPTOGRAPHY (Tests 4 - 7)
    // =========================================================================
    console.log('\n--- SECTION 2: PASSWORD HASHING & CRYPTOGRAPHY ---');

    await runTest('Test 4: Hash passwords using standard Argon2id algorithm', async () => {
      const pwd = 'TestSecurePassword#2026';
      const hashed = await hashPassword(pwd);

      if (!hashed.startsWith('$argon2id$')) {
        throw new Error(`Expected Argon2id hash format ($argon2id$), received: ${hashed.slice(0, 15)}`);
      }
    });

    await runTest('Test 5: Verify correct password matches Argon2id hash and incorrect fails', async () => {
      const pwd = 'CorrectPassword#123';
      const hashed = await hashPassword(pwd);

      const match = await verifyPassword(pwd, hashed);
      if (!match) throw new Error('Expected correct password to verify successfully');

      const mismatch = await verifyPassword('WrongPassword#999', hashed);
      if (mismatch) throw new Error('Expected incorrect password verification to fail');
    });

    await runTest('Test 6: Backwards compatibility verification for seeded scrypt hashes', async () => {
      const seedPlain = 'Pwd@123';
      const seedHash = crypto.scryptSync(seedPlain, 'smartai_test_salt_slice5', 32).toString('hex');

      const verified = await verifyPassword(seedPlain, seedHash);
      if (!verified) {
        throw new Error('Expected seed scrypt hash to be verified by compatibility layer');
      }

      const wrongVerified = await verifyPassword('WrongPass', seedHash);
      if (wrongVerified) {
        throw new Error('Expected incorrect password to fail scrypt verification');
      }
    });

    await runTest('Test 7: Opaque refresh token generation and SHA-256 hashing', async () => {
      const { rawToken, tokenHash } = generateOpaqueRefreshToken();

      if (rawToken.length !== 64) {
        throw new Error(`Expected 64-char hex string (32 bytes), received length ${rawToken.length}`);
      }
      if (tokenHash !== hashOpaqueToken(rawToken)) {
        throw new Error('Computed tokenHash does not match hashOpaqueToken result');
      }
    });

    // =========================================================================
    // SECTION 3: JWT SIGNING & VERIFICATION (Tests 8 - 11)
    // =========================================================================
    console.log('\n--- SECTION 3: JWT SIGNING & VERIFICATION ---');

    let validAccessToken: string;

    await runTest('Test 8: Sign access token with custom claims, issuer, and audience', async () => {
      validAccessToken = signAccessToken({
        sub: uTeacherA.id,
        email: uTeacherA.email,
        isSuperAdmin: false,
        institutionId: testInstAId!,
        membershipId: memTeacherA.id,
        roleCode: 'TEACHER',
        permissions: ['ATTENDANCE_RECORD_VERIFY'],
      });

      if (!validAccessToken || validAccessToken.split('.').length !== 3) {
        throw new Error('Invalid JWT format generated');
      }
    });

    await runTest('Test 9: Verify and decode valid access token', async () => {
      const decoded = verifyAccessToken(validAccessToken);

      if (decoded.sub !== uTeacherA.id || decoded.email !== uTeacherA.email) {
        throw new Error('Decoded token subject or email does not match');
      }
      if (decoded.roleCode !== 'TEACHER') {
        throw new Error('Decoded token roleCode does not match');
      }
      if (!decoded.permissions?.includes('ATTENDANCE_RECORD_VERIFY')) {
        throw new Error('Decoded token missing expected permission claim');
      }
    });

    await runTest('Test 10: Reject expired access token', async () => {
      const expiredToken = signAccessToken(
        { sub: uTeacherA.id, email: uTeacherA.email, isSuperAdmin: false },
        { expiresIn: '1ms' }
      );

      // Brief sleep to guarantee expiration
      await new Promise((r) => setTimeout(r, 10));

      let rejected = false;
      try {
        verifyAccessToken(expiredToken);
      } catch (err: any) {
        rejected = err?.name === 'TokenExpiredError' || err?.message?.includes('expired');
      }

      if (!rejected) {
        throw new Error('Expected expired token verification to fail');
      }
    });

    await runTest('Test 11: Reject tampered access token signature', async () => {
      const parts = validAccessToken.split('.');
      // Tamper payload by altering a character
      const tampered = `${parts[0]}.${parts[1]}A.${parts[2]}`;

      let rejected = false;
      try {
        verifyAccessToken(tampered);
      } catch (err: any) {
        rejected = err?.name === 'JsonWebTokenError' || err?.message?.includes('invalid');
      }

      if (!rejected) {
        throw new Error('Expected tampered signature verification to fail');
      }
    });

    // =========================================================================
    // SECTION 4: AUTHENTICATION API ENDPOINTS (Tests 12 - 18)
    // =========================================================================
    console.log('\n--- SECTION 4: AUTHENTICATION API ENDPOINTS ---');

    await runTest('Test 12: POST /api/v1/auth/register creates user with Argon2id hash', async () => {
      const regEmail = `p3.registered.${testSuffix}@smartai.test`;
      const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: regEmail,
          password: 'ValidPassword#123',
          firstName: 'Registered',
          lastName: 'User',
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 201 || !data.success) {
        throw new Error(`Registration failed: ${JSON.stringify(data)}`);
      }

      createdUserIds.push(data.data.id);
      if (data.data.passwordHash) {
        throw new Error('Security flaw: passwordHash was leaked in registration response');
      }

      // Check DB directly: passwordHash must be stored as Argon2id
      const dbUser = await prisma.user.findUnique({ where: { id: data.data.id } });
      if (!dbUser?.passwordHash.startsWith('$argon2id$')) {
        throw new Error('Password was not hashed using Argon2id in the database');
      }
    });

    await runTest('Test 13: Case-insensitive duplicate email rejection returns 409 Conflict', async () => {
      const regEmailUpper = `P3.TEACHER.A.${testSuffix}@SMARTAI.TEST`; // Same as uTeacherA, uppercase
      const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: regEmailUpper,
          password: 'ValidPassword#123',
          firstName: 'Duplicate',
          lastName: 'User',
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict, received ${res.status}: ${JSON.stringify(data)}`);
      }
    });

    await runTest('Test 14: Reject weak password during registration returns 400 Validation Error', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: `p3.weak.${testSuffix}@smartai.test`,
          password: 'weak', // Less than 8 chars, missing numbers/uppercase
          firstName: 'Weak',
          lastName: 'Password',
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 400 || data.message !== 'Validation failed') {
        throw new Error(`Expected 400 Validation failed, received ${res.status}`);
      }
    });

    let teacherAccessToken = '';
    let teacherRefreshToken = '';

    await runTest('Test 15: POST /api/v1/auth/login returns accessToken and opaque refreshToken', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: uTeacherA.email,
          password: 'TeacherPass@123',
          institutionId: testInstAId!,
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 200 || !data.success) {
        throw new Error(`Login failed: ${JSON.stringify(data)}`);
      }

      teacherAccessToken = data.data.tokens.accessToken;
      teacherRefreshToken = data.data.tokens.refreshToken;

      if (!teacherAccessToken || !teacherRefreshToken) {
        throw new Error('Login response missing accessToken or refreshToken');
      }
      if (data.data.user.passwordHash) {
        throw new Error('Security flaw: passwordHash leaked in login response');
      }
      if (data.data.activeMembership?.roleCode !== 'TEACHER') {
        throw new Error('Active membership context not properly resolved in login response');
      }
    });

    await runTest('Test 16: Login with invalid password returns generic 401 error', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: uTeacherA.email,
          password: 'WrongPassword#999',
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 401 || data.message !== 'Invalid email or password') {
        throw new Error(`Expected generic 401 'Invalid email or password', received ${res.status}: ${data.message}`);
      }
    });

    await runTest('Test 17: Login with unknown email returns identical generic 401 error (no enumeration)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: `nonexistent.user.${testSuffix}@smartai.test`,
          password: 'AnyPassword#123',
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 401 || data.message !== 'Invalid email or password') {
        throw new Error(`Expected identical generic 401 error, received ${res.status}: ${data.message}`);
      }
    });

    await runTest('Test 18: Login with suspended user account returns 403 Forbidden', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: uSuspended.email,
          password: 'SuspendedPass@123',
        }),
      });

      const data = await res.json() as any;
      if (res.status !== 403 || !data.message?.includes('suspended')) {
        throw new Error(`Expected 403 account suspended error, received ${res.status}: ${data.message}`);
      }
    });

    // =========================================================================
    // SECTION 5: REFRESH TOKEN ROTATION & REPLAY DEFENSE (Tests 19 - 22)
    // =========================================================================
    console.log('\n--- SECTION 5: REFRESH TOKEN ROTATION & REPLAY DEFENSE ---');

    let rotatedRefreshToken = '';

    await runTest('Test 19: POST /api/v1/auth/refresh rotates token and returns new session tokens', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: teacherRefreshToken }),
      });

      const data = await res.json() as any;
      if (res.status !== 200 || !data.success) {
        throw new Error(`Token refresh failed: ${JSON.stringify(data)}`);
      }

      rotatedRefreshToken = data.data.refreshToken;
      if (rotatedRefreshToken === teacherRefreshToken) {
        throw new Error('Refresh token was not rotated: new token equals old token');
      }
    });

    await runTest('Test 20: Replay attack defense: reused old refresh token revokes token family', async () => {
      // Attempting to reuse teacherRefreshToken (which was already rotated in Test 19)
      const res = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: teacherRefreshToken }), // Replay!
      });

      const data = await res.json() as any;
      if (res.status !== 401 || !data.message?.includes('compromised')) {
        throw new Error(`Expected 401 compromised token error, received ${res.status}: ${data.message}`);
      }

      // Assert that the rotated token is now ALSO revoked due to family invalidation
      const followUpRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rotatedRefreshToken }),
      });

      if (followUpRes.status !== 401) {
        throw new Error('Rotated token in same family was not revoked after replay attack detection');
      }
    });

    await runTest('Test 21: POST /api/v1/auth/logout revokes refresh token', async () => {
      // 1. Log in again to get fresh refresh token
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: uTeacherA.email,
          password: 'TeacherPass@123',
        }),
      });
      const loginData = await loginRes.json() as any;
      const freshRefreshToken = loginData.data.tokens.refreshToken;

      // 2. Log out
      const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: freshRefreshToken }),
      });

      if (logoutRes.status !== 200) {
        throw new Error('Logout endpoint failed');
      }

      // 3. Subsequent refresh with logged out token must fail
      const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: freshRefreshToken }),
      });

      if (refreshRes.status !== 401) {
        throw new Error('Logged out refresh token was not revoked');
      }
    });

    await runTest('Test 22: Reject bogus / unmapped refresh token', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: '1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff' }),
      });

      if (res.status !== 401) {
        throw new Error(`Expected 401 for unknown refresh token, received ${res.status}`);
      }
    });

    // =========================================================================
    // SECTION 6: AUTHORIZATION & RBAC (Tests 23 - 28)
    // =========================================================================
    console.log('\n--- SECTION 6: AUTHORIZATION & RBAC ---');

    await runTest('Test 23: Protected endpoint /api/v1/users/me succeeds with valid Bearer token', async () => {
      const res = await fetch(`${baseUrl}/api/v1/users/me`, {
        headers: { Authorization: `Bearer ${teacherAccessToken}` },
      });

      const data = await res.json() as any;
      if (res.status !== 200 || data.data.user.email !== uTeacherA.email) {
        throw new Error(`Failed to fetch user profile: ${JSON.stringify(data)}`);
      }
    });

    await runTest('Test 24: Protected endpoint rejects request missing Authorization header', async () => {
      const res = await fetch(`${baseUrl}/api/v1/users/me`);
      const data = await res.json() as any;

      if (res.status !== 401 || !data.message?.includes('token required')) {
        throw new Error(`Expected 401 token required, received ${res.status}: ${data.message}`);
      }
    });

    await runTest('Test 25: Tenant resolution succeeds for member with active institution membership', async () => {
      const res = await fetch(`${baseUrl}/api/v1/users/me/tenant-context`, {
        headers: {
          Authorization: `Bearer ${teacherAccessToken}`,
          'x-institution-id': testInstAId!,
        },
      });

      const data = await res.json() as any;
      if (res.status !== 200 || data.data.institutionId !== testInstAId) {
        throw new Error(`Expected 200 with tenant context, received ${res.status}: ${JSON.stringify(data)}`);
      }
      if (data.data.roleCode !== 'TEACHER') {
        throw new Error(`Expected roleCode TEACHER, found: ${data.data.roleCode}`);
      }
    });

    await runTest('Test 26: Cross-institution access rejection (user not member of requested institution)', async () => {
      // Teacher A attempts to access Institution B context
      const res = await fetch(`${baseUrl}/api/v1/users/me/tenant-context`, {
        headers: {
          Authorization: `Bearer ${teacherAccessToken}`,
          'x-institution-id': testInstBId!, // Teacher A is NOT a member of Inst B!
        },
      });

      const data = await res.json() as any;
      if (res.status !== 403 || !data.message?.includes('not a member')) {
        throw new Error(`Expected 403 'not a member', received ${res.status}: ${data.message}`);
      }
    });

    await runTest('Test 27: Suspended membership rejection returns 403 Forbidden', async () => {
      // Generate token for user with suspended membership
      const suspendedToken = signAccessToken({
        sub: uSuspendedMem.id,
        email: uSuspendedMem.email,
        isSuperAdmin: false,
      });

      const res = await fetch(`${baseUrl}/api/v1/users/me/tenant-context`, {
        headers: {
          Authorization: `Bearer ${suspendedToken}`,
          'x-institution-id': testInstAId!,
        },
      });

      const data = await res.json() as any;
      if (res.status !== 403 || !data.message?.includes('suspended')) {
        throw new Error(`Expected 403 membership suspended, received ${res.status}: ${data.message}`);
      }
    });

    await runTest('Test 28: Permission enforcement: verify access granted vs forbidden based on role permissions', async () => {
      // 1. Teacher has ATTENDANCE_RECORD_VERIFY -> succeeds
      const teacherRes = await fetch(`${baseUrl}/api/v1/users/test-permission`, {
        headers: {
          Authorization: `Bearer ${teacherAccessToken}`,
          'x-institution-id': testInstAId!,
        },
      });

      if (teacherRes.status !== 200) {
        const body = await teacherRes.text();
        throw new Error(`Expected 200 for teacher holding permission, received ${teacherRes.status}: ${body}`);
      }

      // 2. Student lacks ATTENDANCE_RECORD_VERIFY -> 403 Forbidden
      const studentToken = signAccessToken({
        sub: uStudentA.id,
        email: uStudentA.email,
        isSuperAdmin: false,
      });

      const studentRes = await fetch(`${baseUrl}/api/v1/users/test-permission`, {
        headers: {
          Authorization: `Bearer ${studentToken}`,
          'x-institution-id': testInstAId!,
        },
      });

      if (studentRes.status !== 403) {
        throw new Error(`Expected 403 Forbidden for student lacking permission, received ${studentRes.status}`);
      }

      // 3. Global Super Admin bypasses permission check -> 200 OK
      const superAdminToken = signAccessToken({
        sub: uSuperAdmin.id,
        email: uSuperAdmin.email,
        isSuperAdmin: true,
      });

      const adminRes = await fetch(`${baseUrl}/api/v1/users/test-permission`, {
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          'x-institution-id': testInstAId!,
        },
      });

      if (adminRes.status !== 200) {
        throw new Error(`Expected 200 for SuperAdmin bypass, received ${adminRes.status}`);
      }
    });

    // =========================================================================
    // SECTION 7: DATABASE RUNTIME SECURITY (Tests 29 - 32)
    // =========================================================================
    console.log('\n--- SECTION 7: DATABASE RUNTIME SECURITY ---');

    const appRuntimeDbUrl = process.env.APP_DATABASE_URL;
    if (!appRuntimeDbUrl) {
      throw new Error('APP_DATABASE_URL is required in environment for runtime role tests');
    }

    await runTest('Test 29: Dedicated application runtime login role (smartai_app_runtime) can query public domain tables', async () => {
      const runtimePrisma = new PrismaClient({
        datasources: {
          db: {
            url: appRuntimeDbUrl,
          },
        },
      });

      try {
        const userCount = await runtimePrisma.user.count();
        if (typeof userCount !== 'number' || userCount < 1) {
          throw new Error('smartai_app_runtime failed to query user count');
        }

        // Verify non-superuser attributes
        const roleAttrs: Array<{ rolsuper: boolean; rolcreaterole: boolean; rolcreatedb: boolean }> =
          await runtimePrisma.$queryRawUnsafe(
            "SELECT rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = 'smartai_app_runtime';"
          );
        if (roleAttrs.length === 0) {
          throw new Error('smartai_app_runtime role not found in pg_roles');
        }
        if (roleAttrs[0].rolsuper) {
          throw new Error('SECURITY VIOLATION: smartai_app_runtime has SUPERUSER privilege');
        }
        if (roleAttrs[0].rolcreaterole) {
          throw new Error('SECURITY VIOLATION: smartai_app_runtime has CREATEROLE privilege');
        }
        if (roleAttrs[0].rolcreatedb) {
          throw new Error('SECURITY VIOLATION: smartai_app_runtime has CREATEDB privilege');
        }

        // Verify it is NOT a member of smartai_platform_admin
        const adminMembership: Array<{ count: string | bigint | number }> =
          await runtimePrisma.$queryRawUnsafe(`
            SELECT count(*) FROM pg_auth_members m
            JOIN pg_roles r ON m.roleid = r.oid
            JOIN pg_roles u ON m.member = u.oid
            WHERE u.rolname = 'smartai_app_runtime' AND r.rolname = 'smartai_platform_admin';
          `);
        if (Number(adminMembership[0]?.count) > 0) {
          throw new Error('SECURITY VIOLATION: smartai_app_runtime is a member of smartai_platform_admin');
        }
      } finally {
        await runtimePrisma.$disconnect();
      }
    });

    await runTest('Test 30: Dedicated application runtime login role is strictly denied from smartai_internal.system_secrets', async () => {
      const runtimePrisma = new PrismaClient({
        datasources: {
          db: {
            url: appRuntimeDbUrl,
          },
        },
      });

      let denied = false;
      try {
        await runtimePrisma.$queryRawUnsafe('SELECT * FROM smartai_internal.system_secrets;');
      } catch (err: any) {
        denied =
          err?.message?.includes('permission denied') ||
          err?.message?.includes('42501') ||
          err?.code === 'P2010';
      } finally {
        await runtimePrisma.$disconnect();
      }

      if (!denied) {
        throw new Error('Security violation: smartai_app_runtime was able to access internal secrets!');
      }
    });

    await runTest('Test 31: Dedicated application runtime login role cannot compute cryptographic deprovisioning tickets', async () => {
      const runtimePrisma = new PrismaClient({
        datasources: {
          db: {
            url: appRuntimeDbUrl,
          },
        },
      });

      let denied = false;
      try {
        await runtimePrisma.$queryRawUnsafe('SELECT _smartai_compute_deprovision_ticket(gen_random_uuid(), txid_current());');
      } catch (err: any) {
        denied =
          err?.message?.includes('permission denied') ||
          err?.message?.includes('42501') ||
          err?.code === 'P2010';
      } finally {
        await runtimePrisma.$disconnect();
      }

      if (!denied) {
        throw new Error('Security violation: smartai_app_runtime was able to execute _smartai_compute_deprovision_ticket!');
      }
    });

    await runTest('Test 32: Dedicated application runtime login role cannot bypass verification attempt or audit log immutability triggers', async () => {
      const runtimePrisma = new PrismaClient({
        datasources: {
          db: {
            url: appRuntimeDbUrl,
          },
        },
      });

      let verificationDeleteBlocked = false;
      try {
        await runtimePrisma.$queryRawUnsafe('DELETE FROM verification_attempts;');
      } catch (err: any) {
        verificationDeleteBlocked =
          err?.message?.includes('ImmutableVerificationAttemptViolation') ||
          err?.message?.includes('Verification attempts are immutable');
      }

      let auditDeleteBlocked = false;
      try {
        await runtimePrisma.$queryRawUnsafe('DELETE FROM audit_logs;');
      } catch (err: any) {
        auditDeleteBlocked =
          err?.message?.includes('AuditLogImmutabilityViolation') ||
          err?.message?.includes('Audit logs are append-only') ||
          err?.message?.includes('Audit logs are immutable') ||
          err?.message?.includes('immutable');
      } finally {
        await runtimePrisma.$disconnect();
      }

      if (!verificationDeleteBlocked) {
        throw new Error('Security violation: smartai_app_runtime bypassed verification attempts immutability!');
      }
      if (!auditDeleteBlocked) {
        throw new Error('Security violation: smartai_app_runtime bypassed audit logs immutability!');
      }
    });

  } finally {
    // -------------------------------------------------------------
    // TEARDOWN
    // -------------------------------------------------------------
    console.log('\n🧹 Cleaning up test artifacts...');
    if (server) {
      server.close();
    }
    if (testInstAId) {
      const instA = await prisma.institution.findUnique({ where: { id: testInstAId } });
      if (instA) {
        await prisma.$queryRawUnsafe(`SELECT deprovision_institution('${instA.id}'::uuid, '${instA.slug}');`).catch(() => {});
      }
    }
    if (testInstBId) {
      const instB = await prisma.institution.findUnique({ where: { id: testInstBId } });
      if (instB) {
        await prisma.$queryRawUnsafe(`SELECT deprovision_institution('${instB.id}'::uuid, '${instB.slug}');`).catch(() => {});
      }
    }
    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    console.log('✓ Cleanup complete.');
  }

  // Final summary
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log('\n======================================================');
  console.log(`PHASE 3 SLICE 1 TEST SUMMARY: ${passed}/${total} PASSED`);
  if (failed > 0) {
    console.log(`❌ ${failed} TESTS FAILED`);
    process.exit(1);
  } else {
    console.log(`🎉 ALL ${passed} AUTH & RBAC INTEGRATION TESTS PASSED PERFECTLY!`);
    console.log('======================================================\n');
  }
}

main()
  .catch((err) => {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
