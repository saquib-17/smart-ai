import http from 'http';
import {
  PrismaClient,
  RoleScope,
  UserStatus,
  MembershipStatus,
} from '@prisma/client';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/lib/jwt';
import { hashPassword } from '../src/lib/password';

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
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 9: INSTITUTION, USER & MEMBERSHIP APIS');
  console.log('================================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];
  let testInstAId: string | null = null;
  let testInstBId: string | null = null;
  let server: http.Server | null = null;
  let baseUrl = '';

  // Auth tokens
  let tokenSuperAdmin = '';
  let tokenAdminA1 = '';
  let tokenAdminA2 = '';
  let tokenTeacherA = '';
  let tokenStudentA1 = '';
  let tokenAdminB = '';
  let tokenStudentB = '';

  // Seeded IDs
  let adminA1UserId = '';
  let adminA2UserId = '';
  let studentA1UserId = '';
  let unassignedUserId = '';
  let unassignedEmail = '';

  let adminA1MemId = '';
  let adminA2MemId = '';
  let teacherAMemId = '';
  let studentA1MemId = '';
  let studentBMemId = '';

  let roleAdminAId = '';
  let roleTeacherAId = '';
  let roleStudentAId = '';
  let roleAdminBId = '';
  let roleSuperAdminId = '';

  try {
    console.log('Creating Slice 9 test fixtures...');

    // 1. Create Institutions A and B
    const instA = await prisma.institution.create({
      data: {
        name: `Apex Global University ${testSuffix}`,
        slug: `apex-adm-${testSuffix}`,
        code: `APXA_${testSuffix}`,
        isActive: true,
        city: 'Bangalore',
        state: 'Karnataka',
        country: 'India',
        timezone: 'Asia/Kolkata',
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Metro Polytechnic ${testSuffix}`,
        slug: `metro-adm-${testSuffix}`,
        code: `METX_${testSuffix}`,
        isActive: true,
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        timezone: 'Asia/Kolkata',
      },
    });
    testInstBId = instB.id;

    // 2. Roles
    const roleAdminA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Institution Administrator',
        code: 'INSTITUTION_ADMIN',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });
    roleAdminAId = roleAdminA.id;

    const roleTeacherA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Faculty Teacher',
        code: 'TEACHER',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });
    roleTeacherAId = roleTeacherA.id;

    const roleStudentA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Enrolled Student',
        code: 'STUDENT',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });
    roleStudentAId = roleStudentA.id;

    const roleAdminB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        name: 'Institution Administrator B',
        code: 'INSTITUTION_ADMIN',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });
    roleAdminBId = roleAdminB.id;

    const roleStudentB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        name: 'Student B',
        code: 'STUDENT',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    // Find or create global SUPER_ADMIN role
    let roleSuper = await prisma.role.findFirst({
      where: { scope: RoleScope.GLOBAL, code: 'SUPER_ADMIN' },
    });
    if (!roleSuper) {
      roleSuper = await prisma.role.create({
        data: {
          institutionId: null,
          name: 'Platform Super Administrator',
          code: 'SUPER_ADMIN',
          scope: RoleScope.GLOBAL,
          isSystem: true,
        },
      });
    }
    roleSuperAdminId = roleSuper.id;

    // Attach permissions
    const perms = await prisma.permission.findMany({
      where: {
        code: {
          in: [
            'USER_CREATE',
            'USER_READ',
            'USER_UPDATE',
            'USER_DELETE',
            'USER_MANAGE_STATUS',
            'INSTITUTION_READ',
            'INSTITUTION_UPDATE',
            'INSTITUTION_MANAGE_SETTINGS',
            'AUDIT_LOG_READ',
            'ATTENDANCE_READ_ALL',
            'ATTENDANCE_READ_OWN',
          ],
        },
      },
    });

    for (const p of perms) {
      if (
        [
          'USER_CREATE',
          'USER_READ',
          'USER_UPDATE',
          'USER_DELETE',
          'USER_MANAGE_STATUS',
          'INSTITUTION_READ',
          'INSTITUTION_UPDATE',
          'INSTITUTION_MANAGE_SETTINGS',
          'AUDIT_LOG_READ',
        ].includes(p.code)
      ) {
        await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: p.id } }).catch(() => {});
        await prisma.rolePermission.create({ data: { roleId: roleAdminB.id, permissionId: p.id } }).catch(() => {});
      }
      if (['USER_READ', 'ATTENDANCE_READ_ALL'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleTeacherA.id, permissionId: p.id } }).catch(() => {});
      }
      if (['ATTENDANCE_READ_OWN'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleStudentA.id, permissionId: p.id } }).catch(() => {});
        await prisma.rolePermission.create({ data: { roleId: roleStudentB.id, permissionId: p.id } }).catch(() => {});
      }
    }

    // 3. Create Users
    // Super Admin
    const userSuper = await prisma.user.create({
      data: {
        email: `super9_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuperPass123!'),
        firstName: 'Platform',
        lastName: 'SuperAdmin',
        isSuperAdmin: true,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userSuper.id);
    tokenSuperAdmin = signAccessToken({
      sub: userSuper.id,
      email: userSuper.email,
      isSuperAdmin: true,
    });

    // Admin A1
    const userAdminA1 = await prisma.user.create({
      data: {
        email: `adminA1_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminPass123!'),
        firstName: 'Alice',
        lastName: 'AdminOne',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userAdminA1.id);
    adminA1UserId = userAdminA1.id;
    const memAdminA1 = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userAdminA1.id, roleId: roleAdminA.id, status: MembershipStatus.ACTIVE, memberNumber: `ADM-1-${testSuffix}` },
    });
    adminA1MemId = memAdminA1.id;
    tokenAdminA1 = signAccessToken({
      sub: userAdminA1.id,
      email: userAdminA1.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memAdminA1.id,
    });

    // Admin A2 (Secondary Admin in Inst A)
    const userAdminA2 = await prisma.user.create({
      data: {
        email: `adminA2_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminPass123!'),
        firstName: 'Bob',
        lastName: 'AdminTwo',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userAdminA2.id);
    adminA2UserId = userAdminA2.id;
    const memAdminA2 = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userAdminA2.id, roleId: roleAdminA.id, status: MembershipStatus.ACTIVE, memberNumber: `ADM-2-${testSuffix}` },
    });
    adminA2MemId = memAdminA2.id;
    tokenAdminA2 = signAccessToken({
      sub: userAdminA2.id,
      email: userAdminA2.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memAdminA2.id,
    });

    // Teacher A
    const userTeacherA = await prisma.user.create({
      data: {
        email: `teacherA_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('TeacherPass123!'),
        firstName: 'Terry',
        lastName: 'Teacher',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userTeacherA.id);
    const memTeacherA = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userTeacherA.id, roleId: roleTeacherA.id, status: MembershipStatus.ACTIVE, memberNumber: `TCH-${testSuffix}` },
    });
    teacherAMemId = memTeacherA.id;
    tokenTeacherA = signAccessToken({
      sub: userTeacherA.id,
      email: userTeacherA.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memTeacherA.id,
    });

    // Student A1
    const userStudentA1 = await prisma.user.create({
      data: {
        email: `studentA1_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StudentPass123!'),
        firstName: 'Sam',
        lastName: 'StudentOne',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentA1.id);
    studentA1UserId = userStudentA1.id;
    const memStudentA1 = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userStudentA1.id, roleId: roleStudentA.id, status: MembershipStatus.ACTIVE, memberNumber: `STU-1-${testSuffix}` },
    });
    studentA1MemId = memStudentA1.id;
    tokenStudentA1 = signAccessToken({
      sub: userStudentA1.id,
      email: userStudentA1.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStudentA1.id,
    });

    // Admin B
    const userAdminB = await prisma.user.create({
      data: {
        email: `adminB_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminPass123!'),
        firstName: 'Boris',
        lastName: 'AdminB',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userAdminB.id);
    const memAdminB = await prisma.institutionMembership.create({
      data: { institutionId: instB.id, userId: userAdminB.id, roleId: roleAdminB.id, status: MembershipStatus.ACTIVE },
    });
    tokenAdminB = signAccessToken({
      sub: userAdminB.id,
      email: userAdminB.email,
      isSuperAdmin: false,
      institutionId: instB.id,
      membershipId: memAdminB.id,
    });

    // Student B
    const userStudentB = await prisma.user.create({
      data: {
        email: `studentB_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StudentPass123!'),
        firstName: 'Brian',
        lastName: 'StudentB',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentB.id);
    const memStudentB = await prisma.institutionMembership.create({
      data: { institutionId: instB.id, userId: userStudentB.id, roleId: roleStudentB.id, status: MembershipStatus.ACTIVE },
    });
    studentBMemId = memStudentB.id;
    tokenStudentB = signAccessToken({
      sub: userStudentB.id,
      email: userStudentB.email,
      isSuperAdmin: false,
      institutionId: instB.id,
      membershipId: memStudentB.id,
    });

    // Unassigned User (exists in system, no membership yet)
    unassignedEmail = `unassigned_${testSuffix}@smartai.test`;
    const userUnassigned = await prisma.user.create({
      data: {
        email: unassignedEmail,
        passwordHash: await hashPassword('Unassigned123!'),
        firstName: 'Uma',
        lastName: 'Unassigned',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userUnassigned.id);
    unassignedUserId = userUnassigned.id;

    // 4. Start HTTP Server
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server!.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        console.log(`✓ Test HTTP server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    async function request(
      method: string,
      path: string,
      options: {
        token?: string;
        institutionId?: string;
        body?: any;
      } = {}
    ) {
      const headers: Record<string, string> = {};
      if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
      if (options.institutionId) headers['x-institution-id'] = options.institutionId;
      if (options.body) headers['Content-Type'] = 'application/json';

      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {
        // Not JSON
      }

      return { status: res.status, data };
    }

    // =============================================================
    // SECTION 1: INSTITUTION MANAGEMENT
    // =============================================================
    console.log('--- SECTION 1: INSTITUTION MANAGEMENT ---');

    let createdInstId = '';

    await runTest('1.1 Super Admin creates a new institution with default provisioned roles (201 Created)', async () => {
      const res = await request('POST', '/api/v1/institutions', {
        token: tokenSuperAdmin,
        body: {
          name: `National Institute of Design ${testSuffix}`,
          code: `NID_${testSuffix}`,
          emailDomain: 'nid.edu',
          city: 'Ahmedabad',
          state: 'Gujarat',
          country: 'India',
          timezone: 'Asia/Kolkata',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      createdInstId = res.data.data.id;

      // Verify DB provisioned default roles (INSTITUTION_ADMIN, TEACHER, STUDENT)
      const roles = await prisma.role.findMany({ where: { institutionId: createdInstId } });
      if (roles.length < 3) throw new Error(`Expected at least 3 default roles, found ${roles.length}`);
    });

    await runTest('1.2 Ordinary Institution Admin cannot create an institution (403 SUPER_ADMIN_REQUIRED)', async () => {
      const res = await request('POST', '/api/v1/institutions', {
        token: tokenAdminA1,
        body: {
          name: 'Unauthorized College',
          code: `UNAUTH_${testSuffix}`,
        },
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
    });

    await runTest('1.3 Super Admin lists institutions with pagination and filtering (200 OK)', async () => {
      const res = await request('GET', '/api/v1/institutions?page=1&limit=10', {
        token: tokenSuperAdmin,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array');
      if (res.data.pagination.total < 1) throw new Error('Expected total >= 1');
    });

    await runTest('1.4 Ordinary Institution Admin cannot list all platform institutions (403 Forbidden)', async () => {
      const res = await request('GET', '/api/v1/institutions', {
        token: tokenAdminA1,
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('1.5 Institution Admin views own institution details (200 OK)', async () => {
      const res = await request('GET', `/api/v1/institutions/${testInstAId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.id !== testInstAId) throw new Error('Institution ID mismatch');
    });

    await runTest('1.6 Cross-tenant defense: Institution Admin A cannot view Institution B details (403 ACCESS_DENIED)', async () => {
      const res = await request('GET', `/api/v1/institutions/${testInstBId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('1.7 Institution Admin updates own profile and basic settings (200 OK)', async () => {
      const res = await request('PATCH', `/api/v1/institutions/${testInstAId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: {
          city: 'Bengaluru Tech City',
          settings: {
            default_geofence_radius: 50.0,
            default_session_duration_minutes: 60,
          },
        },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.city !== 'Bengaluru Tech City') throw new Error('City was not updated');
    });

    await runTest('1.8 Cross-tenant defense: Institution Admin A cannot update Institution B (403 ACCESS_DENIED)', async () => {
      const res = await request('PATCH', `/api/v1/institutions/${testInstBId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { city: 'Hacked City' },
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('1.9 Institution Admin views institution statistics (200 OK)', async () => {
      const res = await request('GET', `/api/v1/institutions/${testInstAId}/stats`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!res.data.data.memberships) throw new Error('Expected membership stats payload');
    });

    await runTest('1.10 Super Admin suspends an institution (200 OK, isActive = false)', async () => {
      const res = await request('PATCH', `/api/v1/institutions/${testInstBId}/status`, {
        token: tokenSuperAdmin,
        body: { isActive: false, reason: 'Regulatory compliance investigation' },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.isActive !== false) throw new Error('Expected isActive to be false');
    });

    await runTest('1.11 Institution suspension enforcement: Member of suspended institution is denied access (403 INSTITUTION_SUSPENDED)', async () => {
      // Admin B attempts to list users under suspended Institution B
      const res = await request('GET', '/api/v1/users', {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'INSTITUTION_SUSPENDED') throw new Error(`Expected code INSTITUTION_SUSPENDED, got ${code}`);
    });

    await runTest('1.12 Super Admin reactivates suspended institution (200 OK, member can access again)', async () => {
      const reactivateRes = await request('PATCH', `/api/v1/institutions/${testInstBId}/status`, {
        token: tokenSuperAdmin,
        body: { isActive: true, reason: 'Investigation concluded, compliance satisfied' },
      });
      if (reactivateRes.status !== 200) throw new Error(`Expected 200, got ${reactivateRes.status}`);

      // Admin B can now access again
      const testRes = await request('GET', '/api/v1/users', {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });
      if (testRes.status !== 200) throw new Error(`Expected 200 OK after reactivation, got ${testRes.status}`);
    });

    // =============================================================
    // SECTION 2: USER MANAGEMENT
    // =============================================================
    console.log('\n--- SECTION 2: USER MANAGEMENT ---');

    await runTest('2.1 Institution Admin lists institution users with pagination (200 OK)', async () => {
      const res = await request('GET', '/api/v1/users?page=1&limit=20', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array');
      if (res.data.pagination.total < 3) throw new Error(`Expected total >= 3, got ${res.data.pagination.total}`);
    });

    await runTest('2.2 Search users by name or email (200 OK)', async () => {
      const res = await request('GET', '/api/v1/users?search=StudentOne', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.length !== 1) throw new Error(`Expected exactly 1 result, got ${res.data.data.length}`);
      if (res.data.data[0].email !== `studentA1_${testSuffix}@smartai.test`) {
        throw new Error(`Email mismatch in search: ${res.data.data[0].email}`);
      }
    });

    await runTest('2.3 Filter users by role and membership status (200 OK)', async () => {
      const res = await request('GET', `/api/v1/users?roleId=${roleAdminAId}&status=ACTIVE`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.length !== 2) throw new Error(`Expected 2 admins in Inst A, got ${res.data.data.length}`);
    });

    await runTest('2.4 View user details with safe serialization: passwordHash is strictly omitted (200 OK)', async () => {
      const res = await request('GET', `/api/v1/users/${studentA1UserId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.passwordHash !== undefined) throw new Error('CRITICAL SECURITY: passwordHash exposed in API!');
      if (res.data.data.email !== `studentA1_${testSuffix}@smartai.test`) throw new Error('Email mismatch');
    });

    await runTest('2.5 Cross-tenant user isolation: Institution Admin A cannot view Institution B user (403/404)', async () => {
      const userB = await prisma.user.findFirst({ where: { email: `studentB_${testSuffix}@smartai.test` } });
      const res = await request('GET', `/api/v1/users/${userB!.id}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404, got ${res.status}`);
      }
    });

    await runTest('2.6 View user memberships (200 OK)', async () => {
      const res = await request('GET', `/api/v1/users/${adminA1UserId}/memberships`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 1) throw new Error('Expected at least 1 membership');
    });

    await runTest('2.7 Update permitted user profile fields (firstName, lastName, phone) (200 OK)', async () => {
      const res = await request('PATCH', `/api/v1/users/${studentA1UserId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: {
          firstName: 'Samuel',
          lastName: 'StudentUpdated',
          phone: '+919876543210',
        },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.firstName !== 'Samuel') throw new Error('First name was not updated');
      if (res.data.data.phone !== '+919876543210') throw new Error('Phone was not updated');
    });

    await runTest('2.8 Cross-tenant defense: Institution Admin A cannot update Institution B user (403 ACCESS_DENIED)', async () => {
      const userB = await prisma.user.findFirst({ where: { email: `studentB_${testSuffix}@smartai.test` } });
      const res = await request('PATCH', `/api/v1/users/${userB!.id}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { firstName: 'HackedName' },
      });
      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404 Forbidden, got ${res.status}`);
      }
    });

    // =============================================================
    // SECTION 3: MEMBERSHIP MANAGEMENT & LIFECYCLE
    // =============================================================
    console.log('\n--- SECTION 3: MEMBERSHIP MANAGEMENT & LIFECYCLE ---');

    let newMemberId = '';

    await runTest('3.1 Add existing user to institution as active member (201 Created)', async () => {
      const res = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: {
          email: unassignedEmail,
          roleId: roleStudentAId,
          memberNumber: `STU-NEW-${testSuffix}`,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      newMemberId = res.data.data.id;
      if (res.data.data.status !== MembershipStatus.ACTIVE) throw new Error('Status should be ACTIVE');
    });

    await runTest('3.2 Add existing user with pending status (201 Created)', async () => {
      // Create another fresh user
      const userPending = await prisma.user.create({
        data: {
          email: `pending_${testSuffix}@smartai.test`,
          passwordHash: await hashPassword('PendingPass123!'),
          firstName: 'Penny',
          lastName: 'Pending',
          status: UserStatus.ACTIVE,
        },
      });
      createdUserIds.push(userPending.id);

      const res = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: {
          userId: userPending.id,
          roleId: roleStudentAId,
          status: 'PENDING',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
      if (res.data.data.status !== MembershipStatus.PENDING) throw new Error('Expected status PENDING');
    });

    await runTest('3.3 Duplicate membership prevention: Adding already-enrolled user rejected (409 Conflict)', async () => {
      const res = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: {
          email: unassignedEmail,
          roleId: roleStudentAId,
        },
      });

      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'MEMBERSHIP_ALREADY_EXISTS') throw new Error(`Expected MEMBERSHIP_ALREADY_EXISTS, got ${code}`);
    });

    await runTest('3.4 Non-existent user addition rejected (404 USER_NOT_FOUND)', async () => {
      const res = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: {
          email: 'nonexistent_ghost_user@smartai.test',
          roleId: roleStudentAId,
        },
      });
      if (res.status !== 404) throw new Error(`Expected 404 Not Found, got ${res.status}`);
    });

    await runTest('3.5 Cross-tenant member addition defense: Inst Admin A cannot add to Inst B (403 ACCESS_DENIED)', async () => {
      const res = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA1,
        institutionId: testInstBId!,
        body: {
          email: unassignedEmail,
          roleId: roleStudentB.id,
        },
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('3.6 Suspend an active membership (200 OK, status SUSPENDED)', async () => {
      const res = await request('POST', `/api/v1/memberships/${newMemberId}/suspend`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { reason: 'Academic non-compliance suspension' },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== MembershipStatus.SUSPENDED) throw new Error('Status was not SUSPENDED');
    });

    await runTest('3.7 Suspended member access defense: Suspended membership cannot access tenant APIs (403 Forbidden)', async () => {
      const tokenSuspended = signAccessToken({
        sub: unassignedUserId,
        email: unassignedEmail,
        isSuperAdmin: false,
        institutionId: testInstAId!,
        membershipId: newMemberId,
      });

      const res = await request('GET', '/api/v1/users', {
        token: tokenSuspended,
        institutionId: testInstAId!,
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
    });

    await runTest('3.8 Reactivate suspended membership (200 OK, status ACTIVE)', async () => {
      const res = await request('POST', `/api/v1/memberships/${newMemberId}/reactivate`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.status !== MembershipStatus.ACTIVE) throw new Error('Status should be ACTIVE');
    });

    await runTest('3.9 Archive a membership (200 OK, status ARCHIVED)', async () => {
      const res = await request('POST', `/api/v1/memberships/${newMemberId}/archive`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { reason: 'Graduated / departed student' },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.status !== MembershipStatus.ARCHIVED) throw new Error('Status should be ARCHIVED');
    });

    await runTest('3.10 List memberships with role and status filters (200 OK)', async () => {
      const res = await request('GET', `/api/v1/memberships?roleId=${roleAdminAId}&status=ACTIVE`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.length !== 2) throw new Error(`Expected 2 active admins, got ${res.data.data.length}`);
    });

    // =============================================================
    // SECTION 4: ROLE ASSIGNMENT & SECURITY BOUNDARIES
    // =============================================================
    console.log('\n--- SECTION 4: ROLE ASSIGNMENT & SECURITY BOUNDARIES ---');

    await runTest('4.1 List available institution roles (200 OK)', async () => {
      const res = await request('GET', '/api/v1/roles', {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected array of roles');
      if (res.data.data.length < 3) throw new Error('Expected at least 3 roles');
    });

    await runTest('4.2 View role details with assigned permissions (200 OK)', async () => {
      const res = await request('GET', `/api/v1/roles/${roleAdminAId}`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data.permissions)) throw new Error('Expected permissions array');
    });

    await runTest('4.3 View platform permissions catalog (200 OK)', async () => {
      const res = await request('GET', '/api/v1/roles/permissions', {
        token: tokenAdminA1,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 5) throw new Error('Expected permissions array');
    });

    await runTest('4.4 Change membership role: Admin promotes Student to Teacher (200 OK)', async () => {
      const res = await request('PATCH', `/api/v1/memberships/${studentA1MemId}/role`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { roleId: roleTeacherAId },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.role.code !== 'TEACHER') throw new Error(`Expected role TEACHER, got ${res.data.data.role.code}`);
    });

    await runTest('4.5 Self-role modification defense: Admin cannot modify their own role (403 CANNOT_MODIFY_OWN_ROLE)', async () => {
      const res = await request('PATCH', `/api/v1/memberships/${adminA1MemId}/role`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { roleId: roleTeacherAId },
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CANNOT_MODIFY_OWN_ROLE') throw new Error(`Expected CANNOT_MODIFY_OWN_ROLE, got ${code}`);
    });

    await runTest('4.6 Privilege escalation defense: Ordinary admin cannot assign SUPER_ADMIN (403 PRIVILEGE_ESCALATION_FORBIDDEN)', async () => {
      const res = await request('PATCH', `/api/v1/memberships/${studentA1MemId}/role`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { roleId: roleSuperAdminId },
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('4.7 Cross-tenant role assignment defense: Assigning Inst B role to Inst A member rejected (400 INVALID_ROLE_INSTITUTION)', async () => {
      const res = await request('PATCH', `/api/v1/memberships/${studentA1MemId}/role`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { roleId: roleAdminBId },
      });
      if (res.status !== 400 && res.status !== 403) throw new Error(`Expected 400 or 403, got ${res.status}`);
    });

    await runTest('4.8 Admin A1 demotes Admin A2 to Teacher when 2 admins exist (200 OK, 1 admin remaining)', async () => {
      const res = await request('PATCH', `/api/v1/memberships/${adminA2MemId}/role`, {
        token: tokenAdminA1,
        institutionId: testInstAId!,
        body: { roleId: roleTeacherAId },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
    });

    await runTest('4.9 Last active admin demotion protection: Demoting the last remaining active admin rejected (409 CANNOT_DEMOTE_LAST_ADMIN)', async () => {
      // Admin A2 tries to demote Admin A1 (or Super Admin attempts it)
      // Since Admin A1 is now the sole remaining active admin, demoting Admin A1 must be rejected!
      const res = await request('PATCH', `/api/v1/memberships/${adminA1MemId}/role`, {
        token: tokenSuperAdmin,
        institutionId: testInstAId!,
        body: { roleId: roleTeacherAId },
      });
      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.data)}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CANNOT_DEMOTE_LAST_ADMIN') throw new Error(`Expected CANNOT_DEMOTE_LAST_ADMIN, got ${code}`);
    });

    await runTest('4.10 Last active admin suspension protection: Suspending the sole active admin rejected (409 CANNOT_SUSPEND_LAST_ADMIN)', async () => {
      const res = await request('POST', `/api/v1/memberships/${adminA1MemId}/suspend`, {
        token: tokenSuperAdmin,
        institutionId: testInstAId!,
        body: { reason: 'Attempting to suspend last admin' },
      });
      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.data)}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CANNOT_SUSPEND_LAST_ADMIN') throw new Error(`Expected CANNOT_SUSPEND_LAST_ADMIN, got ${code}`);
    });

    // =============================================================
    // SECTION 5: CONCURRENCY & RACE CONDITIONS
    // =============================================================
    console.log('\n--- SECTION 5: CONCURRENCY & RACE CONDITIONS ---');

    await runTest('5.1 Concurrent Admin Removal Race: Two concurrent requests attempting to suspend the last two admins resolve with exactly one 200 and one 409 Conflict', async () => {
      // First, re-promote Admin A2 back to INSTITUTION_ADMIN so we have exactly two admins
      await prisma.institutionMembership.update({
        where: { id: adminA2MemId },
        data: { roleId: roleAdminAId, status: MembershipStatus.ACTIVE },
      });

      // Dispatch two concurrent suspensions for Admin A1 and Admin A2 simultaneously via Super Admin
      const [res1, res2] = await Promise.all([
        request('POST', `/api/v1/memberships/${adminA1MemId}/suspend`, {
          token: tokenSuperAdmin,
          institutionId: testInstAId!,
          body: { reason: 'Concurrent suspension 1' },
        }),
        request('POST', `/api/v1/memberships/${adminA2MemId}/suspend`, {
          token: tokenSuperAdmin,
          institutionId: testInstAId!,
          body: { reason: 'Concurrent suspension 2' },
        }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      if (statuses[0] !== 200 || statuses[1] !== 409) {
        throw new Error(`Expected exactly one 200 OK and one 409 Conflict, got ${JSON.stringify(statuses)}`);
      }

      // Verify DB has exactly 1 ACTIVE admin remaining
      const activeAdmins = await prisma.institutionMembership.count({
        where: {
          institutionId: testInstAId!,
          role: { code: 'INSTITUTION_ADMIN' },
          status: MembershipStatus.ACTIVE,
        },
      });
      if (activeAdmins !== 1) {
        throw new Error(`Expected exactly 1 active admin remaining, found ${activeAdmins}`);
      }
    });

    await runTest('5.2 Concurrent Duplicate Member Addition: Two simultaneous requests adding the same user yield exactly one 201 and one 409', async () => {
      // Create fresh user
      const freshUser = await prisma.user.create({
        data: {
          email: `race_user_${testSuffix}@smartai.test`,
          passwordHash: await hashPassword('RaceUserPass123!'),
          firstName: 'Rachel',
          lastName: 'Race',
          status: UserStatus.ACTIVE,
        },
      });
      createdUserIds.push(freshUser.id);

      const [res1, res2] = await Promise.all([
        request('POST', '/api/v1/memberships', {
          token: tokenSuperAdmin,
          institutionId: testInstAId!,
          body: {
            userId: freshUser.id,
            roleId: roleStudentAId,
          },
        }),
        request('POST', '/api/v1/memberships', {
          token: tokenSuperAdmin,
          institutionId: testInstAId!,
          body: {
            userId: freshUser.id,
            roleId: roleStudentAId,
          },
        }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      if (statuses[0] !== 201 || statuses[1] !== 409) {
        throw new Error(`Expected exactly one 201 Created and one 409 Conflict, got ${JSON.stringify(statuses)}`);
      }
    });

  } finally {
    console.log('\nCleaning up Slice 9 test fixtures...');
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      console.log('✓ Test HTTP server stopped.');
    }

    if (testInstAId) {
      await prisma.institution.delete({ where: { id: testInstAId } }).catch(() => {});
      console.log(`✓ Inst A ${testInstAId} deprovisioned & cleaned up.`);
    }

    if (testInstBId) {
      await prisma.institution.delete({ where: { id: testInstBId } }).catch(() => {});
      console.log(`✓ Inst B ${testInstBId} deprovisioned & cleaned up.`);
    }

    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    console.log(`✓ ${createdUserIds.length} test users cleaned up.`);

    const total = results.length;
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;

    console.log('\n================================================================');
    console.log(`📊 TEST SUMMARY: ${passed}/${total} PASSED (${failed} failed)`);
    console.log('================================================================\n');

    if (failed > 0) {
      console.error('❌ SOME PHASE 3 SLICE 9 TESTS FAILED!\n');
      process.exit(1);
    } else {
      console.log('🎉 ALL PHASE 3 SLICE 9 INSTITUTION, USER & MEMBERSHIP TESTS PASSED!\n');
    }
  }
}

main().catch((err) => {
  console.error('Fatal Test Runner Exception:', err);
  process.exit(1);
});
