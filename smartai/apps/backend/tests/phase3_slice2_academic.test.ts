import { PrismaClient, UserStatus, MembershipStatus, RoleScope, DegreeType, TermType, SubjectType, ClassroomType } from '@prisma/client';
import { createApp } from '../src/app';
import { hashPassword } from '../src/lib/password';
import { signAccessToken } from '../src/lib/jwt';
import * as http from 'http';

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
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 2: ACADEMIC MANAGEMENT APIS TESTS');
  console.log('================================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];
  let testInstAId: string | null = null;
  let testInstBId: string | null = null;
  let server: http.Server | null = null;
  let baseUrl = '';

  // Auth tokens
  let tokenAdminA = '';
  let tokenTeacherA = '';
  let tokenStudentA = '';
  let tokenAdminB = '';
  let tokenSuperAdmin = '';

  try {
    // -------------------------------------------------------------
    // FIXTURE SETUP
    // -------------------------------------------------------------
    const app = createApp();

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server!.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    console.log(`✓ Test HTTP server active at ${baseUrl}`);

    // Create isolated test institutions
    const instA = await prisma.institution.create({
      data: {
        name: `P3 Academic Inst A ${testSuffix}`,
        slug: `p3-acad-a-${testSuffix}`,
        code: `ACADA_${testSuffix.slice(-3)}`,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `P3 Academic Inst B ${testSuffix}`,
        slug: `p3-acad-b-${testSuffix}`,
        code: `ACADB_${testSuffix.slice(-3)}`,
      },
    });
    testInstBId = instB.id;

    // Permissions needed
    const requiredPermCodes = [
      'DEPARTMENT_MANAGE',
      'PROGRAM_MANAGE',
      'SEMESTER_MANAGE',
      'SUBJECT_MANAGE',
      'CLASSROOM_MANAGE',
    ];

    const perms = await prisma.permission.findMany({
      where: { code: { in: requiredPermCodes } },
    });

    // Create Admin Role in Inst A with all academic permissions
    const roleAdminA = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: `INSTITUTION_ADMIN_${testSuffix}`,
        name: 'Institution Admin',
        scope: RoleScope.INSTITUTION,
      },
    });

    for (const p of perms) {
      await prisma.rolePermission.create({
        data: { roleId: roleAdminA.id, permissionId: p.id },
      });
    }

    // Create Teacher & Student Roles in Inst A (NO academic manage permissions)
    const roleTeacherA = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: `TEACHER_${testSuffix}`,
        name: 'Teacher',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleStudentA = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: `STUDENT_${testSuffix}`,
        name: 'Student',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Create Admin Role in Inst B
    const roleAdminB = await prisma.role.create({
      data: {
        institutionId: testInstBId,
        code: `INSTITUTION_ADMIN_B_${testSuffix}`,
        name: 'Institution Admin B',
        scope: RoleScope.INSTITUTION,
      },
    });

    for (const p of perms) {
      await prisma.rolePermission.create({
        data: { roleId: roleAdminB.id, permissionId: p.id },
      });
    }

    // Create users & memberships
    const passwordHash = await hashPassword('SecurePass#123');

    // Admin A
    const uAdminA = await prisma.user.create({
      data: {
        email: `admin.a.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Alice',
        lastName: 'Admin',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uAdminA.id);

    const memAdminA = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uAdminA.id,
        roleId: roleAdminA.id,
        memberNumber: `ADM-A-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });

    // Teacher A
    const uTeacherA = await prisma.user.create({
      data: {
        email: `teacher.a.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Tom',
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
        memberNumber: `TCH-A-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });

    // Student A
    const uStudentA = await prisma.user.create({
      data: {
        email: `student.a.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Sally',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA.id);

    const memStudentA = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA.id,
        roleId: roleStudentA.id,
        memberNumber: `STU-A-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });

    // Admin B
    const uAdminB = await prisma.user.create({
      data: {
        email: `admin.b.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Bob',
        lastName: 'Admin',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uAdminB.id);

    const memAdminB = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstBId,
        userId: uAdminB.id,
        roleId: roleAdminB.id,
        memberNumber: `ADM-B-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });

    // Super Admin
    const uSuperAdmin = await prisma.user.create({
      data: {
        email: `superadmin.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Super',
        lastName: 'Admin',
        isSuperAdmin: true,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uSuperAdmin.id);

    // Generate tokens
    tokenAdminA = signAccessToken({
      sub: uAdminA.id,
      email: uAdminA.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memAdminA.id,
      roleCode: roleAdminA.code,
      permissions: requiredPermCodes,
    });

    tokenTeacherA = signAccessToken({
      sub: uTeacherA.id,
      email: uTeacherA.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memTeacherA.id,
      roleCode: roleTeacherA.code,
      permissions: [],
    });

    tokenStudentA = signAccessToken({
      sub: uStudentA.id,
      email: uStudentA.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memStudentA.id,
      roleCode: roleStudentA.code,
      permissions: [],
    });

    tokenAdminB = signAccessToken({
      sub: uAdminB.id,
      email: uAdminB.email,
      isSuperAdmin: false,
      institutionId: testInstBId,
      membershipId: memAdminB.id,
      roleCode: roleAdminB.code,
      permissions: requiredPermCodes,
    });

    tokenSuperAdmin = signAccessToken({
      sub: uSuperAdmin.id,
      email: uSuperAdmin.email,
      isSuperAdmin: true,
    });

    console.log('✓ Test fixtures and JWT tokens initialized successfully.\n');

    // Helper request wrapper
    const request = async (
      method: string,
      path: string,
      opts: {
        token?: string;
        institutionId?: string;
        body?: any;
        query?: Record<string, string>;
      } = {}
    ) => {
      let url = `${baseUrl}${path}`;
      if (opts.query) {
        const params = new URLSearchParams(opts.query);
        url += `?${params.toString()}`;
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (opts.token) {
        headers['Authorization'] = `Bearer ${opts.token}`;
      }
      if (opts.institutionId) {
        headers['x-institution-id'] = opts.institutionId;
      }

      const res = await fetch(url, {
        method,
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });

      const data = await res.json().catch(() => null);
      return { status: res.status, data };
    };

    // Shared state across tests
    let deptCsId = '';
    let deptMathId = '';
    let progBTechId = '';
    let acadYear2026Id = '';
    let acadYear2027Id = '';
    let semester1Id = '';
    let sectionAId = '';
    let subjectAlgoId = '';
    let classroom101Id = '';

    // =========================================================================
    // SECTION 1: DEPARTMENT MANAGEMENT APIS (Tests 1 - 10)
    // =========================================================================
    console.log('--- SECTION 1: DEPARTMENT MANAGEMENT APIS ---');

    await runTest('Test 1: POST /api/v1/departments creates a valid department (201)', async () => {
      const res = await request('POST', '/api/v1/departments', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: 'Computer Science and Engineering',
          code: `CSE_${testSuffix.slice(-3)}`,
          description: 'Department of Computer Science',
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create department: ${JSON.stringify(res.data)}`);
      }
      deptCsId = res.data.data.id;
      if (res.data.data.institutionId !== testInstAId) {
        throw new Error('Department institutionId mismatch');
      }
    });

    await runTest('Test 2: POST /api/v1/departments rejects duplicate code in same institution (409)', async () => {
      const res = await request('POST', '/api/v1/departments', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: 'CSE Duplicate',
          code: `CSE_${testSuffix.slice(-3)}`,
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict for duplicate code, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 3: POST /api/v1/departments permits identical code in different institution (201)', async () => {
      const res = await request('POST', '/api/v1/departments', {
        token: tokenAdminB,
        institutionId: testInstBId,
        body: {
          name: 'CSE Inst B',
          code: `CSE_${testSuffix.slice(-3)}`,
        },
      });

      if (res.status !== 201 || !res.data.success) {
        throw new Error(`Expected 201 for identical code in another institution, received ${res.status}`);
      }
    });

    await runTest('Test 4: POST /api/v1/departments creates a second department for testing (201)', async () => {
      const res = await request('POST', '/api/v1/departments', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: 'Mathematics',
          code: `MATH_${testSuffix.slice(-3)}`,
        },
      });

      if (res.status !== 201) {
        throw new Error(`Failed to create Math department: ${JSON.stringify(res.data)}`);
      }
      deptMathId = res.data.data.id;
    });

    await runTest('Test 5: GET /api/v1/departments lists departments with pagination (200)', async () => {
      const res = await request('GET', '/api/v1/departments', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { page: '1', limit: '10' },
      });

      if (res.status !== 200 || !res.data.success || !Array.isArray(res.data.data)) {
        throw new Error(`Expected paginated list, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
      if (res.data.pagination.total < 2) {
        throw new Error(`Expected total >= 2 departments, got ${res.data.pagination.total}`);
      }
    });

    await runTest('Test 6: GET /api/v1/departments filters by search query (200)', async () => {
      const res = await request('GET', '/api/v1/departments', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { search: 'Computer' },
      });

      if (res.status !== 200 || res.data.data.length !== 1 || res.data.data[0].id !== deptCsId) {
        throw new Error(`Filter failed, expected 1 CSE department, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 7: GET /api/v1/departments/:id returns department by ID (200)', async () => {
      const res = await request('GET', `/api/v1/departments/${deptCsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== deptCsId) {
        throw new Error(`Failed to get department by ID: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 8: GET /api/v1/departments/:id returns 404 for unknown ID', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request('GET', `/api/v1/departments/${fakeId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404, received ${res.status}`);
      }
    });

    await runTest('Test 9: PATCH /api/v1/departments/:id updates department details (200)', async () => {
      const res = await request('PATCH', `/api/v1/departments/${deptCsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: { description: 'Updated Department Description' },
      });

      if (res.status !== 200 || res.data.data?.description !== 'Updated Department Description') {
        throw new Error(`Failed to update department: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 10: DELETE /api/v1/departments/:id succeeds when no dependents exist (200)', async () => {
      const res = await request('DELETE', `/api/v1/departments/${deptMathId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Failed to delete Math department: ${JSON.stringify(res.data)}`);
      }
    });

    // =========================================================================
    // SECTION 2: PROGRAM MANAGEMENT APIS (Tests 11 - 20)
    // =========================================================================
    console.log('\n--- SECTION 2: PROGRAM MANAGEMENT APIS ---');

    await runTest('Test 11: POST /api/v1/programs creates a program with valid department and degreeType (201)', async () => {
      const res = await request('POST', '/api/v1/programs', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          name: 'Bachelor of Technology in CSE',
          code: `BTECH_CSE_${testSuffix.slice(-3)}`,
          degreeType: DegreeType.UNDERGRADUATE,
          durationYears: 4,
          totalSemesters: 8,
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create program: ${JSON.stringify(res.data)}`);
      }
      progBTechId = res.data.data.id;
      if (res.data.data.departmentId !== deptCsId) {
        throw new Error('Program departmentId mismatch');
      }
    });

    await runTest('Test 12: POST /api/v1/programs rejects cross-tenant departmentId (400)', async () => {
      // Inst B trying to attach to Inst A's CSE department
      const res = await request('POST', '/api/v1/programs', {
        token: tokenAdminB,
        institutionId: testInstBId,
        body: {
          departmentId: deptCsId, // Belongs to Inst A!
          name: 'Cross Tenant Program',
          code: `X_PROG_${testSuffix.slice(-3)}`,
          degreeType: DegreeType.UNDERGRADUATE,
          durationYears: 4,
          totalSemesters: 8,
        },
      });

      if (res.status !== 400 || !res.data.message?.includes('does not exist in this institution')) {
        throw new Error(`Expected 400 rejection for cross-tenant department, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 13: POST /api/v1/programs rejects duplicate program code in same institution (409)', async () => {
      const res = await request('POST', '/api/v1/programs', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          name: 'Duplicate Program',
          code: `BTECH_CSE_${testSuffix.slice(-3)}`,
          degreeType: DegreeType.UNDERGRADUATE,
          durationYears: 4,
          totalSemesters: 8,
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 14: POST /api/v1/programs rejects invalid degreeType (400)', async () => {
      const res = await request('POST', '/api/v1/programs', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          name: 'Invalid Degree Program',
          code: `INV_PROG_${testSuffix.slice(-3)}`,
          degreeType: 'NON_EXISTENT_DEGREE',
          durationYears: 4,
          totalSemesters: 8,
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for invalid degreeType, received ${res.status}`);
      }
    });

    await runTest('Test 15: GET /api/v1/programs lists programs with department filter (200)', async () => {
      const res = await request('GET', '/api/v1/programs', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { departmentId: deptCsId },
      });

      if (res.status !== 200 || !Array.isArray(res.data.data) || res.data.data.length < 1) {
        throw new Error(`Expected programs list with department filter, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 16: GET /api/v1/programs/:id returns program with department relation (200)', async () => {
      const res = await request('GET', `/api/v1/programs/${progBTechId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== progBTechId || !res.data.data?.department?.name) {
        throw new Error(`Expected program with populated department relation, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 17: PATCH /api/v1/programs/:id updates program details (200)', async () => {
      const res = await request('PATCH', `/api/v1/programs/${progBTechId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: { durationYears: 4, totalSemesters: 8 },
      });

      if (res.status !== 200 || res.data.data?.durationYears !== 4) {
        throw new Error(`Failed to update program: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 18: DELETE /api/v1/departments/:id blocks deletion when dependent program exists (409)', async () => {
      const res = await request('DELETE', `/api/v1/departments/${deptCsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 409 || !res.data.message?.includes('program(s)')) {
        throw new Error(`Expected 409 conflict blocking department deletion, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 19: Create and delete a standalone program with no dependents (200)', async () => {
      const createRes = await request('POST', '/api/v1/programs', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          name: 'Diploma in CS',
          code: `DIP_CS_${testSuffix.slice(-3)}`,
          degreeType: DegreeType.DIPLOMA,
          durationYears: 3,
          totalSemesters: 6,
        },
      });

      const progId = createRes.data.data.id;
      const delRes = await request('DELETE', `/api/v1/programs/${progId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (delRes.status !== 200) {
        throw new Error(`Expected 200 deleting standalone program, received ${delRes.status}`);
      }
    });

    // =========================================================================
    // SECTION 3: ACADEMIC YEAR MANAGEMENT APIS (Tests 20 - 28)
    // =========================================================================
    console.log('\n--- SECTION 3: ACADEMIC YEAR MANAGEMENT APIS ---');

    await runTest('Test 20: POST /api/v1/academic-years creates academic year with valid dates (201)', async () => {
      const res = await request('POST', '/api/v1/academic-years', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: `2026-2027 ${testSuffix.slice(-3)}`,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2027-05-31T23:59:59.000Z',
          isCurrent: true,
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create academic year: ${JSON.stringify(res.data)}`);
      }
      acadYear2026Id = res.data.data.id;
      if (res.data.data.isCurrent !== true) {
        throw new Error('Expected isCurrent to be true');
      }
    });

    await runTest('Test 21: POST /api/v1/academic-years rejects startDate >= endDate (400)', async () => {
      const res = await request('POST', '/api/v1/academic-years', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: `Invalid Year ${testSuffix.slice(-3)}`,
          startDate: '2027-08-01T00:00:00.000Z',
          endDate: '2026-05-31T23:59:59.000Z', // End is BEFORE start!
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for reversed dates, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 22: POST /api/v1/academic-years rejects duplicate year name in same institution (409)', async () => {
      const res = await request('POST', '/api/v1/academic-years', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: `2026-2027 ${testSuffix.slice(-3)}`,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2027-05-31T23:59:59.000Z',
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict for duplicate academic year name, received ${res.status}`);
      }
    });

    await runTest('Test 23: POST /api/v1/academic-years with isCurrent: true atomically resets previous current year', async () => {
      const res = await request('POST', '/api/v1/academic-years', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: `2027-2028 ${testSuffix.slice(-3)}`,
          startDate: '2027-08-01T00:00:00.000Z',
          endDate: '2028-05-31T23:59:59.000Z',
          isCurrent: true,
        },
      });

      if (res.status !== 201) {
        throw new Error(`Failed to create 2027-2028: ${JSON.stringify(res.data)}`);
      }
      acadYear2027Id = res.data.data.id;

      // Verify that acadYear2026 is no longer current
      const check2026 = await request('GET', `/api/v1/academic-years/${acadYear2026Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (check2026.data.data.isCurrent !== false) {
        throw new Error('Previous academic year was not atomically reset to isCurrent=false');
      }
    });

    await runTest('Test 24: PATCH /api/v1/academic-years/:id/set-current sets current year and resets others (200)', async () => {
      const res = await request('PATCH', `/api/v1/academic-years/${acadYear2026Id}/set-current`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data.isCurrent !== true) {
        throw new Error(`Failed to set-current: ${JSON.stringify(res.data)}`);
      }

      // Verify 2027 is now reset to false
      const check2027 = await request('GET', `/api/v1/academic-years/${acadYear2027Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (check2027.data.data.isCurrent !== false) {
        throw new Error('2027 academic year was not reset to false');
      }
    });

    await runTest('Test 25: GET /api/v1/academic-years lists academic years with isCurrent filter (200)', async () => {
      const res = await request('GET', '/api/v1/academic-years', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { isCurrent: 'true' },
      });

      if (res.status !== 200 || res.data.data.length !== 1 || res.data.data[0].id !== acadYear2026Id) {
        throw new Error(`Expected exactly 1 current academic year (2026), received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 26: PATCH /api/v1/academic-years/:id updates dates and name (200)', async () => {
      const res = await request('PATCH', `/api/v1/academic-years/${acadYear2027Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          name: `2027-2028 Updated ${testSuffix.slice(-3)}`,
        },
      });

      if (res.status !== 200 || !res.data.data.name.includes('Updated')) {
        throw new Error(`Failed to update academic year: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 27: DELETE /api/v1/academic-years/:id succeeds when no dependents exist (200)', async () => {
      const res = await request('DELETE', `/api/v1/academic-years/${acadYear2027Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Failed to delete 2027 academic year: ${JSON.stringify(res.data)}`);
      }
    });

    // =========================================================================
    // SECTION 4: SEMESTER MANAGEMENT APIS (Tests 28 - 37)
    // =========================================================================
    console.log('\n--- SECTION 4: SEMESTER MANAGEMENT APIS ---');

    await runTest('Test 28: POST /api/v1/semesters creates semester bound to program and academic year (201)', async () => {
      const res = await request('POST', '/api/v1/semesters', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          programId: progBTechId,
          academicYearId: acadYear2026Id,
          name: 'Semester 1 - Fall 2026',
          semesterNumber: 1,
          term: TermType.ODD,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2026-12-20T23:59:59.000Z',
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create semester: ${JSON.stringify(res.data)}`);
      }
      semester1Id = res.data.data.id;
      if (res.data.data.semesterNumber !== 1 || res.data.data.term !== TermType.ODD) {
        throw new Error('Semester properties mismatch');
      }
    });

    await runTest('Test 29: POST /api/v1/semesters rejects cross-tenant program or academic year (400)', async () => {
      // Inst B trying to create semester with Inst A's program
      const res = await request('POST', '/api/v1/semesters', {
        token: tokenAdminB,
        institutionId: testInstBId,
        body: {
          programId: progBTechId, // Belongs to Inst A!
          academicYearId: acadYear2026Id, // Belongs to Inst A!
          name: 'Cross Tenant Semester',
          semesterNumber: 1,
          term: TermType.ODD,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2026-12-20T23:59:59.000Z',
        },
      });

      if (res.status !== 400 || !res.data.message?.includes('does not exist in this institution')) {
        throw new Error(`Expected 400 rejection for cross-tenant foreign key, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 30: POST /api/v1/semesters rejects semesterNumber < 1 or > 20 (400)', async () => {
      const res = await request('POST', '/api/v1/semesters', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          programId: progBTechId,
          academicYearId: acadYear2026Id,
          name: 'Invalid Semester Number',
          semesterNumber: 25, // Max allowed is 20
          term: TermType.ODD,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2026-12-20T23:59:59.000Z',
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for semesterNumber > 20, received ${res.status}`);
      }
    });

    await runTest('Test 31: POST /api/v1/semesters rejects duplicate semester in same program & year (409)', async () => {
      const res = await request('POST', '/api/v1/semesters', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          programId: progBTechId,
          academicYearId: acadYear2026Id,
          name: 'Duplicate Semester 1',
          semesterNumber: 1, // Same as existing!
          term: TermType.ODD,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2026-12-20T23:59:59.000Z',
        },
      });

      if (res.status !== 409 || !res.data.message?.includes('already exists')) {
        throw new Error(`Expected 409 Conflict for duplicate semesterNumber, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 32: GET /api/v1/semesters lists semesters with filters (200)', async () => {
      const res = await request('GET', '/api/v1/semesters', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { programId: progBTechId, academicYearId: acadYear2026Id },
      });

      if (res.status !== 200 || !Array.isArray(res.data.data) || res.data.data.length !== 1) {
        throw new Error(`Expected 1 semester matching filters, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 33: GET /api/v1/semesters/:id returns semester with program and year details (200)', async () => {
      const res = await request('GET', `/api/v1/semesters/${semester1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== semester1Id || !res.data.data?.program || !res.data.data?.academicYear) {
        throw new Error(`Expected populated semester details, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 34: PATCH /api/v1/semesters/:id updates semester name (200)', async () => {
      const res = await request('PATCH', `/api/v1/semesters/${semester1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: { name: 'Semester 1 - Fall 2026 Revised' },
      });

      if (res.status !== 200 || !res.data.data.name.includes('Revised')) {
        throw new Error(`Failed to update semester: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 35: DELETE /api/v1/programs/:id blocks deletion when dependent semester exists (409)', async () => {
      const res = await request('DELETE', `/api/v1/programs/${progBTechId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 409 || !res.data.message?.includes('semester(s)')) {
        throw new Error(`Expected 409 blocking program deletion, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 36: DELETE /api/v1/academic-years/:id blocks deletion when dependent semester exists (409)', async () => {
      const res = await request('DELETE', `/api/v1/academic-years/${acadYear2026Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 409 || !res.data.message?.includes('semester(s)')) {
        throw new Error(`Expected 409 blocking academic year deletion, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    // =========================================================================
    // SECTION 5: CLASS SECTION MANAGEMENT APIS (Tests 37 - 46)
    // =========================================================================
    console.log('\n--- SECTION 5: CLASS SECTION MANAGEMENT APIS ---');

    await runTest('Test 37: POST /api/v1/class-sections creates class section and auto-links program & year (201)', async () => {
      const res = await request('POST', '/api/v1/class-sections', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          semesterId: semester1Id,
          name: 'Section A',
          capacity: 60,
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create class section: ${JSON.stringify(res.data)}`);
      }
      sectionAId = res.data.data.id;
      if (res.data.data.programId !== progBTechId || res.data.data.academicYearId !== acadYear2026Id) {
        throw new Error('Class section did not automatically link programId and academicYearId from parent semester');
      }
    });

    await runTest('Test 38: POST /api/v1/class-sections rejects cross-tenant semesterId (400)', async () => {
      const res = await request('POST', '/api/v1/class-sections', {
        token: tokenAdminB,
        institutionId: testInstBId,
        body: {
          semesterId: semester1Id, // Belongs to Inst A!
          name: 'Section Cross Tenant',
          capacity: 50,
        },
      });

      if (res.status !== 400 || !res.data.message?.includes('does not exist in this institution')) {
        throw new Error(`Expected 400 rejection for cross-tenant semester, received ${res.status}`);
      }
    });

    await runTest('Test 39: POST /api/v1/class-sections rejects duplicate section name in same semester (409)', async () => {
      const res = await request('POST', '/api/v1/class-sections', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          semesterId: semester1Id,
          name: 'Section A', // Duplicate name in semester1!
          capacity: 60,
        },
      });

      if (res.status !== 409 || !res.data.message?.includes('already exists')) {
        throw new Error(`Expected 409 Conflict for duplicate section name, received ${res.status}`);
      }
    });

    await runTest('Test 40: POST /api/v1/class-sections rejects capacity <= 0 or > 1000 (400)', async () => {
      const res = await request('POST', '/api/v1/class-sections', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          semesterId: semester1Id,
          name: 'Section Invalid Capacity',
          capacity: 0,
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for capacity 0, received ${res.status}`);
      }
    });

    await runTest('Test 41: GET /api/v1/class-sections lists sections with semesterId filter (200)', async () => {
      const res = await request('GET', '/api/v1/class-sections', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { semesterId: semester1Id },
      });

      if (res.status !== 200 || !Array.isArray(res.data.data) || res.data.data.length !== 1) {
        throw new Error(`Expected 1 class section, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 42: GET /api/v1/class-sections/:id returns section with semester, program, year (200)', async () => {
      const res = await request('GET', `/api/v1/class-sections/${sectionAId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== sectionAId || !res.data.data?.semester || !res.data.data?.program) {
        throw new Error(`Expected populated section details, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 43: PATCH /api/v1/class-sections/:id updates section capacity and name (200)', async () => {
      const res = await request('PATCH', `/api/v1/class-sections/${sectionAId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: { capacity: 65, name: 'Section A1' },
      });

      if (res.status !== 200 || res.data.data.capacity !== 65 || res.data.data.name !== 'Section A1') {
        throw new Error(`Failed to update section: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 44: DELETE /api/v1/semesters/:id blocks deletion when dependent section exists (409)', async () => {
      const res = await request('DELETE', `/api/v1/semesters/${semester1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 409 || !res.data.message?.includes('section(s)')) {
        throw new Error(`Expected 409 blocking semester deletion, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 45: DELETE /api/v1/class-sections/:id succeeds when no dependents exist (200)', async () => {
      const res = await request('DELETE', `/api/v1/class-sections/${sectionAId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Failed to delete section: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 46: DELETE /api/v1/semesters/:id now succeeds after dependent section is deleted (200)', async () => {
      const res = await request('DELETE', `/api/v1/semesters/${semester1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Failed to delete semester: ${JSON.stringify(res.data)}`);
      }
    });

    // =========================================================================
    // SECTION 6: SUBJECT MANAGEMENT APIS (Tests 47 - 56)
    // =========================================================================
    console.log('\n--- SECTION 6: SUBJECT MANAGEMENT APIS ---');

    await runTest('Test 47: POST /api/v1/subjects creates subject with valid credits and type (201)', async () => {
      const res = await request('POST', '/api/v1/subjects', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          code: `CS101_${testSuffix.slice(-3)}`,
          name: 'Data Structures and Algorithms',
          type: SubjectType.THEORY,
          credits: 4,
          description: 'Fundamental CS algorithms and data structures',
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create subject: ${JSON.stringify(res.data)}`);
      }
      subjectAlgoId = res.data.data.id;
      if (res.data.data.credits !== 4 || res.data.data.type !== SubjectType.THEORY) {
        throw new Error('Subject properties mismatch');
      }
    });

    await runTest('Test 48: POST /api/v1/subjects rejects cross-tenant departmentId (400)', async () => {
      const res = await request('POST', '/api/v1/subjects', {
        token: tokenAdminB,
        institutionId: testInstBId,
        body: {
          departmentId: deptCsId, // Belongs to Inst A!
          code: `CS_B_${testSuffix.slice(-3)}`,
          name: 'Algorithms Inst B',
          type: SubjectType.THEORY,
          credits: 4,
        },
      });

      if (res.status !== 400 || !res.data.message?.includes('does not exist in this institution')) {
        throw new Error(`Expected 400 rejection for cross-tenant department, received ${res.status}`);
      }
    });

    await runTest('Test 49: POST /api/v1/subjects rejects duplicate subject code in same institution (409)', async () => {
      const res = await request('POST', '/api/v1/subjects', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          code: `CS101_${testSuffix.slice(-3)}`, // Duplicate!
          name: 'Duplicate Algorithms',
          type: SubjectType.THEORY,
          credits: 4,
        },
      });

      if (res.status !== 409 || !res.data.message?.includes('already exists')) {
        throw new Error(`Expected 409 Conflict for duplicate subject code, received ${res.status}`);
      }
    });

    await runTest('Test 50: POST /api/v1/subjects rejects credits < 1 or > 10 (400)', async () => {
      const res = await request('POST', '/api/v1/subjects', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          code: `CS_INV_${testSuffix.slice(-3)}`,
          name: 'Invalid Credits Subject',
          type: SubjectType.THEORY,
          credits: 15, // Max is 10
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for credits > 10, received ${res.status}`);
      }
    });

    await runTest('Test 51: GET /api/v1/subjects lists subjects with departmentId and type filters (200)', async () => {
      const res = await request('GET', '/api/v1/subjects', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { departmentId: deptCsId, type: SubjectType.THEORY },
      });

      if (res.status !== 200 || !Array.isArray(res.data.data) || res.data.data.length < 1) {
        throw new Error(`Expected subjects list, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 52: GET /api/v1/subjects/:id returns subject details with department (200)', async () => {
      const res = await request('GET', `/api/v1/subjects/${subjectAlgoId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== subjectAlgoId || !res.data.data?.department?.name) {
        throw new Error(`Expected populated subject details, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 53: PATCH /api/v1/subjects/:id updates credits and name (200)', async () => {
      const res = await request('PATCH', `/api/v1/subjects/${subjectAlgoId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: { credits: 5, name: 'Advanced Data Structures and Algorithms' },
      });

      if (res.status !== 200 || res.data.data.credits !== 5 || !res.data.data.name.startsWith('Advanced')) {
        throw new Error(`Failed to update subject: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 54: DELETE /api/v1/departments/:id blocks deletion when dependent subject exists (409)', async () => {
      const res = await request('DELETE', `/api/v1/departments/${deptCsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict blocking department deletion with subjects, received ${res.status}`);
      }
    });

    await runTest('Test 55: DELETE /api/v1/subjects/:id succeeds when no offerings exist (200)', async () => {
      const res = await request('DELETE', `/api/v1/subjects/${subjectAlgoId}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Failed to delete subject: ${JSON.stringify(res.data)}`);
      }
    });

    // =========================================================================
    // SECTION 7: CLASSROOM MANAGEMENT APIS (Tests 56 - 65)
    // =========================================================================
    console.log('\n--- SECTION 7: CLASSROOM MANAGEMENT APIS ---');

    await runTest('Test 56: POST /api/v1/classrooms creates classroom with capacity, GPS, and geofence (201)', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          code: `ROOM_101_${testSuffix.slice(-3)}`,
          name: 'Lecture Hall 101',
          building: 'Science Block',
          floor: 1,
          capacity: 80,
          type: ClassroomType.LECTURE_HALL,
          latitude: 12.971598,
          longitude: 77.594566,
          geofenceRadius: 25.5,
        },
      });

      if (res.status !== 201 || !res.data.success || !res.data.data?.id) {
        throw new Error(`Failed to create classroom: ${JSON.stringify(res.data)}`);
      }
      classroom101Id = res.data.data.id;
      if (res.data.data.capacity !== 80 || res.data.data.geofenceRadius !== 25.5) {
        throw new Error('Classroom properties mismatch');
      }
    });

    await runTest('Test 57: POST /api/v1/classrooms rejects invalid latitude (< -90 or > 90) (400)', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          code: `ROOM_INV_LAT_${testSuffix.slice(-3)}`,
          name: 'Invalid Latitude Room',
          capacity: 50,
          latitude: 95.5, // > 90
          longitude: 77.5,
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for latitude > 90, received ${res.status}`);
      }
    });

    await runTest('Test 58: POST /api/v1/classrooms rejects invalid longitude (< -180 or > 180) (400)', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          code: `ROOM_INV_LNG_${testSuffix.slice(-3)}`,
          name: 'Invalid Longitude Room',
          capacity: 50,
          latitude: 12.5,
          longitude: 195.0, // > 180
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for longitude > 180, received ${res.status}`);
      }
    });

    await runTest('Test 59: POST /api/v1/classrooms rejects geofenceRadius < 5 or > 500 (400)', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          code: `ROOM_INV_GEOFENCE_${testSuffix.slice(-3)}`,
          name: 'Invalid Geofence Room',
          capacity: 50,
          latitude: 12.971598,
          longitude: 77.594566,
          geofenceRadius: 2.0, // < 5m
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 validation error for geofenceRadius < 5, received ${res.status}`);
      }
    });

    await runTest('Test 60: POST /api/v1/classrooms rejects duplicate classroom code in same institution (409)', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: {
          code: `ROOM_101_${testSuffix.slice(-3)}`, // Duplicate!
          name: 'Duplicate Room',
          capacity: 50,
          latitude: 12.971598,
          longitude: 77.594566,
        },
      });

      if (res.status !== 409 || !res.data.message?.includes('already exists')) {
        throw new Error(`Expected 409 Conflict for duplicate classroom code, received ${res.status}`);
      }
    });

    await runTest('Test 61: GET /api/v1/classrooms lists classrooms with building and type filter (200)', async () => {
      const res = await request('GET', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId,
        query: { building: 'Science Block', type: ClassroomType.LECTURE_HALL },
      });

      if (res.status !== 200 || !Array.isArray(res.data.data) || res.data.data.length < 1) {
        throw new Error(`Expected classrooms matching filter, received: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 62: GET /api/v1/classrooms/:id returns classroom details (200)', async () => {
      const res = await request('GET', `/api/v1/classrooms/${classroom101Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== classroom101Id) {
        throw new Error(`Failed to get classroom by ID: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 63: PATCH /api/v1/classrooms/:id updates classroom details (200)', async () => {
      const res = await request('PATCH', `/api/v1/classrooms/${classroom101Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
        body: { capacity: 90, geofenceRadius: 30.0 },
      });

      if (res.status !== 200 || res.data.data.capacity !== 90 || res.data.data.geofenceRadius !== 30.0) {
        throw new Error(`Failed to update classroom: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 64: DELETE /api/v1/classrooms/:id succeeds when no attendance sessions exist (200)', async () => {
      const res = await request('DELETE', `/api/v1/classrooms/${classroom101Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Failed to delete classroom: ${JSON.stringify(res.data)}`);
      }
    });

    // =========================================================================
    // SECTION 8: RBAC & MULTI-TENANT ISOLATION SECURITY (Tests 65 - 75)
    // =========================================================================
    console.log('\n--- SECTION 8: RBAC & MULTI-TENANT ISOLATION SECURITY ---');

    await runTest('Test 65: Unauthenticated request to /api/v1/departments returns 401 Unauthorized', async () => {
      const res = await request('GET', '/api/v1/departments', {
        institutionId: testInstAId,
      });

      if (res.status !== 401) {
        throw new Error(`Expected 401 Unauthorized, received ${res.status}`);
      }
    });

    await runTest('Test 66: User without DEPARTMENT_MANAGE (Teacher) receives 403 Forbidden', async () => {
      const res = await request('POST', '/api/v1/departments', {
        token: tokenTeacherA,
        institutionId: testInstAId,
        body: { name: 'Unauthorized Dept', code: 'UNAUTH_D' },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Teacher on department create, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('Test 67: User without PROGRAM_MANAGE (Student) receives 403 Forbidden', async () => {
      const res = await request('POST', '/api/v1/programs', {
        token: tokenStudentA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          name: 'Unauthorized Prog',
          code: 'UNAUTH_P',
          degreeType: DegreeType.UNDERGRADUATE,
          durationYears: 4,
          totalSemesters: 8,
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Student on program create, received ${res.status}`);
      }
    });

    await runTest('Test 68: User without SEMESTER_MANAGE receives 403 Forbidden on academic-years', async () => {
      const res = await request('POST', '/api/v1/academic-years', {
        token: tokenTeacherA,
        institutionId: testInstAId,
        body: {
          name: 'Unauthorized Year',
          startDate: '2028-08-01T00:00:00.000Z',
          endDate: '2029-05-31T23:59:59.000Z',
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Teacher on academic year create, received ${res.status}`);
      }
    });

    await runTest('Test 69: User without SEMESTER_MANAGE receives 403 Forbidden on semesters', async () => {
      const res = await request('POST', '/api/v1/semesters', {
        token: tokenTeacherA,
        institutionId: testInstAId,
        body: {
          programId: progBTechId,
          academicYearId: acadYear2026Id,
          name: 'Unauthorized Sem',
          semesterNumber: 2,
          term: TermType.EVEN,
          startDate: '2027-01-01T00:00:00.000Z',
          endDate: '2027-05-31T23:59:59.000Z',
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Teacher on semester create, received ${res.status}`);
      }
    });

    await runTest('Test 70: User without SEMESTER_MANAGE receives 403 Forbidden on class-sections', async () => {
      const res = await request('POST', '/api/v1/class-sections', {
        token: tokenStudentA,
        institutionId: testInstAId,
        body: {
          semesterId: semester1Id,
          name: 'Unauthorized Section',
          capacity: 40,
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Student on class section create, received ${res.status}`);
      }
    });

    await runTest('Test 71: User without SUBJECT_MANAGE receives 403 Forbidden', async () => {
      const res = await request('POST', '/api/v1/subjects', {
        token: tokenTeacherA,
        institutionId: testInstAId,
        body: {
          departmentId: deptCsId,
          code: 'UNAUTH_SUB',
          name: 'Unauthorized Subject',
          type: SubjectType.THEORY,
          credits: 3,
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Teacher on subject create, received ${res.status}`);
      }
    });

    await runTest('Test 72: User without CLASSROOM_MANAGE receives 403 Forbidden', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenStudentA,
        institutionId: testInstAId,
        body: {
          code: 'UNAUTH_ROOM',
          name: 'Unauthorized Room',
          capacity: 30,
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for Student on classroom create, received ${res.status}`);
      }
    });

    await runTest('Test 73: Strict Tenant Isolation: Inst B Admin cannot access Inst A department (404)', async () => {
      const res = await request('GET', `/api/v1/departments/${deptCsId}`, {
        token: tokenAdminB,
        institutionId: testInstBId,
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for cross-tenant department access, received ${res.status}`);
      }
    });

    await runTest('Test 74: Strict Tenant Isolation: Inst B Admin cannot update Inst A program (404)', async () => {
      const res = await request('PATCH', `/api/v1/programs/${progBTechId}`, {
        token: tokenAdminB,
        institutionId: testInstBId,
        body: { name: 'Malicious Overwrite' },
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for cross-tenant program update, received ${res.status}`);
      }
    });

    await runTest('Test 75: Strict Tenant Isolation: Inst B list departments returns only Inst B departments', async () => {
      const res = await request('GET', '/api/v1/departments', {
        token: tokenAdminB,
        institutionId: testInstBId,
      });

      if (res.status !== 200 || !Array.isArray(res.data.data)) {
        throw new Error(`Expected list for Inst B, received ${res.status}`);
      }
      for (const d of res.data.data) {
        if (d.institutionId !== testInstBId) {
          throw new Error(`Tenant leak! Found department ${d.id} belonging to institution ${d.institutionId}`);
        }
      }
    });

    await runTest('Test 76: Global Super Admin can query academic entities when providing x-institution-id', async () => {
      const res = await request('GET', `/api/v1/departments/${deptCsId}`, {
        token: tokenSuperAdmin,
        institutionId: testInstAId,
      });

      if (res.status !== 200 || res.data.data?.id !== deptCsId) {
        throw new Error(`Expected Super Admin to access Inst A department, received ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

  } finally {
    // -------------------------------------------------------------
    // TEARDOWN & CLEANUP
    // -------------------------------------------------------------
    console.log('\n--- CLEANUP FIXTURES ---');
    if (server) {
      await new Promise<void>((resolve) => (server as http.Server).close(() => resolve()));
      console.log('✓ Test HTTP server closed.');
    }

    try {
      // Deprovision institutions if created
      if (testInstAId) {
        await prisma.classSection.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.semester.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.subject.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.classroom.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.program.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.department.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.academicYear.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.institutionMembership.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.rolePermission.deleteMany({ where: { role: { institutionId: testInstAId } } });
        await prisma.role.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.institution.delete({ where: { id: testInstAId } });
        console.log(`✓ Inst A ${testInstAId} cleaned up.`);
      }

      if (testInstBId) {
        await prisma.department.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.institutionMembership.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.rolePermission.deleteMany({ where: { role: { institutionId: testInstBId } } });
        await prisma.role.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.institution.delete({ where: { id: testInstBId } });
        console.log(`✓ Inst B ${testInstBId} cleaned up.`);
      }

      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
        console.log(`✓ ${createdUserIds.length} test users cleaned up.`);
      }
    } catch (cleanupErr) {
      console.error('Teardown warning:', cleanupErr);
    }

    await prisma.$disconnect();
  }

  // -------------------------------------------------------------
  // TEST SUMMARY REPORT
  // -------------------------------------------------------------
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log('\n================================================================');
  console.log(`📊 TEST SUMMARY: ${passed}/${total} PASSED (${failed} failed)`);
  console.log('================================================================\n');

  if (failed > 0) {
    console.error('Failed tests:');
    for (const r of results.filter((r) => !r.passed)) {
      console.error(` - ❌ ${r.name}: ${r.error}`);
    }
    process.exit(1);
  } else {
    console.log('🎉 ALL PHASE 3 SLICE 2 ACADEMIC MANAGEMENT API TESTS PASSED!\n');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
