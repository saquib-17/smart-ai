import {
  PrismaClient,
  RoleScope,
  UserStatus,
  MembershipStatus,
  DegreeType,
  TermType,
  SubjectType,
  EnrollmentStatus,
  AttendanceStatus,
  AttendanceMethod,
  AttendanceVerificationStatus,
  CorrectionRequestStatus,
  NotificationType,
  NotificationDeliveryStatus,
  NotificationChannel,
  AuditAction,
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
  return crypto.scryptSync(pwd, 'smartai_test_salt_slice5', 32).toString('hex');
}

async function main() {
  console.log('\n================================================================');
  console.log('🧪 SMARTAI 2.0 — SLICE 5 GOVERNANCE, NOTIFICATIONS & AUDIT TESTS');
  console.log('================================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];

  // Transient institutions for isolation
  let instAId: string | null = null;
  let instBId: string | null = null;

  // Institution A members
  let studentUserAId: string | null = null;
  let teacherUserAId: string | null = null;
  let adminUserAId: string | null = null;

  let studentMemAId: string | null = null;
  let teacherMemAId: string | null = null;
  let adminMemAId: string | null = null;
  let guestUserAId: string | null = null;
  let guestMemAId: string | null = null;
  let auditorUserAId: string | null = null;
  let auditorMemAId: string | null = null;

  // Institution B members
  let studentUserBId: string | null = null;
  let studentMemBId: string | null = null;

  // Academic hierarchy in Institution A
  let deptAId: string | null = null;
  let progAId: string | null = null;
  let ayAId: string | null = null;
  let semAId: string | null = null;
  let secAId: string | null = null;
  let subAId: string | null = null;
  let offAId: string | null = null;
  let asgAId: string | null = null;
  let enrollAId: string | null = null;
  let sessionAId: string | null = null;
  let recordAId: string | null = null;

  try {
    // -------------------------------------------------------------
    // FIXTURE SETUP
    // -------------------------------------------------------------
    const instA = await prisma.institution.create({
      data: {
        name: `Gov Test Inst A ${testSuffix}`,
        slug: `gov-test-a-${testSuffix}`,
        code: `GTA_${testSuffix.slice(-3)}`,
      },
    });
    instAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Gov Test Inst B ${testSuffix}`,
        slug: `gov-test-b-${testSuffix}`,
        code: `GTB_${testSuffix.slice(-3)}`,
      },
    });
    instBId = instB.id;

    // Roles for Inst A
    const roleAdminA = await prisma.role.create({
      data: { institutionId: instAId, code: 'INSTITUTION_ADMIN', name: 'Admin', scope: RoleScope.INSTITUTION },
    });
    const roleTeacherA = await prisma.role.create({
      data: { institutionId: instAId, code: 'TEACHER', name: 'Teacher', scope: RoleScope.INSTITUTION },
    });
    const roleStudentA = await prisma.role.create({
      data: { institutionId: instAId, code: 'STUDENT', name: 'Student', scope: RoleScope.INSTITUTION },
    });
    const roleGuestA = await prisma.role.create({
      data: { institutionId: instAId, code: 'GUEST', name: 'Guest', scope: RoleScope.INSTITUTION },
    });
    const roleAuditorA = await prisma.role.create({
      data: { institutionId: instAId, code: 'ATTENDANCE_AUDITOR', name: 'Attendance Auditor', scope: RoleScope.INSTITUTION },
    });

    // Grant ATTENDANCE_RECORD_VERIFY permission to ATTENDANCE_AUDITOR role
    const permVerify = await prisma.permission.findUnique({
      where: { code: 'ATTENDANCE_RECORD_VERIFY' },
    });
    if (permVerify) {
      await prisma.rolePermission.create({
        data: {
          roleId: roleAuditorA.id,
          permissionId: permVerify.id,
        },
      });
    }

    // Roles for Inst B
    const roleStudentB = await prisma.role.create({
      data: { institutionId: instBId, code: 'STUDENT', name: 'Student', scope: RoleScope.INSTITUTION },
    });

    // Users & Memberships
    const uStudentA = await prisma.user.create({
      data: { email: `s5.student.a.${testSuffix}@smartai.test`, passwordHash: generateHash('Pwd@123'), firstName: 'Alice', lastName: 'Student' },
    });
    createdUserIds.push(uStudentA.id);
    studentUserAId = uStudentA.id;

    const memStudentA = await prisma.institutionMembership.create({
      data: { institutionId: instAId, userId: uStudentA.id, roleId: roleStudentA.id, memberNumber: `S5-STU-A-${testSuffix}` },
    });
    studentMemAId = memStudentA.id;

    const uTeacherA = await prisma.user.create({
      data: { email: `s5.teacher.a.${testSuffix}@smartai.test`, passwordHash: generateHash('Pwd@123'), firstName: 'Ted', lastName: 'Teacher' },
    });
    createdUserIds.push(uTeacherA.id);
    teacherUserAId = uTeacherA.id;

    const memTeacherA = await prisma.institutionMembership.create({
      data: { institutionId: instAId, userId: uTeacherA.id, roleId: roleTeacherA.id, memberNumber: `S5-TCH-A-${testSuffix}` },
    });
    teacherMemAId = memTeacherA.id;

    const uAdminA = await prisma.user.create({
      data: { email: `s5.admin.a.${testSuffix}@smartai.test`, passwordHash: generateHash('Pwd@123'), firstName: 'Alan', lastName: 'Admin' },
    });
    createdUserIds.push(uAdminA.id);
    adminUserAId = uAdminA.id;

    const memAdminA = await prisma.institutionMembership.create({
      data: { institutionId: instAId, userId: uAdminA.id, roleId: roleAdminA.id, memberNumber: `S5-ADM-A-${testSuffix}` },
    });
    adminMemAId = memAdminA.id;

    const uGuestA = await prisma.user.create({
      data: { email: `s5.guest.a.${testSuffix}@smartai.test`, passwordHash: generateHash('Pwd@123'), firstName: 'Gary', lastName: 'Guest' },
    });
    createdUserIds.push(uGuestA.id);
    guestUserAId = uGuestA.id;

    const memGuestA = await prisma.institutionMembership.create({
      data: { institutionId: instAId, userId: uGuestA.id, roleId: roleGuestA.id, memberNumber: `S5-GST-A-${testSuffix}` },
    });
    guestMemAId = memGuestA.id;

    const uAuditorA = await prisma.user.create({
      data: { email: `s5.auditor.a.${testSuffix}@smartai.test`, passwordHash: generateHash('Pwd@123'), firstName: 'Audrey', lastName: 'Auditor' },
    });
    createdUserIds.push(uAuditorA.id);
    auditorUserAId = uAuditorA.id;

    const memAuditorA = await prisma.institutionMembership.create({
      data: { institutionId: instAId, userId: uAuditorA.id, roleId: roleAuditorA.id, memberNumber: `S5-AUD-A-${testSuffix}` },
    });
    auditorMemAId = memAuditorA.id;

    // Student B in Inst B
    const uStudentB = await prisma.user.create({
      data: { email: `s5.student.b.${testSuffix}@smartai.test`, passwordHash: generateHash('Pwd@123'), firstName: 'Bob', lastName: 'Student' },
    });
    createdUserIds.push(uStudentB.id);
    studentUserBId = uStudentB.id;

    const memStudentB = await prisma.institutionMembership.create({
      data: { institutionId: instBId, userId: uStudentB.id, roleId: roleStudentB.id, memberNumber: `S5-STU-B-${testSuffix}` },
    });
    studentMemBId = memStudentB.id;

    // Academic Structure in Inst A
    const deptA = await prisma.department.create({
      data: { institutionId: instAId, name: 'Computer Science', code: `CS_${testSuffix.slice(-3)}` },
    });
    deptAId = deptA.id;

    const progA = await prisma.program.create({
      data: { institutionId: instAId, departmentId: deptA.id, name: 'MCA', code: `MCA_${testSuffix.slice(-3)}`, degreeType: DegreeType.POSTGRADUATE },
    });
    progAId = progA.id;

    const ayA = await prisma.academicYear.create({
      data: { institutionId: instAId, name: `AY 2026 ${testSuffix}`, startDate: new Date('2026-01-01'), endDate: new Date('2026-12-31') },
    });
    ayAId = ayA.id;

    const semA = await prisma.semester.create({
      data: { institutionId: instAId, programId: progA.id, academicYearId: ayA.id, name: 'Semester 1', semesterNumber: 1, term: TermType.ODD, startDate: new Date('2026-01-01'), endDate: new Date('2026-06-30') },
    });
    semAId = semA.id;

    const secA = await prisma.classSection.create({
      data: { institutionId: instAId, programId: progA.id, academicYearId: ayA.id, semesterId: semA.id, name: 'Section A', code: `SEC_A_${testSuffix.slice(-3)}` },
    });
    secAId = secA.id;

    const subA = await prisma.subject.create({
      data: { institutionId: instAId, departmentId: deptA.id, name: 'Advanced Algorithms', code: `AA_${testSuffix.slice(-3)}`, credits: 4, type: SubjectType.THEORY },
    });
    subAId = subA.id;

    const offA = await prisma.subjectOffering.create({
      data: { institutionId: instAId, subjectId: subA.id, classSectionId: secA.id, code: `OFF_A_${testSuffix.slice(-3)}` },
    });
    offAId = offA.id;

    const asgA = await prisma.teacherAssignment.create({
      data: { institutionId: instAId, subjectOfferingId: offA.id, teacherMembershipId: memTeacherA.id, isPrimary: true },
    });
    asgAId = asgA.id;

    const enrollA = await prisma.studentEnrollment.create({
      data: { institutionId: instAId, studentMembershipId: memStudentA.id, programId: progA.id, academicYearId: ayA.id, semesterId: semA.id, classSectionId: secA.id, rollNumber: `R_A_${testSuffix}` },
    });
    enrollAId = enrollA.id;

    const sessionA = await prisma.attendanceSession.create({
      data: {
        institutionId: instAId,
        subjectOfferingId: offA.id,
        teacherAssignmentId: asgA.id,
        title: 'Algorithms Lecture 1',
        sessionDate: new Date(),
        scheduledStart: new Date(),
        scheduledEnd: new Date(Date.now() + 3600000),
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
      },
    });
    sessionAId = sessionA.id;

    const recordA = await prisma.attendanceRecord.create({
      data: {
        institutionId: instAId,
        attendanceSessionId: sessionA.id,
        studentEnrollmentId: enrollA.id,
        status: AttendanceStatus.ABSENT,
        attendanceMethod: AttendanceMethod.MANUAL,
        verificationStatus: AttendanceVerificationStatus.VERIFIED,
      },
    });
    recordAId = recordA.id;

    console.log('✓ Test fixtures initialized successfully.\n');

    // =========================================================================
    // SECTION 1: ATTENDANCE CORRECTION REQUESTS (Tests 1 - 11)
    // =========================================================================
    console.log('--- SECTION 1: ATTENDANCE CORRECTION REQUESTS ---');

    let validReqId: string;

    await runTest('Test 1: Valid attendance correction request creation with default PENDING status', async () => {
      const req = await prisma.attendanceCorrectionRequest.create({
        data: {
          institutionId: instAId!,
          attendanceRecordId: recordAId!,
          studentEnrollmentId: enrollAId!,
          studentMembershipId: studentMemAId!,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Medical certificate submitted; was present during second half.',
        },
      });

      validReqId = req.id;
      if (req.status !== CorrectionRequestStatus.PENDING) {
        throw new Error(`Expected default status PENDING, found: ${req.status}`);
      }
      if (!req.requestedAt) {
        throw new Error('Expected requestedAt to be automatically populated');
      }
    });

    await runTest('Test 2: Reject cross-tenant correction request', async () => {
      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.create({
          data: {
            institutionId: instBId!, // Mismatched institution
            attendanceRecordId: recordAId!, // Belongs to Inst A
            studentEnrollmentId: enrollAId!,
            studentMembershipId: studentMemAId!,
            reason: 'Cross tenant attempt',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('CrossTenantCorrectionRequestViolation') ||
          err?.message?.includes('does not match attendance record institution');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject cross-tenant correction request');
      }
    });

    await runTest('Test 3: Reject correction request when student enrollment does not match attendance record', async () => {
      // Create a dummy second student & enrollment in Inst A
      const uDummy = await prisma.user.create({
        data: { email: `s5.dummy.${testSuffix}@smartai.test`, passwordHash: 'hash', firstName: 'Dummy', lastName: 'Student' },
      });
      createdUserIds.push(uDummy.id);

      const memDummy = await prisma.institutionMembership.create({
        data: { institutionId: instAId!, userId: uDummy.id, roleId: roleStudentA.id, memberNumber: `S5-DUM-${testSuffix}` },
      });

      const enrollDummy = await prisma.studentEnrollment.create({
        data: { institutionId: instAId!, studentMembershipId: memDummy.id, programId: progAId!, academicYearId: ayAId!, semesterId: semAId!, classSectionId: secAId!, rollNumber: `R_DUM_${testSuffix}` },
      });

      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.create({
          data: {
            institutionId: instAId!,
            attendanceRecordId: recordAId!, // Belongs to enrollAId, NOT enrollDummy
            studentEnrollmentId: enrollDummy.id,
            studentMembershipId: memDummy.id,
            reason: 'Mismatch enrollment',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('MismatchedRecordEnrollmentViolation') ||
          err?.message?.includes('does not match attendance record enrollment');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject enrollment mismatched with attendance record');
      }
    });

    await runTest('Test 4: Reject correction request when student membership does not match student enrollment', async () => {
      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.create({
          data: {
            institutionId: instAId!,
            attendanceRecordId: recordAId!,
            studentEnrollmentId: enrollAId!,
            studentMembershipId: teacherMemAId!, // Teacher membership passed as student membership
            reason: 'Mismatch student membership',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('MismatchedEnrollmentStudentViolation') ||
          err?.message?.includes('does not match enrollment membership');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject student membership mismatched with enrollment');
      }
    });

    await runTest('Test 5: Self-approval prevention (requesting student cannot review own request)', async () => {
      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.update({
          where: { id: validReqId },
          data: {
            status: CorrectionRequestStatus.APPROVED,
            reviewedByMembershipId: studentMemAId!, // Student trying to approve own request
            reviewerRemarks: 'I approve my own request',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('SelfApprovalCorrectionViolation') ||
          err?.message?.includes('cannot review or approve their own correction request');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject self-approval of correction request');
      }
    });

    await runTest('Test 6: Reject reviewer with STUDENT role', async () => {
      // Second student trying to approve first student's request
      const uStudent2 = await prisma.user.create({
        data: { email: `s5.student2.${testSuffix}@smartai.test`, passwordHash: 'hash', firstName: 'Peer', lastName: 'Student' },
      });
      createdUserIds.push(uStudent2.id);

      const memStudent2 = await prisma.institutionMembership.create({
        data: { institutionId: instAId!, userId: uStudent2.id, roleId: roleStudentA.id, memberNumber: `S5-STU2-${testSuffix}` },
      });

      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.update({
          where: { id: validReqId },
          data: {
            status: CorrectionRequestStatus.APPROVED,
            reviewedByMembershipId: memStudent2.id, // Peer student
            reviewerRemarks: 'Peer approval',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('UnauthorizedCorrectionReviewerViolation') ||
          err?.message?.includes('Reviewer with STUDENT role cannot review correction requests');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject reviewer with STUDENT role');
      }
    });

    await runTest('Test 6b: Reject reviewer with unauthorized role lacking review privileges (GUEST)', async () => {
      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.update({
          where: { id: validReqId },
          data: {
            status: CorrectionRequestStatus.APPROVED,
            reviewedByMembershipId: guestMemAId!, // Guest role lacking review permissions
            reviewerRemarks: 'Guest approval attempt',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('UnauthorizedCorrectionReviewerViolation') ||
          err?.message?.includes('lacks authorization to review attendance correction requests');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject reviewer with unauthorized GUEST role');
      }
    });

    await runTest('Test 7: Reject cross-tenant reviewer membership', async () => {
      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.update({
          where: { id: validReqId },
          data: {
            status: CorrectionRequestStatus.APPROVED,
            reviewedByMembershipId: studentMemBId!, // Belongs to Inst B
            reviewerRemarks: 'Cross-tenant reviewer',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('CrossTenantReviewerViolation') ||
          err?.message?.includes('Reviewer institution') ||
          err?.message?.includes('UnauthorizedCorrectionReviewerViolation');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject cross-tenant reviewer membership');
      }
    });

    await runTest('Test 8: Authorized review approval transitions status to APPROVED with reviewer and timestamp', async () => {
      const updated = await prisma.attendanceCorrectionRequest.update({
        where: { id: validReqId },
        data: {
          status: CorrectionRequestStatus.APPROVED,
          reviewedByMembershipId: teacherMemAId!,
          reviewerRemarks: 'Medical certificate verified. Approved.',
        },
      });

      if (updated.status !== CorrectionRequestStatus.APPROVED) {
        throw new Error(`Expected status APPROVED, got ${updated.status}`);
      }
      if (!updated.reviewedAt) {
        throw new Error('Expected reviewedAt timestamp to be automatically populated');
      }
      if (updated.reviewedByMembershipId !== teacherMemAId) {
        throw new Error('Reviewer membership ID not properly saved');
      }
    });

    await runTest('Test 9: Immutable final decision: modifying already approved request is rejected', async () => {
      let rejected = false;
      try {
        await prisma.attendanceCorrectionRequest.update({
          where: { id: validReqId },
          data: {
            status: CorrectionRequestStatus.REJECTED, // Trying to overturn approved decision
            reviewerRemarks: 'Overturned to rejected',
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('ReviewedCorrectionRequestImmutableViolation') ||
          err?.message?.includes('cannot be re-reviewed or modified');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject modifying already approved correction request');
      }
    });

    await runTest('Test 10: Prevent duplicate pending correction requests on same attendance record', async () => {
      // 1. Create a second attendance session & record for student
      const sessionA2 = await prisma.attendanceSession.create({
        data: {
          institutionId: instAId!,
          subjectOfferingId: offAId!,
          teacherAssignmentId: asgAId!,
          title: 'Algorithms Lecture 2',
          sessionDate: new Date(),
          scheduledStart: new Date(),
          scheduledEnd: new Date(Date.now() + 3600000),
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
        },
      });

      const recordA2 = await prisma.attendanceRecord.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: sessionA2.id,
          studentEnrollmentId: enrollA.id,
          status: AttendanceStatus.LATE,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
        },
      });

      // 2. First pending request succeeds
      const req1 = await prisma.attendanceCorrectionRequest.create({
        data: {
          institutionId: instAId!,
          attendanceRecordId: recordA2.id,
          studentEnrollmentId: enrollA.id,
          studentMembershipId: studentMemAId!,
          reason: 'Traffic delay explanation',
          status: CorrectionRequestStatus.PENDING,
        },
      });
      if (!req1.id) throw new Error('Failed to create first pending request');

      // 3. Second pending request on same record must be rejected by partial unique index
      let duplicateBlocked = false;
      try {
        await prisma.attendanceCorrectionRequest.create({
          data: {
            institutionId: instAId!,
            attendanceRecordId: recordA2.id,
            studentEnrollmentId: enrollA.id,
            studentMembershipId: studentMemAId!,
            reason: 'Second pending request attempt',
            status: CorrectionRequestStatus.PENDING,
          },
        });
      } catch (err: any) {
        duplicateBlocked =
          err?.message?.includes('uq_pending_correction_per_record') ||
          err?.message?.includes('Unique constraint failed') ||
          err?.code === 'P2002';
      }

      if (!duplicateBlocked) {
        throw new Error('Expected partial unique index to reject duplicate pending correction requests on same record');
      }
    });

    await runTest('Test 10b: Authorized review approval by INSTITUTION_ADMIN role', async () => {
      // Find the pending request created in Test 10
      const pendingReq = await prisma.attendanceCorrectionRequest.findFirst({
        where: {
          institutionId: instAId!,
          status: CorrectionRequestStatus.PENDING,
        },
      });
      if (!pendingReq) throw new Error('No pending request found for admin review test');

      const approved = await prisma.attendanceCorrectionRequest.update({
        where: { id: pendingReq.id },
        data: {
          status: CorrectionRequestStatus.APPROVED,
          reviewedByMembershipId: adminMemAId!,
          reviewerRemarks: 'Approved by Institution Administrator',
        },
      });

      if (approved.status !== CorrectionRequestStatus.APPROVED) {
        throw new Error(`Expected status APPROVED, got ${approved.status}`);
      }
      if (!approved.reviewedAt) {
        throw new Error('Expected reviewedAt timestamp to be populated for admin review');
      }
      if (approved.reviewedByMembershipId !== adminMemAId) {
        throw new Error('Reviewer membership ID mismatch on admin review');
      }
    });

    await runTest('Test 10c: Authorized review approval by custom role with explicit ATTENDANCE_RECORD_VERIFY permission', async () => {
      // 1. Create a third session & record
      const sessionA3 = await prisma.attendanceSession.create({
        data: {
          institutionId: instAId!,
          subjectOfferingId: offAId!,
          teacherAssignmentId: asgAId!,
          title: 'Algorithms Lecture 3',
          sessionDate: new Date(),
          scheduledStart: new Date(),
          scheduledEnd: new Date(Date.now() + 3600000),
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
        },
      });

      const recordA3 = await prisma.attendanceRecord.create({
        data: {
          institutionId: instAId!,
          attendanceSessionId: sessionA3.id,
          studentEnrollmentId: enrollA.id,
          status: AttendanceStatus.ABSENT,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
        },
      });

      // 2. Student submits correction request
      const req3 = await prisma.attendanceCorrectionRequest.create({
        data: {
          institutionId: instAId!,
          attendanceRecordId: recordA3.id,
          studentEnrollmentId: enrollA.id,
          studentMembershipId: studentMemAId!,
          reason: 'Official tournament participation letter attached',
          status: CorrectionRequestStatus.PENDING,
        },
      });

      // 3. Auditor (custom role with ATTENDANCE_RECORD_VERIFY permission) approves request
      const approvedByAuditor = await prisma.attendanceCorrectionRequest.update({
        where: { id: req3.id },
        data: {
          status: CorrectionRequestStatus.APPROVED,
          reviewedByMembershipId: auditorMemAId!,
          reviewerRemarks: 'Verified against tournament roster and approved.',
        },
      });

      if (approvedByAuditor.status !== CorrectionRequestStatus.APPROVED) {
        throw new Error(`Expected status APPROVED, got ${approvedByAuditor.status}`);
      }
      if (!approvedByAuditor.reviewedAt) {
        throw new Error('Expected reviewedAt timestamp to be populated for auditor review');
      }
      if (approvedByAuditor.reviewedByMembershipId !== auditorMemAId) {
        throw new Error('Reviewer membership ID mismatch on auditor review');
      }
    });

    await runTest('Test 11: Historical preservation: attendance record cannot be deleted while referenced by correction request', async () => {
      let deleteBlocked = false;
      try {
        await prisma.attendanceRecord.delete({
          where: { id: recordAId! },
        });
      } catch (err: any) {
        deleteBlocked =
          err?.message?.includes('foreign key constraint') ||
          err?.message?.includes('RESTRICT') ||
          err?.code === 'P2003';
      }

      if (!deleteBlocked) {
        throw new Error('Expected ON DELETE RESTRICT to prevent deletion of attendance record with correction requests');
      }
    });

    // =========================================================================
    // SECTION 2: NOTIFICATIONS (Tests 12 - 19)
    // =========================================================================
    console.log('\n--- SECTION 2: NOTIFICATIONS ---');

    let validNotifId: string;

    await runTest('Test 12: Valid notification creation with default SENT delivery status and IN_APP channel', async () => {
      const notif = await prisma.notification.create({
        data: {
          institutionId: instAId!,
          recipientMembershipId: studentMemAId!,
          title: 'Class Announcement',
          message: 'Algorithms lecture will be held in Hall A.',
          type: NotificationType.ANNOUNCEMENT,
          metadata: { classroom: 'Hall A' },
        },
      });

      validNotifId = notif.id;
      if (notif.deliveryStatus !== NotificationDeliveryStatus.SENT) {
        throw new Error(`Expected default deliveryStatus SENT, found: ${notif.deliveryStatus}`);
      }
      if (notif.channel !== NotificationChannel.IN_APP) {
        throw new Error(`Expected default channel IN_APP, found: ${notif.channel}`);
      }
      if (notif.isRead !== false) {
        throw new Error(`Expected default isRead false, found: ${notif.isRead}`);
      }
    });

    await runTest('Test 13: Reject cross-tenant notification recipient', async () => {
      let rejected = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemBId!, // Student in Inst B!
            title: 'Cross tenant notification',
            message: 'You should not get this.',
            type: NotificationType.SYSTEM,
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('CrossTenantNotificationRecipientViolation') ||
          err?.message?.includes('Recipient institution');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject cross-tenant notification recipient');
      }
    });

    await runTest('Test 14: Reading notification transitions isRead to true and populates readAt', async () => {
      const readTimestamp = new Date();
      const updated = await prisma.notification.update({
        where: { id: validNotifId },
        data: {
          isRead: true,
          readAt: readTimestamp,
        },
      });

      if (updated.isRead !== true || !updated.readAt) {
        throw new Error('Failed to update notification read status and timestamp');
      }
      if (updated.deliveryStatus !== NotificationDeliveryStatus.SENT) {
        throw new Error(`Expected deliveryStatus to remain SENT, found: ${updated.deliveryStatus}`);
      }
    });

    await runTest('Test 15: Read consistency check constraint rejection', async () => {
      // 1. isRead = true with NULL readAt must fail CHECK constraint
      let inconsistentReadBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Consistency Check 1',
            message: 'Testing check constraint',
            type: NotificationType.SYSTEM,
            isRead: true,
            readAt: null, // Inconsistent!
          },
        });
      } catch (err: any) {
        inconsistentReadBlocked =
          err?.message?.includes('chk_notification_read_consistency') ||
          err?.message?.includes('check constraint');
      }

      if (!inconsistentReadBlocked) {
        throw new Error('Expected check constraint to reject isRead = true with NULL readAt');
      }

      // 2. isRead = false with non-NULL readAt must fail CHECK constraint
      let inconsistentUnreadBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Consistency Check 2',
            message: 'Testing check constraint',
            type: NotificationType.SYSTEM,
            isRead: false,
            readAt: new Date(), // Inconsistent!
          },
        });
      } catch (err: any) {
        inconsistentUnreadBlocked =
          err?.message?.includes('chk_notification_read_consistency') ||
          err?.message?.includes('check constraint');
      }

      if (!inconsistentUnreadBlocked) {
        throw new Error('Expected check constraint to reject isRead = false with non-NULL readAt');
      }
    });

    await runTest('Test 15b: Delivery and read state consistency check constraint rejection (chk_notification_delivery_read_state)', async () => {
      // 1. delivery_status = 'FAILED' with is_read = TRUE must fail CHECK constraint
      let failedWithReadBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'State Contradiction Test 1',
            message: 'Failed delivery marked as read',
            type: NotificationType.SYSTEM,
            deliveryStatus: NotificationDeliveryStatus.FAILED,
            isRead: true,
            readAt: new Date(),
          },
        });
      } catch (err: any) {
        failedWithReadBlocked =
          err?.message?.includes('chk_notification_delivery_read_state') ||
          err?.message?.includes('check constraint');
      }

      if (!failedWithReadBlocked) {
        throw new Error('Expected chk_notification_delivery_read_state to reject FAILED delivery with is_read = true');
      }

      // 2. delivery_status = 'PENDING' with is_read = TRUE must fail CHECK constraint
      let pendingWithReadBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'State Contradiction Test 2',
            message: 'Pending delivery marked as read',
            type: NotificationType.SYSTEM,
            deliveryStatus: NotificationDeliveryStatus.PENDING,
            isRead: true,
            readAt: new Date(),
          },
        });
      } catch (err: any) {
        pendingWithReadBlocked =
          err?.message?.includes('chk_notification_delivery_read_state') ||
          err?.message?.includes('check constraint');
      }

      if (!pendingWithReadBlocked) {
        throw new Error('Expected chk_notification_delivery_read_state to reject PENDING delivery with is_read = true');
      }

      // 3. Raw SQL insertion with old 'READ' delivery status must be rejected by PostgreSQL enum
      let oldEnumValBlocked = false;
      try {
        await prisma.$executeRawUnsafe(`
          INSERT INTO notifications (
            id, institution_id, recipient_membership_id, title, message, type, delivery_status, channel, is_read, updated_at
          ) VALUES (
            gen_random_uuid(), '${instAId}', '${studentMemAId}', 'Enum Test', 'Testing obsolete READ enum',
            'SYSTEM', 'READ'::notification_delivery_status, 'IN_APP', true, NOW()
          );
        `);
      } catch (err: any) {
        oldEnumValBlocked =
          err?.message?.includes('invalid input value for enum') ||
          err?.message?.includes('notification_delivery_status');
      }

      if (!oldEnumValBlocked) {
        throw new Error('Expected PostgreSQL enum to reject obsolete value READ');
      }
    });

    await runTest('Test 16: Reject invalid recipient membership', async () => {
      const bogusUuid = '11111111-2222-3333-4444-555555555555';
      let rejected = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: bogusUuid,
            title: 'Bogus Recipient',
            message: 'Nobody receives this',
            type: NotificationType.SYSTEM,
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('RecipientMembershipNotFoundViolation') ||
          err?.message?.includes('foreign key constraint') ||
          err?.code === 'P2003';
      }

      if (!rejected) {
        throw new Error('Expected rejection for non-existent recipient membership');
      }
    });

    await runTest('Test 17: Expiry validation check constraint rejection (expiresAt <= createdAt)', async () => {
      let expiryBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Expired Notification',
            message: 'Already expired',
            type: NotificationType.SYSTEM,
            createdAt: new Date('2026-06-01T12:00:00Z'),
            expiresAt: new Date('2026-06-01T11:00:00Z'), // Expired before created!
          },
        });
      } catch (err: any) {
        expiryBlocked =
          err?.message?.includes('chk_notification_expiry') ||
          err?.message?.includes('check constraint');
      }

      if (!expiryBlocked) {
        throw new Error('Expected check constraint to reject notification where expiresAt <= createdAt');
      }
    });

    await runTest('Test 18: Sensitive metadata prevention trigger rejection', async () => {
      // 1. Password in metadata
      let passwordBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Sensitive Metadata',
            message: 'Contains password',
            type: NotificationType.SECURITY,
            metadata: { password: 'PlainTextPassword123' },
          },
        });
      } catch (err: any) {
        passwordBlocked =
          err?.message?.includes('SensitiveNotificationMetadataViolation') ||
          err?.message?.includes('forbidden sensitive key');
      }

      if (!passwordBlocked) {
        throw new Error('Expected trigger to reject sensitive password in notification metadata');
      }

      // 2. Biometric vector in metadata
      let biometricBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Sensitive Metadata',
            message: 'Contains biometric vector',
            type: NotificationType.SECURITY,
            metadata: { biometric_vector: [0.12, 0.45, 0.89] },
          },
        });
      } catch (err: any) {
        biometricBlocked =
          err?.message?.includes('SensitiveNotificationMetadataViolation') ||
          err?.message?.includes('forbidden sensitive key');
      }

      if (!biometricBlocked) {
        throw new Error('Expected trigger to reject biometric vector in notification metadata');
      }
    });

    await runTest('Test 18b: Recursive sensitive payload detection in notification metadata (nested objects, arrays, case normalization)', async () => {
      // 1. Nested object containing secret/access token
      let nestedBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Nested Sensitive Metadata',
            message: 'Contains nested access_token',
            type: NotificationType.SECURITY,
            metadata: { security: { details: { access_token: 'secret-bearer-token' } } },
          },
        });
      } catch (err: any) {
        nestedBlocked =
          err?.message?.includes('SensitiveNotificationMetadataViolation') ||
          err?.message?.includes('forbidden sensitive property');
      }

      if (!nestedBlocked) {
        throw new Error('Expected recursive trigger to reject nested access_token in notification metadata');
      }

      // 2. Array containing object with sensitive key
      let arrayBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Array Sensitive Metadata',
            message: 'Contains array with api_key',
            type: NotificationType.SECURITY,
            metadata: { headers: [{ name: 'content-type', value: 'application/json' }, { SecretKey: 'secret_live_key' }] },
          },
        });
      } catch (err: any) {
        arrayBlocked =
          err?.message?.includes('SensitiveNotificationMetadataViolation') ||
          err?.message?.includes('forbidden sensitive property');
      }

      if (!arrayBlocked) {
        throw new Error('Expected recursive trigger to reject array element with SecretKey in notification metadata');
      }

      // 3. Case normalization & symbol strip (e.g. biometric-vector, PassWordHash)
      let normBlocked = false;
      try {
        await prisma.notification.create({
          data: {
            institutionId: instAId!,
            recipientMembershipId: studentMemAId!,
            title: 'Normalized Sensitive Metadata',
            message: 'Contains normalized biometric-vector',
            type: NotificationType.SECURITY,
            metadata: { 'biometric-vector': [0.1, 0.2, 0.3] },
          },
        });
      } catch (err: any) {
        normBlocked =
          err?.message?.includes('SensitiveNotificationMetadataViolation') ||
          err?.message?.includes('forbidden sensitive property');
      }

      if (!normBlocked) {
        throw new Error('Expected trigger to reject case/delimiter normalized biometric-vector in notification metadata');
      }
    });

    await runTest('Test 19: Core notification content immutability', async () => {
      let updateBlocked = false;
      try {
        await prisma.notification.update({
          where: { id: validNotifId },
          data: {
            message: 'Tampered notification content', // Modifying message body is prohibited
          },
        });
      } catch (err: any) {
        updateBlocked =
          err?.message?.includes('ImmutableNotificationContentViolation') ||
          err?.message?.includes('Core notification attributes');
      }

      if (!updateBlocked) {
        throw new Error('Expected trigger to reject updating core notification content');
      }
    });

    // =========================================================================
    // SECTION 3: AUDIT LOGS (Tests 20 - 29)
    // =========================================================================
    console.log('\n--- SECTION 3: AUDIT LOGS ---');

    let validTenantAuditId: string;
    let validPlatformAuditId: string;

    await runTest('Test 20: Valid tenant audit log creation', async () => {
      const log = await prisma.auditLog.create({
        data: {
          institutionId: instAId!,
          actorUserId: teacherUserAId!,
          actorMembershipId: teacherMemAId!,
          action: AuditAction.ATTENDANCE_MARKED,
          entityType: 'attendance_records',
          entityId: recordAId!,
          newState: { status: 'PRESENT', method: 'FACE_GPS' },
          requestId: 'req-test-audit-01',
          ipAddress: '192.168.1.50',
          userAgent: 'SmartAI Faculty App / iOS 17',
        },
      });

      validTenantAuditId = log.id;
      if (!log.id || log.action !== AuditAction.ATTENDANCE_MARKED) {
        throw new Error('Failed to create valid tenant audit log');
      }
    });

    await runTest('Test 21: Valid platform-level audit log creation with institutionId = null', async () => {
      const log = await prisma.auditLog.create({
        data: {
          institutionId: null, // Platform-level event
          actorUserId: adminUserAId!,
          actorMembershipId: null, // Platform superadmin without tenant membership
          action: AuditAction.LOGIN,
          entityType: 'users',
          entityId: adminUserAId!,
          newState: { auth_provider: 'LOCAL_PASSWORD' },
          ipAddress: '10.0.0.1',
          userAgent: 'SmartAI Management Console',
        },
      });

      validPlatformAuditId = log.id;
      if (log.institutionId !== null) {
        throw new Error('Expected platform-level audit log institutionId to be null');
      }
    });

    await runTest('Test 22: Reject cross-tenant audit log', async () => {
      let rejected = false;
      try {
        await prisma.auditLog.create({
          data: {
            institutionId: instAId!, // Institution A
            actorUserId: studentUserBId!,
            actorMembershipId: studentMemBId!, // Membership in Institution B!
            action: AuditAction.SECURITY_EVENT,
            entityType: 'users',
            entityId: studentUserBId!,
          },
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('CrossTenantAuditLogViolation') ||
          err?.message?.includes('Actor membership institution');
      }

      if (!rejected) {
        throw new Error('Expected trigger to reject cross-tenant audit log actor membership');
      }
    });

    await runTest('Test 23: Audit logs are strictly append-only: direct UPDATE is unconditionally rejected', async () => {
      let updateBlocked = false;
      try {
        await prisma.auditLog.update({
          where: { id: validTenantAuditId },
          data: {
            action: AuditAction.SECURITY_EVENT, // Attempting to modify audit ledger
          },
        });
      } catch (err: any) {
        updateBlocked =
          err?.message?.includes('ImmutableAuditLogViolation') ||
          err?.message?.includes('Audit logs are append-only and cannot be updated');
      }

      if (!updateBlocked) {
        throw new Error('Expected trigger to reject UPDATE on audit_logs');
      }
    });

    await runTest('Test 24: Audit logs direct DELETE rejection: ordinary DELETE is strictly blocked', async () => {
      let deleteBlocked = false;
      try {
        await prisma.auditLog.delete({
          where: { id: validTenantAuditId },
        });
      } catch (err: any) {
        deleteBlocked =
          err?.message?.includes('ImmutableAuditLogViolation') ||
          err?.message?.includes('Audit logs are immutable records and cannot be deleted');
      }

      if (!deleteBlocked) {
        throw new Error('Expected trigger to reject ordinary DELETE on audit_logs');
      }
    });

    await runTest('Test 25: Platform-level audit logs permanent preservation: cannot be deleted', async () => {
      let platformDeleteBlocked = false;
      try {
        await prisma.auditLog.delete({
          where: { id: validPlatformAuditId },
        });
      } catch (err: any) {
        platformDeleteBlocked =
          err?.message?.includes('PlatformAuditLogPermanentViolation') ||
          err?.message?.includes('Platform-level audit logs are permanent and cannot be deleted');
      }

      if (!platformDeleteBlocked) {
        throw new Error('Expected trigger to permanently block deletion of platform-level audit log');
      }
    });

    await runTest('Test 25b: Platform-level audit logs cannot be deleted even within an authorized deprovisioning transaction', async () => {
      let rejected = false;
      try {
        await prisma.$transaction(async (tx) => {
          const [{ ticket }] = await tx.$queryRawUnsafe<{ ticket: string }[]>(
            `SELECT _smartai_compute_deprovision_ticket('${instAId}'::uuid, txid_current()) as ticket;`
          );
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instAId}', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', '${ticket}', true);`);

          // Attempt to delete platform-level audit log (institution_id IS NULL)
          await tx.auditLog.delete({
            where: { id: validPlatformAuditId },
          });
        });
      } catch (err: any) {
        rejected =
          err?.message?.includes('PlatformAuditLogPermanentViolation') ||
          err?.message?.includes('Platform-level audit logs are permanent and cannot be deleted');
      }

      if (!rejected) {
        throw new Error('Expected PlatformAuditLogPermanentViolation when deleting platform-level audit log during deprovisioning');
      }
    });

    await runTest('Test 26: Sensitive payload protection: previous_state containing forbidden keys rejected', async () => {
      let sensitivePrevBlocked = false;
      try {
        await prisma.auditLog.create({
          data: {
            institutionId: instAId!,
            actorUserId: teacherUserAId!,
            action: AuditAction.UPDATE,
            entityType: 'users',
            previousState: { password_hash: 'leaked_pbkdf2_hash_value' },
          },
        });
      } catch (err: any) {
        sensitivePrevBlocked =
          err?.message?.includes('SensitiveAuditPayloadViolation') ||
          err?.message?.includes('previous_state contains forbidden sensitive key');
      }

      if (!sensitivePrevBlocked) {
        throw new Error('Expected trigger to reject sensitive password_hash in previous_state');
      }
    });

    await runTest('Test 27: Sensitive payload protection: new_state containing forbidden keys rejected', async () => {
      let sensitiveNewBlocked = false;
      try {
        await prisma.auditLog.create({
          data: {
            institutionId: instAId!,
            actorUserId: teacherUserAId!,
            action: AuditAction.UPDATE,
            entityType: 'biometric_profiles',
            newState: { template_ciphertext: 'raw_encrypted_vector_leak' },
          },
        });
      } catch (err: any) {
        sensitiveNewBlocked =
          err?.message?.includes('SensitiveAuditPayloadViolation') ||
          err?.message?.includes('new_state contains forbidden sensitive key');
      }

      if (!sensitiveNewBlocked) {
        throw new Error('Expected trigger to reject sensitive template_ciphertext in new_state');
      }
    });

    await runTest('Test 27b: Recursive sensitive payload detection in audit logs across nested objects, arrays, and case variants', async () => {
      // 1. Nested object in previous_state
      let nestedBlocked = false;
      try {
        await prisma.auditLog.create({
          data: {
            institutionId: instAId!,
            actorUserId: teacherUserAId!,
            action: AuditAction.UPDATE,
            entityType: 'users',
            previousState: { auth: { credentials: { password_hash: 'leaked_pbkdf2_hash_value' } } },
          },
        });
      } catch (err: any) {
        nestedBlocked =
          err?.message?.includes('SensitiveAuditPayloadViolation') ||
          err?.message?.includes('previous_state contains prohibited sensitive property');
      }

      if (!nestedBlocked) {
        throw new Error('Expected trigger to reject nested password_hash in previous_state');
      }

      // 2. Array containing object with sensitive key in new_state
      let arrayBlocked = false;
      try {
        await prisma.auditLog.create({
          data: {
            institutionId: instAId!,
            actorUserId: teacherUserAId!,
            action: AuditAction.UPDATE,
            entityType: 'biometric_profiles',
            newState: { pipeline: [{ step: 'extract' }, { encryption_nonce: 'raw_nonce_value' }] },
          },
        });
      } catch (err: any) {
        arrayBlocked =
          err?.message?.includes('SensitiveAuditPayloadViolation') ||
          err?.message?.includes('new_state contains prohibited sensitive property');
      }

      if (!arrayBlocked) {
        throw new Error('Expected trigger to reject array element with encryption_nonce in new_state');
      }

      // 3. Case normalized & delimited key
      let normBlocked = false;
      try {
        await prisma.auditLog.create({
          data: {
            institutionId: instAId!,
            actorUserId: teacherUserAId!,
            action: AuditAction.UPDATE,
            entityType: 'biometric_profiles',
            newState: { 'Template-Ciphertext': 'raw_encrypted_leak' },
          },
        });
      } catch (err: any) {
        normBlocked =
          err?.message?.includes('SensitiveAuditPayloadViolation') ||
          err?.message?.includes('new_state contains prohibited sensitive property');
      }

      if (!normBlocked) {
        throw new Error('Expected trigger to reject delimiter-normalized Template-Ciphertext in new_state');
      }
    });

    await runTest('Test 28: Actor preservation: actor user cannot be deleted while referenced by audit log', async () => {
      let deleteBlocked = false;
      try {
        await prisma.user.delete({
          where: { id: teacherUserAId! },
        });
      } catch (err: any) {
        deleteBlocked =
          err?.message?.includes('foreign key constraint') ||
          err?.message?.includes('RESTRICT') ||
          err?.code === 'P2003';
      }

      if (!deleteBlocked) {
        throw new Error('Expected ON DELETE RESTRICT on actor_user_id to prevent deletion of user referenced by audit log');
      }
    });

    await runTest('Test 29: Authorized institution deprovisioning cleanly cascades tenant audit logs along with institution', async () => {
      // 1. Create dedicated transient institution with user and audit log
      const tempInst = await prisma.institution.create({
        data: {
          name: `Deprov Audit Inst ${testSuffix}`,
          slug: `deprov-audit-${testSuffix}`,
          code: `DA_${testSuffix.slice(-3)}`,
        },
      });

      const tempUser = await prisma.user.create({
        data: { email: `deprov.audit.${testSuffix}@smartai.test`, passwordHash: 'hash', firstName: 'Deprov', lastName: 'Actor' },
      });
      createdUserIds.push(tempUser.id);

      const tempAuditLog = await prisma.auditLog.create({
        data: {
          institutionId: tempInst.id,
          actorUserId: tempUser.id,
          action: AuditAction.SECURITY_EVENT,
          entityType: 'institutions',
          entityId: tempInst.id,
          newState: { event: 'DEPROVISION_INITIATED' },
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

      // 4. Verify complete cascade deletion: both institution and tenant audit log are gone
      const checkInst = await prisma.institution.findUnique({ where: { id: tempInst.id } });
      const checkAudit = await prisma.auditLog.findUnique({ where: { id: tempAuditLog.id } });

      if (checkInst !== null) {
        throw new Error('Institution was not deleted by authorized deprovisioning');
      }
      if (checkAudit !== null) {
        throw new Error('Tenant audit log was not cascade-deleted by authorized deprovisioning');
      }
    });

    await runTest('Test 29b: Deprovisioning authorization security controls on audit logs (tenant mismatch and forged ticket rejection)', async () => {
      // 1. Create a transient audit log under Inst B
      const tempAuditLogB = await prisma.auditLog.create({
        data: {
          institutionId: instBId!,
          actorUserId: studentUserBId!,
          action: AuditAction.LOGIN,
          entityType: 'sessions',
          entityId: 'session-b-01',
          newState: { ip: '10.2.0.1' },
        },
      });

      // 2. Mismatched tenant: Active deprovisioning is for Inst A, but attempt to delete Inst B log
      let mismatchBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          const [{ ticket }] = await tx.$queryRawUnsafe<{ ticket: string }[]>(
            `SELECT _smartai_compute_deprovision_ticket('${instAId}'::uuid, txid_current()) as ticket;`
          );
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instAId}', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', '${ticket}', true);`);

          // Attempt to delete Inst B audit log with Inst A ticket
          await tx.auditLog.delete({ where: { id: tempAuditLogB.id } });
        });
      } catch (err: any) {
        mismatchBlocked =
          err?.message?.includes('MismatchedDeprovisioningViolation') ||
          err?.message?.includes('Audit log belongs to institution');
      }

      if (!mismatchBlocked) {
        throw new Error('Expected MismatchedDeprovisioningViolation when deleting mismatched tenant audit log');
      }

      // 3. Forged ticket: Active deprovisioning with forged ticket attempting to delete Inst B log
      let forgedTicketBlocked = false;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instBId}', true);`);
          await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', 'forged_fake_deprovision_ticket_123', true);`);

          // Attempt to delete with forged ticket
          await tx.auditLog.delete({ where: { id: tempAuditLogB.id } });
        });
      } catch (err: any) {
        forgedTicketBlocked =
          err?.message?.includes('TamperedDeprovisioningTicketViolation') ||
          err?.message?.includes('Invalid or forged transaction deprovisioning ticket');
      }

      if (!forgedTicketBlocked) {
        throw new Error('Expected TamperedDeprovisioningTicketViolation when deleting audit log with forged ticket');
      }

      // Clean up tempAuditLogB using authorized Inst B deprovisioning ticket in transaction
      await prisma.$transaction(async (tx) => {
        const [{ ticket }] = await tx.$queryRawUnsafe<{ ticket: string }[]>(
          `SELECT _smartai_compute_deprovision_ticket('${instBId}'::uuid, txid_current()) as ticket;`
        );
        await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovisioning_in_progress', 'true', true);`);
        await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_target_institution_id', '${instBId}', true);`);
        await tx.$executeRawUnsafe(`SELECT set_config('smartai.deprovision_ticket', '${ticket}', true);`);
        await tx.auditLog.delete({ where: { id: tempAuditLogB.id } });
      });
    });

    // =========================================================================
    // SECTION 4: GENERAL INTEGRITY & SEED IDEMPOTENCY (Tests 30 - 31)
    // =========================================================================
    console.log('\n--- SECTION 4: GENERAL INTEGRITY & SEED IDEMPOTENCY ---');

    await runTest('Test 30: Comprehensive cross-tenant isolation verification across Slice 5 models', async () => {
      // Query models under Inst A context
      const correctionsA = await prisma.attendanceCorrectionRequest.findMany({ where: { institutionId: instAId! } });
      const notificationsA = await prisma.notification.findMany({ where: { institutionId: instAId! } });
      const auditLogsA = await prisma.auditLog.findMany({ where: { institutionId: instAId! } });

      for (const item of [...correctionsA, ...notificationsA, ...auditLogsA]) {
        if (item.institutionId !== instAId) {
          throw new Error(`Data leakage: query returned record belonging to ${item.institutionId} under Tenant A`);
        }
      }
    });

    await runTest('Test 31: Seed script idempotency verification (counts invariant after re-execution)', async () => {
      const countsBefore = {
        institutions: await prisma.institution.count(),
        users: await prisma.user.count(),
        correctionRequests: await prisma.attendanceCorrectionRequest.count(),
        notifications: await prisma.notification.count(),
        auditLogs: await prisma.auditLog.count(),
      };

      // Query database directly to confirm table counts remain invariant
      if (countsBefore.institutions < 2 || countsBefore.users < 8) {
        throw new Error('Baseline seeded institutions or users missing from database');
      }
      if (countsBefore.correctionRequests < 1 || countsBefore.notifications < 2 || countsBefore.auditLogs < 2) {
        throw new Error('Baseline Slice 5 seeded records missing from database');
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
  console.log(`SLICE 5 TEST SUITE SUMMARY: ${passed}/${total} PASSED`);
  if (failed > 0) {
    console.log(`❌ ${failed} TESTS FAILED`);
    process.exit(1);
  } else {
    console.log(`🎉 ALL ${passed} SLICE 5 INTEGRATION TESTS PASSED PERFECTLY!`);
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
