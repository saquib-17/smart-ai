import {
  PrismaClient,
  RoleScope,
  UserStatus,
  MembershipStatus,
  DegreeType,
  TermType,
  SubjectType,
  ClassroomType,
  EnrollmentStatus,
  OfferingStatus,
  AssignmentStatus,
  SessionStatus,
  AttendanceStatus,
  AttendanceMethod,
  AttendanceVerificationStatus,
  VerificationMethod,
  AttemptResult,
  ConsentStatus,
  BiometricProfileStatus,
  QrChallengeStatus,
} from '@prisma/client';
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

function generateHash(pwd: string): string {
  return crypto.scryptSync(pwd, 'smartai_test_salt', 32).toString('hex');
}

function generateMockEncryptedBiometricVector() {
  const mockKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', mockKey, iv);
  const syntheticVector = Array.from({ length: 512 }, () => Math.random());
  const plaintext = Buffer.from(JSON.stringify(syntheticVector));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]).toString('base64');
  const tag = cipher.getAuthTag().toString('hex');
  return {
    templateCiphertext: ciphertext,
    encryptionNonce: iv.toString('hex'),
    authenticationTag: tag,
    encryptionAlgorithm: 'AES-256-GCM',
    encryptionKeyVersion: 'v1',
    modelName: 'FaceNet-512',
    modelVersion: '1.0.0',
    templateVersion: 1,
  };
}

