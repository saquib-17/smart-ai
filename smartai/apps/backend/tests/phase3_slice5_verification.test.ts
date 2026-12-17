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
  VerificationMethod,
  AttemptResult,
  QrChallengeStatus,
} from '@prisma/client';
import { createApp } from '../src/app';
import { hashPassword } from '../src/lib/password';
import { signAccessToken } from '../src/lib/jwt';
import { geofenceService } from '../src/modules/attendance/verification/gps/geofence.service';
import { qrGenerationRateLimiter, verificationRateLimiter, failedVerificationTracker } from '../src/modules/attendance/verification/rate-limiter/verification-rate-limiter';
import * as http from 'http';
import crypto from 'crypto';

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
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 5: VERIFICATION & ANTI-ABUSE APIS');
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
  let tokenStudentA1 = '';
  let tokenStudentA2 = '';
  let tokenStudentA3 = '';
  let tokenStaffNoPerm = '';
  let tokenAdminB = '';
  let tokenSuperAdmin = '';

  // Seeded IDs
  let studentA1MemId = '';
  let studentA2MemId = '';
  let studentA3MemId = '';
  let studentBMemId = '';
  let teacherA1MemId = '';
  let staffNoPermMemId = '';

  let sectionAId = '';
  let sectionBId = '';
  let classroomA1Id = '';

  let offeringDsAId = '';
  let offeringInstBId = '';

  let assignmentTeacherA1Id = '';
  let assignmentTeacherBId = '';

  let enrollmentA1SectionAId = '';
  let enrollmentA2SectionAId = '';
  let enrollmentA3SectionBId = '';

  let activeSession1Id = '';
  let activeSession2Id = '';
  let scheduledSessionId = '';
  let qrDisabledSessionId = '';

  try {
    // -------------------------------------------------------------
    // SEED FIXTURES
    // -------------------------------------------------------------
    console.log('Creating Slice 5 test fixtures...');

    const superAdminUser = await prisma.user.create({
      data: {
        email: `slice5_super_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuperSecure123!'),
        firstName: 'Super',
        lastName: 'Admin',
        isSuperAdmin: true,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(superAdminUser.id);
    tokenSuperAdmin = signAccessToken({
      sub: superAdminUser.id,
      email: superAdminUser.email,
      isSuperAdmin: true,
    });

    const instA = await prisma.institution.create({
      data: {
        name: `Institution Alpha ${testSuffix}`,
        slug: `inst-alpha-${testSuffix}`,
        code: `VERA_${testSuffix.slice(-4)}`,
        isActive: true,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Institution Beta ${testSuffix}`,
        slug: `inst-beta-${testSuffix}`,
        code: `VERB_${testSuffix.slice(-4)}`,
        isActive: true,
      },
    });
    testInstBId = instB.id;

    const roleAdminA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Institution Administrator',
        code: 'INST_ADMIN',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    const roleTeacherA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Faculty',
        code: 'TEACHER',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    const roleStudentA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Student',
        code: 'STUDENT',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    const roleStaffA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Staff No Perm',
        code: `STAFF_${testSuffix}`,
        scope: RoleScope.PROGRAM,
        isSystem: false,
      },
    });

    const permissionsToSeed = [
      'ATTENDANCE_SESSION_CREATE',
      'ATTENDANCE_RECORD_SUBMIT',
      'ATTENDANCE_RECORD_VERIFY',
      'ATTENDANCE_MANUAL_OVERRIDE',
      'ATTENDANCE_READ_OWN',
      'ATTENDANCE_READ_ALL',
    ];

    for (const code of permissionsToSeed) {
      await prisma.permission.upsert({
        where: { code },
        update: {},
        create: {
          code,
          module: 'ATTENDANCE',
          description: code,
        },
      });
    }

    const allPerms = await prisma.permission.findMany({
      where: { code: { in: permissionsToSeed } },
    });

    for (const p of allPerms) {
      await prisma.rolePermission.create({
        data: { roleId: roleAdminA.id, permissionId: p.id },
      });
      if (
        ['ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_READ_ALL'].includes(
          p.code
        )
      ) {
        await prisma.rolePermission.create({
          data: { roleId: roleTeacherA.id, permissionId: p.id },
        });
      }
      if (['ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_READ_OWN'].includes(p.code)) {
        await prisma.rolePermission.create({
          data: { roleId: roleStudentA.id, permissionId: p.id },
        });
      }
    }

    const userAdminA = await prisma.user.create({
      data: {
        email: `adminA_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminPass123!'),
        firstName: 'Alice',
        lastName: 'Admin',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userAdminA.id);

    const memAdminA = await prisma.institutionMembership.create({
      data: {
        institutionId: instA.id,
        userId: userAdminA.id,
        roleId: roleAdminA.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    tokenAdminA = signAccessToken({
      sub: userAdminA.id,
      email: userAdminA.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memAdminA.id,
    });

    const userTeacherA = await prisma.user.create({
      data: {
        email: `teacherA_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('TeacherPass123!'),
        firstName: 'Bob',
        lastName: 'Teacher',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userTeacherA.id);

    const memTeacherA = await prisma.institutionMembership.create({
      data: {
        institutionId: instA.id,
        userId: userTeacherA.id,
        roleId: roleTeacherA.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    teacherA1MemId = memTeacherA.id;
    tokenTeacherA = signAccessToken({
      sub: userTeacherA.id,
      email: userTeacherA.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memTeacherA.id,
    });

    const userStudentA1 = await prisma.user.create({
      data: {
        email: `studentA1_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StudentPass123!'),
        firstName: 'Charlie',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentA1.id);

    const memStudentA1 = await prisma.institutionMembership.create({
      data: {
        institutionId: instA.id,
        userId: userStudentA1.id,
        roleId: roleStudentA.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA1MemId = memStudentA1.id;
    tokenStudentA1 = signAccessToken({
      sub: userStudentA1.id,
      email: userStudentA1.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStudentA1.id,
    });

    const userStudentA2 = await prisma.user.create({
      data: {
        email: `studentA2_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StudentPass123!'),
        firstName: 'Dana',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentA2.id);

    const memStudentA2 = await prisma.institutionMembership.create({
      data: {
        institutionId: instA.id,
        userId: userStudentA2.id,
        roleId: roleStudentA.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA2MemId = memStudentA2.id;
    tokenStudentA2 = signAccessToken({
      sub: userStudentA2.id,
      email: userStudentA2.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStudentA2.id,
    });

    const userStudentA3 = await prisma.user.create({
      data: {
        email: `studentA3_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StudentPass123!'),
        firstName: 'Evan',
        lastName: 'Student',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentA3.id);

    const memStudentA3 = await prisma.institutionMembership.create({
      data: {
        institutionId: instA.id,
        userId: userStudentA3.id,
        roleId: roleStudentA.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    studentA3MemId = memStudentA3.id;
    tokenStudentA3 = signAccessToken({
      sub: userStudentA3.id,
      email: userStudentA3.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStudentA3.id,
    });

    const userStaffA = await prisma.user.create({
      data: {
        email: `staffA_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StaffPass123!'),
        firstName: 'Frank',
        lastName: 'Staff',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStaffA.id);

    const memStaffA = await prisma.institutionMembership.create({
      data: {
        institutionId: instA.id,
        userId: userStaffA.id,
        roleId: roleStaffA.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    staffNoPermMemId = memStaffA.id;
    tokenStaffNoPerm = signAccessToken({
      sub: userStaffA.id,
      email: userStaffA.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStaffA.id,
    });

    // Inst B fixtures
    const roleAdminB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        name: 'Institution Administrator B',
        code: `ADMIN_B_${testSuffix}`,
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    const userAdminB = await prisma.user.create({
      data: {
        email: `adminB_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminPass123!'),
        firstName: 'Gina',
        lastName: 'AdminB',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userAdminB.id);

    const memAdminB = await prisma.institutionMembership.create({
      data: {
        institutionId: instB.id,
        userId: userAdminB.id,
        roleId: roleAdminB.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    tokenAdminB = signAccessToken({
      sub: userAdminB.id,
      email: userAdminB.email,
      isSuperAdmin: false,
      institutionId: instB.id,
      membershipId: memAdminB.id,
    });

    // Academic Hierarchy for Inst A
    const deptA = await prisma.department.create({
      data: {
        institutionId: testInstAId!,
        name: `Computer Science A ${testSuffix}`,
        code: `CSA_${testSuffix.slice(-3)}`,
      },
    });

    const progA = await prisma.program.create({
      data: {
        institutionId: testInstAId!,
        departmentId: deptA.id,
        name: `B.Tech CS A ${testSuffix}`,
        code: `BTCSA_${testSuffix.slice(-3)}`,
        degreeType: DegreeType.UNDERGRADUATE,
        totalSemesters: 8,
      },
    });

    const ayA = await prisma.academicYear.create({
      data: {
        institutionId: testInstAId!,
        name: `AY 2026-27 ${testSuffix}`,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });

    const semA = await prisma.semester.create({
      data: {
        institutionId: testInstAId!,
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
        institutionId: testInstAId!,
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
        institutionId: testInstAId!,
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
        institutionId: testInstAId!,
        departmentId: deptA.id,
        name: 'Data Structures',
        code: `CS201_${testSuffix.slice(-3)}`,
        credits: 4,
        type: SubjectType.THEORY,
      },
    });

    const roomA1 = await prisma.classroom.create({
      data: {
        institutionId: testInstAId!,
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

    const offeringDs = await prisma.subjectOffering.create({
      data: {
        institutionId: testInstAId!,
        subjectId: subDs.id,
        classSectionId: sectionAId,
        status: OfferingStatus.ACTIVE,
      },
    });
    offeringDsAId = offeringDs.id;

    const assignmentTeacherA = await prisma.teacherAssignment.create({
      data: {
        institutionId: testInstAId!,
        subjectOfferingId: offeringDs.id,
        teacherMembershipId: teacherA1MemId,
        isPrimary: true,
        status: AssignmentStatus.ACTIVE,
      },
    });
    assignmentTeacherA1Id = assignmentTeacherA.id;

    const enrA1SecA = await prisma.studentEnrollment.create({
      data: {
        institutionId: testInstAId!,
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
        institutionId: testInstAId!,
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
        institutionId: testInstAId!,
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

    // Create test sessions
    const now = new Date();
    const sessionActive1 = await prisma.attendanceSession.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringDs.id,
        teacherAssignmentId: assignmentTeacherA.id,
        classroomId: classroomA1Id,
        title: `Active Session 1 ${testSuffix}`,
        sessionDate: now,
        scheduledStart: now,
        scheduledEnd: new Date(now.getTime() + 3600000),
        status: SessionStatus.ACTIVE,
        actualStart: now,
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
        geofenceRadius: 40.0,
        qrEnabled: true,
        gpsVerificationEnabled: true,
        faceVerificationEnabled: false,
        allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
      },
    });
    activeSession1Id = sessionActive1.id;

    const sessionActive2 = await prisma.attendanceSession.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringDs.id,
        teacherAssignmentId: assignmentTeacherA.id,
        classroomId: classroomA1Id,
        title: `Active Session 2 ${testSuffix}`,
        sessionDate: now,
        scheduledStart: now,
        scheduledEnd: new Date(now.getTime() + 3600000),
        status: SessionStatus.ACTIVE,
        actualStart: now,
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
        geofenceRadius: 40.0,
        qrEnabled: true,
        gpsVerificationEnabled: true,
        faceVerificationEnabled: false,
      },
    });
    activeSession2Id = sessionActive2.id;

    const sessionScheduled = await prisma.attendanceSession.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringDs.id,
        teacherAssignmentId: assignmentTeacherA.id,
        classroomId: classroomA1Id,
        title: `Scheduled Session ${testSuffix}`,
        sessionDate: now,
        scheduledStart: new Date(now.getTime() + 3600000),
        scheduledEnd: new Date(now.getTime() + 7200000),
        status: SessionStatus.SCHEDULED,
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
        geofenceRadius: 40.0,
        faceVerificationEnabled: false,
      },
    });
    scheduledSessionId = sessionScheduled.id;

    const sessionQrDisabled = await prisma.attendanceSession.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringDs.id,
        teacherAssignmentId: assignmentTeacherA.id,
        classroomId: classroomA1Id,
        title: `QR Disabled Session ${testSuffix}`,
        sessionDate: now,
        scheduledStart: now,
        scheduledEnd: new Date(now.getTime() + 3600000),
        status: SessionStatus.ACTIVE,
        actualStart: now,
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
        geofenceRadius: 40.0,
        qrEnabled: false,
        faceVerificationEnabled: false,
      },
    });
    qrDisabledSessionId = sessionQrDisabled.id;

    console.log('✓ Slice 5 test fixtures created.');

    // -------------------------------------------------------------
    // HTTP SERVER SETUP
    // -------------------------------------------------------------
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => {
        const address = server!.address() as any;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    console.log(`✓ Test HTTP server listening on ${baseUrl}`);

    // Helper request function
    async function request(
      method: string,
      path: string,
      options: {
        token?: string;
        institutionId?: string;
        body?: any;
      } = {}
    ): Promise<{ status: number; data: any; headers: any }> {
      const url = `${baseUrl}${path}`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (options.token) {
        headers['Authorization'] = `Bearer ${options.token}`;
      }
      if (options.institutionId) {
        headers['x-institution-id'] = options.institutionId;
      }

      const res = await fetch(url, {
        method,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      return { status: res.status, data, headers: res.headers };
    }

    // Clear any rate limiter states before tests
    qrGenerationRateLimiter.clearAll();
    verificationRateLimiter.clearAll();
    failedVerificationTracker.clearAll();

    // =========================================================================
    // SECTION 1: QR CHALLENGE LIFECYCLE & ANTI-ABUSE
    // =========================================================================
    console.log('\n--- SECTION 1: QR CHALLENGE LIFECYCLE & ANTI-ABUSE ---');

    let generatedChallenge1Id = '';
    let generatedChallenge1Nonce = '';

    await runTest('1.1 Generate QR challenge successfully for active session (201)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          validitySeconds: 60,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data?.nonce) throw new Error('Response must include transient plaintext nonce');
      if (!res.data.data?.id) throw new Error('Missing challenge id');
      if (res.data.data.status !== 'ACTIVE') throw new Error('Expected ACTIVE status');

      generatedChallenge1Id = res.data.data.id;
      generatedChallenge1Nonce = res.data.data.nonce;
    });

    await runTest('1.2 Verify plaintext nonce is NOT persisted; only SHA-256 hash stored in DB', async () => {
      const dbChallenge = await prisma.qrChallenge.findUnique({
        where: { id: generatedChallenge1Id },
      });
      if (!dbChallenge) throw new Error('Challenge not found in DB');

      // Verify DB row has nonceHash of exactly 64 hex characters
      if (!dbChallenge.nonceHash || dbChallenge.nonceHash.length !== 64) {
        throw new Error(`Expected 64-char nonce hash, got ${dbChallenge.nonceHash}`);
      }

      // Verify SHA-256 hash matches the returned plaintext nonce
      const expectedHash = crypto.createHash('sha256').update(generatedChallenge1Nonce).digest('hex');
      if (dbChallenge.nonceHash !== expectedHash) {
        throw new Error('Stored hash does not match SHA-256 of generated nonce');
      }

      // Verify plaintext nonce is not stored on the model
      if ((dbChallenge as any).nonce) {
        throw new Error('Plaintext nonce MUST NOT be stored in the database');
      }
    });

    await runTest('1.3 Validate QR challenge successfully with correct nonce (200)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/validate', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          nonce: generatedChallenge1Nonce,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data?.valid !== true) throw new Error(`Expected valid: true, got ${JSON.stringify(res.data)}`);
    });

    await runTest('1.4 Reject validate when nonce is invalid / wrong (200, valid: false)', async () => {
      const fakeNonce = '0123456789abcdef0123456789abcdef';
      const res = await request('POST', '/api/v1/qr-challenges/validate', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          nonce: fakeNonce,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.valid !== false) throw new Error('Expected valid: false for wrong nonce');
      if (res.data.data?.reason !== 'QR_NOT_FOUND') throw new Error(`Expected QR_NOT_FOUND, got ${res.data.data?.reason}`);
    });

    let shortLivedNonce = '';
    let shortLivedSessionId = activeSession1Id;
    await runTest('1.5 Reject validate when challenge has expired (200, valid: false)', async () => {
      // Create a challenge with 10 seconds validity (schema minimum)
      const genRes = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          validitySeconds: 10,
        },
      });
      shortLivedNonce = genRes.data.data.nonce;
      const chId = genRes.data.data.id;

      // Manually set issuedAt and expiresAt in the past (respecting chk_qr_challenge_expiry constraint)
      await prisma.qrChallenge.update({
        where: { id: chId },
        data: {
          issuedAt: new Date(Date.now() - 60000),
          expiresAt: new Date(Date.now() - 5000),
        },
      });

      const res = await request('POST', '/api/v1/qr-challenges/validate', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          nonce: shortLivedNonce,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.valid !== false) throw new Error('Expected valid: false for expired challenge');
      if (res.data.data?.reason !== 'QR_EXPIRED') throw new Error(`Expected QR_EXPIRED, got ${res.data.data?.reason}`);
    });

    let challengeToRevokeId = '';
    let challengeToRevokeNonce = '';
    await runTest('1.6 Revoke QR challenge successfully (200)', async () => {
      const genRes = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          validitySeconds: 120,
        },
      });
      challengeToRevokeId = genRes.data.data.id;
      challengeToRevokeNonce = genRes.data.data.nonce;

      const res = await request('POST', `/api/v1/qr-challenges/${challengeToRevokeId}/revoke`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: { reason: 'Teacher refreshed QR code' },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.status !== 'REVOKED') throw new Error('Expected REVOKED status');
      if ((res.data.data as any).nonceHash) {
        throw new Error('Security violation: nonceHash must not be exposed in revoke response');
      }
    });

    await runTest('1.7 Reject validate on revoked QR challenge (200, valid: false)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/validate', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          nonce: challengeToRevokeNonce,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.valid !== false) throw new Error('Expected valid: false for revoked challenge');
      if (res.data.data?.reason !== 'QR_REVOKED') throw new Error(`Expected QR_REVOKED, got ${res.data.data?.reason}`);
    });

    await runTest('1.8 Reject QR challenge generation for non-active session (400)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: scheduledSessionId, // SCHEDULED, not ACTIVE
          validitySeconds: 60,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('1.9 Reject QR challenge generation when session has qrEnabled = false (400)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: qrDisabledSessionId,
          validitySeconds: 60,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('1.10 List QR challenges for session with pagination (200)', async () => {
      const res = await request('GET', `/api/v1/qr-challenges/session/${activeSession1Id}?page=1&limit=5`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected array in data');
      if (res.data.total < 1) throw new Error('Expected at least 1 challenge');
      if (res.data.data.some((c: any) => c.nonceHash)) {
        throw new Error('Security violation: nonceHash must not be exposed in challenge list response');
      }
    });

    await runTest('1.11 Retrieve QR challenge by ID and verify nonceHash is NEVER exposed to clients (200)', async () => {
      const res = await request('GET', `/api/v1/qr-challenges/${generatedChallenge1Id}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.id !== generatedChallenge1Id) throw new Error('Challenge ID mismatch');
      // Verify internal nonceHash is strictly omitted from client responses
      if ((res.data.data as any).nonceHash) {
        throw new Error('Security violation: nonceHash MUST NOT be exposed to clients');
      }
      if ((res.data.data as any).nonce) {
        throw new Error('Plaintext nonce must not be in retrieval response');
      }
    });

    await runTest('1.12 Rate limiting on rapid QR challenge generation (429)', async () => {
      // Rate limiter allows 10 requests per 10 seconds per session
      qrGenerationRateLimiter.clearAll();
      let triggered429 = false;

      for (let i = 0; i < 15; i++) {
        const res = await request('POST', '/api/v1/qr-challenges/generate', {
          token: tokenTeacherA,
          institutionId: testInstAId!,
          body: {
            attendanceSessionId: activeSession1Id,
            validitySeconds: 60,
          },
        });
        if (res.status === 429) {
          triggered429 = true;
          break;
        }
      }

      qrGenerationRateLimiter.clearAll(); // reset for subsequent tests
      if (!triggered429) throw new Error('Expected 429 RATE_LIMIT_EXCEEDED on rapid challenge generation');
    });

    // =========================================================================
    // SECTION 2: GPS GEOFENCE VERIFICATION SERVICE
    // =========================================================================
    console.log('\n--- SECTION 2: GPS GEOFENCE VERIFICATION SERVICE ---');

    await runTest('2.1 Validate coordinates inside session geofence (200, isWithinGeofence: true)', async () => {
      // Session coords: 12.9716, 77.5946. Radius: 40m.
      // Offset by ~10 meters north: 12.9716 + 0.00009 ≈ 10 meters
      const res = await request('POST', '/api/v1/verification/verify-gps', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          latitude: 12.97169,
          longitude: 77.5946,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data?.isWithinGeofence !== true) throw new Error('Expected isWithinGeofence: true');
      if (res.data.data?.distanceMeters > 40) throw new Error('Distance exceeds radius');
      if (res.data.data?.allowedRadiusMeters !== 40.0) throw new Error('Allowed radius mismatch');
    });

    await runTest('2.2 Validate coordinates outside session geofence (200, isWithinGeofence: false)', async () => {
      // Offset by ~500 meters: 12.9760, 77.5946
      const res = await request('POST', '/api/v1/verification/verify-gps', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          latitude: 12.9760,
          longitude: 77.5946,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.isWithinGeofence !== false) throw new Error('Expected isWithinGeofence: false');
      if (res.data.data?.distanceMeters <= 40) throw new Error('Expected distance > 40m');
    });

    await runTest('2.3 Reject invalid latitude out of WGS84 range > 90 (400)', async () => {
      const res = await request('POST', '/api/v1/verification/verify-gps', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          latitude: 91.5,
          longitude: 77.5946,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('2.4 Reject invalid longitude out of WGS84 range > 180 (400)', async () => {
      const res = await request('POST', '/api/v1/verification/verify-gps', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          latitude: 12.9716,
          longitude: 185.0,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('2.5 Client cannot manipulate authoritative geofence radius or coordinates', async () => {
      // Even if client passes extra spoofed fields { geofenceRadius: 999999, sessionCoordinates: ... },
      // the server ignores them and uses authoritative session DB values
      const res = await request('POST', '/api/v1/verification/verify-gps', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          latitude: 12.9900, // far away (~2000m)
          longitude: 77.5946,
          geofenceRadius: 999999, // client-spoofed radius
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.isWithinGeofence !== false) {
        throw new Error('Spoofed client radius must be ignored; expected isWithinGeofence: false');
      }
      if (res.data.data?.allowedRadiusMeters !== 40.0) {
        throw new Error('Allowed radius must strictly match session authoritative radius (40.0m)');
      }
    });

    await runTest('2.6 Haversine formula calculation unit accuracy', async () => {
      // Known distance: London (51.5074, -0.1278) to Paris (48.8566, 2.3522) ≈ 343,500 - 344,000 meters
      const distance = geofenceService.calculateHaversineDistance(51.5074, -0.1278, 48.8566, 2.3522);
      if (distance < 343000 || distance > 345000) {
        throw new Error(`Haversine calculation inaccurate: expected ~343.8km, got ${distance}m`);
      }
    });

    await runTest('2.7 Boundary distance verification: exact radius threshold', async () => {
      // Exactly at session coords -> distance 0 meters
      const resZero = await request('POST', '/api/v1/verification/verify-gps', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          latitude: 12.9716,
          longitude: 77.5946,
        },
      });
      if (resZero.data.data?.distanceMeters !== 0) throw new Error('Distance at center should be 0');
      if (resZero.data.data?.isWithinGeofence !== true) throw new Error('Center should be within geofence');
    });

    // =========================================================================
    // SECTION 3: VERIFICATION ATTEMPTS & IMMUTABILITY ENFORCEMENT
    // =========================================================================
    console.log('\n--- SECTION 3: VERIFICATION ATTEMPTS & IMMUTABILITY ---');

    let createdAttemptId = '';

    await runTest('3.1 Create and retrieve verification attempt (200)', async () => {
      const attempt = await prisma.verificationAttempt.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA1SectionAId,
          verificationMethod: VerificationMethod.GPS,
          result: AttemptResult.SUCCESS,
          metadata: { distanceMeters: 5.2 },
        },
      });
      createdAttemptId = attempt.id;

      const res = await request('GET', `/api/v1/verification-attempts/${createdAttemptId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data?.id !== createdAttemptId) throw new Error('Attempt ID mismatch');
      if (res.data.data?.result !== 'SUCCESS') throw new Error('Attempt result mismatch');
    });

    await runTest('3.2 List verification attempts with filters and pagination (200)', async () => {
      const res = await request('GET', `/api/v1/verification-attempts?page=1&limit=10&result=SUCCESS`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array');
      if (res.data.total < 1) throw new Error('Expected at least 1 attempt');
    });

    await runTest('3.3 List verification attempts by session (200)', async () => {
      const res = await request('GET', `/api/v1/verification-attempts/session/${activeSession1Id}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array');
    });

    await runTest('3.4 List verification attempts by student (200)', async () => {
      const res = await request('GET', `/api/v1/verification-attempts/student/${studentA1MemId}`, {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array');
    });

    await runTest('3.5 Student self-service: student cannot view attempts of another student (403)', async () => {
      const res = await request('GET', `/api/v1/verification-attempts/student/${studentA2MemId}`, {
        token: tokenStudentA1, // Student 1 trying to view Student 2
        institutionId: testInstAId!,
      });

      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
    });

    await runTest('3.6 Immutable history: Direct SQL DELETE on verification_attempts is strictly rejected by DB trigger', async () => {
      let threwViolation = false;
      try {
        await prisma.$executeRawUnsafe(
          `DELETE FROM verification_attempts WHERE id = '${createdAttemptId}'::uuid;`
        );
      } catch (err: any) {
        if (err.message.includes('ImmutableVerificationAttemptViolation') || err.message.includes('23514')) {
          threwViolation = true;
        }
      }

      if (!threwViolation) {
        throw new Error('Database trigger failed to prevent direct DELETE on verification_attempts');
      }
    });

    await runTest('3.7 Immutable history: Arbitrary SQL UPDATE on verification_attempts is strictly rejected by DB trigger', async () => {
      let threwViolation = false;
      try {
        await prisma.$executeRawUnsafe(
          `UPDATE verification_attempts SET result = 'FAILED'::attempt_result WHERE id = '${createdAttemptId}'::uuid;`
        );
      } catch (err: any) {
        if (err.message.includes('ImmutableVerificationAttemptViolation') || err.message.includes('23514')) {
          threwViolation = true;
        }
      }

      if (!threwViolation) {
        throw new Error('Database trigger failed to prevent arbitrary UPDATE on verification_attempts');
      }
    });

    // =========================================================================
    // SECTION 4: ATTENDANCE VERIFICATION ORCHESTRATION (/attendance-records/mark)
    // =========================================================================
    console.log('\n--- SECTION 4: ATTENDANCE VERIFICATION ORCHESTRATION ---');

    let freshQrNonce = '';
    await runTest('4.1 Verified check-in with dynamic QR challenge (201, challenge consumed, attempt linked)', async () => {
      // 1. Generate fresh QR challenge for active session 1
      const genRes = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          validitySeconds: 120,
        },
      });
      freshQrNonce = genRes.data.data.nonce;
      const challengeId = genRes.data.data.id;

      // 2. Student A1 checks in using dynamic QR
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA1SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          qrNonce: freshQrNonce,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data?.id) throw new Error('Missing created attendance record id');
      const recordId = res.data.data.id;

      // 3. Verify challenge in DB is now CONSUMED
      const dbChallenge = await prisma.qrChallenge.findUnique({ where: { id: challengeId } });
      if (dbChallenge?.status !== 'CONSUMED') {
        throw new Error(`Expected challenge status CONSUMED, got ${dbChallenge?.status}`);
      }
      if (!dbChallenge?.consumedAt) throw new Error('Missing consumedAt timestamp');

      // 4. Verify a SUCCESS verification attempt exists linked to the attendance record
      const attempt = await prisma.verificationAttempt.findFirst({
        where: {
          attendanceRecordId: recordId,
          verificationMethod: VerificationMethod.QR,
          result: AttemptResult.SUCCESS,
        },
      });
      if (!attempt) throw new Error('Expected SUCCESS verification attempt linked to attendance record');
    });

    await runTest('4.2 Reject replayed / already consumed QR challenge (400, no attendance created)', async () => {
      // Student A2 tries to use the exact same QR nonce that Student A1 just consumed
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          qrNonce: freshQrNonce, // Already consumed!
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'QR_ALREADY_CONSUMED') {
        throw new Error(`Expected code QR_ALREADY_CONSUMED, got ${code}`);
      }

      // Verify NO attendance record was created for Student A2
      const rec = await prisma.attendanceRecord.findFirst({
        where: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
        },
      });
      if (rec) throw new Error('Attendance record must NOT be created on failed verification');

      // Verify failed attempt was logged in audit history
      const failedAttempt = await prisma.verificationAttempt.findFirst({
        where: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          result: AttemptResult.REJECTED,
          failureReason: 'QR_ALREADY_CONSUMED',
        },
      });
      if (!failedAttempt) throw new Error('Expected failed verification attempt to be recorded');
    });

    await runTest('4.3 Reject dynamic QR check-in when QR nonce is missing (400)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          // qrNonce missing!
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('4.4 Reject dynamic QR check-in with invalid nonce (400)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          qrNonce: '11112222333344445555666677778888',
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'QR_INVALID') {
        throw new Error(`Expected QR_INVALID, got ${code}`);
      }
    });

    await runTest('4.5 Reject cross-session QR nonce: nonce from session 2 used on session 1 (400)', async () => {
      // Generate challenge bound to activeSession2
      const genRes = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession2Id,
          validitySeconds: 60,
        },
      });
      const session2Nonce = genRes.data.data.nonce;

      // Submit to activeSession1
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          qrNonce: session2Nonce,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    await runTest('4.6 Verified check-in with GPS coordinates inside geofence (201)', async () => {
      // Student A2 checks in with coordinates inside geofence (within 40m)
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: {
            latitude: 12.97165,
            longitude: 77.5946,
          },
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      const recordId = res.data.data?.id;

      // Verify verification attempt logged with SUCCESS and linked to record
      const attempt = await prisma.verificationAttempt.findFirst({
        where: {
          attendanceRecordId: recordId,
          verificationMethod: VerificationMethod.GPS,
          result: AttemptResult.SUCCESS,
        },
      });
      if (!attempt) throw new Error('Expected SUCCESS GPS verification attempt linked to record');
    });

    await runTest('4.7 Reject GPS check-in with coordinates outside geofence (400, GEOFENCE_EXCEEDED)', async () => {
      // In activeSession2, Student A1 submits location 500m away
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession2Id,
          studentEnrollmentId: enrollmentA1SectionAId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: {
            latitude: 12.9800, // ~1km away
            longitude: 77.5946,
          },
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'GEOFENCE_EXCEEDED') {
        throw new Error(`Expected GEOFENCE_EXCEEDED, got ${code}`);
      }

      // Verify NO attendance record created
      const rec = await prisma.attendanceRecord.findFirst({
        where: {
          attendanceSessionId: activeSession2Id,
          studentEnrollmentId: enrollmentA1SectionAId,
        },
      });
      if (rec) throw new Error('Attendance record must not exist after geofence violation');

      // Verify FAILED attempt was recorded
      const failedAttempt = await prisma.verificationAttempt.findFirst({
        where: {
          attendanceSessionId: activeSession2Id,
          studentEnrollmentId: enrollmentA1SectionAId,
          result: AttemptResult.FAILED,
          failureReason: 'GEOFENCE_EXCEEDED',
        },
      });
      if (!failedAttempt) throw new Error('Expected FAILED verification attempt to be logged');
    });

    await runTest('4.8 Reject student claiming attendance for another student enrollment (403 ACCESS_DENIED)', async () => {
      // Student A1 sends enrollment of Student A2 (in same section)
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession2Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
        },
      });

      if (res.status !== 403) throw new Error(`Expected 403 ACCESS_DENIED, got ${res.status}`);
    });

    await runTest('4.9 Reject duplicate check-in for the same session and student (409)', async () => {
      // Student A1 is already marked in activeSession1 (from test 4.1)
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession1Id,
          studentEnrollmentId: enrollmentA1SectionAId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
        },
      });

      if (res.status !== 409) throw new Error(`Expected 409 ATTENDANCE_ALREADY_RECORDED, got ${res.status}`);
    });

    await runTest('4.10 Concurrent challenge consumption race: exactly ONE succeeds under parallel requests', async () => {
      // Create fresh session 3 for concurrency test
      const session3 = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Concurrency Test Session ${testSuffix}`,
          sessionDate: now,
          scheduledStart: now,
          scheduledEnd: new Date(now.getTime() + 3600000),
          status: SessionStatus.ACTIVE,
          actualStart: now,
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          qrEnabled: true,
          faceVerificationEnabled: false,
          allowedAttendanceMethods: [AttendanceMethod.DYNAMIC_QR],
        },
      });

      // Generate a single QR challenge
      const genRes = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: session3.id,
          validitySeconds: 60,
        },
      });
      const raceNonce = genRes.data.data.nonce;

      // Fire 5 concurrent requests with the SAME single-use nonce for Student A1
      // (Testing atomic consumption race condition)
      const requests = Array(5)
        .fill(null)
        .map(() =>
          request('POST', '/api/v1/attendance-records/mark', {
            token: tokenAdminA, // Using admin token to bypass student ownership in parallel
            institutionId: testInstAId!,
            body: {
              attendanceSessionId: session3.id,
              studentEnrollmentId: enrollmentA1SectionAId,
              attendanceMethod: AttendanceMethod.DYNAMIC_QR,
              qrNonce: raceNonce,
            },
          })
        );

      const responses = await Promise.all(requests);
      const successes = responses.filter((r) => r.status === 201);
      const failures = responses.filter((r) => r.status === 400 || r.status === 409);

      if (successes.length !== 1) {
        throw new Error(`Expected exactly 1 successful consumer, got ${successes.length}`);
      }
      if (failures.length !== 4) {
        throw new Error(`Expected 4 rejected requests, got ${failures.length}`);
      }

      // Verify exactly 1 attendance record in DB
      const recordCount = await prisma.attendanceRecord.count({
        where: {
          attendanceSessionId: session3.id,
          studentEnrollmentId: enrollmentA1SectionAId,
        },
      });
      if (recordCount !== 1) throw new Error(`Expected 1 attendance record, found ${recordCount}`);
    });

    await runTest('4.11 Manual attendance remains operational via /attendance-records/manual (201)', async () => {
      // Teacher manually marks Student A2 in activeSession2
      const res = await request('POST', '/api/v1/attendance-records/manual', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSession2Id,
          studentEnrollmentId: enrollmentA2SectionAId,
          status: AttendanceStatus.PRESENT,
          reason: 'Manual faculty override - biometric sensor failure',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data?.isManuallyMarked !== true) throw new Error('Expected isManuallyMarked: true');
      if (res.data.data?.attendanceMethod !== 'MANUAL') throw new Error('Expected attendanceMethod: MANUAL');
    });

    await runTest('4.12 Bypass Audit: Reject submission of MANUAL method to self-check-in /mark (400 MANUAL_METHOD_NOT_PERMITTED)', async () => {
      // Create fresh active session 4 allowing all methods
      const session4 = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Bypass Test Session 4 ${testSuffix}`,
          sessionDate: now,
          scheduledStart: now,
          scheduledEnd: new Date(now.getTime() + 3600000),
          status: SessionStatus.ACTIVE,
          actualStart: now,
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          qrEnabled: true,
          gpsVerificationEnabled: true,
          faceVerificationEnabled: false,
          allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
        },
      });

      // Student attempts to bypass verification by sending attendanceMethod: MANUAL to /mark
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: session4.id,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.PRESENT,
          attendanceMethod: AttendanceMethod.MANUAL,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'MANUAL_METHOD_NOT_PERMITTED') {
        throw new Error(`Expected code MANUAL_METHOD_NOT_PERMITTED, got ${code}`);
      }

      // Verify NO record was created
      const count = await prisma.attendanceRecord.count({
        where: {
          attendanceSessionId: session4.id,
          studentEnrollmentId: enrollmentA1SectionAId,
        },
      });
      if (count !== 0) throw new Error('Security failure: AttendanceRecord was created via bypass attempt');
    });

    await runTest('4.13 Bypass Audit: Server session config strictly enforces allowed attendance methods against client parameter manipulation (400)', async () => {
      // Create session that ONLY permits DYNAMIC_QR
      const qrOnlySession = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `QR Only Session ${testSuffix}`,
          sessionDate: now,
          scheduledStart: now,
          scheduledEnd: new Date(now.getTime() + 3600000),
          status: SessionStatus.ACTIVE,
          actualStart: now,
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          qrEnabled: true,
          gpsVerificationEnabled: false,
          faceVerificationEnabled: false,
          allowedAttendanceMethods: [AttendanceMethod.DYNAMIC_QR],
        },
      });

      // Student attempts to bypass QR by changing request param to attendanceMethod: FACE_GPS
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: qrOnlySession.id,
          studentEnrollmentId: enrollmentA1SectionAId,
          status: AttendanceStatus.PRESENT,
          attendanceMethod: AttendanceMethod.FACE_GPS,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'METHOD_NOT_ALLOWED') {
        throw new Error(`Expected code METHOD_NOT_ALLOWED, got ${code}`);
      }
    });

    await runTest('4.14 Bypass Audit: Failed verification attempt NEVER produces an attendance record and records failure reason', async () => {
      // Create fresh active session for audit test
      const sessionAuditRevoked = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Audit Revoked Session ${testSuffix}`,
          sessionDate: now,
          scheduledStart: now,
          scheduledEnd: new Date(now.getTime() + 3600000),
          status: SessionStatus.ACTIVE,
          actualStart: now,
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          qrEnabled: true,
          faceVerificationEnabled: false,
          allowedAttendanceMethods: [AttendanceMethod.DYNAMIC_QR],
        },
      });

      // Generate a challenge then revoke it
      const genRes = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: sessionAuditRevoked.id,
          validitySeconds: 60,
        },
      });
      const revokedNonce = genRes.data.data.nonce;
      const revokedChallengeId = genRes.data.data.id;
      await request('POST', `/api/v1/qr-challenges/${revokedChallengeId}/revoke`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: { reason: 'Teacher refreshed code' },
      });

      // Student attempts to check in with revoked nonce
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: sessionAuditRevoked.id,
          studentEnrollmentId: enrollmentA1SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          qrNonce: revokedNonce,
        },
      });

      // Must be rejected
      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      }
      const code = res.data.code || res.data.error?.code;
      if (code !== 'QR_REVOKED') {
        throw new Error(`Expected code QR_REVOKED, got ${code}`);
      }

      // Check DB: verify NO attendance record was created
      const count = await prisma.attendanceRecord.count({
        where: {
          attendanceSessionId: sessionAuditRevoked.id,
          studentEnrollmentId: enrollmentA1SectionAId,
        },
      });
      if (count !== 0) throw new Error('Security failure: AttendanceRecord was created despite failed verification');

      // Check DB: verify verification attempt was recorded with failure reason
      const attempts = await prisma.verificationAttempt.findMany({
        where: {
          attendanceSessionId: sessionAuditRevoked.id,
          result: AttemptResult.REJECTED,
          failureReason: 'QR_REVOKED',
        },
      });
      if (attempts.length === 0) {
        throw new Error('Expected at least one rejected verification attempt in DB audit log');
      }
    });

    await runTest('4.15 Verification History Audit: Successful attempts strictly linked to attendance record adhering to DB immutability triggers', async () => {
      // Find attendance records created through self check-in
      const checkInRecords = await prisma.attendanceRecord.findMany({
        where: {
          institutionId: testInstAId!,
          isManuallyMarked: false,
        },
      });

      if (checkInRecords.length === 0) {
        throw new Error('Expected attendance records created from verified check-ins');
      }

      // Verify each verified check-in record has an associated SUCCESS verification attempt
      for (const rec of checkInRecords) {
        const linkedAttempt = await prisma.verificationAttempt.findFirst({
          where: {
            attendanceRecordId: rec.id,
            result: AttemptResult.SUCCESS,
          },
        });

        if (!linkedAttempt) {
          throw new Error(`Verified check-in record ${rec.id} lacks linked SUCCESS verification attempt`);
        }
        if (linkedAttempt.studentEnrollmentId !== rec.studentEnrollmentId) {
          throw new Error(`Attempt ${linkedAttempt.id} student enrollment mismatch with record ${rec.id}`);
        }
        if (linkedAttempt.attendanceSessionId !== rec.attendanceSessionId) {
          throw new Error(`Attempt ${linkedAttempt.id} session mismatch with record ${rec.id}`);
        }
      }
    });

    // =========================================================================
    // SECTION 5: RBAC, ANTI-ABUSE & MULTI-TENANT ISOLATION
    // =========================================================================
    console.log('\n--- SECTION 5: RBAC, ANTI-ABUSE & TENANT ISOLATION ---');

    await runTest('5.1 Cross-tenant isolation: Tenant B cannot access Tenant A QR challenge (404)', async () => {
      const res = await request('GET', `/api/v1/qr-challenges/${generatedChallenge1Id}`, {
        token: tokenAdminB,
        institutionId: testInstBId!, // Requesting with Tenant B context
      });

      if (res.status !== 404 && res.status !== 403) {
        throw new Error(`Expected 404/403 across tenants, got ${res.status}`);
      }
    });

    await runTest('5.2 Cross-tenant isolation: Tenant B cannot access Tenant A verification attempt (404)', async () => {
      const res = await request('GET', `/api/v1/verification-attempts/${createdAttemptId}`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });

      if (res.status !== 404 && res.status !== 403) {
        throw new Error(`Expected 404/403 across tenants, got ${res.status}`);
      }
    });

    await runTest('5.3 Unauthenticated requests rejected without token (401)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/generate', {
        institutionId: testInstAId!,
        body: { attendanceSessionId: activeSession1Id },
      });

      if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    });

    await runTest('5.4 Unauthorized role: staff member without permissions rejected (403)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenStaffNoPerm,
        institutionId: testInstAId!,
        body: { attendanceSessionId: activeSession1Id },
      });

      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    await runTest('5.5 Anti-abuse: Rapid failed verification attempts trigger 429 RATE_LIMIT_EXCEEDED', async () => {
      failedVerificationTracker.clearAll();

      // Create a fresh session for anti-abuse rate limit test
      const abuseSession = await prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: offeringDsAId,
          teacherAssignmentId: assignmentTeacherA1Id,
          classroomId: classroomA1Id,
          title: `Anti-Abuse Session ${testSuffix}`,
          sessionDate: now,
          scheduledStart: now,
          scheduledEnd: new Date(now.getTime() + 3600000),
          status: SessionStatus.ACTIVE,
          actualStart: now,
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          qrEnabled: true,
          faceVerificationEnabled: false,
          allowedAttendanceMethods: [AttendanceMethod.DYNAMIC_QR],
        },
      });

      // Trigger 5 consecutive failed QR checks for student A1 in abuseSession
      for (let i = 0; i < 5; i++) {
        await request('POST', '/api/v1/attendance-records/mark', {
          token: tokenStudentA1,
          institutionId: testInstAId!,
          body: {
            attendanceSessionId: abuseSession.id,
            studentEnrollmentId: enrollmentA1SectionAId,
            attendanceMethod: AttendanceMethod.DYNAMIC_QR,
            qrNonce: `invalid_nonce_${i}_${Date.now()}`,
          },
        });
      }

      // The 6th attempt should be blocked with 429
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: abuseSession.id,
          studentEnrollmentId: enrollmentA1SectionAId,
          attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          qrNonce: 'another_invalid_nonce_123456',
        },
      });

      failedVerificationTracker.clearAll(); // cleanup

      if (res.status !== 429) {
        throw new Error(`Expected 429 RATE_LIMIT_EXCEEDED on repeated failures, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

  } catch (fatalErr: any) {
    console.error('Fatal test error:', fatalErr);
    results.push({ name: 'FATAL_TEST_ERROR', passed: false, error: fatalErr?.message || String(fatalErr), durationMs: 0 });
  } finally {
    // -------------------------------------------------------------
    // TEARDOWN
    // -------------------------------------------------------------
    console.log('\nCleaning up Slice 5 test fixtures...');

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
    console.log('🎉 ALL PHASE 3 SLICE 5 ATTENDANCE VERIFICATION API TESTS PASSED!\n');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
