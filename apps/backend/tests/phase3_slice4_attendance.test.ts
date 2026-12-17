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
  SessionStatus,
  AttendanceStatus,
  AttendanceMethod,
  AttendanceVerificationStatus,
  AuditAction,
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
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 4: ATTENDANCE MANAGEMENT APIS');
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
  let tokenStudentA2 = '';
  let tokenStaffNoPerm = '';
  let tokenAdminB = '';
  let tokenSuperAdmin = '';
  let tokenWithoutInst = '';

  // Seeded IDs
  let studentA1MemId = '';
  let studentA2MemId = '';
  let studentA3MemId = '';
  let studentBMemId = '';
  let teacherA1MemId = '';
  let teacherA2MemId = '';
  let staffNoPermMemId = '';

  let sectionAId = '';
  let sectionBId = '';
  let sectionInstBId = '';
  let subjectDsId = '';
  let classroomA1Id = '';
  let classroomB1Id = '';

  let offeringDsAId = '';
  let offeringAlgoAId = '';
  let offeringInstBId = '';

  let assignmentTeacherA1Id = '';
  let assignmentTeacherA2Id = '';
  let assignmentTeacherBId = '';

  let enrollmentA1SectionAId = '';
  let enrollmentA2SectionAId = '';
  let enrollmentA3SectionBId = ''; // in Section B
  let enrollmentB1SectionBInstId = '';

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
        name: `P3 Att Inst A ${testSuffix}`,
        slug: `p3-att-a-${testSuffix}`,
        code: `ATTA_${testSuffix.slice(-3)}`,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `P3 Att Inst B ${testSuffix}`,
        slug: `p3-att-b-${testSuffix}`,
        code: `ATTB_${testSuffix.slice(-3)}`,
      },
    });
    testInstBId = instB.id;

    // Required permissions
    const allAttendancePermCodes = [
      'ATTENDANCE_SESSION_CREATE',
      'ATTENDANCE_RECORD_SUBMIT',
      'ATTENDANCE_RECORD_VERIFY',
      'ATTENDANCE_MANUAL_OVERRIDE',
      'ATTENDANCE_READ_OWN',
      'ATTENDANCE_READ_ALL',
      'REPORT_GENERATE',
      'REPORT_VIEW_ANALYTICS',
      'ENROLLMENT_MANAGE',
      'SUBJECT_MANAGE',
    ];

    const perms = await prisma.permission.findMany({
      where: { code: { in: allAttendancePermCodes } },
    });

    // Roles in Inst A
    const roleAdminA = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: `INST_ADMIN_${testSuffix}`,
        name: 'Institution Admin',
        scope: RoleScope.INSTITUTION,
      },
    });

    for (const p of perms) {
      await prisma.rolePermission.create({
        data: { roleId: roleAdminA.id, permissionId: p.id },
      });
    }

    const teacherPermCodes = [
      'ATTENDANCE_SESSION_CREATE',
      'ATTENDANCE_RECORD_VERIFY',
      'ATTENDANCE_MANUAL_OVERRIDE',
      'ATTENDANCE_READ_ALL',
      'REPORT_VIEW_ANALYTICS',
    ];
    const roleTeacherA = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: 'TEACHER',
        name: 'Teacher',
        scope: RoleScope.INSTITUTION,
      },
    });
    for (const p of perms.filter((pr) => teacherPermCodes.includes(pr.code))) {
      await prisma.rolePermission.create({
        data: { roleId: roleTeacherA.id, permissionId: p.id },
      });
    }

    const studentPermCodes = ['ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_READ_OWN', 'REPORT_VIEW_ANALYTICS'];
    const roleStudentA = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: 'STUDENT',
        name: 'Student',
        scope: RoleScope.INSTITUTION,
      },
    });
    for (const p of perms.filter((pr) => studentPermCodes.includes(pr.code))) {
      await prisma.rolePermission.create({
        data: { roleId: roleStudentA.id, permissionId: p.id },
      });
    }

    const roleStaffNoPerm = await prisma.role.create({
      data: {
        institutionId: testInstAId,
        code: `STAFF_NO_PERM_${testSuffix}`,
        name: 'Staff No Perm',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Roles in Inst B
    const roleAdminB = await prisma.role.create({
      data: {
        institutionId: testInstBId,
        code: `INST_ADMIN_B_${testSuffix}`,
        name: 'Admin B',
        scope: RoleScope.INSTITUTION,
      },
    });
    for (const p of perms) {
      await prisma.rolePermission.create({
        data: { roleId: roleAdminB.id, permissionId: p.id },
      });
    }

    const roleStudentB = await prisma.role.create({
      data: {
        institutionId: testInstBId,
        code: 'STUDENT',
        name: 'Student B',
        scope: RoleScope.INSTITUTION,
      },
    });

    const roleTeacherB = await prisma.role.create({
      data: {
        institutionId: testInstBId,
        code: 'TEACHER',
        name: 'Teacher B',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Create Users & Memberships
    const passwordHash = await hashPassword('TestP@ssw0rd123');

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

    // Teacher A1
    const uTeacherA1 = await prisma.user.create({
      data: {
        email: `teacher.a1.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Tom',
        lastName: 'Teacher',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherA1.id);
    const memTeacherA1 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uTeacherA1.id,
        roleId: roleTeacherA.id,
        memberNumber: `TCH-A1-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherA1MemId = memTeacherA1.id;

    // Teacher A2
    const uTeacherA2 = await prisma.user.create({
      data: {
        email: `teacher.a2.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Tanya',
        lastName: 'Teacher2',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uTeacherA2.id);
    const memTeacherA2 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uTeacherA2.id,
        roleId: roleTeacherA.id,
        memberNumber: `TCH-A2-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherA2MemId = memTeacherA2.id;

    // Student A1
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
        roleId: roleStudentA.id,
        memberNumber: `STU-A1-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA1MemId = memStudentA1.id;

    // Student A2
    const uStudentA2 = await prisma.user.create({
      data: {
        email: `student.a2.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Sara',
        lastName: 'Student2',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA2.id);
    const memStudentA2 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA2.id,
        roleId: roleStudentA.id,
        memberNumber: `STU-A2-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA2MemId = memStudentA2.id;

    // Student A3
    const uStudentA3 = await prisma.user.create({
      data: {
        email: `student.a3.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Scott',
        lastName: 'Student3',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStudentA3.id);
    const memStudentA3 = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStudentA3.id,
        roleId: roleStudentA.id,
        memberNumber: `STU-A3-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA3MemId = memStudentA3.id;

    // Staff No Perm
    const uStaff = await prisma.user.create({
      data: {
        email: `staff.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Stanley',
        lastName: 'Staff',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(uStaff.id);
    const memStaff = await prisma.institutionMembership.create({
      data: {
        institutionId: testInstAId,
        userId: uStaff.id,
        roleId: roleStaffNoPerm.id,
        memberNumber: `STF-${testSuffix}`,
        status: MembershipStatus.ACTIVE,
      },
    });
    staffNoPermMemId = memStaff.id;

    // Admin B
    const uAdminB = await prisma.user.create({
      data: {
        email: `admin.b.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Bob',
        lastName: 'AdminB',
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

    // Student B
    const uStudentB = await prisma.user.create({
      data: {
        email: `student.b.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Betty',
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

    // Teacher B
    const uTeacherB = await prisma.user.create({
      data: {
        email: `teacher.b.${testSuffix}@smartai.test`,
        passwordHash,
        firstName: 'Ben',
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

    // Auth Tokens
    tokenAdminA = signAccessToken({
      sub: uAdminA.id,
      email: uAdminA.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memAdminA.id,
      roleCode: roleAdminA.code,
      permissions: allAttendancePermCodes,
    });

    tokenTeacherA = signAccessToken({
      sub: uTeacherA1.id,
      email: uTeacherA1.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memTeacherA1.id,
      roleCode: roleTeacherA.code,
      permissions: teacherPermCodes,
    });

    tokenStudentA = signAccessToken({
      sub: uStudentA1.id,
      email: uStudentA1.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memStudentA1.id,
      roleCode: roleStudentA.code,
      permissions: studentPermCodes,
    });

    tokenStudentA2 = signAccessToken({
      sub: uStudentA2.id,
      email: uStudentA2.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memStudentA2.id,
      roleCode: roleStudentA.code,
      permissions: studentPermCodes,
    });

    tokenStaffNoPerm = signAccessToken({
      sub: uStaff.id,
      email: uStaff.email,
      isSuperAdmin: false,
      institutionId: testInstAId,
      membershipId: memStaff.id,
      roleCode: roleStaffNoPerm.code,
      permissions: [],
    });

    tokenAdminB = signAccessToken({
      sub: uAdminB.id,
      email: uAdminB.email,
      isSuperAdmin: false,
      institutionId: testInstBId,
      membershipId: memAdminB.id,
      roleCode: roleAdminB.code,
      permissions: allAttendancePermCodes,
    });

    tokenSuperAdmin = signAccessToken({
      sub: uSuperAdmin.id,
      email: uSuperAdmin.email,
      isSuperAdmin: true,
    });

    tokenWithoutInst = signAccessToken({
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
        degreeType: DegreeType.UNDERGRADUATE,
        totalSemesters: 8,
      },
    });

    const ayA = await prisma.academicYear.create({
      data: {
        institutionId: testInstAId,
        name: `AY 2026-27 ${testSuffix}`,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });

    const semA = await prisma.semester.create({
      data: {
        institutionId: testInstAId,
        programId: progA.id,
        academicYearId: ayA.id,
        name: `Sem 1 ${testSuffix}`,
        semesterNumber: 1,
        term: TermType.ODD,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2026-12-31'),
      },
    });

    const secA = await prisma.classSection.create({
      data: {
        institutionId: testInstAId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        name: `Section A ${testSuffix}`,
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
        name: `Section B ${testSuffix}`,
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
        name: 'Algorithms',
        code: `CS202_${testSuffix.slice(-3)}`,
        credits: 4,
        type: SubjectType.THEORY,
      },
    });

    // Classroom in Inst A
    const roomA1 = await prisma.classroom.create({
      data: {
        institutionId: testInstAId,
        name: 'Room 101',
        code: `R101_${testSuffix.slice(-3)}`,
        building: 'Main Block',
        capacity: 60,
        latitude: 12.9716,
        longitude: 77.5946,
        geofenceRadius: 40.0,
      },
    });
    classroomA1Id = roomA1.id;

    // Academic Hierarchy in Inst B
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
        degreeType: DegreeType.UNDERGRADUATE,
        totalSemesters: 8,
      },
    });

    const ayB = await prisma.academicYear.create({
      data: {
        institutionId: testInstBId,
        name: `AY 2026-27 B ${testSuffix}`,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });

    const semB = await prisma.semester.create({
      data: {
        institutionId: testInstBId,
        programId: progB.id,
        academicYearId: ayB.id,
        name: `Sem 1 B ${testSuffix}`,
        semesterNumber: 1,
        term: TermType.ODD,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2026-12-31'),
      },
    });

    const secBInst = await prisma.classSection.create({
      data: {
        institutionId: testInstBId,
        programId: progB.id,
        academicYearId: ayB.id,
        semesterId: semB.id,
        name: `Section B Inst ${testSuffix}`,
        capacity: 50,
      },
    });
    sectionInstBId = secBInst.id;

    const subBInst = await prisma.subject.create({
      data: {
        institutionId: testInstBId,
        departmentId: deptB.id,
        name: 'Basic Programming',
        code: `CS101B_${testSuffix.slice(-3)}`,
        credits: 3,
        type: SubjectType.THEORY,
      },
    });

    const roomB1 = await prisma.classroom.create({
      data: {
        institutionId: testInstBId,
        name: 'Room 201 B',
        code: `R201B_${testSuffix.slice(-3)}`,
        building: 'East Wing',
        capacity: 50,
        latitude: 13.0827,
        longitude: 80.2707,
        geofenceRadius: 50.0,
      },
    });
    classroomB1Id = roomB1.id;

    // Subject Offerings
    const offDsA = await prisma.subjectOffering.create({
      data: {
        institutionId: testInstAId,
        subjectId: subDs.id,
        classSectionId: sectionAId,
        status: OfferingStatus.ACTIVE,
      },
    });
    offeringDsAId = offDsA.id;

    const offAlgoA = await prisma.subjectOffering.create({
      data: {
        institutionId: testInstAId,
        subjectId: subAlgo.id,
        classSectionId: sectionAId,
        status: OfferingStatus.ACTIVE,
      },
    });
    offeringAlgoAId = offAlgoA.id;

    const offBInst = await prisma.subjectOffering.create({
      data: {
        institutionId: testInstBId,
        subjectId: subBInst.id,
        classSectionId: sectionInstBId,
        status: OfferingStatus.ACTIVE,
      },
    });
    offeringInstBId = offBInst.id;

    // Teacher Assignments
    const asgA1 = await prisma.teacherAssignment.create({
      data: {
        institutionId: testInstAId,
        subjectOfferingId: offeringDsAId,
        teacherMembershipId: teacherA1MemId,
        isPrimary: true,
        status: AssignmentStatus.ACTIVE,
      },
    });
    assignmentTeacherA1Id = asgA1.id;

    const asgA2 = await prisma.teacherAssignment.create({
      data: {
        institutionId: testInstAId,
        subjectOfferingId: offeringAlgoAId,
        teacherMembershipId: teacherA2MemId,
        isPrimary: true,
        status: AssignmentStatus.ACTIVE,
      },
    });
    assignmentTeacherA2Id = asgA2.id;

    const asgB = await prisma.teacherAssignment.create({
      data: {
        institutionId: testInstBId,
        subjectOfferingId: offeringInstBId,
        teacherMembershipId: memTeacherB.id,
        isPrimary: true,
        status: AssignmentStatus.ACTIVE,
      },
    });
    assignmentTeacherBId = asgB.id;

    // Student Enrollments
    const enrA1SecA = await prisma.studentEnrollment.create({
      data: {
        institutionId: testInstAId,
        studentMembershipId: studentA1MemId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: sectionAId,
        rollNumber: `R-A1-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA1SectionAId = enrA1SecA.id;

    const enrA2SecA = await prisma.studentEnrollment.create({
      data: {
        institutionId: testInstAId,
        studentMembershipId: studentA2MemId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: sectionAId,
        rollNumber: `R-A2-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA2SectionAId = enrA2SecA.id;

    const enrA3SecB = await prisma.studentEnrollment.create({
      data: {
        institutionId: testInstAId,
        studentMembershipId: studentA3MemId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: sectionBId,
        rollNumber: `R-B3-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA3SectionBId = enrA3SecB.id;

    const enrB1SecB = await prisma.studentEnrollment.create({
      data: {
        institutionId: testInstBId,
        studentMembershipId: studentBMemId,
        programId: progB.id,
        academicYearId: ayB.id,
        semesterId: semB.id,
        classSectionId: sectionInstBId,
        rollNumber: `R-INSTB-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentB1SectionBInstId = enrB1SecB.id;

    console.log('✓ Initial academic relationships and enrollments seeded.\n');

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
    let createdSessionId = '';
    let createdActiveSessionId = '';
    let createdCompletedSessionId = '';
    let createdDeletableSessionId = '';
    let createdRecord1Id = '';
    let createdRecord2Id = '';

    // =========================================================================
    // SECTION 1: ATTENDANCE SESSION MODULE (/api/v1/attendance-sessions)
    // =========================================================================
    console.log('--- SECTION 1: ATTENDANCE SESSION MODULE ---');

    await runTest('1.1 Create attendance session successfully with classroom geofence inheritance (201)', async () => {
      const now = new Date();
      const start = new Date(now.getTime() + 10 * 60 * 1000);
      const end = new Date(now.getTime() + 70 * 60 * 1000);

      const res = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Data Structures Lecture 1 ${testSuffix}`,
          description: 'Introduction to Trees & Graphs',
          sessionDate: now.toISOString(),
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data?.id) throw new Error('Missing session id');
      if (res.data.data.geofenceLatitude !== 12.9716) throw new Error('Expected geofenceLatitude from classroom');
      if (res.data.data.geofenceRadius !== 40.0) throw new Error('Expected geofenceRadius from classroom');
      createdSessionId = res.data.data.id;
    });

    await runTest('1.2 Reject session creation when scheduledEnd <= scheduledStart (400)', async () => {
      const now = new Date();
      const start = new Date(now.getTime() + 60 * 60 * 1000);
      const end = new Date(now.getTime() + 30 * 60 * 1000); // before start

      const res = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          title: 'Invalid Times Session',
          sessionDate: now.toISOString(),
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
          geofenceLatitude: 12.97,
          geofenceLongitude: 77.59,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('1.3 Reject session creation when coordinates missing and no classroom given (400)', async () => {
      const now = new Date();
      const start = new Date(now.getTime() + 10 * 60 * 1000);
      const end = new Date(now.getTime() + 70 * 60 * 1000);

      const res = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          title: 'No Coordinates Session',
          sessionDate: now.toISOString(),
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('1.4 Reject session creation when teacher assignment does not match subject offering (400)', async () => {
      const now = new Date();
      const start = new Date(now.getTime() + 10 * 60 * 1000);
      const end = new Date(now.getTime() + 70 * 60 * 1000);

      // assignmentTeacherA2Id belongs to offeringAlgoAId, not offeringDsAId
      const res = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA2Id,
          classroomId: classroomA1Id,
          title: 'Mismatched Teacher Assignment',
          sessionDate: now.toISOString(),
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('1.5 Reject session creation when classroom belongs to another institution (404)', async () => {
      const now = new Date();
      const start = new Date(now.getTime() + 10 * 60 * 1000);
      const end = new Date(now.getTime() + 70 * 60 * 1000);

      const res = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomB1Id, // In Inst B
          title: 'Cross Tenant Classroom',
          sessionDate: now.toISOString(),
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
        },
      });

      if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    });

    await runTest('1.6 Retrieve attendance session by ID (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-sessions/${createdSessionId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.id !== createdSessionId) throw new Error('ID mismatch');
      if (res.data.data.status !== SessionStatus.SCHEDULED) throw new Error('Expected SCHEDULED status');
    });

    await runTest('1.7 List attendance sessions with pagination & filters (200)', async () => {
      const res = await request('GET', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        query: {
          subjectOfferingId: offeringDsAId,
          status: SessionStatus.SCHEDULED,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected array in data');
      if (res.data.data.length < 1) throw new Error('Expected at least 1 session');
      if (!res.data.pagination) throw new Error('Missing pagination block');
    });

    await runTest('1.8 Retrieve sessions by subject offering (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-sessions/offering/${offeringDsAId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 1) throw new Error('Expected sessions list');
    });

    await runTest('1.9 Retrieve sessions by teacher (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-sessions/teacher/${teacherA1MemId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 1) throw new Error('Expected sessions list');
    });

    await runTest('1.10 Update permitted session details (200)', async () => {
      const res = await request('PATCH', `/api/v1/attendance-sessions/${createdSessionId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          title: `Updated Data Structures Lecture 1 ${testSuffix}`,
          description: 'Updated topic outline',
          geofenceRadius: 45.0,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.title !== `Updated Data Structures Lecture 1 ${testSuffix}`) {
        throw new Error('Title not updated');
      }
      if (res.data.data.geofenceRadius !== 45.0) throw new Error('Radius not updated');
    });

    await runTest('1.11 Start session transitions SCHEDULED -> ACTIVE and sets actualStart (200)', async () => {
      const res = await request('POST', `/api/v1/attendance-sessions/${createdSessionId}/start`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.status !== SessionStatus.ACTIVE) throw new Error('Expected ACTIVE status');
      if (!res.data.data.actualStart) throw new Error('Expected actualStart timestamp');
      createdActiveSessionId = createdSessionId;
    });

    await runTest('1.12 Reject start session if already ACTIVE (400)', async () => {
      const res = await request('POST', `/api/v1/attendance-sessions/${createdActiveSessionId}/start`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // Create a secondary session to test close and cancel lifecycles
    let sessionToCompleteId = '';
    await runTest('1.13 Close active session transitions ACTIVE -> COMPLETED and sets actualEnd (200)', async () => {
      const now = new Date();
      const createRes = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Session to Complete ${testSuffix}`,
          sessionDate: now.toISOString(),
          scheduledStart: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
          scheduledEnd: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
        },
      });
      sessionToCompleteId = createRes.data.data.id;

      // Start it
      await request('POST', `/api/v1/attendance-sessions/${sessionToCompleteId}/start`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      // Close it
      const closeRes = await request('POST', `/api/v1/attendance-sessions/${sessionToCompleteId}/close`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (closeRes.status !== 200) throw new Error(`Expected 200, got ${closeRes.status}`);
      if (closeRes.data.data.status !== SessionStatus.COMPLETED) throw new Error('Expected COMPLETED status');
      if (!closeRes.data.data.actualEnd) throw new Error('Expected actualEnd timestamp');
      createdCompletedSessionId = sessionToCompleteId;
    });

    await runTest('1.14 Reject close session if not ACTIVE (400)', async () => {
      // Trying to close an already COMPLETED session
      const res = await request('POST', `/api/v1/attendance-sessions/${createdCompletedSessionId}/close`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('1.15 Cancel session transitions to CANCELLED (200)', async () => {
      const now = new Date();
      const createRes = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Session to Cancel ${testSuffix}`,
          sessionDate: now.toISOString(),
          scheduledStart: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
          scheduledEnd: new Date(now.getTime() + 70 * 60 * 1000).toISOString(),
        },
      });
      const cancelId = createRes.data.data.id;

      const res = await request('POST', `/api/v1/attendance-sessions/${cancelId}/cancel`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.status !== SessionStatus.CANCELLED) throw new Error('Expected CANCELLED status');
    });

    await runTest('1.16 Reject cancel of already COMPLETED session (400)', async () => {
      const res = await request('POST', `/api/v1/attendance-sessions/${createdCompletedSessionId}/cancel`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // Create a session for delete tests
    await runTest('1.17 Delete empty session successfully (200)', async () => {
      const now = new Date();
      const createRes = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Session to Delete ${testSuffix}`,
          sessionDate: now.toISOString(),
          scheduledStart: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
          scheduledEnd: new Date(now.getTime() + 70 * 60 * 1000).toISOString(),
        },
      });
      createdDeletableSessionId = createRes.data.data.id;

      const delRes = await request('DELETE', `/api/v1/attendance-sessions/${createdDeletableSessionId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (delRes.status !== 200) throw new Error(`Expected 200, got ${delRes.status}`);

      // Verify 404
      const getRes = await request('GET', `/api/v1/attendance-sessions/${createdDeletableSessionId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (getRes.status !== 404) throw new Error(`Expected 404 after deletion, got ${getRes.status}`);
    });

    // =========================================================================
    // SECTION 2: ATTENDANCE RECORD MODULE (/api/v1/attendance-records)
    // =========================================================================
    console.log('\n--- SECTION 2: ATTENDANCE RECORD MODULE ---');

    await runTest('2.1 Mark self attendance in ACTIVE session (201)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: createdActiveSessionId,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.PRESENT,
          attendanceMethod: AttendanceMethod.FACE_GPS,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data?.id) throw new Error('Missing record id');
      if (res.data.data.isManuallyMarked !== false) throw new Error('Self mark should have isManuallyMarked = false');
      if (res.data.data.status !== AttendanceStatus.PRESENT) throw new Error('Expected status PRESENT');
      createdRecord1Id = res.data.data.id;
    });

    await runTest('2.2 Reject mark attendance in non-active session (400 SESSION_NOT_ACTIVE)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: createdCompletedSessionId, // COMPLETED
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.PRESENT,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('2.3 Reject attendance marking if enrollment section mismatches session offering section (400 SECTION_MISMATCH)', async () => {
      // enrollmentA3SectionBId is in Section B, but createdActiveSessionId offering is in Section A
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: createdActiveSessionId,
          studentEnrollmentId: enrollmentA3SectionBId,
          status: AttendanceStatus.PRESENT,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('2.4 Reject duplicate attendance submission for same student in same session (409)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: createdActiveSessionId,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.PRESENT,
        },
      });

      if (res.status !== 409) throw new Error(`Expected 409, got ${res.status}`);
    });

    await runTest('2.5 Concurrency Race Test: Concurrent duplicate self check-ins serialize cleanly with exactly one 201 and all others 409', async () => {
      // Test concurrent submissions for Student A2 who has not yet checked in
      const concurrentRequests = Array.from({ length: 5 }, () =>
        request('POST', '/api/v1/attendance-records/mark', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: {
            attendanceSessionId: createdActiveSessionId,
            studentEnrollmentId: enrollmentA2SectionAId,
            status: AttendanceStatus.PRESENT,
            attendanceMethod: AttendanceMethod.FACE_GPS,
          },
        })
      );

      const responses = await Promise.all(concurrentRequests);
      const status201Count = responses.filter((r) => r.status === 201).length;
      const status409Count = responses.filter((r) => r.status === 409).length;

      if (status201Count !== 1) {
        throw new Error(`Expected exactly one 201 success, got ${status201Count}`);
      }
      if (status409Count !== 4) {
        throw new Error(`Expected 4 concurrent requests to receive 409 Conflict, got ${status409Count}`);
      }

      // Save record 2 ID
      const successfulRes = responses.find((r) => r.status === 201);
      createdRecord2Id = successfulRes!.data.data.id;
    });

    await runTest('2.6 Retrieve attendance record by ID (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-records/${createdRecord1Id}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.id !== createdRecord1Id) throw new Error('ID mismatch');
    });

    await runTest('2.7 List attendance records with pagination & filters (200)', async () => {
      const res = await request('GET', '/api/v1/attendance-records', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        query: {
          attendanceSessionId: createdActiveSessionId,
          status: AttendanceStatus.PRESENT,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 2) {
        throw new Error('Expected at least 2 records for this session');
      }
      if (!res.data.pagination) throw new Error('Missing pagination');
    });

    await runTest('2.8 Retrieve records by session (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-records/session/${createdActiveSessionId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length !== 2) {
        throw new Error(`Expected 2 records, got ${res.data.data?.length}`);
      }
    });

    await runTest('2.9 Retrieve student attendance history (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-records/student/${studentA1MemId}`, {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 1) {
        throw new Error('Expected at least 1 record in student history');
      }
    });

    await runTest('2.10 Retrieve offering attendance records (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-records/offering/${offeringDsAId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 2) {
        throw new Error('Expected at least 2 records for offering');
      }
    });

    await runTest('2.11 Retrieve class-wise attendance records (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-records/section/${sectionAId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 2) {
        throw new Error('Expected at least 2 records for section');
      }
    });

    await runTest('2.12 Reject session deletion when attendance records exist (409 Conflict)', async () => {
      const res = await request('DELETE', `/api/v1/attendance-sessions/${createdActiveSessionId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 409) throw new Error(`Expected 409, got ${res.status}`);
    });

    // =========================================================================
    // SECTION 3: MANUAL ATTENDANCE & AUDIT TRAIL
    // =========================================================================
    console.log('\n--- SECTION 3: MANUAL ATTENDANCE & AUDIT TRAIL ---');

    let manualRecordSessionId = '';
    await runTest('3.1 Reject manual attendance mark if user lacks ATTENDANCE_MANUAL_OVERRIDE (403)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/manual', {
        token: tokenStudentA, // Students don't have manual override
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: createdActiveSessionId,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.LATE,
          reason: 'Unauthorized student override attempt',
        },
      });

      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('3.2 Manual attendance marking by teacher for new record creates record & audit log (201)', async () => {
      // Create a fresh session for manual marking
      const now = new Date();
      const sessRes = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Manual Attendance Session ${testSuffix}`,
          sessionDate: now.toISOString(),
          scheduledStart: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
          scheduledEnd: new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
        },
      });
      manualRecordSessionId = sessRes.data.data.id;
      // Start session
      await request('POST', `/api/v1/attendance-sessions/${manualRecordSessionId}/start`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      const res = await request('POST', '/api/v1/attendance-records/manual', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: manualRecordSessionId,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.LATE,
          reason: 'Student arrived 15 minutes late due to traffic',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== AttendanceStatus.LATE) throw new Error('Expected LATE status');
      if (res.data.data.isManuallyMarked !== true) throw new Error('Expected isManuallyMarked = true');
      if (res.data.data.markedByMembershipId !== teacherA1MemId) {
        throw new Error(`Expected markedByMembershipId ${teacherA1MemId}, got ${res.data.data.markedByMembershipId}`);
      }

      // Verify Audit Log was generated
      const auditLog = await prisma.auditLog.findFirst({
        where: {
          institutionId: testInstAId!,
          entityType: 'attendance_records',
          entityId: res.data.data.id,
          action: AuditAction.ATTENDANCE_MARKED,
        },
      });
      if (!auditLog) throw new Error('Expected AuditLog with action ATTENDANCE_MARKED');
    });

    await runTest('3.3 Manual override of existing attendance record updates status & creates ATTENDANCE_CORRECTED audit log (200)', async () => {
      // Override the record created in 3.2 from LATE -> EXCUSED
      const res = await request('POST', '/api/v1/attendance-records/manual', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: manualRecordSessionId,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.EXCUSED,
          reason: 'Medical certificate submitted, excused absence approved',
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== AttendanceStatus.EXCUSED) throw new Error('Expected EXCUSED status');
      if (res.data.data.correctionReason !== 'Medical certificate submitted, excused absence approved') {
        throw new Error('Correction reason not updated');
      }

      // Verify Audit Log was generated with action ATTENDANCE_CORRECTED
      const auditLog = await prisma.auditLog.findFirst({
        where: {
          institutionId: testInstAId!,
          entityType: 'attendance_records',
          entityId: res.data.data.id,
          action: AuditAction.ATTENDANCE_CORRECTED,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!auditLog) throw new Error('Expected AuditLog with action ATTENDANCE_CORRECTED');
      const prev = auditLog.previousState as any;
      const next = auditLog.newState as any;
      if (prev?.status !== AttendanceStatus.LATE) throw new Error(`Expected previous status LATE, got ${prev?.status}`);
      if (next?.status !== AttendanceStatus.EXCUSED) throw new Error(`Expected new status EXCUSED, got ${next?.status}`);
    });

    await runTest('3.4 Manual attendance marking on COMPLETED session succeeds (retroactive attendance) (201)', async () => {
      // Mark Student A2 on the completed session
      const res = await request('POST', '/api/v1/attendance-records/manual', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: createdCompletedSessionId,
          studentEnrollmentId: enrollmentA2SectionAId,
          status: AttendanceStatus.ABSENT,
          reason: 'Marked absent retroactively after session completed',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
      if (res.data.data.status !== AttendanceStatus.ABSENT) throw new Error('Expected ABSENT status');
    });

    // =========================================================================
    // SECTION 4: ATTENDANCE ANALYTICS & SUMMARY MODULE
    // =========================================================================
    console.log('\n--- SECTION 4: ATTENDANCE ANALYTICS & SUMMARY MODULE ---');

    await runTest('4.1 Retrieve student overall attendance percentage & summary (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-analytics/student/${studentA1MemId}/overall`, {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      const summary = res.data.data;
      if (!summary) throw new Error('Missing data summary');
      if (summary.studentMembershipId !== studentA1MemId) throw new Error('Membership mismatch');
      if (typeof summary.overallPercentage !== 'number') throw new Error('overallPercentage must be a number');
      if (summary.totalSessions < 1) throw new Error('Expected totalSessions >= 1');
    });

    await runTest('4.2 Retrieve student subject-wise attendance breakdown (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-analytics/student/${studentA1MemId}/subjects`, {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected array of subject attendance');
      if (res.data.data.length < 1) throw new Error('Expected at least 1 subject offering');
      const item = res.data.data[0];
      if (!item.subjectOfferingId || !item.subjectName || typeof item.percentage !== 'number') {
        throw new Error('Malformed subject attendance item');
      }
    });

    await runTest('4.3 Retrieve class-wise attendance summary (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-analytics/class/${sectionAId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const summary = res.data.data;
      if (summary.classSectionId !== sectionAId) throw new Error('Section ID mismatch');
      if (summary.totalStudents < 2) throw new Error('Expected at least 2 enrolled students');
      if (typeof summary.overallPercentage !== 'number') throw new Error('overallPercentage must be a number');
    });

    await runTest('4.4 Retrieve subject offering attendance summary (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-analytics/offering/${offeringDsAId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const summary = res.data.data;
      if (summary.subjectOfferingId !== offeringDsAId) throw new Error('Offering ID mismatch');
      if (summary.totalSessions < 1) throw new Error('Expected totalSessions >= 1');
      if (typeof summary.averageAttendancePercentage !== 'number') {
        throw new Error('Expected averageAttendancePercentage to be number');
      }
    });

    await runTest('4.5 Retrieve date-range attendance report (200)', async () => {
      const res = await request('GET', '/api/v1/attendance-analytics/date-range', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        query: {
          startDate: '2026-01-01',
          endDate: '2026-12-31',
          subjectOfferingId: offeringDsAId,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected array in report');
    });

    await runTest('4.6 Zero sessions boundary safety: returns 0.0% without division-by-zero errors (200)', async () => {
      // Section B has 0 completed sessions
      const res = await request('GET', `/api/v1/attendance-analytics/class/${sectionBId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.overallPercentage !== 0.0) {
        throw new Error(`Expected 0.0% for section with 0 sessions, got ${res.data.data.overallPercentage}`);
      }
    });

    await runTest('4.7 Date-range rejection when endDate < startDate (400)', async () => {
      const res = await request('GET', '/api/v1/attendance-analytics/date-range', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        query: {
          startDate: '2026-12-31',
          endDate: '2026-01-01',
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // =========================================================================
    // SECTION 5: RBAC & TENANT ISOLATION
    // =========================================================================
    console.log('\n--- SECTION 5: RBAC & TENANT ISOLATION ---');

    await runTest('5.1 Unauthenticated requests rejected across attendance endpoints (401)', async () => {
      const res1 = await request('GET', '/api/v1/attendance-sessions');
      const res2 = await request('GET', '/api/v1/attendance-records');
      const res3 = await request('GET', `/api/v1/attendance-analytics/student/${studentA1MemId}/overall`);

      if (res1.status !== 401 || res2.status !== 401 || res3.status !== 401) {
        throw new Error(`Expected 401 for unauthenticated calls: got ${res1.status}, ${res2.status}, ${res3.status}`);
      }
    });

    await runTest('5.2 Missing tenant context header rejected (400)', async () => {
      const res = await request('GET', '/api/v1/attendance-sessions', {
        token: tokenWithoutInst,
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('5.3 User with no attendance permissions rejected on session creation (403)', async () => {
      const now = new Date();
      const res = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenStaffNoPerm,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          title: 'Unauthorized Session',
          sessionDate: now.toISOString(),
          scheduledStart: now.toISOString(),
          scheduledEnd: new Date(now.getTime() + 60000).toISOString(),
          geofenceLatitude: 12.97,
          geofenceLongitude: 77.59,
        },
      });

      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('5.4 Student denied access to full institutional attendance record list (403)', async () => {
      const res = await request('GET', '/api/v1/attendance-records', {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });

      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('5.5 Cross-tenant session retrieval blocked (404)', async () => {
      // Inst B Admin tries to retrieve Inst A session
      const res = await request('GET', `/api/v1/attendance-sessions/${createdSessionId}`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });

      if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    });

    await runTest('5.6 Cross-tenant record retrieval blocked (404)', async () => {
      // Inst B Admin tries to retrieve Inst A record
      const res = await request('GET', `/api/v1/attendance-records/${createdRecord1Id}`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });

      if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    });

    await runTest('5.7 Cross-tenant analytics query blocked (404)', async () => {
      // Inst B Admin tries to query student analytics for Inst A student
      const res = await request('GET', `/api/v1/attendance-analytics/student/${studentA1MemId}/overall`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });

      if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    });

    await runTest('5.8 Super Admin can access institutional attendance session (200)', async () => {
      const res = await request('GET', `/api/v1/attendance-sessions/${createdSessionId}`, {
        token: tokenSuperAdmin,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.id !== createdSessionId) throw new Error('ID mismatch');
    });

  } finally {
    // -------------------------------------------------------------
    // TEARDOWN & CLEANUP
    // -------------------------------------------------------------
    console.log('\n--- CLEANUP & TEARDOWN ---');

    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      console.log('✓ Test HTTP server stopped.');
    }

    try {
      if (testInstAId) {
        const instA = await prisma.institution.findUnique({ where: { id: testInstAId } });
        if (instA) {
          await prisma.$queryRawUnsafe(`SELECT deprovision_institution('${instA.id}'::uuid, '${instA.slug}');`).catch(() => {});
        }
        console.log(`✓ Inst A ${testInstAId} deprovisioned & cleaned up.`);
      }

      if (testInstBId) {
        const instB = await prisma.institution.findUnique({ where: { id: testInstBId } });
        if (instB) {
          await prisma.$queryRawUnsafe(`SELECT deprovision_institution('${instB.id}'::uuid, '${instB.slug}');`).catch(() => {});
        }
        console.log(`✓ Inst B ${testInstBId} deprovisioned & cleaned up.`);
      }

      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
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
    console.log('🎉 ALL PHASE 3 SLICE 4 ATTENDANCE MANAGEMENT API TESTS PASSED!\n');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