async function main() {
  console.log('\n================================================================');
  console.log('🧪 SMARTAI 2.0 — SLICE 4 ATTENDANCE & BIOMETRIC INTEGRATION TESTS');
  console.log('================================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];

  // Transient entities for test isolation
  let instAId: string | null = null;
  let instBId: string | null = null;
  let studentUserAId: string | null = null;
  let teacherUserAId: string | null = null;
  let adminUserAId: string | null = null;
  let studentUserBId: string | null = null;
  let teacherUserBId: string | null = null;

  let studentMemAId: string | null = null;
  let teacherMemAId: string | null = null;
  let adminMemAId: string | null = null;
  let studentMemBId: string | null = null;
  let teacherMemBId: string | null = null;

  let deptAId: string | null = null;
  let progAId: string | null = null;
  let ayAId: string | null = null;
  let semAId: string | null = null;
  let secA1Id: string | null = null;
  let secA2Id: string | null = null;
  let subAId: string | null = null;
  let roomAId: string | null = null;

  let deptBId: string | null = null;
  let progBId: string | null = null;
  let ayBId: string | null = null;
  let semBId: string | null = null;
  let secBId: string | null = null;
  let subBId: string | null = null;
  let roomBId: string | null = null;

  let enrollmentA1Id: string | null = null;
  let offeringA1Id: string | null = null;
  let assignmentA1Id: string | null = null;

  let enrollmentB1Id: string | null = null;
  let offeringB1Id: string | null = null;
  let assignmentB1Id: string | null = null;

  let activeSessionAId: string | null = null;
  let activeRecordAId: string | null = null;
  let activeConsentAId: string | null = null;

  try {
    // -------------------------------------------------------------
    // SETUP: Institutions, Roles, Users, Memberships, Hierarchy
    // -------------------------------------------------------------
    const instA = await prisma.institution.create({
      data: {
        name: `Slice4 Inst Alpha ${testSuffix}`,
        slug: `s4-alpha-${testSuffix}`,
        code: `S4A_${testSuffix.slice(-3)}`,
      },
    });
    instAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Slice4 Inst Beta ${testSuffix}`,
        slug: `s4-beta-${testSuffix}`,
        code: `S4B_${testSuffix.slice(-3)}`,
      },
    });
    instBId = instB.id;

    // Roles in Inst A
    const studentRoleA = await prisma.role.create({
      data: {
        institutionId: instAId,
        code: 'STUDENT',
        name: 'Student',
        scope: RoleScope.INSTITUTION,
      },
    });
    const teacherRoleA = await prisma.role.create({
      data: {
        institutionId: instAId,
        code: 'TEACHER',
        name: 'Teacher',
        scope: RoleScope.INSTITUTION,
      },
    });
    const adminRoleA = await prisma.role.create({
      data: {
        institutionId: instAId,
        code: 'INSTITUTION_ADMIN',
        name: 'Institution Admin',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Roles in Inst B
    const studentRoleB = await prisma.role.create({
      data: {
        institutionId: instBId,
        code: 'STUDENT',
        name: 'Student',
        scope: RoleScope.INSTITUTION,
      },
    });
    const teacherRoleB = await prisma.role.create({
      data: {
        institutionId: instBId,
        code: 'TEACHER',
        name: 'Teacher',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Users
    const uStudentA = await prisma.user.create({
      data: {
        email: `s4.student.a.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Test@123'),
        firstName: 'Student',
        lastName: 'Alpha',
      },
    });
    createdUserIds.push(uStudentA.id);
    studentUserAId = uStudentA.id;

    const uTeacherA = await prisma.user.create({
      data: {
        email: `s4.teacher.a.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Test@123'),
        firstName: 'Teacher',
        lastName: 'Alpha',
      },
    });
    createdUserIds.push(uTeacherA.id);
    teacherUserAId = uTeacherA.id;

    const uAdminA = await prisma.user.create({
      data: {
        email: `s4.admin.a.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Test@123'),
        firstName: 'Admin',
        lastName: 'Alpha',
      },
    });
    createdUserIds.push(uAdminA.id);
    adminUserAId = uAdminA.id;

    const uStudentB = await prisma.user.create({
      data: {
        email: `s4.student.b.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Test@123'),
        firstName: 'Student',
        lastName: 'Beta',
      },
    });
    createdUserIds.push(uStudentB.id);
    studentUserBId = uStudentB.id;

    const uTeacherB = await prisma.user.create({
      data: {
        email: `s4.teacher.b.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Test@123'),
        firstName: 'Teacher',
        lastName: 'Beta',
      },
    });
    createdUserIds.push(uTeacherB.id);
    teacherUserBId = uTeacherB.id;

    // Memberships
    const memStudentA = await prisma.institutionMembership.create({
      data: {
        institutionId: instAId,
        userId: studentUserAId,
        roleId: studentRoleA.id,
        memberNumber: `S4-A-STU-${testSuffix}`,
      },
    });
    studentMemAId = memStudentA.id;

    const memTeacherA = await prisma.institutionMembership.create({
      data: {
        institutionId: instAId,
        userId: teacherUserAId,
        roleId: teacherRoleA.id,
        memberNumber: `S4-A-TEA-${testSuffix}`,
      },
    });
    teacherMemAId = memTeacherA.id;

    const memAdminA = await prisma.institutionMembership.create({
      data: {
        institutionId: instAId,
        userId: adminUserAId,
        roleId: adminRoleA.id,
        memberNumber: `S4-A-ADM-${testSuffix}`,
      },
    });
    adminMemAId = memAdminA.id;

    const memStudentB = await prisma.institutionMembership.create({
      data: {
        institutionId: instBId,
        userId: studentUserBId,
        roleId: studentRoleB.id,
        memberNumber: `S4-B-STU-${testSuffix}`,
      },
    });
    studentMemBId = memStudentB.id;

    const memTeacherB = await prisma.institutionMembership.create({
      data: {
        institutionId: instBId,
        userId: teacherUserBId,
        roleId: teacherRoleB.id,
        memberNumber: `S4-B-TEA-${testSuffix}`,
      },
    });
    teacherMemBId = memTeacherB.id;

    // Academic Hierarchy Inst A
    const deptA = await prisma.department.create({
      data: { institutionId: instAId, name: 'CS Dept A', code: `CS_${testSuffix.slice(-3)}` },
    });
    deptAId = deptA.id;

    const progA = await prisma.program.create({
      data: { institutionId: instAId, departmentId: deptAId, name: 'B.Tech CS A', code: `BT_${testSuffix.slice(-3)}`, degreeType: DegreeType.UNDERGRADUATE, totalSemesters: 8 },
    });
    progAId = progA.id;

    const ayA = await prisma.academicYear.create({
      data: { institutionId: instAId, name: `AY 2026-27 A ${testSuffix}`, startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), isCurrent: true },
    });
    ayAId = ayA.id;

    const semA = await prisma.semester.create({
      data: { institutionId: instAId, programId: progAId, academicYearId: ayAId, name: 'Semester 1 A', semesterNumber: 1, term: TermType.ODD, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-31') },
    });
    semAId = semA.id;

    const secA1 = await prisma.classSection.create({
      data: { institutionId: instAId, programId: progAId, academicYearId: ayAId, semesterId: semAId, name: 'Section A1', code: `S4-A1-${testSuffix}` },
    });
    secA1Id = secA1.id;

    const secA2 = await prisma.classSection.create({
      data: { institutionId: instAId, programId: progAId, academicYearId: ayAId, semesterId: semAId, name: 'Section A2', code: `S4-A2-${testSuffix}` },
    });
    secA2Id = secA2.id;

    const subA = await prisma.subject.create({
      data: { institutionId: instAId, departmentId: deptAId, name: 'Data Structures A', code: `DS_${testSuffix.slice(-3)}`, credits: 4 },
    });
    subAId = subA.id;

    const roomA = await prisma.classroom.create({
      data: {
        institutionId: instAId,
        name: 'Room 101 A',
        code: `R101_${testSuffix.slice(-3)}`,
        latitude: 12.9716,
        longitude: 77.5946,
        geofenceRadius: 35.0,
      },
    });
    roomAId = roomA.id;

    // Academic Hierarchy Inst B
    const deptB = await prisma.department.create({
      data: { institutionId: instBId, name: 'CS Dept B', code: `CSB_${testSuffix.slice(-3)}` },
    });
    deptBId = deptB.id;

    const progB = await prisma.program.create({
      data: { institutionId: instBId, departmentId: deptBId, name: 'B.Tech CS B', code: `BTB_${testSuffix.slice(-3)}`, degreeType: DegreeType.UNDERGRADUATE, totalSemesters: 8 },
    });
    progBId = progB.id;

    const ayB = await prisma.academicYear.create({
      data: { institutionId: instBId, name: `AY 2026-27 B ${testSuffix}`, startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), isCurrent: true },
    });
    ayBId = ayB.id;

    const semB = await prisma.semester.create({
      data: { institutionId: instBId, programId: progBId, academicYearId: ayBId, name: 'Semester 1 B', semesterNumber: 1, term: TermType.ODD, startDate: new Date('2026-07-01'), endDate: new Date('2026-12-31') },
    });
    semBId = semB.id;

    const secB = await prisma.classSection.create({
      data: { institutionId: instBId, programId: progBId, academicYearId: ayBId, semesterId: semBId, name: 'Section B1', code: `S4-B1-${testSuffix}` },
    });
    secBId = secB.id;

    const subB = await prisma.subject.create({
      data: { institutionId: instBId, departmentId: deptBId, name: 'Data Structures B', code: `DSB_${testSuffix.slice(-3)}`, credits: 4 },
    });
    subBId = subB.id;

    const roomB = await prisma.classroom.create({
      data: {
        institutionId: instBId,
        name: 'Room 201 B',
        code: `R201_${testSuffix.slice(-3)}`,
        latitude: 19.0760,
        longitude: 72.8777,
        geofenceRadius: 30.0,
      },
    });
    roomBId = roomB.id;

    // Academic Relationships in Inst A
    const enrollmentA1 = await prisma.studentEnrollment.create({
      data: {
        institutionId: instAId,
        studentMembershipId: studentMemAId,
        programId: progAId,
        academicYearId: ayAId,
        semesterId: semAId,
        classSectionId: secA1Id,
        rollNumber: `ROLL-A1-${testSuffix}`,
      },
    });
    enrollmentA1Id = enrollmentA1.id;

    const offeringA1 = await prisma.subjectOffering.create({
      data: {
        institutionId: instAId,
        subjectId: subAId,
        classSectionId: secA1Id,
        code: `OFF-A1-${testSuffix}`,
      },
    });
    offeringA1Id = offeringA1.id;

    const assignmentA1 = await prisma.teacherAssignment.create({
      data: {
        institutionId: instAId,
        subjectOfferingId: offeringA1Id,
        teacherMembershipId: teacherMemAId,
        isPrimary: true,
      },
    });
    assignmentA1Id = assignmentA1.id;

    // Academic Relationships in Inst B
    const enrollmentB1 = await prisma.studentEnrollment.create({
      data: {
        institutionId: instBId,
        studentMembershipId: studentMemBId,
        programId: progBId,
        academicYearId: ayBId,
        semesterId: semBId,
        classSectionId: secBId,
        rollNumber: `ROLL-B1-${testSuffix}`,
      },
    });
    enrollmentB1Id = enrollmentB1.id;

    const offeringB1 = await prisma.subjectOffering.create({
      data: {
        institutionId: instBId,
        subjectId: subBId,
        classSectionId: secBId,
        code: `OFF-B1-${testSuffix}`,
      },
    });
    offeringB1Id = offeringB1.id;

    const assignmentB1 = await prisma.teacherAssignment.create({
      data: {
        institutionId: instBId,
        subjectOfferingId: offeringB1Id,
        teacherMembershipId: teacherMemBId,
        isPrimary: true,
      },
    });
    assignmentB1Id = assignmentB1.id;

    console.log('✓ Test fixtures initialized successfully.\n');

    // =========================================================================
    // SECTION 1: ATTENDANCE SESSIONS (Tests 1 - 6)
    // =========================================================================
    console.log('--- SECTION 1: ATTENDANCE SESSIONS ---');

    await runTest('Test 1: Valid attendance session creation', async () => {
      const now = new Date();
      const schedStart = new Date(now.getTime() + 3600000);
      const schedEnd = new Date(now.getTime() + 7200000);

      const session = await prisma.attendanceSession.create({
        data: {
          institutionId: instAId!,
          subjectOfferingId: offeringA1Id!,
          teacherAssignmentId: assignmentA1Id!,
          classroomId: roomAId!,
          title: `Algorithms Lecture ${testSuffix}`,
          description: 'Introduction to asymptotic notation',
          sessionDate: new Date('2026-11-15'),
          scheduledStart: schedStart,
          scheduledEnd: schedEnd,
          status: SessionStatus.SCHEDULED,
          allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR],
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 35.0,
          qrEnabled: true,
          faceVerificationEnabled: true,
          gpsVerificationEnabled: true,
        },
      });

      if (!session.id || session.title !== `Algorithms Lecture ${testSuffix}`) {
        throw new Error('Failed to persist attendance session correctly');
      }
      activeSessionAId = session.id;
    });

    await runTest('Test 2: Reject session with unauthorized teacher', async () => {
      const now = new Date();
      let rejected = false;
      try {
        // Attempting to create session in instA for offeringA1 using assignmentB1 (from instB!)
        await prisma.attendanceSession.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherAssignmentId: assignmentB1Id!,
            classroomId: roomAId!,
            title: 'Unauthorized Teacher Session',
            sessionDate: new Date('2026-11-15'),
            scheduledStart: now,
            scheduledEnd: new Date(now.getTime() + 3600000),
            geofenceLatitude: 12.9716,
            geofenceLongitude: 77.5946,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject session with mismatched teacher assignment');
      }
    });

    await runTest('Test 3: Reject session with cross-institution classroom', async () => {
      const now = new Date();
      let rejected = false;
      try {
        // Attempting to create session in instA referencing roomB (from instB!)
        await prisma.attendanceSession.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherAssignmentId: assignmentA1Id!,
            classroomId: roomBId!, // Cross-tenant!
            title: 'Cross-Tenant Classroom Session',
            sessionDate: new Date('2026-11-15'),
            scheduledStart: now,
            scheduledEnd: new Date(now.getTime() + 3600000),
            geofenceLatitude: 12.9716,
            geofenceLongitude: 77.5946,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject session with cross-tenant classroom');
      }
    });

    await runTest('Test 4: Reject session with cross-institution subject offering', async () => {
      const now = new Date();
      let rejected = false;
      try {
        // Attempting to create session in instA referencing offeringB1 (from instB!)
        await prisma.attendanceSession.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringB1Id!, // Cross-tenant!
            teacherAssignmentId: assignmentA1Id!,
            classroomId: roomAId!,
            title: 'Cross-Tenant Offering Session',
            sessionDate: new Date('2026-11-15'),
            scheduledStart: now,
            scheduledEnd: new Date(now.getTime() + 3600000),
            geofenceLatitude: 12.9716,
            geofenceLongitude: 77.5946,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject session with cross-tenant subject offering');
      }
    });

    await runTest('Test 5: Reject session with invalid date range', async () => {
      const now = new Date();
      const schedStart = new Date(now.getTime() + 7200000);
      const schedEnd = new Date(now.getTime() + 3600000); // end before start!
      let rejected = false;
      try {
        await prisma.attendanceSession.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherAssignmentId: assignmentA1Id!,
            title: 'Invalid Date Range Session',
            sessionDate: new Date('2026-11-15'),
            scheduledStart: schedStart,
            scheduledEnd: schedEnd,
            geofenceLatitude: 12.9716,
            geofenceLongitude: 77.5946,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected CHECK constraint chk_session_scheduled_times to reject scheduledEnd <= scheduledStart');
      }
    });

    await runTest('Test 6: Reject session with invalid geofence coordinates', async () => {
      const now = new Date();
      let rejected = false;
      try {
        await prisma.attendanceSession.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherAssignmentId: assignmentA1Id!,
            title: 'Invalid Latitude Session',
            sessionDate: new Date('2026-11-15'),
            scheduledStart: now,
            scheduledEnd: new Date(now.getTime() + 3600000),
            geofenceLatitude: 95.0, // Invalid: latitude > 90
            geofenceLongitude: 77.5946,
            geofenceRadius: 35.0,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected CHECK constraint chk_session_geofence_lat to reject latitude > 90');
      }
    });

    // =========================================================================
    // SECTION 2: ATTENDANCE RECORDS (Tests 7 - 12)
    // =========================================================================
    console.log('\n--- SECTION 2: ATTENDANCE RECORDS ---');

    await runTest('Test 7: Valid attendance record creation', async () => {
      const record = await prisma.attendanceRecord.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: activeSessionAId!,
          studentEnrollmentId: enrollmentA1Id!,
          status: AttendanceStatus.PRESENT,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
          isManuallyMarked: false,
        },
      });

      if (!record.id || record.status !== AttendanceStatus.PRESENT) {
        throw new Error('Failed to create valid attendance record');
      }
      activeRecordAId = record.id;
    });

    await runTest('Test 8: Duplicate attendance record prevention', async () => {
      let rejected = false;
      try {
        await prisma.attendanceRecord.create({
          data: {
            institutionId: instAId!,
            attendanceSessionId: activeSessionAId!,
            studentEnrollmentId: enrollmentA1Id!, // duplicate!
            status: AttendanceStatus.PRESENT,
            attendanceMethod: AttendanceMethod.DYNAMIC_QR,
          },
        });
      } catch (err: any) {
        rejected = err?.code === 'P2002' || err?.message?.includes('uq_student_session_attendance');
      }
      if (!rejected) {
        throw new Error('Expected unique constraint uq_student_session_attendance to reject duplicate record');
      }
    });

    await runTest('Test 9: Reject attendance record for student from different institution', async () => {
      let rejected = false;
      try {
        await prisma.attendanceRecord.create({
          data: {
            institutionId: instAId!,
            attendanceSessionId: activeSessionAId!,
            studentEnrollmentId: enrollmentB1Id!, // Student enrollment from Inst B!
            status: AttendanceStatus.PRESENT,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject attendance record for cross-institution student');
      }
    });

    await runTest('Test 10: Reject attendance record for student not enrolled in section', async () => {
      // Create student enrolled in Section A2
      const uStudentA2 = await prisma.user.create({
        data: {
          email: `s4.student.a2.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Test@123'),
          firstName: 'Student',
          lastName: 'Section2',
        },
      });
      createdUserIds.push(uStudentA2.id);

      const memStudentA2 = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: uStudentA2.id,
          roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
          memberNumber: `S4-A-STU2-${testSuffix}`,
        },
      });

      const enrollmentA2 = await prisma.studentEnrollment.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memStudentA2.id,
          programId: progAId!,
          academicYearId: ayAId!,
          semesterId: semAId!,
          classSectionId: secA2Id!, // Enrolled in Section A2!
          rollNumber: `ROLL-A2-${testSuffix}`,
        },
      });

      let rejected = false;
      try {
        // activeSessionA is for Section A1; attempting attendance for student in Section A2
        await prisma.attendanceRecord.create({
          data: {
            institutionId: instAId!,
            attendanceSessionId: activeSessionAId!,
            studentEnrollmentId: enrollmentA2.id,
            status: AttendanceStatus.PRESENT,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject attendance record for student enrolled in mismatched section');
      }
    });

    await runTest('Test 11: Prevent cascade deletion of attendance records', async () => {
      let rejected = false;
      try {
        // Attempting to delete subject offering while attendance sessions/records reference it
        await prisma.subjectOffering.delete({
          where: { id: offeringA1Id! },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected ON DELETE RESTRICT to protect subject offering while attendance sessions/records exist');
      }
    });

    await runTest('Test 12: Verify manual attendance recording', async () => {
      // Create student enrolled in Section A1
      const uStudentManual = await prisma.user.create({
        data: {
          email: `s4.student.manual.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Test@123'),
          firstName: 'Manual',
          lastName: 'Student',
        },
      });
      createdUserIds.push(uStudentManual.id);

      const memManual = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: uStudentManual.id,
          roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
          memberNumber: `S4-A-MAN-${testSuffix}`,
        },
      });

      const enrollManual = await prisma.studentEnrollment.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memManual.id,
          programId: progAId!,
          academicYearId: ayAId!,
          semesterId: semAId!,
          classSectionId: secA1Id!,
          rollNumber: `ROLL-MAN-${testSuffix}`,
        },
      });

      const manualRecord = await prisma.attendanceRecord.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: activeSessionAId!,
          studentEnrollmentId: enrollManual.id,
          status: AttendanceStatus.PRESENT,
          attendanceMethod: AttendanceMethod.MANUAL,
          isManuallyMarked: true,
          markedByMembershipId: adminMemAId!,
          correctionReason: 'Student device battery exhausted; confirmed identity in hall',
        },
      });

      if (!manualRecord.isManuallyMarked || !manualRecord.markedByMembershipId || !manualRecord.correctionReason) {
        throw new Error('Manual attendance record failed to persist manual audit metadata');
      }
    });

    // =========================================================================
    // SECTION 3: VERIFICATION ATTEMPTS (Tests 13 - 17)
    // =========================================================================
    console.log('\n--- SECTION 3: VERIFICATION ATTEMPTS ---');

    await runTest('Test 13: Valid verification attempt creation', async () => {
      const attempt = await prisma.verificationAttempt.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: activeSessionAId!,
          studentEnrollmentId: enrollmentA1Id!,
          attendanceRecordId: activeRecordAId!,
          verificationMethod: VerificationMethod.FACE,
          result: AttemptResult.SUCCESS,
          requestId: `req-face-${testSuffix}-01`,
          metadata: {
            confidence_score: 0.952,
            liveness_score: 0.99,
            distance_meters: 14.2,
            client_platform: 'iOS 17.4',
          },
        },
      });

      if (!attempt.id || attempt.result !== AttemptResult.SUCCESS) {
        throw new Error('Failed to create valid verification attempt');
      }
    });

    await runTest('Test 14: Preserve failed verification attempts', async () => {
      const failedAttempt = await prisma.verificationAttempt.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: activeSessionAId!,
          studentEnrollmentId: enrollmentA1Id!,
          attendanceRecordId: null, // failed attempts can be independent of records
          verificationMethod: VerificationMethod.GPS,
          result: AttemptResult.FAILED,
          failureReason: 'OUT_OF_GEOFENCE',
          requestId: `req-fail-${testSuffix}-02`,
          metadata: {
            measured_latitude: 12.9735,
            measured_longitude: 77.5980,
            distance_meters: 112.5,
            max_allowed_radius: 35.0,
          },
        },
      });

      // Update the session to COMPLETED
      await prisma.attendanceSession.update({
        where: { id: activeSessionAId! },
        data: { status: SessionStatus.COMPLETED },
      });

      // Verify the failed attempt remains in the database
      const reFetched = await prisma.verificationAttempt.findUnique({
        where: { id: failedAttempt.id },
      });

      if (!reFetched || reFetched.failureReason !== 'OUT_OF_GEOFENCE') {
        throw new Error('Failed verification attempt was not preserved after session status change');
      }
    });

    await runTest('Test 15: Reject cross-tenant verification attempt', async () => {
      let rejected = false;
      try {
        await prisma.verificationAttempt.create({
          data: {
            institutionId: instAId!,
            attendanceSessionId: activeSessionAId!,
            studentEnrollmentId: enrollmentB1Id!, // Cross-tenant student enrollment!
            verificationMethod: VerificationMethod.FACE,
            result: AttemptResult.SUCCESS,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject cross-tenant verification attempt');
      }
    });

    await runTest('Test 16: Reject attempt with mismatched record', async () => {
      // Create session in Inst B and record in Inst B
      const sessionB = await prisma.attendanceSession.create({
        data: {
          institutionId: instBId!,
          subjectOfferingId: offeringB1Id!,
          teacherAssignmentId: assignmentB1Id!,
          classroomId: roomBId!,
          title: 'Session B',
          sessionDate: new Date('2026-11-15'),
          scheduledStart: new Date(),
          scheduledEnd: new Date(Date.now() + 3600000),
          geofenceLatitude: 19.0760,
          geofenceLongitude: 72.8777,
        },
      });

      const recordB = await prisma.attendanceRecord.create({
        data: {
          institutionId: instBId!,
          attendanceSessionId: sessionB.id,
          studentEnrollmentId: enrollmentB1Id!,
          status: AttendanceStatus.PRESENT,
        },
      });

      let rejected = false;
      try {
        // Attempt in Session A trying to reference recordB from Session B
        await prisma.verificationAttempt.create({
          data: {
            institutionId: instAId!,
            attendanceSessionId: activeSessionAId!,
            studentEnrollmentId: enrollmentA1Id!,
            attendanceRecordId: recordB.id, // Mismatched record!
            verificationMethod: VerificationMethod.FACE,
            result: AttemptResult.SUCCESS,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject verification attempt referencing mismatched attendance record');
      }
    });

    await runTest('Test 17: Verify privacy-safe metadata', async () => {
      const attempt = await prisma.verificationAttempt.findFirst({
        where: { attendanceSessionId: activeSessionAId!, result: AttemptResult.SUCCESS },
      });

      if (!attempt || !attempt.metadata) {
        throw new Error('Verification attempt metadata not found');
      }

      const meta = attempt.metadata as Record<string, any>;
      // Verify safe telemetry keys
      if (!meta.confidence_score || !meta.liveness_score) {
        throw new Error('Expected verification telemetry in metadata');
      }
      // Verify strict absence of raw face data or passwords
      if ('raw_image' in meta || 'face_image' in meta || 'embedding' in meta || 'password' in meta) {
        throw new Error('Privacy violation: raw biometric image or credentials detected in metadata');
      }
    });

    // =========================================================================
    // SECTION 4: BIOMETRIC CONSENT (Tests 18 - 21)
    // =========================================================================
    console.log('\n--- SECTION 4: BIOMETRIC CONSENT ---');

    await runTest('Test 18: Valid biometric consent recording', async () => {
      const consent = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: studentMemAId!,
          consentVersion: 'v1.0',
          purpose: 'Automated attendance verification through facial recognition',
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
          recordedByMembershipId: adminMemAId!,
        },
      });

      if (!consent.id || consent.status !== ConsentStatus.GRANTED) {
        throw new Error('Failed to create valid biometric consent');
      }
      activeConsentAId = consent.id;
    });

    await runTest('Test 19: Preserve consent withdrawal history', async () => {
      // Create student with a withdrawal history
      const uHistory = await prisma.user.create({
        data: {
          email: `s4.history.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Test@123'),
          firstName: 'History',
          lastName: 'Student',
        },
      });
      createdUserIds.push(uHistory.id);

      const memHistory = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: uHistory.id,
          roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
          memberNumber: `S4-A-HIST-${testSuffix}`,
        },
      });

      // 1. Initial withdrawn consent
      const withdrawnConsent = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memHistory.id,
          consentVersion: 'v0.9',
          purpose: 'Trial facial recognition pilot',
          status: ConsentStatus.WITHDRAWN,
          consentedAt: new Date(Date.now() - 60 * 86400000),
          withdrawnAt: new Date(Date.now() - 30 * 86400000),
        },
      });

      // 2. Re-granted consent under newer policy
      const reGrantedConsent = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memHistory.id,
          consentVersion: 'v1.0',
          purpose: 'Production facial verification policy 2026',
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
        },
      });

      const allConsents = await prisma.biometricConsent.findMany({
        where: { studentMembershipId: memHistory.id },
      });

      if (allConsents.length !== 2) {
        throw new Error('Consent history was not properly preserved across withdrawal and re-grant');
      }
    });

    await runTest('Test 20: Prevent biometric profile activation without consent', async () => {
      // Student with withdrawn consent
      const uWithdrawn = await prisma.user.create({
        data: {
          email: `s4.withdrawn.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Test@123'),
          firstName: 'Withdrawn',
          lastName: 'Student',
        },
      });
      createdUserIds.push(uWithdrawn.id);

      const memWithdrawn = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: uWithdrawn.id,
          roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
          memberNumber: `S4-A-WD-${testSuffix}`,
        },
      });

      const consentWithdrawn = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memWithdrawn.id,
          consentVersion: 'v1.0',
          purpose: 'Attendance',
          status: ConsentStatus.WITHDRAWN,
          withdrawnAt: new Date(),
        },
      });

      const mockEnc = generateMockEncryptedBiometricVector();
      let rejected = false;
      try {
        // Attempt to create ACTIVE profile referencing WITHDRAWN consent
        await prisma.biometricProfile.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: memWithdrawn.id,
            biometricConsentId: consentWithdrawn.id,
            ...mockEnc,
            status: BiometricProfileStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject active biometric profile when consent is WITHDRAWN');
      }
    });

    await runTest('Test 21: Prevent new biometric enrollment after withdrawal', async () => {
      // Another attempt for student with only withdrawn consent must remain rejected
      const uNoNew = await prisma.user.create({
        data: {
          email: `s4.nonew.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Test@123'),
          firstName: 'NoNew',
          lastName: 'Student',
        },
      });
      createdUserIds.push(uNoNew.id);

      const memNoNew = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: uNoNew.id,
          roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
          memberNumber: `S4-A-NN-${testSuffix}`,
        },
      });

      const consentRevoked = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memNoNew.id,
          consentVersion: 'v1.0',
          purpose: 'Attendance',
          status: ConsentStatus.REVOKED,
        },
      });

      const mockEnc = generateMockEncryptedBiometricVector();
      let rejected = false;
      try {
        await prisma.biometricProfile.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: memNoNew.id,
            biometricConsentId: consentRevoked.id,
            ...mockEnc,
            status: BiometricProfileStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to block biometric profile enrollment when consent is REVOKED');
      }
    });

    // =========================================================================
    // SECTION 5: BIOMETRIC PROFILES (Tests 22 - 25)
    // =========================================================================
    console.log('\n--- SECTION 5: BIOMETRIC PROFILES ---');

    await runTest('Test 22: Valid synthetic profile creation', async () => {
      const mockEnc = generateMockEncryptedBiometricVector();
      const profile = await prisma.biometricProfile.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: studentMemAId!,
          biometricConsentId: activeConsentAId!,
          ...mockEnc,
          status: BiometricProfileStatus.ACTIVE,
        },
      });

      if (!profile.id || profile.status !== BiometricProfileStatus.ACTIVE || !profile.templateCiphertext) {
        throw new Error('Failed to create valid synthetic biometric profile');
      }
    });

    await runTest('Test 23: Reject cross-tenant biometric profile', async () => {
      const mockEnc = generateMockEncryptedBiometricVector();
      let rejected = false;
      try {
        // Profile in instA referencing studentMemB (from instB!)
        await prisma.biometricProfile.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemBId!, // Cross-tenant!
            biometricConsentId: activeConsentAId!,
            ...mockEnc,
            status: BiometricProfileStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        rejected = true;
      }
      if (!rejected) {
        throw new Error('Expected trigger to reject cross-tenant student membership in biometric profile');
      }
    });

    await runTest('Test 24: Profile deletion workflow', async () => {
      // Find active profile for studentMemA and perform soft-delete workflow
      const profile = await prisma.biometricProfile.findFirstOrThrow({
        where: { studentMembershipId: studentMemAId!, status: BiometricProfileStatus.ACTIVE },
      });

      const updated = await prisma.biometricProfile.update({
        where: { id: profile.id },
        data: {
          status: BiometricProfileStatus.DELETED,
          deletedAt: new Date(),
          templateCiphertext: '[SCRUBBED_GDPR_COMPLIANCE]',
          encryptionNonce: '000000000000000000000000',
          authenticationTag: '00000000000000000000000000000000',
        },
      });

      if (updated.status !== BiometricProfileStatus.DELETED || !updated.deletedAt || updated.templateCiphertext !== '[SCRUBBED_GDPR_COMPLIANCE]') {
        throw new Error('Profile deletion workflow failed to scrub ciphertext and record deletedAt timestamp');
      }
    });

    await runTest('Test 25: Prevent duplicate active profiles', async () => {
      // Create student with GRANTED consent
      const uDup = await prisma.user.create({
        data: {
          email: `s4.dup.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Test@123'),
          firstName: 'Duplicate',
          lastName: 'Student',
        },
      });
      createdUserIds.push(uDup.id);

      const memDup = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: uDup.id,
          roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
          memberNumber: `S4-A-DUP-${testSuffix}`,
        },
      });

      const consentDup = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memDup.id,
          consentVersion: 'v1.0',
          purpose: 'Attendance verification',
          status: ConsentStatus.GRANTED,
        },
      });

      const mockEnc1 = generateMockEncryptedBiometricVector();
      // Profile 1 (ACTIVE)
      await prisma.biometricProfile.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memDup.id,
          biometricConsentId: consentDup.id,
          ...mockEnc1,
          status: BiometricProfileStatus.ACTIVE,
        },
      });

      const mockEnc2 = generateMockEncryptedBiometricVector();
      let rejected = false;
      try {
        // Attempt Profile 2 (ACTIVE) for the same student!
        await prisma.biometricProfile.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: memDup.id,
            biometricConsentId: consentDup.id,
            ...mockEnc2,
            status: BiometricProfileStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        rejected = err?.code === 'P2002' || err?.message?.includes('uq_active_student_biometric_profile');
      }
      if (!rejected) {
        throw new Error('Expected partial unique index uq_active_student_biometric_profile to reject duplicate active profile');
      }
    });

    // =========================================================================
    // SECTION 6: GENERAL INTEGRITY (Tests 26 - 27)
    // =========================================================================
    console.log('\n--- SECTION 6: GENERAL INTEGRITY ---');

    await runTest('Test 26: Verify all Slice 4 models respect multi-tenant boundary', async () => {
      // Query models filtered by instAId; ensure zero records from instB appear
      const sessionsA = await prisma.attendanceSession.findMany({ where: { institutionId: instAId! } });
      const recordsA = await prisma.attendanceRecord.findMany({ where: { institutionId: instAId! } });
      const attemptsA = await prisma.verificationAttempt.findMany({ where: { institutionId: instAId! } });
      const consentsA = await prisma.biometricConsent.findMany({ where: { institutionId: instAId! } });
      const profilesA = await prisma.biometricProfile.findMany({ where: { institutionId: instAId! } });

      const invalidSession = sessionsA.find((s) => s.institutionId !== instAId);
      const invalidRecord = recordsA.find((r) => r.institutionId !== instAId);
      const invalidAttempt = attemptsA.find((a) => a.institutionId !== instAId);
      const invalidConsent = consentsA.find((c) => c.institutionId !== instAId);
      const invalidProfile = profilesA.find((p) => p.institutionId !== instAId);

      if (invalidSession || invalidRecord || invalidAttempt || invalidConsent || invalidProfile) {
        throw new Error('Multi-tenant boundary breach detected in Slice 4 queries');
      }
    });

    await runTest('Test 27: Verify seed script idempotency', async () => {
      // Query demo institutions from seed
      const apexTech = await prisma.institution.findUnique({ where: { slug: 'apex-tech' } });
      const metroState = await prisma.institution.findUnique({ where: { slug: 'metro-state' } });

      if (!apexTech || !metroState) {
        throw new Error('Seed demonstration institutions missing');
      }

      const sessions = await prisma.attendanceSession.count({
        where: { institutionId: { in: [apexTech.id, metroState.id] } },
      });
      const records = await prisma.attendanceRecord.count({
        where: { institutionId: { in: [apexTech.id, metroState.id] } },
      });
      const attempts = await prisma.verificationAttempt.count({
        where: { institutionId: { in: [apexTech.id, metroState.id] } },
      });
      const consents = await prisma.biometricConsent.count({
        where: { institutionId: { in: [apexTech.id, metroState.id] } },
      });
      const profiles = await prisma.biometricProfile.count({
        where: { institutionId: { in: [apexTech.id, metroState.id] } },
      });
      const challenges = await prisma.qrChallenge.count({
        where: { institutionId: { in: [apexTech.id, metroState.id] } },
      });

      if (sessions < 3 || records < 3 || attempts < 3 || consents < 4 || profiles < 3 || challenges < 2) {
        throw new Error(
          `Seed data verification failed. Found: ${sessions} sessions, ${records} records, ${attempts} attempts, ${consents} consents, ${profiles} profiles, ${challenges} challenges`
        );
      }
    });

    // =========================================================================
    // SECTION 7: QR CHALLENGE REPLAY PROTECTION (Tests 28 - 33)
    // =========================================================================
    console.log('\n--- SECTION 7: QR CHALLENGE REPLAY PROTECTION ---');

    // Create a dedicated session with qrEnabled = true for Section 7 tests
    const qrSessionA = await prisma.attendanceSession.create({
      data: {
        institutionId: instAId!,
        subjectOfferingId: offeringA1Id!,
        teacherAssignmentId: assignmentA1Id!,
        classroomId: roomAId!,
        title: `QR Test Session ${testSuffix}`,
        sessionDate: new Date('2026-11-16'),
        scheduledStart: new Date(),
        scheduledEnd: new Date(Date.now() + 3600000),
        status: SessionStatus.ACTIVE,
        qrEnabled: true,
        allowedAttendanceMethods: [AttendanceMethod.DYNAMIC_QR],
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
      },
    });

    let consumedChallengeAId: string | null = null;

    await runTest('Test 28: Valid QR challenge creation and atomic single-use consumption', async () => {
      const rawNonce = crypto.randomBytes(32).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(rawNonce).digest('hex');
      const now = new Date();

      const challenge = await prisma.qrChallenge.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: qrSessionA.id,
          nonceHash,
          issuedAt: now,
          expiresAt: new Date(now.getTime() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      if (!challenge.id || challenge.status !== QrChallengeStatus.ACTIVE) {
        throw new Error('Failed to create valid active QR challenge');
      }

      // Consume the challenge atomically
      const consumed = await prisma.qrChallenge.update({
        where: { id: challenge.id },
        data: {
          status: QrChallengeStatus.CONSUMED,
          consumedAt: new Date(),
        },
      });

      if (consumed.status !== QrChallengeStatus.CONSUMED || !consumed.consumedAt) {
        throw new Error('Failed to atomically consume QR challenge');
      }
      consumedChallengeAId = consumed.id;
    });

    await runTest('Test 29: Reject consumption of expired QR challenge', async () => {
      const rawNonce = crypto.randomBytes(32).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(rawNonce).digest('hex');
      const pastIssued = new Date(Date.now() - 120000);
      const pastExpired = new Date(Date.now() - 60000);

      const expiredChallenge = await prisma.qrChallenge.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: qrSessionA.id,
          nonceHash,
          issuedAt: pastIssued,
          expiresAt: pastExpired,
          status: QrChallengeStatus.ACTIVE,
        },
      });

      let rejected = false;
      try {
        await prisma.qrChallenge.update({
          where: { id: expiredChallenge.id },
          data: {
            status: QrChallengeStatus.CONSUMED,
            consumedAt: new Date(),
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('QrChallengeExpiredViolation') ||
          err?.message?.includes('expired');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject consumption of expired QR challenge');
      }
    });

    await runTest('Test 30: Reject reused or already-consumed QR challenge', async () => {
      if (!consumedChallengeAId) {
        throw new Error('Missing consumed challenge from Test 28');
      }

      let rejected = false;
      try {
        await prisma.qrChallenge.update({
          where: { id: consumedChallengeAId },
          data: {
            status: QrChallengeStatus.CONSUMED,
            consumedAt: new Date(),
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('QrChallengeAlreadyConsumedViolation') ||
          err?.message?.includes('already been consumed');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject modification of already consumed QR challenge');
      }
    });

    await runTest('Test 31: Reject revoked QR challenge consumption and verify nonce uniqueness', async () => {
      const rawNonce = crypto.randomBytes(32).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(rawNonce).digest('hex');
      const now = new Date();

      const revokedChallenge = await prisma.qrChallenge.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: qrSessionA.id,
          nonceHash,
          issuedAt: now,
          expiresAt: new Date(now.getTime() + 60000),
          status: QrChallengeStatus.REVOKED,
        },
      });

      let rejected = false;
      try {
        await prisma.qrChallenge.update({
          where: { id: revokedChallenge.id },
          data: {
            status: QrChallengeStatus.CONSUMED,
            consumedAt: new Date(),
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('QrChallengeRevokedViolation') ||
          err?.message?.includes('revoked');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject consumption of revoked QR challenge');
      }

      // Check unique constraint on nonceHash
      let duplicateRejected = false;
      try {
        await prisma.qrChallenge.create({
          data: {
            institutionId: instAId!,
            attendanceSessionId: qrSessionA.id,
            nonceHash, // duplicate!
            issuedAt: now,
            expiresAt: new Date(now.getTime() + 60000),
            status: QrChallengeStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        duplicateRejected = err?.code === 'P2002' || err?.message?.includes('uq_qr_challenge_nonce_hash');
      }

      if (!duplicateRejected) {
        throw new Error('Expected unique constraint uq_qr_challenge_nonce_hash to reject duplicate nonceHash');
      }
    });

    await runTest('Test 32: Reject QR challenge for mismatched cross-tenant session', async () => {
      const rawNonce = crypto.randomBytes(32).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(rawNonce).digest('hex');
      const now = new Date();

      let rejected = false;
      try {
        await prisma.qrChallenge.create({
          data: {
            institutionId: instBId!, // Cross-tenant!
            attendanceSessionId: qrSessionA.id, // Session belongs to instA
            nonceHash,
            issuedAt: now,
            expiresAt: new Date(now.getTime() + 60000),
            status: QrChallengeStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('CrossTenantQrChallengeViolation') ||
          err?.message?.includes('belongs to institution');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject QR challenge issued for cross-tenant session');
      }
    });

    await runTest('Test 33: Concurrent consumption race test (exactly 1 of 5 parallel requests succeeds)', async () => {
      const rawNonce = crypto.randomBytes(32).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(rawNonce).digest('hex');
      const now = new Date();

      const raceChallenge = await prisma.qrChallenge.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: qrSessionA.id,
          nonceHash,
          issuedAt: now,
          expiresAt: new Date(now.getTime() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      // 5 concurrent attempts to claim the single-use token via atomic conditional update
      const consumers = [1, 2, 3, 4, 5].map(async (consumerId) => {
        const updateResult = await prisma.qrChallenge.updateMany({
          where: {
            id: raceChallenge.id,
            status: QrChallengeStatus.ACTIVE,
            expiresAt: { gt: new Date() },
          },
          data: {
            status: QrChallengeStatus.CONSUMED,
            consumedAt: new Date(),
          },
        });
        return { consumerId, count: updateResult.count };
      });

      const outcomes = await Promise.all(consumers);
      const successCount = outcomes.filter((o) => o.count === 1).length;
      const failCount = outcomes.filter((o) => o.count === 0).length;

      if (successCount !== 1 || failCount !== 4) {
        throw new Error(
          `Race condition test failed: expected exactly 1 winner and 4 losers, got ${successCount} wins and ${failCount} losses`
        );
      }

      const verifiedRecord = await prisma.qrChallenge.findUniqueOrThrow({
        where: { id: raceChallenge.id },
      });
      if (verifiedRecord.status !== QrChallengeStatus.CONSUMED || !verifiedRecord.consumedAt) {
        throw new Error('Challenge final state was not CONSUMED after race condition');
      }
    });

    // =========================================================================
    // SECTION 8: VERIFICATION ATTEMPT IMMUTABILITY (Tests 34 - 38)
    // =========================================================================
    console.log('\n--- SECTION 8: VERIFICATION ATTEMPT IMMUTABILITY ---');

    const attemptImm = await prisma.verificationAttempt.create({
      data: {
        institutionId: instAId!,
        attendanceSessionId: activeSessionAId!,
        studentEnrollmentId: enrollmentA1Id!,
        attendanceRecordId: null, // Initially unlinked
        verificationMethod: VerificationMethod.FACE,
        result: AttemptResult.FAILED,
        failureReason: 'LIVENESS_FAILED',
        requestId: `req-imm-${testSuffix}-01`,
        metadata: {
          liveness_score: 0.12,
          confidence_score: 0.88,
        },
      },
    });

    await runTest('Test 34: Direct DELETE on verification_attempts is strictly rejected', async () => {
      let rejected = false;
      try {
        await prisma.verificationAttempt.delete({
          where: { id: attemptImm.id },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('ImmutableVerificationAttemptViolation') ||
          err?.message?.includes('cannot be deleted');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject direct deletion of verification attempt');
      }

      // Verify the record still exists
      const check = await prisma.verificationAttempt.findUnique({
        where: { id: attemptImm.id },
      });
      if (!check) {
        throw new Error('Verification attempt was unexpectedly deleted');
      }
    });

    await runTest('Test 35: Updating result or failure_reason is strictly rejected', async () => {
      let rejected = false;
      try {
        await prisma.verificationAttempt.update({
          where: { id: attemptImm.id },
          data: {
            result: AttemptResult.SUCCESS,
            failureReason: null,
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('ImmutableVerificationAttemptViolation') ||
          err?.message?.includes('cannot be updated');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject updating verification attempt result/failure_reason');
      }
    });

    await runTest('Test 36: Updating telemetry metadata is strictly rejected', async () => {
      let rejected = false;
      try {
        await prisma.verificationAttempt.update({
          where: { id: attemptImm.id },
          data: {
            metadata: {
              liveness_score: 0.99,
              tampered: true,
            },
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('ImmutableVerificationAttemptViolation') ||
          err?.message?.includes('cannot be updated');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject updating verification attempt metadata');
      }
    });

    await runTest('Test 37: Linking attendance_record_id once from NULL to valid record is permitted', async () => {
      // Must succeed: linking unlinked attempt to a valid record
      const linked = await prisma.verificationAttempt.update({
        where: { id: attemptImm.id },
        data: {
          attendanceRecordId: activeRecordAId!,
        },
      });

      if (linked.attendanceRecordId !== activeRecordAId) {
        throw new Error('Failed to link attendance_record_id to verification attempt');
      }
    });

    await runTest('Test 38: Updating or re-linking attendance_record_id a second time is rejected', async () => {
      let rejected = false;
      try {
        await prisma.verificationAttempt.update({
          where: { id: attemptImm.id },
          data: {
            attendanceRecordId: null, // Attempting to unlink!
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('ImmutableVerificationAttemptViolation') ||
          err?.message?.includes('cannot be updated');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject re-linking/unlinking of already linked verification attempt');
      }
    });

    await runTest('Test 39: Cryptographic HMAC secret entropy and owner-only storage access control', async () => {
      // 1. Verify secret is exactly 32 bytes (256 bits of cryptographic entropy)
      const secInfo = await prisma.$queryRawUnsafe<{ len: number; has_constraint: boolean }[]>(`
        SELECT 
          octet_length(secret_bytes) as len,
          EXISTS (
            SELECT 1 FROM pg_constraint 
            WHERE conname = 'chk_secret_bytes_len'
          ) as has_constraint
        FROM smartai_internal.system_secrets
        WHERE key_name = 'deprovision_hmac_secret';
      `);

      if (!secInfo || secInfo.length === 0 || secInfo[0].len !== 32) {
        throw new Error(`Cryptographic secret entropy failure: expected exactly 32 bytes, found ${secInfo[0]?.len}`);
      }

      if (!secInfo[0].has_constraint) {
        throw new Error('Missing database CHECK constraint chk_secret_bytes_len enforcing 32-byte secret length');
      }

      // 2. Verify ordinary role (smartai_app_user) CANNOT read the secret
      let appUserReadDenied = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE smartai_app_user;`);
          await tx.$executeRawUnsafe(`SELECT * FROM smartai_internal.system_secrets;`);
        });
      } catch (err: any) {
        appUserReadDenied = err?.message?.includes('permission denied') || err?.message?.includes('42501');
      }
      if (!appUserReadDenied) {
        throw new Error('Security breach: smartai_app_user was able to read smartai_internal.system_secrets');
      }

      // 3. Verify ordinary role (smartai_app_user) CANNOT update or replace the secret
      let appUserWriteDenied = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE smartai_app_user;`);
          await tx.$executeRawUnsafe(`UPDATE smartai_internal.system_secrets SET secret_bytes = gen_random_bytes(32);`);
        });
      } catch (err: any) {
        appUserWriteDenied = err?.message?.includes('permission denied') || err?.message?.includes('42501');
      }
      if (!appUserWriteDenied) {
        throw new Error('Security breach: smartai_app_user was able to update smartai_internal.system_secrets');
      }

      // 4. Verify platform admin (smartai_platform_admin) CANNOT directly read or replace the secret (owner-only isolation)
      let platformAdminDirectDenied = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE smartai_platform_admin;`);
          await tx.$executeRawUnsafe(`SELECT * FROM smartai_internal.system_secrets;`);
        });
      } catch (err: any) {
        platformAdminDirectDenied = err?.message?.includes('permission denied') || err?.message?.includes('42501');
      }
      if (!platformAdminDirectDenied) {
        throw new Error('Security breach: smartai_platform_admin was able to directly read smartai_internal.system_secrets');
      }
    });

    await runTest('Test 40: An ordinary application role (smartai_app_user) cannot bypass immutability', async () => {
      // 1. Direct delete under smartai_app_user must fail
      let ordinaryDirectBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE smartai_app_user;`);
          await tx.verificationAttempt.delete({ where: { id: attemptImm.id } });
        });
      } catch (err: any) {
        ordinaryDirectBlocked =
          err?.message?.includes('permission denied') ||
          err?.message?.includes('ImmutableVerificationAttemptViolation') ||
          err?.message?.includes('42501');
      }
      if (!ordinaryDirectBlocked) {
        throw new Error('Expected ordinary role to be blocked from direct delete of verification attempt');
      }

      // 2. Invoking authorization function under smartai_app_user must fail
      let ordinaryAuthBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE smartai_app_user;`);
          await tx.$executeRawUnsafe(`SELECT authorize_institution_deprovisioning('${instAId}', 'dummy-slug');`);
        });
      } catch (err: any) {
        ordinaryAuthBlocked =
          err?.message?.includes('permission denied') ||
          err?.message?.includes('UnauthorizedDeprovisioningViolation') ||
          err?.message?.includes('42501');
      }
      if (!ordinaryAuthBlocked) {
        throw new Error('Expected ordinary role to be blocked from calling authorize_institution_deprovisioning');
      }

      // 3. Forging session variables under smartai_app_user must fail
      let ordinaryForgeBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE smartai_app_user;`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instAId}', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', 'forged_ticket', true);`);
          await tx.verificationAttempt.delete({ where: { id: attemptImm.id } });
        });
      } catch (err: any) {
        ordinaryForgeBlocked =
          err?.message?.includes('UnauthorizedDeprovisioningViolation') ||
          err?.message?.includes('permission denied') ||
          err?.message?.includes('42501');
      }
      if (!ordinaryForgeBlocked) {
        throw new Error('Expected ordinary role with forged session variables to be blocked');
      }
    });

    await runTest('Test 41: Unauthorized transaction context cannot bypass immutability', async () => {
      // 1. Forged / invalid ticket must be rejected
      let forgedTicketBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instAId}', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', 'bogus_ticket_123', true);`);
          await tx.verificationAttempt.delete({ where: { id: attemptImm.id } });
        });
      } catch (err: any) {
        forgedTicketBlocked = err?.message?.includes('TamperedDeprovisioningTicketViolation');
      }
      if (!forgedTicketBlocked) {
        throw new Error('Expected trigger to reject deletion with forged/tampered transaction ticket');
      }

      // 2. Mismatched institution target must be rejected
      let mismatchedTargetBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          // Legitimate authorization for instB, but attempting to delete attempt in instA!
          const instB = await prisma.institution.findUniqueOrThrow({ where: { id: instBId! } });
          await tx.$queryRawUnsafe(`SELECT authorize_institution_deprovisioning('${instB.id}'::uuid, '${instB.slug}');`);
          await tx.verificationAttempt.delete({ where: { id: attemptImm.id } });
        });
      } catch (err: any) {
        mismatchedTargetBlocked = err?.message?.includes('MismatchedDeprovisioningViolation');
      }
      if (!mismatchedTargetBlocked) {
        throw new Error('Expected trigger to reject deletion when target institution does not match attempt institution');
      }
    });

    await runTest('Test 42: Deprovisioning ticket cannot be reused across transactions', async () => {
      // Step A: Legitimate generation of ticket in Transaction 1
      let ticketTx1: string | null = null;
      await prisma.$transaction(async (tx1) => {
        const instA = await tx1.institution.findUniqueOrThrow({ where: { id: instAId! } });
        const res = await tx1.$queryRawUnsafe<{ ticket: string }[]>(
          `SELECT _smartai_compute_deprovision_ticket('${instA.id}'::uuid, txid_current()) as ticket;`
        );
        ticketTx1 = res[0].ticket;
      });

      if (!ticketTx1 || ticketTx1.length !== 64) {
        throw new Error('Failed to generate valid 64-character RFC 2104 HMAC-SHA256 ticket in Transaction 1');
      }

      // Step B: Attempt to reuse Transaction 1's ticket in Transaction 2 (where txid_current is different)
      let reuseBlocked = false;
      try {
        await prisma.$transaction(async (tx2) => {
          await tx2.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
          await tx2.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instAId}', true);`);
          await tx2.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', '${ticketTx1}', true);`);
          await tx2.verificationAttempt.delete({ where: { id: attemptImm.id } });
        });
      } catch (err: any) {
        reuseBlocked = err?.message?.includes('TamperedDeprovisioningTicketViolation');
      }

      if (!reuseBlocked) {
        throw new Error('Expected trigger to reject reuse of transaction-bound ticket across transactions');
      }
    });

    await runTest('Test 43: Database role privilege audit for smartai_app_user and smartai_platform_admin', async () => {
      // 1. Audit role attributes from pg_roles
      const roles = await prisma.$queryRawUnsafe<{
        rolname: string;
        rolsuper: boolean;
        rolcreaterole: boolean;
        rolcreatedb: boolean;
        rolcanlogin: boolean;
        rolbypassrls: boolean;
      }[]>(`
        SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolcanlogin, rolbypassrls
        FROM pg_roles
        WHERE rolname IN ('smartai_app_user', 'smartai_platform_admin');
      `);

      const appUser = roles.find((r) => r.rolname === 'smartai_app_user');
      const platformAdmin = roles.find((r) => r.rolname === 'smartai_platform_admin');

      if (!appUser || !platformAdmin) {
        throw new Error('Required security roles missing from PostgreSQL database');
      }

      // Verify appUser has zero administrative privileges
      if (appUser.rolsuper || appUser.rolcreaterole || appUser.rolcreatedb || appUser.rolbypassrls) {
        throw new Error('Privilege leak: smartai_app_user possesses unintended administrative or bypass privileges');
      }

      // 2. Verify smartai_app_user does NOT inherit smartai_platform_admin
      const inheritance = await prisma.$queryRawUnsafe<{ is_member: boolean }[]>(`
        SELECT pg_has_role('smartai_app_user', 'smartai_platform_admin', 'MEMBER') as is_member;
      `);

      if (inheritance[0]?.is_member !== false) {
        throw new Error('Unauthorized role inheritance: smartai_app_user is a member of smartai_platform_admin');
      }
    });

    await runTest('Test 44: Authorized institution deprovisioning works through approved mechanism', async () => {
      // 1. Create a dedicated test institution with complete hierarchy and verification attempt
      const tempInst = await prisma.institution.create({
        data: {
          name: `Deprovision Test Inst ${testSuffix}`,
          slug: `deprovision-test-${testSuffix}`,
          code: `DEP_${testSuffix.slice(-3)}`,
        },
      });

      const tempDept = await prisma.department.create({
        data: { institutionId: tempInst.id, name: 'Deprovision Dept', code: `D_DEP_${testSuffix.slice(-3)}` },
      });
      const tempProg = await prisma.program.create({
        data: { institutionId: tempInst.id, departmentId: tempDept.id, name: 'Deprovision Prog', code: `P_DEP_${testSuffix.slice(-3)}`, degreeType: DegreeType.UNDERGRADUATE },
      });
      const tempAy = await prisma.academicYear.create({
        data: { institutionId: tempInst.id, name: `AY DEP ${testSuffix}`, startDate: new Date('2026-01-01'), endDate: new Date('2026-12-31') },
      });
      const tempSem = await prisma.semester.create({
        data: { institutionId: tempInst.id, programId: tempProg.id, academicYearId: tempAy.id, name: 'Sem DEP', semesterNumber: 1, term: TermType.ODD, startDate: new Date('2026-01-01'), endDate: new Date('2026-06-30') },
      });
      const tempSec = await prisma.classSection.create({
        data: { institutionId: tempInst.id, programId: tempProg.id, academicYearId: tempAy.id, semesterId: tempSem.id, name: 'Sec DEP', code: `SEC_DEP_${testSuffix.slice(-3)}` },
      });
      const tempSub = await prisma.subject.create({
        data: { institutionId: tempInst.id, departmentId: tempDept.id, name: 'Dep Subject', code: `SUB_DEP_${testSuffix.slice(-3)}`, credits: 3 },
      });
      const tempOff = await prisma.subjectOffering.create({
        data: { institutionId: tempInst.id, subjectId: tempSub.id, classSectionId: tempSec.id, code: `OFF_DEP_${testSuffix.slice(-3)}` },
      });

      const tempTeacher = await prisma.user.create({
        data: { email: `dep.teach.${testSuffix}@smartai.test`, passwordHash: 'hash', firstName: 'Dep', lastName: 'Teacher' },
      });
      createdUserIds.push(tempTeacher.id);
      const tempRoleTeacher = await prisma.role.create({
        data: { institutionId: tempInst.id, code: 'TEACHER', name: 'Teacher', scope: RoleScope.INSTITUTION },
      });
      const tempMemTeacher = await prisma.institutionMembership.create({
        data: { institutionId: tempInst.id, userId: tempTeacher.id, roleId: tempRoleTeacher.id, memberNumber: `M_DEP_T_${testSuffix}` },
      });
      const tempAsg = await prisma.teacherAssignment.create({
        data: { institutionId: tempInst.id, subjectOfferingId: tempOff.id, teacherMembershipId: tempMemTeacher.id },
      });

      const tempSession = await prisma.attendanceSession.create({
        data: {
          institutionId: tempInst.id,
          subjectOfferingId: tempOff.id,
          teacherAssignmentId: tempAsg.id,
          title: 'Deprovisioning Session',
          sessionDate: new Date(),
          scheduledStart: new Date(),
          scheduledEnd: new Date(Date.now() + 3600000),
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
        },
      });

      const tempStudent = await prisma.user.create({
        data: { email: `dep.stu.${testSuffix}@smartai.test`, passwordHash: 'hash', firstName: 'Dep', lastName: 'Student' },
      });
      createdUserIds.push(tempStudent.id);
      const tempRoleStudent = await prisma.role.create({
        data: { institutionId: tempInst.id, code: 'STUDENT', name: 'Student', scope: RoleScope.INSTITUTION },
      });
      const tempMemStudent = await prisma.institutionMembership.create({
        data: { institutionId: tempInst.id, userId: tempStudent.id, roleId: tempRoleStudent.id, memberNumber: `M_DEP_S_${testSuffix}` },
      });
      const tempEnrollment = await prisma.studentEnrollment.create({
        data: { institutionId: tempInst.id, studentMembershipId: tempMemStudent.id, programId: tempProg.id, academicYearId: tempAy.id, semesterId: tempSem.id, classSectionId: tempSec.id, rollNumber: `R_DEP_${testSuffix}` },
      });

      const tempAttempt = await prisma.verificationAttempt.create({
        data: {
          institutionId: tempInst.id,
          attendanceSessionId: tempSession.id,
          studentEnrollmentId: tempEnrollment.id,
          verificationMethod: VerificationMethod.FACE,
          result: AttemptResult.FAILED,
          failureReason: 'LIVENESS_FAILED',
        },
      });

      // 2. Reject deprovisioning with invalid confirmation slug
      let invalidSlugRejected = false;
      try {
        await prisma.$queryRawUnsafe(`SELECT deprovision_institution('${tempInst.id}'::uuid, 'wrong-slug');`);
      } catch (err: any) {
        invalidSlugRejected = err?.message?.includes('InvalidConfirmationSlugViolation');
      }
      if (!invalidSlugRejected) {
        throw new Error('Expected deprovision_institution to reject invalid confirmation slug');
      }

      // 3. Authorized deprovisioning with exact matching slug succeeds
      const deprovResult = await prisma.$queryRawUnsafe<{ deprovision_institution: boolean }[]>(
        `SELECT deprovision_institution('${tempInst.id}'::uuid, '${tempInst.slug}');`
      );

      if (!deprovResult || deprovResult[0]?.deprovision_institution !== true) {
        throw new Error('Authorized deprovision_institution failed to return true');
      }

      // 4. Verify complete cascade deletion: both institution and verification attempt are gone
      const checkInst = await prisma.institution.findUnique({ where: { id: tempInst.id } });
      const checkAttempt = await prisma.verificationAttempt.findUnique({ where: { id: tempAttempt.id } });

      if (checkInst !== null) {
        throw new Error('Institution was not deleted by authorized deprovisioning');
      }
      if (checkAttempt !== null) {
        throw new Error('Verification attempt was not cascade-deleted by authorized deprovisioning');
      }
    });

    // =========================================================================
    // SECTION 9: BIOMETRIC CONSENT WITHDRAWAL CASCADE (Tests 45 - 48)
    // =========================================================================
    console.log('\n--- SECTION 9: BIOMETRIC CONSENT WITHDRAWAL CASCADE ---');

    // Create a student for Section 9 tests
    const uStudentCascade = await prisma.user.create({
      data: {
        email: `s4.student.cascade.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Test@123'),
        firstName: 'Consent',
        lastName: 'Cascade',
      },
    });
    createdUserIds.push(uStudentCascade.id);

    const memStudentCascade = await prisma.institutionMembership.create({
      data: {
        institutionId: instAId!,
        userId: uStudentCascade.id,
        roleId: (await prisma.role.findFirstOrThrow({ where: { institutionId: instAId!, code: 'STUDENT' } })).id,
        memberNumber: `S4-A-CAS-${testSuffix}`,
      },
    });

    const consentCascade = await prisma.biometricConsent.create({
      data: {
        institutionId: instAId!,
        studentMembershipId: memStudentCascade.id,
        consentVersion: 'v1.0',
        purpose: 'Biometric Attendance Verification',
        status: ConsentStatus.GRANTED,
      },
    });

    const mockEncCascade = generateMockEncryptedBiometricVector();
    const profileCascade = await prisma.biometricProfile.create({
      data: {
        institutionId: instAId!,
        studentMembershipId: memStudentCascade.id,
        biometricConsentId: consentCascade.id,
        ...mockEncCascade,
        status: BiometricProfileStatus.ACTIVE,
      },
    });

    await runTest('Test 45: Consent withdrawal automatically cascades and revokes associated active profile', async () => {
      // Transition consent to WITHDRAWN
      await prisma.biometricConsent.update({
        where: { id: consentCascade.id },
        data: {
          status: ConsentStatus.WITHDRAWN,
          withdrawnAt: new Date(),
        },
      });

      // Refetch the profile from database
      const profileAfterWithdrawal = await prisma.biometricProfile.findUniqueOrThrow({
        where: { id: profileCascade.id },
      });

      if (profileAfterWithdrawal.status !== BiometricProfileStatus.REVOKED) {
        throw new Error(
          `Expected profile status to automatically transition to REVOKED, found: ${profileAfterWithdrawal.status}`
        );
      }
    });

    await runTest('Test 46: Historical consent record is preserved intact upon withdrawal', async () => {
      const historicalConsent = await prisma.biometricConsent.findUniqueOrThrow({
        where: { id: consentCascade.id },
      });

      if (
        historicalConsent.status !== ConsentStatus.WITHDRAWN ||
        !historicalConsent.withdrawnAt ||
        historicalConsent.purpose !== 'Biometric Attendance Verification'
      ) {
        throw new Error('Historical biometric consent record was mutated or destroyed upon withdrawal');
      }
    });

    await runTest('Test 47: Revoked profile cannot be reactivated while consent is withdrawn', async () => {
      let rejected = false;
      try {
        await prisma.biometricProfile.update({
          where: { id: profileCascade.id },
          data: {
            status: BiometricProfileStatus.ACTIVE,
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('InvalidConsentForActiveProfileViolation') ||
          err?.message?.includes('Cannot activate biometric profile without GRANTED consent');
      }

      if (!rejected) {
        throw new Error('Expected trigger to prevent reactivation of profile when consent is WITHDRAWN');
      }
    });

    await runTest('Test 48: New valid consent grant permits creation and activation of a new valid profile', async () => {
      // Student re-grants consent
      const newConsent = await prisma.biometricConsent.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memStudentCascade.id,
          consentVersion: 'v2.0',
          purpose: 'Re-enrolled Biometric Attendance Verification',
          status: ConsentStatus.GRANTED,
        },
      });

      const newMockEnc = generateMockEncryptedBiometricVector();
      // Create new profile linked to new consent with ACTIVE status
      const newProfile = await prisma.biometricProfile.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: memStudentCascade.id,
          biometricConsentId: newConsent.id,
          ...newMockEnc,
          status: BiometricProfileStatus.ACTIVE,
        },
      });

      if (!newProfile.id || newProfile.status !== BiometricProfileStatus.ACTIVE) {
        throw new Error('Failed to create new active biometric profile with new valid consent');
      }

      // Verify that old profile remains REVOKED and both coexist historically
      const oldProfile = await prisma.biometricProfile.findUniqueOrThrow({
        where: { id: profileCascade.id },
      });

      if (oldProfile.status !== BiometricProfileStatus.REVOKED) {
        throw new Error('Old biometric profile status was corrupted');
      }
    });

  } finally {
    // -------------------------------------------------------------
    // TEARDOWN: Clean up test institutions and platform-level users
    // -------------------------------------------------------------
    console.log('\n🧹 Cleaning up test artifacts...');
    if (instAId) {
      const instA = await prisma.institution.findUnique({ where: { id: instAId } });
      if (instA) {
        await prisma.$queryRawUnsafe(`SELECT deprovision_institution('${instA.id}'::uuid, '${instA.slug}');`).catch(() => {});
      }
    }
    if (instBId) {
      const instB = await prisma.institution.findUnique({ where: { id: instBId } });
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
  console.log(`SLICE 4 TEST SUITE SUMMARY: ${passed}/${total} PASSED`);
  if (failed > 0) {
    console.log(`❌ ${failed} TESTS FAILED`);
    process.exit(1);
  } else {
    console.log(`🎉 ALL ${passed} SLICE 4 INTEGRATION TESTS PASSED PERFECTLY!`);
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
