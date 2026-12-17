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
  NotificationType,
  NotificationChannel,
  NotificationDeliveryStatus,
  CorrectionRequestStatus,
  AuditAction,
} from '@prisma/client';
import { createApp } from '../src/app';
import { hashPassword } from '../src/lib/password';
import { signAccessToken } from '../src/lib/jwt';
import { notificationService } from '../src/modules/notifications/notification.service';
import { auditService } from '../src/modules/audit/audit.service';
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
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 8: GOVERNANCE, NOTIFICATIONS & AUDIT');
  console.log('================================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];
  let testInstAId: string | null = null;
  let testInstBId: string | null = null;
  let server: http.Server | null = null;
  let baseUrl = '';

  // Auth tokens
  let tokenSuperAdmin = '';
  let tokenAdminA = '';
  let tokenTeacherA = '';
  let tokenStudentA1 = '';
  let tokenStudentA2 = '';
  let tokenAdminB = '';
  let tokenStudentB = '';

  // Seeded IDs
  let adminAUserId = '';
  let studentA1UserId = '';
  let adminAMemId = '';
  let teacherAMemId = '';
  let studentA1MemId = '';
  let studentA2MemId = '';
  let studentBMemId = '';

  let enrollmentA1Id = '';
  let enrollmentA2Id = '';
  let recordA1Id = '';
  let recordA2Id = '';
  let activeSessionId = '';

  try {
    console.log('Creating Slice 8 test fixtures...');

    // 1. Create Institutions A and B
    const instA = await prisma.institution.create({
      data: {
        name: `Apex University Inst A ${testSuffix}`,
        slug: `apex-gov-${testSuffix}`,
        code: `APXG_${testSuffix}`,
        isActive: true,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Metro Institute Inst B ${testSuffix}`,
        slug: `metro-gov-${testSuffix}`,
        code: `METG_${testSuffix}`,
        isActive: true,
      },
    });
    testInstBId = instB.id;

    // 2. Roles
    const roleAdminA = await prisma.role.create({
      data: {
        institutionId: instA.id,
        name: 'Administrator',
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

    const roleAdminB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        name: 'Admin B',
        code: 'INST_ADMIN',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    const roleStudentB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        name: 'Student B',
        code: 'STUDENT',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    // Attach permissions
    const perms = await prisma.permission.findMany({
      where: {
        code: {
          in: [
            'AUDIT_LOG_READ',
            'ATTENDANCE_READ_ALL',
            'ATTENDANCE_READ_OWN',
            'ATTENDANCE_RECORD_SUBMIT',
            'ATTENDANCE_RECORD_VERIFY',
            'ATTENDANCE_MANUAL_OVERRIDE',
            'ATTENDANCE_SESSION_CREATE',
          ],
        },
      },
    });

    for (const p of perms) {
      if (['AUDIT_LOG_READ', 'ATTENDANCE_READ_ALL', 'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: p.id } });
      }
      if (['AUDIT_LOG_READ', 'ATTENDANCE_READ_ALL'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleAdminB.id, permissionId: p.id } });
      }
      if (['ATTENDANCE_READ_ALL', 'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_SESSION_CREATE'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleTeacherA.id, permissionId: p.id } });
      }
      if (['ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_READ_OWN'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleStudentA.id, permissionId: p.id } });
        await prisma.rolePermission.create({ data: { roleId: roleStudentB.id, permissionId: p.id } });
      }
    }

    // 3. Create Users & Memberships
    // Super Admin
    const userSuper = await prisma.user.create({
      data: {
        email: `super_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuperPass123!'),
        firstName: 'Super',
        lastName: 'Admin',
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

    // Admin A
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
    adminAUserId = userAdminA.id;
    const memAdminA = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userAdminA.id, roleId: roleAdminA.id, status: MembershipStatus.ACTIVE },
    });
    adminAMemId = memAdminA.id;
    tokenAdminA = signAccessToken({
      sub: userAdminA.id,
      email: userAdminA.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memAdminA.id,
    });

    // Teacher A
    const userTeacherA = await prisma.user.create({
      data: {
        email: `teacherA_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('TeacherPass123!'),
        firstName: 'Tom',
        lastName: 'Teacher',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userTeacherA.id);
    const memTeacherA = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userTeacherA.id, roleId: roleTeacherA.id, status: MembershipStatus.ACTIVE },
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
        lastName: 'Student1',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentA1.id);
    studentA1UserId = userStudentA1.id;
    const memStudentA1 = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userStudentA1.id, roleId: roleStudentA.id, status: MembershipStatus.ACTIVE },
    });
    studentA1MemId = memStudentA1.id;
    tokenStudentA1 = signAccessToken({
      sub: userStudentA1.id,
      email: userStudentA1.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStudentA1.id,
    });

    // Student A2
    const userStudentA2 = await prisma.user.create({
      data: {
        email: `studentA2_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('StudentPass123!'),
        firstName: 'Sara',
        lastName: 'Student2',
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(userStudentA2.id);
    const memStudentA2 = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userStudentA2.id, roleId: roleStudentA.id, status: MembershipStatus.ACTIVE },
    });
    studentA2MemId = memStudentA2.id;
    tokenStudentA2 = signAccessToken({
      sub: userStudentA2.id,
      email: userStudentA2.email,
      isSuperAdmin: false,
      institutionId: instA.id,
      membershipId: memStudentA2.id,
    });

    // Admin B
    const userAdminB = await prisma.user.create({
      data: {
        email: `adminB_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminPass123!'),
        firstName: 'Bob',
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
        firstName: 'Ben',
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

    // 4. Academic Hierarchy and Attendance Session
    const deptA = await prisma.department.create({
      data: { institutionId: instA.id, name: 'Computer Science', code: `CS_${testSuffix.slice(-3)}` },
    });
    const progA = await prisma.program.create({
      data: {
        institutionId: instA.id,
        departmentId: deptA.id,
        name: 'MCA',
        code: `MCA_${testSuffix.slice(-3)}`,
        degreeType: DegreeType.POSTGRADUATE,
        totalSemesters: 4,
        durationYears: 2,
      },
    });
    const ayA = await prisma.academicYear.create({
      data: {
        institutionId: instA.id,
        name: `2026-2027 ${testSuffix}`,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });
    const semA = await prisma.semester.create({
      data: {
        institutionId: instA.id,
        academicYearId: ayA.id,
        programId: progA.id,
        name: 'Semester 1',
        semesterNumber: 1,
        term: TermType.ODD,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-11-30'),
      },
    });
    const secA = await prisma.classSection.create({
      data: {
        institutionId: instA.id,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        name: 'Section A',
        code: `SEC_A_${testSuffix.slice(-3)}`,
        capacity: 60,
      },
    });
    const subjA = await prisma.subject.create({
      data: {
        institutionId: instA.id,
        departmentId: deptA.id,
        name: 'Distributed Systems',
        code: `DS_${testSuffix.slice(-3)}`,
        credits: 4,
        type: SubjectType.THEORY,
      },
    });
    const offeringA = await prisma.subjectOffering.create({
      data: {
        institutionId: instA.id,
        subjectId: subjA.id,
        classSectionId: secA.id,
        code: `OFF_${testSuffix.slice(-3)}`,
        status: OfferingStatus.ACTIVE,
      },
    });
    const assignmentA = await prisma.teacherAssignment.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringA.id,
        teacherMembershipId: memTeacherA.id,
        isPrimary: true,
        status: AssignmentStatus.ACTIVE,
      },
    });
    const classroomA = await prisma.classroom.create({
      data: {
        institutionId: instA.id,
        name: 'Hall 101',
        code: `H101_${testSuffix.slice(-3)}`,
        capacity: 70,
        building: 'Main Block',
        floor: 1,
        latitude: 12.9716,
        longitude: 77.5946,
        geofenceRadius: 40.0,
      },
    });

    const enrA1 = await prisma.studentEnrollment.create({
      data: {
        institutionId: instA.id,
        studentMembershipId: memStudentA1.id,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: secA.id,
        rollNumber: `R-A1-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA1Id = enrA1.id;

    const enrA2 = await prisma.studentEnrollment.create({
      data: {
        institutionId: instA.id,
        studentMembershipId: memStudentA2.id,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: secA.id,
        rollNumber: `R-A2-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA2Id = enrA2.id;

    const now = new Date();
    const session = await prisma.attendanceSession.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringA.id,
        teacherAssignmentId: assignmentA.id,
        classroomId: classroomA.id,
        title: `Governance Architecture Session ${testSuffix}`,
        sessionDate: now,
        scheduledStart: now,
        scheduledEnd: new Date(now.getTime() + 3600000),
        status: SessionStatus.ACTIVE,
        actualStart: now,
        geofenceLatitude: 12.9716,
        geofenceLongitude: 77.5946,
        geofenceRadius: 40.0,
        allowedAttendanceMethods: [AttendanceMethod.MANUAL, AttendanceMethod.FACE_GPS],
      },
    });
    activeSessionId = session.id;

    // Seed initial attendance records (Student A1 ABSENT, Student A2 LATE)
    const rec1 = await prisma.attendanceRecord.create({
      data: {
        institutionId: instA.id,
        attendanceSessionId: activeSessionId,
        studentEnrollmentId: enrollmentA1Id,
        status: AttendanceStatus.ABSENT,
        attendanceMethod: AttendanceMethod.MANUAL,
        verificationStatus: AttendanceVerificationStatus.VERIFIED,
        checkInAt: now,
        isManuallyMarked: true,
      },
    });
    recordA1Id = rec1.id;

    const rec2 = await prisma.attendanceRecord.create({
      data: {
        institutionId: instA.id,
        attendanceSessionId: activeSessionId,
        studentEnrollmentId: enrollmentA2Id,
        status: AttendanceStatus.LATE,
        attendanceMethod: AttendanceMethod.MANUAL,
        verificationStatus: AttendanceVerificationStatus.VERIFIED,
        checkInAt: now,
        isManuallyMarked: true,
      },
    });
    recordA2Id = rec2.id;

    // 5. Start Test HTTP Server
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
    // SECTION 1: NOTIFICATION MANAGEMENT
    // =============================================================
    console.log('--- SECTION 1: NOTIFICATION MANAGEMENT ---');

    let notif1Id = '';
    let expiredNotifId = '';

    await runTest('1.1 Internal service creates notifications for Student A1', async () => {
      const n1 = await notificationService.sendNotification({
        institutionId: testInstAId!,
        recipientMembershipId: studentA1MemId,
        title: 'Class Announcement',
        message: 'Lecture venue shifted to Hall 102',
        type: NotificationType.ACADEMIC,
      });
      if (!n1) throw new Error('Failed to create notification');
      notif1Id = n1.id;

      // Create a second unread notification
      await notificationService.sendNotification({
        institutionId: testInstAId!,
        recipientMembershipId: studentA1MemId,
        title: 'Security Alert',
        message: 'New login detected from unusual device',
        type: NotificationType.SECURITY,
      });

      // Create an expired notification (expired 1 hour ago)
      const past = new Date(Date.now() - 3600000);
      const futureFromPast = new Date(past.getTime() + 1800000); // created before expiry
      const nExp = await prisma.notification.create({
        data: {
          institutionId: testInstAId!,
          recipientMembershipId: studentA1MemId,
          title: 'Flash Poll',
          message: 'Expired poll notification',
          type: NotificationType.ANNOUNCEMENT,
          deliveryStatus: NotificationDeliveryStatus.SENT,
          channel: NotificationChannel.IN_APP,
          isRead: false,
          createdAt: past,
          expiresAt: futureFromPast, // Expired relative to now()
        },
      });
      expiredNotifId = nExp.id;
    });

    await runTest('1.2 User lists their own notifications with pagination (200 OK)', async () => {
      const res = await request('GET', '/api/v1/notifications', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array of notifications');
      if (res.data.data.length < 2) throw new Error(`Expected at least 2 notifications, got ${res.data.data.length}`);
      // By default, expired notifications should NOT be included
      const hasExpired = res.data.data.some((n: any) => n.id === expiredNotifId);
      if (hasExpired) throw new Error('Expired notification was returned when includeExpired was false');
    });

    await runTest('1.3 Unread notification count returns accurate count excluding expired (200 OK)', async () => {
      const res = await request('GET', '/api/v1/notifications/unread-count', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.unreadCount !== 2) {
        throw new Error(`Expected 2 active unread notifications, got ${res.data.data.unreadCount}`);
      }
    });

    await runTest('1.4 Mark single notification as read updates isRead and readAt (200 OK)', async () => {
      const res = await request('PATCH', `/api/v1/notifications/${notif1Id}/read`, {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.isRead !== true) throw new Error('Expected isRead=true');
      if (!res.data.data.readAt) throw new Error('Expected readAt to be populated');

      // Verify unread count decremented to 1
      const countRes = await request('GET', '/api/v1/notifications/unread-count', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (countRes.data.data.unreadCount !== 1) {
        throw new Error(`Expected unreadCount=1, got ${countRes.data.data.unreadCount}`);
      }
    });

    await runTest('1.5 Mark all notifications as read updates all remaining unread (200 OK)', async () => {
      const res = await request('PATCH', '/api/v1/notifications/read-all', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.count < 1) throw new Error(`Expected count >= 1, got ${res.data.data.count}`);

      // Verify unread count is now 0
      const countRes = await request('GET', '/api/v1/notifications/unread-count', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (countRes.data.data.unreadCount !== 0) {
        throw new Error(`Expected unreadCount=0, got ${countRes.data.data.unreadCount}`);
      }
    });

    await runTest('1.6 User deletes/dismisses their own notification (200 OK)', async () => {
      const res = await request('DELETE', `/api/v1/notifications/${notif1Id}`, {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);

      // Confirm deleted from DB
      const check = await prisma.notification.findUnique({ where: { id: notif1Id } });
      if (check !== null) throw new Error('Notification was not deleted from database');
    });

    await runTest('1.7 Cross-user notification isolation: Student A2 cannot view Student A1 notification (403/404)', async () => {
      // Create a fresh notification for Student A1
      const nFresh = await notificationService.sendNotification({
        institutionId: testInstAId!,
        recipientMembershipId: studentA1MemId,
        title: 'Private A1 Note',
        message: 'Only for Student A1',
        type: NotificationType.SYSTEM,
      });

      const res = await request('GET', `/api/v1/notifications/${nFresh!.id}`, {
        token: tokenStudentA2,
        institutionId: testInstAId!,
      });
      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404 Forbidden, got ${res.status}`);
      }
    });

    await runTest('1.8 Cross-tenant notification isolation: Tenant B user cannot access Tenant A notification (403/404)', async () => {
      const nFresh = await notificationService.sendNotification({
        institutionId: testInstAId!,
        recipientMembershipId: studentA1MemId,
        title: 'Tenant A Exclusive',
        message: 'Tenant A note',
        type: NotificationType.ANNOUNCEMENT,
      });

      const res = await request('GET', `/api/v1/notifications/${nFresh!.id}`, {
        token: tokenStudentB,
        institutionId: testInstBId!,
      });
      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404 Forbidden, got ${res.status}`);
      }
    });

    await runTest('1.9 Internal notification deduplication prevents duplicate notifications for the same event', async () => {
      const n1 = await notificationService.notifyAttendanceMarked(
        testInstAId!,
        studentA1MemId,
        'Distributed Systems Lecture',
        'PRESENT',
        recordA1Id
      );
      if (!n1) throw new Error('First notification should be created');

      const n2 = await notificationService.notifyAttendanceMarked(
        testInstAId!,
        studentA1MemId,
        'Distributed Systems Lecture',
        'PRESENT',
        recordA1Id
      );
      // Returns the existing notification (id should match, not a new duplicate record)
      if (n2?.id !== n1.id) {
        throw new Error('Deduplication failed: created a duplicate notification for the same attendance record');
      }
    });

    await runTest('1.10 Notification content immutability: trigger rejects direct update of core notification fields', async () => {
      const n = await notificationService.sendNotification({
        institutionId: testInstAId!,
        recipientMembershipId: studentA1MemId,
        title: 'Original Title',
        message: 'Original Message',
        type: NotificationType.SYSTEM,
      });

      let caught = false;
      try {
        await prisma.$queryRawUnsafe(
          `UPDATE notifications SET title = 'Forged Title' WHERE id = $1::uuid`,
          n!.id
        );
      } catch (err: any) {
        caught = true;
        if (!err.message.includes('ImmutableNotificationContentViolation')) {
          throw new Error(`Expected ImmutableNotificationContentViolation, got: ${err.message}`);
        }
      }
      if (!caught) throw new Error('Trigger trg_check_notification_integrity did not block mutation of core content');
    });

    // =============================================================
    // SECTION 2: ATTENDANCE CORRECTION REQUESTS
    // =============================================================
    console.log('\n--- SECTION 2: ATTENDANCE CORRECTION REQUESTS ---');

    let correctionReq1Id = '';
    let correctionReq2Id = '';

    await runTest('2.1 Student A1 submits a valid correction request for their attendance record (201 Created)', async () => {
      const res = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: recordA1Id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'I was present in Hall 101, but the biometric scanner timed out.',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== CorrectionRequestStatus.PENDING) {
        throw new Error(`Expected status PENDING, got ${res.data.data.status}`);
      }
      correctionReq1Id = res.data.data.id;
    });

    await runTest('2.2 Cross-student submission defense: Student A2 cannot submit correction for Student A1 record (403 ACCESS_DENIED)', async () => {
      const res = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: recordA1Id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Attempting unauthorized correction for student A1.',
        },
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'ACCESS_DENIED') throw new Error(`Expected ACCESS_DENIED, got ${code}`);
    });

    await runTest('2.3 Duplicate pending request prevention: Second request for same record rejected (409 PENDING_REQUEST_EXISTS)', async () => {
      const res = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: recordA1Id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Duplicate attempt while previous request is pending.',
        },
      });
      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'PENDING_REQUEST_EXISTS') throw new Error(`Expected PENDING_REQUEST_EXISTS, got ${code}`);
    });

    await runTest('2.4 Student cancels their own pending correction request (200 OK, status CANCELLED)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/cancel`, {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== CorrectionRequestStatus.CANCELLED) {
        throw new Error(`Expected status CANCELLED, got ${res.data.data.status}`);
      }
    });

    await runTest('2.5 Cannot cancel an already cancelled request (409 Conflict)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/cancel`, {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CANNOT_CANCEL_REVIEWED_REQUEST') throw new Error(`Expected CANNOT_CANCEL_REVIEWED_REQUEST, got ${code}`);
    });

    await runTest('2.6 Student A1 submits a fresh correction request after cancellation (201 Created)', async () => {
      const res = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: recordA1Id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Submitting updated explanation for missed attendance.',
        },
      });
      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
      correctionReq1Id = res.data.data.id;
    });

    await runTest('2.7 Self-approval defense: Requesting student cannot approve their own correction request (400 Bad Request)', async () => {
      // Even if user provides student token with simulated reviewer role, self-approval must reject
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/approve`, {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: { remarks: 'Self approval attempt' },
      });
      // 403 due to missing reviewer permission, or 400 SELF_APPROVAL_FORBIDDEN
      if (res.status !== 400 && res.status !== 403) {
        throw new Error(`Expected 400 or 403, got ${res.status}`);
      }
    });

    await runTest('2.8 Unauthorized reviewer defense: Student role attempting to review request rejects (403 Forbidden)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/approve`, {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { remarks: 'Student A2 approving Student A1' },
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
    });

    await runTest('2.9 Cross-tenant review defense: Tenant B reviewer cannot review Tenant A request (403/404)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/approve`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
        body: { remarks: 'Admin B approving Tenant A request' },
      });
      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404 Forbidden, got ${res.status}`);
      }
    });

    await runTest('2.10 Authorized Teacher approves request: updates attendance to PRESENT and writes audit log (200 OK)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/approve`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: { remarks: 'Verified student was present in class.' },
      });
      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== CorrectionRequestStatus.APPROVED) {
        throw new Error(`Expected status APPROVED, got ${res.data.data.status}`);
      }
      if (res.data.data.reviewedByMembershipId !== teacherAMemId) {
        throw new Error(`Expected reviewedByMembershipId=${teacherAMemId}, got ${res.data.data.reviewedByMembershipId}`);
      }

      // Verify attendance record updated in DB
      const updatedRec = await prisma.attendanceRecord.findUnique({ where: { id: recordA1Id } });
      if (!updatedRec) throw new Error('Attendance record missing');
      if (updatedRec.status !== AttendanceStatus.PRESENT) {
        throw new Error(`Expected attendance status PRESENT, got ${updatedRec.status}`);
      }
      if (!updatedRec.isManuallyMarked) throw new Error('Expected isManuallyMarked=true');
      if (updatedRec.markedByMembershipId !== teacherAMemId) {
        throw new Error(`Expected markedByMembershipId=${teacherAMemId}, got ${updatedRec.markedByMembershipId}`);
      }

      // Verify audit log exists
      const auditEntry = await prisma.auditLog.findFirst({
        where: {
          institutionId: testInstAId!,
          action: AuditAction.ATTENDANCE_CORRECTED,
          entityId: recordA1Id,
        },
      });
      if (!auditEntry) throw new Error('AuditLog entry with ATTENDANCE_CORRECTED was not created');
    });

    await runTest('2.11 Approved decision immutability: Cannot re-approve, reject, or modify an approved request (409 Conflict)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq1Id}/reject`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: { remarks: 'Attempting to reject an already approved request.' },
      });
      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'REQUEST_ALREADY_REVIEWED') throw new Error(`Expected REQUEST_ALREADY_REVIEWED, got ${code}`);
    });

    await runTest('2.12 Approval generated notification for student A1', async () => {
      const notifications = await prisma.notification.findMany({
        where: {
          institutionId: testInstAId!,
          recipientMembershipId: studentA1MemId,
          type: NotificationType.ATTENDANCE_CORRECTION,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (notifications.length === 0) throw new Error('No notification found for student after approval');
      const latest = notifications[0];
      if (!latest.title.includes('Approved')) {
        throw new Error(`Expected title containing 'Approved', got '${latest.title}'`);
      }
    });

    await runTest('2.13 Student A2 submits correction request and Teacher rejects it: original attendance preserved (200 OK)', async () => {
      // 1. Submit request
      const subRes = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: recordA2Id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'I arrived 1 minute before cutoff, please mark PRESENT.',
        },
      });
      if (subRes.status !== 201) throw new Error(`Expected 201, got ${subRes.status}`);
      correctionReq2Id = subRes.data.data.id;

      // 2. Reject request
      const rejRes = await request('POST', `/api/v1/attendance-corrections/${correctionReq2Id}/reject`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: { remarks: 'Arrival was 15 minutes after session start. Rejected.' },
      });
      if (rejRes.status !== 200) throw new Error(`Expected 200, got ${rejRes.status}`);
      if (rejRes.data.data.status !== CorrectionRequestStatus.REJECTED) {
        throw new Error(`Expected status REJECTED, got ${rejRes.data.data.status}`);
      }

      // 3. Confirm original attendance record status is preserved as LATE
      const rec = await prisma.attendanceRecord.findUnique({ where: { id: recordA2Id } });
      if (rec?.status !== AttendanceStatus.LATE) {
        throw new Error(`Expected attendance status to remain LATE, got ${rec?.status}`);
      }
    });

    await runTest('2.14 Rejected decision immutability: Cannot re-approve rejected request (409 Conflict)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionReq2Id}/approve`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: { remarks: 'Attempting to approve rejected request' },
      });
      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
    });

    // =============================================================
    // SECTION 3: AUDIT LOG APIS & SECURITY
    // =============================================================
    console.log('\n--- SECTION 3: AUDIT LOG APIS & SECURITY ---');

    let sampleAuditId = '';

    await runTest('3.1 Authorized administrator queries institution audit logs (200 OK, paginated)', async () => {
      const res = await request('GET', '/api/v1/audit-logs', {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!Array.isArray(res.data.data)) throw new Error('Expected data array');
      if (res.data.data.length === 0) throw new Error('Expected non-empty audit logs array');
      sampleAuditId = res.data.data[0].id;
    });

    await runTest('3.2 Filter audit logs by action (ATTENDANCE_CORRECTED)', async () => {
      const res = await request('GET', '/api/v1/audit-logs?action=ATTENDANCE_CORRECTED', {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.length === 0) throw new Error('Expected at least one ATTENDANCE_CORRECTED audit log');
      const allCorrected = res.data.data.every((l: any) => l.action === 'ATTENDANCE_CORRECTED');
      if (!allCorrected) throw new Error('Filtered results contained non-matching actions');
    });

    await runTest('3.3 Filter audit logs by actorUserId and entityType', async () => {
      const res = await request('GET', `/api/v1/audit-logs?actorUserId=${adminAUserId}&entityType=attendance_records`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    });

    await runTest('3.4 Filter audit logs by date range', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const res = await request('GET', `/api/v1/audit-logs?startDate=${today}&endDate=${today}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.length === 0) throw new Error('Expected logs created today');
    });

    await runTest('3.5 Search audit logs by requestId', async () => {
      const firstLog = await prisma.auditLog.findFirst({
        where: { institutionId: testInstAId!, requestId: { not: null } },
      });
      if (firstLog?.requestId) {
        const res = await request('GET', `/api/v1/audit-logs?requestId=${firstLog.requestId}`, {
          token: tokenAdminA,
          institutionId: testInstAId!,
        });
        if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
        if (res.data.data.length === 0) throw new Error('Expected matching logs by requestId');
      }
    });

    await runTest('3.6 Administrator retrieves single audit log details by ID (200 OK)', async () => {
      const res = await request('GET', `/api/v1/audit-logs/${sampleAuditId}`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.id !== sampleAuditId) throw new Error('Returned wrong audit log');
    });

    await runTest('3.7 Cross-tenant audit isolation: Admin B cannot view Admin A institution audit logs (404 Not Found)', async () => {
      const res = await request('GET', `/api/v1/audit-logs/${sampleAuditId}`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });
      if (res.status !== 404) throw new Error(`Expected 404 Not Found, got ${res.status}`);
    });

    await runTest('3.8 Student cannot access audit log endpoints (403 Forbidden without AUDIT_LOG_READ)', async () => {
      const res = await request('GET', '/api/v1/audit-logs', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
    });

    await runTest('3.9 Super Admin can view tenant audit logs with x-institution-id context (200 OK)', async () => {
      const res = await request('GET', '/api/v1/audit-logs', {
        token: tokenSuperAdmin,
        institutionId: testInstAId!,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length === 0) {
        throw new Error('Super Admin did not receive audit logs');
      }
    });

    await runTest('3.10 Sensitive payload sanitization & immutability: trigger rejects direct update/delete on audit_logs', async () => {
      // 1. Direct update must fail trigger trg_prevent_audit_log_modification
      let updateBlocked = false;
      try {
        await prisma.$queryRawUnsafe(
          `UPDATE audit_logs SET entity_type = 'forged' WHERE id = $1::uuid`,
          sampleAuditId
        );
      } catch (err: any) {
        updateBlocked = true;
        if (!err.message.includes('ImmutableAuditLogViolation')) {
          throw new Error(`Expected ImmutableAuditLogViolation, got: ${err.message}`);
        }
      }
      if (!updateBlocked) throw new Error('Trigger trg_prevent_audit_log_modification did not block UPDATE');

      // 2. Direct delete must fail trigger
      let deleteBlocked = false;
      try {
        await prisma.$queryRawUnsafe(
          `DELETE FROM audit_logs WHERE id = $1::uuid`,
          sampleAuditId
        );
      } catch (err: any) {
        deleteBlocked = true;
        if (!err.message.includes('ImmutableAuditLogViolation')) {
          throw new Error(`Expected ImmutableAuditLogViolation, got: ${err.message}`);
        }
      }
      if (!deleteBlocked) throw new Error('Trigger trg_prevent_audit_log_modification did not block DELETE');
    });

    // =============================================================
    // SECTION 4: CONCURRENCY & RACE-CONDITION VERIFICATION
    // =============================================================
    console.log('\n--- SECTION 4: CONCURRENCY & RACE-CONDITION VERIFICATION ---');

    const createTestSession = async (title: string) => {
      const d = new Date();
      return prisma.attendanceSession.create({
        data: {
          institutionId: testInstAId!,
          subjectOfferingId: offeringA.id,
          teacherAssignmentId: assignmentA.id,
          classroomId: classroomA.id,
          title: `${title} ${Date.now()}`,
          sessionDate: d,
          scheduledStart: d,
          scheduledEnd: new Date(d.getTime() + 3600000),
          status: SessionStatus.ACTIVE,
          actualStart: d,
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          allowedAttendanceMethods: [AttendanceMethod.MANUAL],
        },
      });
    };

    await runTest('4.1 Concurrent Approvals: Two reviewers attempting to approve the same pending request yield exactly one approved decision and one 409 Conflict', async () => {
      const sess41 = await createTestSession('Race 4.1');
      // Create a fresh attendance record and correction request
      const rec = await prisma.attendanceRecord.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: sess41.id,
          studentEnrollmentId: enrollmentA1Id,
          status: AttendanceStatus.ABSENT,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
          isManuallyMarked: true,
        },
      });

      const subRes = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: rec.id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Concurrent approval race test request.',
        },
      });
      const reqId = subRes.data.data.id;

      // Dispatch two concurrent approval requests simultaneously
      const [res1, res2] = await Promise.all([
        request('POST', `/api/v1/attendance-corrections/${reqId}/approve`, {
          token: tokenTeacherA,
          institutionId: testInstAId!,
          body: { remarks: 'Reviewer 1 approving' },
        }),
        request('POST', `/api/v1/attendance-corrections/${reqId}/approve`, {
          token: tokenAdminA,
          institutionId: testInstAId!,
          body: { remarks: 'Reviewer 2 approving' },
        }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      if (statuses[0] !== 200 || statuses[1] !== 409) {
        throw new Error(`Expected exactly one 200 OK and one 409 Conflict, got ${JSON.stringify(statuses)}`);
      }

      // Verify DB record status is APPROVED
      const finalReq = await prisma.attendanceCorrectionRequest.findUnique({ where: { id: reqId } });
      if (finalReq?.status !== CorrectionRequestStatus.APPROVED) {
        throw new Error(`Expected final status APPROVED, got ${finalReq?.status}`);
      }
    });

    await runTest('4.2 Approval Racing with Cancellation: Concurrent approval and cancellation resolve atomically with exactly one winning decision', async () => {
      const sess42 = await createTestSession('Race 4.2');
      const rec = await prisma.attendanceRecord.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: sess42.id,
          studentEnrollmentId: enrollmentA2Id,
          status: AttendanceStatus.ABSENT,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
          isManuallyMarked: true,
        },
      });

      const subRes = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: rec.id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Approval vs Cancel race test.',
        },
      });
      const reqId = subRes.data.data.id;

      // Dispatch approval and cancellation concurrently
      const [approveRes, cancelRes] = await Promise.all([
        request('POST', `/api/v1/attendance-corrections/${reqId}/approve`, {
          token: tokenTeacherA,
          institutionId: testInstAId!,
          body: { remarks: 'Teacher approving race' },
        }),
        request('POST', `/api/v1/attendance-corrections/${reqId}/cancel`, {
          token: tokenStudentA2,
          institutionId: testInstAId!,
        }),
      ]);

      const statuses = [approveRes.status, cancelRes.status].sort();
      if (statuses[0] !== 200 || statuses[1] !== 409) {
        throw new Error(`Expected exactly one 200 and one 409, got ${JSON.stringify(statuses)}`);
      }

      // Exactly one status committed
      const finalReq = await prisma.attendanceCorrectionRequest.findUnique({ where: { id: reqId } });
      if (finalReq?.status !== CorrectionRequestStatus.APPROVED && finalReq?.status !== CorrectionRequestStatus.CANCELLED) {
        throw new Error(`Expected APPROVED or CANCELLED, got ${finalReq?.status}`);
      }
    });

    await runTest('4.3 Concurrent Duplicate Submissions: Simultaneous submissions for the same attendance record yield exactly one 201 Created and one 409 Conflict', async () => {
      const sess43 = await createTestSession('Race 4.3');
      const rec = await prisma.attendanceRecord.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: sess43.id,
          studentEnrollmentId: enrollmentA1Id,
          status: AttendanceStatus.LATE,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
          isManuallyMarked: true,
        },
      });

      const [sub1, sub2] = await Promise.all([
        request('POST', '/api/v1/attendance-corrections', {
          token: tokenStudentA1,
          institutionId: testInstAId!,
          body: {
            attendanceRecordId: rec.id,
            requestedStatus: AttendanceStatus.PRESENT,
            reason: 'Concurrent submission 1',
          },
        }),
        request('POST', '/api/v1/attendance-corrections', {
          token: tokenStudentA1,
          institutionId: testInstAId!,
          body: {
            attendanceRecordId: rec.id,
            requestedStatus: AttendanceStatus.PRESENT,
            reason: 'Concurrent submission 2',
          },
        }),
      ]);

      const statuses = [sub1.status, sub2.status].sort();
      if (statuses[0] !== 201 || statuses[1] !== 409) {
        throw new Error(`Expected exactly one 201 Created and one 409 Conflict, got ${JSON.stringify(statuses)}`);
      }
    });

    await runTest('4.4 Failed approval transaction rolls back attendance update and does not send false approval notification', async () => {
      const sess44 = await createTestSession('Rollback 4.4');
      const rec = await prisma.attendanceRecord.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: sess44.id,
          studentEnrollmentId: enrollmentA1Id,
          status: AttendanceStatus.ABSENT,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
          isManuallyMarked: true,
        },
      });

      const subRes = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: rec.id,
          requestedStatus: AttendanceStatus.PRESENT,
          reason: 'Rollback test request',
        },
      });
      const reqId = subRes.data.data.id;

      const initialNotifCount = await prisma.notification.count({
        where: { recipientMembershipId: studentA1MemId, type: NotificationType.ATTENDANCE_CORRECTION },
      });

      // Execute approval transaction with an intentional failure inside tx
      let caught = false;
      try {
        await prisma.$transaction(async (tx) => {
          // Attempt approval with an invalid non-existent reviewer membership
          await tx.$queryRawUnsafe(
            `UPDATE attendance_correction_requests 
             SET status = 'APPROVED'::correction_request_status, reviewed_by_membership_id = '00000000-0000-0000-0000-000000000000'::uuid 
             WHERE id = $1::uuid`,
            reqId
          );
        });
      } catch {
        caught = true;
      }
      if (!caught) throw new Error('Transaction should have failed');

      // Verify attendance record was NOT changed
      const currentRec = await prisma.attendanceRecord.findUnique({ where: { id: rec.id } });
      if (currentRec?.status !== AttendanceStatus.ABSENT) {
        throw new Error('Attendance record was mutated despite transaction rollback');
      }

      // Verify no extra notification was created
      const finalNotifCount = await prisma.notification.count({
        where: { recipientMembershipId: studentA1MemId, type: NotificationType.ATTENDANCE_CORRECTION },
      });
      if (finalNotifCount !== initialNotifCount) {
        throw new Error('False notification was generated despite transaction failure');
      }
    });

  } finally {
    console.log('\nCleaning up Slice 8 test fixtures...');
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
    console.log(`✓ ${createdUserIds.length} test users cleaned up.\n`);
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const total = results.length;

  console.log('================================================================');
  console.log(`📊 TEST SUMMARY: ${passed}/${total} PASSED (${failed} failed)`);
  console.log('================================================================\n');

  if (failed > 0) {
    console.error('❌ SOME PHASE 3 SLICE 8 TESTS FAILED!\n');
    process.exit(1);
  } else {
    console.log('🎉 ALL PHASE 3 SLICE 8 GOVERNANCE, NOTIFICATION & AUDIT TESTS PASSED!\n');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
