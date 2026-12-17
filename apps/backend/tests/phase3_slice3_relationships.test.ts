import {
  PrismaClient,
  UserStatus,
  MembershipStatus,
  RoleScope,
  EnrollmentStatus,
  OfferingStatus,
  AssignmentStatus,
  DegreeType,
  TermType,
  SubjectType,
} from '@prisma/client';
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
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 3: ACADEMIC RELATIONSHIPS APIS');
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

  // Seeded IDs
  let studentA1MemId = '';
  let studentA2MemId = '';
  let studentA3MemId = '';
  let studentSuspendedMemId = '';
  let teacherA1MemId = '';
  let teacherA2MemId = '';
  let teacherA3MemId = '';
  let nonTeachingStaffMemId = '';

  let studentBMemId = '';
  let teacherBMemId = '';

  let progIdA = '';
  let ayIdA = '';
  let semIdA = '';
  let sectionAId = '';
  let sectionBId = '';
  let subjectDsId = '';
  let subjectAlgoId = '';

  let progIdB = '';
  let ayIdB = '';
  let semIdB = '';
  let sectionBInstId = '';
  let subjectBInstId = '';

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

    // Create test institutions
    const instA = await prisma.institution.create({
      data: {
        name: `P3 Rel Inst A ${testSuffix}`,
        slug: `p3-rel-a-${testSuffix}`,
        code: `RELA_${testSuffix.slice(-3)}`,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `P3 Rel Inst B ${testSuffix}`,
        slug: `p3-rel-b-${testSuffix}`,
        code: `RELB_${testSuffix.slice(-3)}`,
      },
    });
    testInstBId = instB.id;

    // Required permissions
    const requiredPermCodes = ['ENROLLMENT_MANAGE', 'SUBJECT_MANAGE'];
    const perms = await prisma.permission.findMany({
      where: { code: { in: requiredPermCodes } },
    });

    // Roles in Inst A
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

    const roleTeacher = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: 'TEACHER',
        name: 'Teacher',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleProfessor = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: 'PROFESSOR',
        name: 'Professor',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleAssistantProf = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: 'ASSISTANT_PROFESSOR',
        name: 'Assistant Professor',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleStudent = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: 'STUDENT',
        name: 'Student',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleAccountant = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: `ACCOUNTANT_${testSuffix}`,
        name: 'Accountant',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Roles in Inst B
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

    const roleTeacherB = await prisma.role.create({
      data: {
        institutionId: testInstBId,
        code: 'TEACHER',
        name: 'Teacher B',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleStudentB = await prisma.role.create({
      data: {
        institutionId: testInstBId,
        code: 'STUDENT',
        name: 'Student B',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Common password
    const passwordHash = await hashPassword('SecurePass#123');

    // Create Users & Memberships for Inst A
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

    const uTeacherA1 = await prisma.user.create({
      data: {
        email: `teacher.a1.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Thomas',
        lastName: 'Teacher',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherA1.id);

    const memTeacherA1 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uTeacherA1.id,
        roleId: roleTeacher.id,
        memberNumber: `TCH-A1-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherA1MemId = memTeacherA1.id;

    const uTeacherA2 = await prisma.user.create({
      data: {
        email: `prof.a2.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Paul',
        lastName: 'Professor',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherA2.id);

    const memTeacherA2 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uTeacherA2.id,
        roleId: roleProfessor.id,
        memberNumber: `PRF-A2-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherA2MemId = memTeacherA2.id;

    const uTeacherA3 = await prisma.user.create({
      data: {
        email: `asstprof.a3.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Amy',
        lastName: 'AssistantProf',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherA3.id);

    const memTeacherA3 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uTeacherA3.id,
        roleId: roleAssistantProf.id,
        memberNumber: `APF-A3-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherA3MemId = memTeacherA3.id;

    const uStudentA1 = await prisma.user.create({
      data: {
        email: `student.a1.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Sam',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA1.id);

    const memStudentA1 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA1.id,
        roleId: roleStudent.id,
        memberNumber: `STU-A1-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA1MemId = memStudentA1.id;

    const uStudentA2 = await prisma.user.create({
      data: {
        email: `student.a2.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Sara',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA2.id);

    const memStudentA2 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA2.id,
        roleId: roleStudent.id,
        memberNumber: `STU-A2-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA2MemId = memStudentA2.id;

    const uStudentA3 = await prisma.user.create({
      data: {
        email: `student.a3.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Steve',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA3.id);

    const memStudentA3 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA3.id,
        roleId: roleStudent.id,
        memberNumber: `STU-A3-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA3MemId = memStudentA3.id;

    // Suspended student
    const uStudentSuspended = await prisma.user.create({
      data: {
        email: `student.susp.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Susie',
        lastName: 'Suspended',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentSuspended.id);

    const memStudentSuspended = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentSuspended.id,
        roleId: roleStudent.id,
        memberNumber: `STU-SUSP-${testSuffix}`,
        status: MembershipStatus.SUSPENDED,
      },
    });
    studentSuspendedMemId = memStudentSuspended.id;

    // Non-teaching staff
    const uAccountant = await prisma.user.create({
      data: {
        email: `acct.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Art',
        lastName: 'Accountant',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uAccountant.id);

    const memAccountant = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uAccountant.id,
        roleId: roleAccountant.id,
        memberNumber: `ACC-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    nonTeachingStaffMemId = memAccountant.id;

    // Create Users & Memberships for Inst B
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

    const uStudentB = await prisma.user.create({
      data: {
        email: `student.b.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Ben',
        lastName: 'StudentB',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentB.id);

    const memStudentB = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstBId,
        userId: uStudentB.id,
        roleId: roleStudentB.id,
        memberNumber: `STU-B-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentBMemId = memStudentB.id;

    const uTeacherB = await prisma.user.create({
      data: {
        email: `teacher.b.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Beth',
        lastName: 'TeacherB',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherB.id);

    const memTeacherB = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstBId,
        userId: uTeacherB.id,
        roleId: roleTeacherB.id,
        memberNumber: `TCH-B-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherBMemId = memTeacherB.id;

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

    // Tokens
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
      sub: uTeacherA1.id,
      email: uTeacherA1.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memTeacherA1.id,
      roleCode: roleTeacher.code,
      permissions: [],
    });

    tokenStudentA = signAccessToken({
      sub: uStudentA1.id,
      email: uStudentA1.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memStudentA1.id,
      roleCode: roleStudent.code,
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

    const tokenWithoutInst = signAccessToken({
      sub: uAdminA.id,
      email: uAdminA.email,
      isSuperAdmin: false,
    });

    // Seed Academic Hierarchy for Inst A
    const deptA = await prisma.department.create({
      data: {
        institutionId: testInstAId,
        name: `Computer Science A ${testSuffix}`,
        code: `CSA_${testSuffix.slice(-3)}`,
      },
    });

    const progA = await prisma.program.create({
      data: {
        institutionId: testInstAId,
        departmentId: deptA.id,
        name: `B.Tech CS A ${testSuffix}`,
        code: `BTCSA_${testSuffix.slice(-3)}`,
        degreeType: DegreeType.BACHELORS,
        durationYears: 4,
        totalSemesters: 8,
      },
    });
    progIdA = progA.id;

    const ayA = await prisma.academicYear.create({
      data: {
        institutionId: testInstAId,
        name: `2026-2027 A ${testSuffix}`,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });
    ayIdA = ayA.id;

    const semA = await prisma.semester.create({
      data: {
        institutionId: testInstAId,
        programId: progA.id,
        academicYearId: ayA.id,
        name: `Semester 1 A ${testSuffix}`,
        semesterNumber: 1,
        term: TermType.ODD,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2026-12-31'),
      },
    });
    semIdA = semA.id;

    const secA = await prisma.classSection.create({
      data: {
        institutionId: testInstAId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        name: 'Section A',
        capacity: 60,
      },
    });
    sectionAId = secA.id;

    const secB = await prisma.classSection.create({
      data: {
        institutionId: testInstAId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        name: 'Section B',
        capacity: 60,
      },
    });
    sectionBId = secB.id;

    const subDs = await prisma.subject.create({
      data: {
        institutionId: testInstAId,
        departmentId: deptA.id,
        name: 'Data Structures',
        code: `CS201_${testSuffix.slice(-3)}`,
        credits: 4,
        type: SubjectType.THEORY,
      },
    });
    subjectDsId = subDs.id;

    const subAlgo = await prisma.subject.create({
      data: {
        institutionId: testInstAId,
        departmentId: deptA.id,
        name: 'Design and Analysis of Algorithms',
        code: `CS202_${testSuffix.slice(-3)}`,
        credits: 4,
        type: SubjectType.THEORY,
      },
    });
    subjectAlgoId = subAlgo.id;

    // Seed Academic Hierarchy for Inst B
    const deptB = await prisma.department.create({
      data: {
        institutionId: testInstBId,
        name: `Computer Science B ${testSuffix}`,
        code: `CSB_${testSuffix.slice(-3)}`,
      },
    });

    const progB = await prisma.program.create({
      data: {
        institutionId: testInstBId,
        departmentId: deptB.id,
        name: `B.Tech CS B ${testSuffix}`,
        code: `BTCSB_${testSuffix.slice(-3)}`,
        degreeType: DegreeType.BACHELORS,
        durationYears: 4,
        totalSemesters: 8,
      },
    });
    progIdB = progB.id;

    const ayB = await prisma.academicYear.create({
      data: {
        institutionId: testInstBId,
        name: `2026-2027 B ${testSuffix}`,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });
    ayIdB = ayB.id;

    const semB = await prisma.semester.create({
      data: {
        institutionId: testInstBId,
        programId: progB.id,
        academicYearId: ayB.id,
        name: `Semester 1 B ${testSuffix}`,
        semesterNumber: 1,
        term: TermType.ODD,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2026-12-31'),
      },
    });
    semIdB = semB.id;

    const secBInst = await prisma.classSection.create({
      data: {
        institutionId: testInstBId,
        programId: progB.id,
        academicYearId: ayB.id,
        semesterId: semB.id,
        name: 'Section X',
        capacity: 60,
      },
    });
    sectionBInstId = secBInst.id;

    const subBInst = await prisma.subject.create({
      data: {
        institutionId: testInstBId,
        departmentId: deptB.id,
        name: 'Intro to Programming B',
        code: `CS101B_${testSuffix.slice(-3)}`,
        credits: 3,
        type: SubjectType.THEORY,
      },
    });
    subjectBInstId = subBInst.id;

    console.log('✓ Academic hierarchy fixtures created successfully.\n');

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

    // Shared state across test sections
    let createdEnrollmentA1Id = '';
    let createdEnrollmentA2Id = '';
    let createdOfferingDsId = '';
    let createdOfferingAlgoId = '';
    let createdAssignmentPrimaryId = '';
    let createdAssignmentSecondaryId = '';

    // =========================================================================
    // SECTION 1: STUDENT ENROLLMENT MODULE (/api/v1/student-enrollments)
    // =========================================================================
    console.log('--- SECTION 1: STUDENT ENROLLMENT MODULE ---');

    await runTest('1.1 Create student enrollment successfully (201)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA1MemId,
          classSectionId: sectionAId,
          rollNumber: 'CS26001',
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      if (!res.data.success || !res.data.data?.id) {
        throw new Error('Enrollment payload missing expected data');
      }
      if (res.data.data.programId !== progIdA || res.data.data.semesterId !== semIdA) {
        throw new Error('Hierarchy not auto-derived correctly from class section');
      }
      createdEnrollmentA1Id = res.data.data.id;
    });

    await runTest('1.2 Reject student enrollment when student membership belongs to other institution (404)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentBMemId, // Belongs to Inst B
          classSectionId: sectionAId,
          rollNumber: 'CS26002',
        },
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for foreign student membership, got ${res.status}`);
      }
    });

    await runTest('1.3 Reject student enrollment when member role is not STUDENT (400)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: teacherA1MemId, // Teacher, not student!
          classSectionId: sectionAId,
          rollNumber: 'CS26003',
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 for non-student member role, got ${res.status}`);
      }
    });

    await runTest('1.4 Reject student enrollment when student membership is not active (400)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentSuspendedMemId, // Suspended membership
          classSectionId: sectionAId,
          rollNumber: 'CS26004',
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 for suspended student membership, got ${res.status}`);
      }
    });

    await runTest('1.5 Reject student enrollment with hierarchy mismatch (400)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA2MemId,
          classSectionId: sectionAId,
          semesterId: semIdB, // Mismatched semester from Inst B
          rollNumber: 'CS26005',
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 for hierarchy mismatch, got ${res.status}`);
      }
    });

    await runTest('1.6 Reject duplicate active enrollment for same student in same semester (409)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA1MemId, // Already active in Semester 1 Section A
          classSectionId: sectionBId, // Same semester, Section B
          rollNumber: 'CS26006',
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 for duplicate active semester enrollment, got ${res.status}`);
      }
    });

    await runTest('1.7 Reject duplicate enrollment in same class section (409)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA1MemId,
          classSectionId: sectionAId,
          rollNumber: 'CS26099',
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 for duplicate section enrollment, got ${res.status}`);
      }
    });

    await runTest('1.8 Reject duplicate roll number in same class section (409)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA2MemId,
          classSectionId: sectionAId,
          rollNumber: 'CS26001', // Already assigned to studentA1 in section A!
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 for duplicate rollNumber, got ${res.status}`);
      }
    });

    await runTest('1.9 Create second student enrollment in Section A (201)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA2MemId,
          classSectionId: sectionAId,
          rollNumber: 'CS26002',
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      createdEnrollmentA2Id = res.data.data.id;
    });

    await runTest('1.10 List student enrollments with pagination and filters (200)', async () => {
      const res = await request('GET', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        query: {
          classSectionId: sectionAId,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.pagination.total < 2 || res.data.data.length < 2) {
        throw new Error(`Expected at least 2 enrollments, got ${res.data.data.length}`);
      }
    });

    await runTest('1.11 Get student enrollment by ID (200)', async () => {
      const res = await request('GET', `/api/v1/student-enrollments/${createdEnrollmentA1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.rollNumber !== 'CS26001') {
        throw new Error(`Expected rollNumber CS26001, got ${res.data.data.rollNumber}`);
      }
    });

    await runTest('1.12 Get student enrollment history (200)', async () => {
      const res = await request('GET', `/api/v1/student-enrollments/student/${studentA1MemId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (!Array.isArray(res.data.data) || res.data.data.length === 0) {
        throw new Error('Expected student enrollment history array');
      }
    });

    await runTest('1.13 Update student enrollment details (200)', async () => {
      const res = await request('PATCH', `/api/v1/student-enrollments/${createdEnrollmentA2Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          rollNumber: 'CS26002-MOD',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.rollNumber !== 'CS26002-MOD') {
        throw new Error('Roll number was not updated');
      }
    });

    await runTest('1.14 Update student enrollment status to COMPLETED (200)', async () => {
      const res = await request('PATCH', `/api/v1/student-enrollments/${createdEnrollmentA2Id}/status`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          status: 'COMPLETED',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.status !== 'COMPLETED' || !res.data.data.completedAt) {
        throw new Error('Status not set to COMPLETED or completedAt timestamp missing');
      }
    });

    await runTest('1.15 Reactivate enrollment and clear completedAt (200)', async () => {
      const res = await request('PATCH', `/api/v1/student-enrollments/${createdEnrollmentA2Id}/status`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          status: 'ACTIVE',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.status !== 'ACTIVE' || res.data.data.completedAt !== null) {
        throw new Error('Status not set to ACTIVE or completedAt not cleared');
      }
    });

    await runTest('1.16 Delete student enrollment without dependents (200)', async () => {
      // Create temporary enrollment to delete
      const tempEnroll = await prisma.studentEnrollment.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA3MemId,
          programId: progIdA,
          academicYearId: ayIdA,
          semesterId: semIdA,
          classSectionId: sectionBId,
          rollNumber: 'CS26099',
          status: 'ACTIVE',
        },
      });

      const res = await request('DELETE', `/api/v1/student-enrollments/${tempEnroll.id}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }

      const lookup = await prisma.studentEnrollment.findUnique({ where: { id: tempEnroll.id } });
      if (lookup) {
        throw new Error('Enrollment should have been deleted');
      }
    });

    await runTest('1.17 Guard deletion when dependent attendance records exist (409)', async () => {
      // Create dummy attendance record linked to createdEnrollmentA1Id
      const tempOffering = await prisma.subjectOffering.create({
        data: {
          institutionId: testInstAId!,
          subjectId: subjectDsId,
          classSectionId: sectionAId,
          status: 'ACTIVE',
        },
      });

      const tempTeacherAssign = await prisma.teacherAssignment.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: tempOffering.id,
          teacherMembershipId: teacherA1MemId,
          isPrimary: true,
          status: 'ACTIVE',
        },
      });

      const session = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: tempOffering.id,
          teacherAssignmentId: tempTeacherAssign.id,
          title: 'Dependent Session',
          sessionDate: new Date(),
          scheduledStart: new Date(),
          scheduledEnd: new Date(Date.now() + 3600000),
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          status: 'SCHEDULED',
        },
      });

      const record = await prisma.attendanceRecord.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: session.id,
          studentEnrollmentId: createdEnrollmentA1Id,
          status: 'PRESENT',
        },
      });

      const res = await request('DELETE', `/api/v1/student-enrollments/${createdEnrollmentA1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict when deleting enrollment with attendance records, got ${res.status}`);
      }

      // Cleanup dependent dummy records
      await prisma.attendanceRecord.delete({ where: { id: record.id } });
      await prisma.attendanceSession.delete({ where: { id: session.id } });
      await prisma.teacherAssignment.delete({ where: { id: tempTeacherAssign.id } });
      await prisma.subjectOffering.delete({ where: { id: tempOffering.id } });
    });

    // =========================================================================
    // SECTION 2: SUBJECT OFFERING MODULE (/api/v1/subject-offerings)
    // =========================================================================
    console.log('\n--- SECTION 2: SUBJECT OFFERING MODULE ---');

    await runTest('2.1 Create subject offering successfully (201)', async () => {
      const res = await request('POST', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectId: subjectDsId,
          classSectionId: sectionAId,
          code: 'OFF-CS201-SECA',
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      if (!res.data.success || !res.data.data?.id) {
        throw new Error('Offering response missing id');
      }
      createdOfferingDsId = res.data.data.id;
    });

    await runTest('2.2 Reject subject offering when subject belongs to other institution (404)', async () => {
      const res = await request('POST', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectId: subjectBInstId, // Belongs to Inst B
          classSectionId: sectionAId,
        },
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for foreign subject, got ${res.status}`);
      }
    });

    await runTest('2.3 Reject subject offering when class section belongs to other institution (404)', async () => {
      const res = await request('POST', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectId: subjectDsId,
          classSectionId: sectionBInstId, // Belongs to Inst B
        },
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for foreign class section, got ${res.status}`);
      }
    });

    await runTest('2.4 Reject duplicate subject offering for same subject and section (409)', async () => {
      const res = await request('POST', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectId: subjectDsId,
          classSectionId: sectionAId,
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 for duplicate subject offering, got ${res.status}`);
      }
    });

    await runTest('2.5 Create second subject offering in Section A (201)', async () => {
      const res = await request('POST', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectId: subjectAlgoId,
          classSectionId: sectionAId,
          code: 'OFF-CS202-SECA',
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      createdOfferingAlgoId = res.data.data.id;
    });

    await runTest('2.6 List subject offerings with pagination and filters (200)', async () => {
      const res = await request('GET', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        query: {
          classSectionId: sectionAId,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.length < 2) {
        throw new Error(`Expected at least 2 offerings, got ${res.data.data.length}`);
      }
    });

    await runTest('2.7 Get offerings by class section ID (200)', async () => {
      const res = await request('GET', `/api/v1/subject-offerings/section/${sectionAId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (!Array.isArray(res.data.data) || res.data.data.length < 2) {
        throw new Error('Expected array of offerings for section');
      }
    });

    await runTest('2.8 Get offerings by subject ID (200)', async () => {
      const res = await request('GET', `/api/v1/subject-offerings/subject/${subjectDsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (!Array.isArray(res.data.data) || res.data.data.length === 0) {
        throw new Error('Expected array of offerings for subject');
      }
    });

    await runTest('2.9 Get subject offering by ID (200)', async () => {
      const res = await request('GET', `/api/v1/subject-offerings/${createdOfferingDsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.id !== createdOfferingDsId) {
        throw new Error('Offering ID mismatch');
      }
    });

    await runTest('2.10 Update subject offering details (200)', async () => {
      const res = await request('PATCH', `/api/v1/subject-offerings/${createdOfferingDsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          code: 'OFF-CS201-SECA-UPDATED',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.code !== 'OFF-CS201-SECA-UPDATED') {
        throw new Error('Offering code not updated');
      }
    });

    await runTest('2.11 Update subject offering status (200)', async () => {
      const res = await request('PATCH', `/api/v1/subject-offerings/${createdOfferingAlgoId}/status`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          status: 'COMPLETED',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.status !== 'COMPLETED') {
        throw new Error('Offering status not set to COMPLETED');
      }

      // Revert to ACTIVE for subsequent tests
      await request('PATCH', `/api/v1/subject-offerings/${createdOfferingAlgoId}/status`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          status: 'ACTIVE',
        },
      });
    });

    await runTest('2.12 Delete subject offering without dependents (200)', async () => {
      const tempOffering = await prisma.subjectOffering.create({
        data: {
          institutionId: testInstAId!,
          subjectId: subjectAlgoId,
          classSectionId: sectionBId,
          status: 'ACTIVE',
        },
      });

      const res = await request('DELETE', `/api/v1/subject-offerings/${tempOffering.id}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }

      const lookup = await prisma.subjectOffering.findUnique({ where: { id: tempOffering.id } });
      if (lookup) {
        throw new Error('Offering should have been deleted');
      }
    });

    // =========================================================================
    // SECTION 3: TEACHER ASSIGNMENT MODULE (/api/v1/teacher-assignments)
    // =========================================================================
    console.log('\n--- SECTION 3: TEACHER ASSIGNMENT MODULE ---');

    await runTest('3.1 Assign primary teacher to subject offering successfully (201)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: teacherA1MemId,
          isPrimary: true,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      if (!res.data.success || !res.data.data?.id) {
        throw new Error('Assignment response missing id');
      }
      if (res.data.data.isPrimary !== true) {
        throw new Error('Assignment isPrimary expected to be true');
      }
      createdAssignmentPrimaryId = res.data.data.id;
    });

    await runTest('3.2 Assign secondary co-teacher (isPrimary: false) to same offering (201)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: teacherA2MemId, // PROFESSOR
          isPrimary: false,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      if (res.data.data.isPrimary !== false) {
        throw new Error('Expected secondary teacher assignment to have isPrimary: false');
      }
      createdAssignmentSecondaryId = res.data.data.id;

      // Verify original primary assignment is still primary
      const primaryLookup = await prisma.teacherAssignment.findUnique({
        where: { id: createdAssignmentPrimaryId },
      });
      if (!primaryLookup?.isPrimary) {
        throw new Error('Original primary teacher should still remain primary');
      }
    });

    await runTest('3.3 Assigning a new primary teacher atomically demotes the previous primary teacher (201)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: teacherA3MemId, // ASSISTANT_PROFESSOR promoted to primary
          isPrimary: true,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) {
        throw new Error(`Expected status 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      if (res.data.data.isPrimary !== true) {
        throw new Error('New assignment expected to be primary');
      }

      // Verify previous primary teacher was atomically demoted
      const previousPrimary = await prisma.teacherAssignment.findUnique({
        where: { id: createdAssignmentPrimaryId },
      });
      if (previousPrimary?.isPrimary !== false) {
        throw new Error('Previous primary teacher should have been demoted to isPrimary: false');
      }

      // Cleanup third assignment to restore clean state
      await prisma.teacherAssignment.delete({ where: { id: res.data.data.id } });
      await prisma.teacherAssignment.update({
        where: { id: createdAssignmentPrimaryId },
        data: { isPrimary: true },
      });
    });

    await runTest('3.3b Concurrency Safety: Concurrent primary assignments on same offering resolve to exactly ONE primary teacher', async () => {
      // Create isolated subject offering for concurrency race test
      const concOffering = await prisma.subjectOffering.create({
        data: {
          institutionId: testInstAId!,
          subjectId: subjectDsId,
          classSectionId: sectionBId,
          code: 'OFF-CONC-TEST',
          status: 'ACTIVE',
        },
      });

      // Dispatch two concurrent primary assignments simultaneously
      const [res1, res2] = await Promise.all([
        request('POST', '/api/v1/teacher-assignments', {
          token: tokenAdminA,
          institutionId: testInstAId!,
          body: {
            subjectOfferingId: concOffering.id,
            teacherMembershipId: teacherA1MemId,
            isPrimary: true,
            status: 'ACTIVE',
          },
        }),
        request('POST', '/api/v1/teacher-assignments', {
          token: tokenAdminA,
          institutionId: testInstAId!,
          body: {
            subjectOfferingId: concOffering.id,
            teacherMembershipId: teacherA2MemId,
            isPrimary: true,
            status: 'ACTIVE',
          },
        }),
      ]);

      if (res1.status !== 201 || res2.status !== 201) {
        throw new Error(`Both concurrent requests should succeed (201). Got res1=${res1.status}, res2=${res2.status}`);
      }

      // Query database to verify atomic primary assignment invariant
      const concAssignments = await prisma.teacherAssignment.findMany({
        where: { subjectOfferingId: concOffering.id },
      });

      if (concAssignments.length !== 2) {
        throw new Error(`Expected exactly 2 assignments, found ${concAssignments.length}`);
      }

      const primaryCount = concAssignments.filter((a) => a.isPrimary).length;
      if (primaryCount !== 1) {
        throw new Error(`Concurrency race condition detected: expected exactly 1 primary teacher, found ${primaryCount}`);
      }

      // Cleanup
      await prisma.teacherAssignment.deleteMany({ where: { subjectOfferingId: concOffering.id } });
      await prisma.subjectOffering.delete({ where: { id: concOffering.id } });
    });

    await runTest('3.4 Reject teacher assignment when membership has STUDENT role (400)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: studentA1MemId, // Student!
          isPrimary: false,
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 for student assigned as teacher, got ${res.status}`);
      }
    });

    await runTest('3.5 Reject teacher assignment when membership has INSTITUTION_ADMIN role (400)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: memAdminA.id, // Admin!
          isPrimary: false,
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 for admin assigned as teacher, got ${res.status}`);
      }
    });

    await runTest('3.6 Reject teacher assignment with non-whitelisted role (ACCOUNTANT) (400)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: nonTeachingStaffMemId,
          isPrimary: false,
        },
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 for non-whitelisted role, got ${res.status}`);
      }
    });

    await runTest('3.7 Reject teacher assignment when teacher belongs to other institution (404)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: teacherBMemId, // Belongs to Inst B
        },
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for foreign teacher, got ${res.status}`);
      }
    });

    await runTest('3.8 Reject duplicate teacher assignment to same offering (409)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: createdOfferingDsId,
          teacherMembershipId: teacherA1MemId, // Already assigned
          isPrimary: false,
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 for duplicate teacher assignment, got ${res.status}`);
      }
    });

    await runTest('3.9 List teacher assignments with pagination and filters (200)', async () => {
      const res = await request('GET', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        query: {
          subjectOfferingId: createdOfferingDsId,
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.length < 2) {
        throw new Error(`Expected at least 2 assignments for offering, got ${res.data.data.length}`);
      }
    });

    await runTest('3.10 Get assignments by teacher ID (200)', async () => {
      const res = await request('GET', `/api/v1/teacher-assignments/teacher/${teacherA1MemId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (!Array.isArray(res.data.data) || res.data.data.length === 0) {
        throw new Error('Expected array of assignments for teacher');
      }
    });

    await runTest('3.11 Get assignments by offering ID (200)', async () => {
      const res = await request('GET', `/api/v1/teacher-assignments/offering/${createdOfferingDsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (!Array.isArray(res.data.data) || res.data.data.length < 2) {
        throw new Error('Expected array of assignments for offering');
      }
    });

    await runTest('3.12 Get teacher assignment by ID (200)', async () => {
      const res = await request('GET', `/api/v1/teacher-assignments/${createdAssignmentPrimaryId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.id !== createdAssignmentPrimaryId) {
        throw new Error('Assignment ID mismatch');
      }
    });

    await runTest('3.13 Update teacher assignment status to COMPLETED (200)', async () => {
      const res = await request('PATCH', `/api/v1/teacher-assignments/${createdAssignmentSecondaryId}/status`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          status: 'COMPLETED',
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
      if (res.data.data.status !== 'COMPLETED' || !res.data.data.endDate) {
        throw new Error('Status not set to COMPLETED or endDate missing');
      }
    });

    await runTest('3.14 Delete teacher assignment without dependents (200)', async () => {
      const res = await request('DELETE', `/api/v1/teacher-assignments/${createdAssignmentSecondaryId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected status 200, got ${res.status}`);
      }

      const lookup = await prisma.teacherAssignment.findUnique({
        where: { id: createdAssignmentSecondaryId },
      });
      if (lookup) {
        throw new Error('Teacher assignment should have been deleted');
      }
    });

    await runTest('3.15 Guard deletion when dependent attendance sessions exist (409)', async () => {
      // Create session dependent on createdAssignmentPrimaryId
      const session = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: createdOfferingDsId,
          teacherAssignmentId: createdAssignmentPrimaryId,
          title: 'Dependent Session 3.15',
          sessionDate: new Date(),
          scheduledStart: new Date(),
          scheduledEnd: new Date(Date.now() + 3600000),
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          status: 'SCHEDULED',
        },
      });

      const res = await request('DELETE', `/api/v1/teacher-assignments/${createdAssignmentPrimaryId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict when deleting assignment with sessions, got ${res.status}`);
      }

      // Also check offering deletion guard
      const offeringDeleteRes = await request('DELETE', `/api/v1/subject-offerings/${createdOfferingDsId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (offeringDeleteRes.status !== 409) {
        throw new Error(`Expected 409 Conflict when deleting offering with sessions/assignments, got ${offeringDeleteRes.status}`);
      }

      // Cleanup session
      await prisma.attendanceSession.delete({ where: { id: session.id } });
    });

    // =========================================================================
    // SECTION 4: RBAC & MULTI-TENANT ISOLATION TESTS
    // =========================================================================
    console.log('\n--- SECTION 4: RBAC & MULTI-TENANT ISOLATION ---');

    await runTest('4.1 Reject request without Authorization token (401)', async () => {
      const res = await request('GET', '/api/v1/student-enrollments', {
        institutionId: testInstAId!,
      });

      if (res.status !== 401) {
        throw new Error(`Expected 401 Unauthorized, got ${res.status}`);
      }
    });

    await runTest('4.2 Reject request without x-institution-id header when not present in token (400)', async () => {
      const res = await request('GET', '/api/v1/student-enrollments', {
        token: tokenWithoutInst,
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      }
    });

    await runTest('4.3 Reject non-member of institution (403)', async () => {
      // Admin B trying to access Inst A with their own token
      const res = await request('GET', '/api/v1/student-enrollments', {
        token: tokenAdminB,
        institutionId: testInstAId!, // Trying to access Inst A
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for non-member, got ${res.status}`);
      }
    });

    await runTest('4.4 Reject student lacking ENROLLMENT_MANAGE permission (403)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA1MemId,
          classSectionId: sectionAId,
          rollNumber: 'CS26999',
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for student role, got ${res.status}`);
      }
    });

    await runTest('4.5 Reject teacher lacking ENROLLMENT_MANAGE permission (403)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA1MemId,
          classSectionId: sectionAId,
          rollNumber: 'CS26999',
        },
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for teacher lacking ENROLLMENT_MANAGE, got ${res.status}`);
      }
    });

    await runTest('4.6 Cross-tenant access isolation: Admin B cannot read Inst A records (404)', async () => {
      const res = await request('GET', `/api/v1/student-enrollments/${createdEnrollmentA1Id}`, {
        token: tokenAdminB,
        institutionId: testInstBId!, // Querying in Inst B context for Inst A enrollment
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404 for cross-tenant resource access, got ${res.status}`);
      }
    });

    await runTest('4.7 Super Admin can access tenant resource with x-institution-id context (200)', async () => {
      const res = await request('GET', `/api/v1/student-enrollments/${createdEnrollmentA1Id}`, {
        token: tokenSuperAdmin,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200 for Super Admin with tenant context, got ${res.status}`);
      }
      if (res.data.data.id !== createdEnrollmentA1Id) {
        throw new Error('Super admin received unexpected enrollment ID');
      }
    });
  } finally {
    // -------------------------------------------------------------
    // TEARDOWN & CLEANUP
    // -------------------------------------------------------------
    console.log('\nCleaning up test fixtures...');

    if (server) {
      await new Promise<void>((resolve) => (server as http.Server).close(() => resolve()));
      console.log('✓ Test HTTP server closed.');
    }

    try {
      if (testInstAId) {
        await prisma.attendanceRecord.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.verificationAttempt.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.attendanceCorrectionRequest.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.attendanceSession.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.teacherAssignment.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.subjectOffering.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.studentEnrollment.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.classSection.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.subject.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.semester.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.academicYear.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.program.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.department.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.institutionMembership.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.rolePermission.deleteMany({ where: { role: { institutionId: testInstAId } } });
        await prisma.role.deleteMany({ where: { institutionId: testInstAId } });
        await prisma.institution.delete({ where: { id: testInstAId } });
        console.log(`✓ Inst A ${testInstAId} cleaned up.`);
      }

      if (testInstBId) {
        await prisma.attendanceRecord.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.verificationAttempt.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.attendanceCorrectionRequest.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.attendanceSession.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.teacherAssignment.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.subjectOffering.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.studentEnrollment.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.classSection.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.subject.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.semester.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.academicYear.deleteMany({ where: { institutionId: testInstBId } });
        await prisma.program.deleteMany({ where: { institutionId: testInstBId } });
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
    console.log('🎉 ALL PHASE 3 SLICE 3 ACADEMIC RELATIONSHIP API TESTS PASSED!\n');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
