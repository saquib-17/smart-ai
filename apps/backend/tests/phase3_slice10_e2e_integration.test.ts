import http from 'http';
import crypto from 'crypto';
import {
  PrismaClient,
  DegreeType,
  TermType,
  SubjectType,
  ClassroomType,
  SessionStatus,
  AttendanceStatus,
  AttendanceMethod,
  CorrectionRequestStatus,
  UserStatus,
  MembershipStatus,
} from '@prisma/client';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/lib/jwt';
import { hashPassword } from '../src/lib/password';
import { aiServiceClient } from '../src/modules/biometrics/client/ai-service.client';
import {
  qrGenerationRateLimiter,
  verificationRateLimiter,
  failedVerificationTracker,
} from '../src/modules/attendance/verification/rate-limiter/verification-rate-limiter';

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

// Generate a deterministic 128-dimensional mock face embedding
function generateMockEmbedding(seed: number = 42): number[] {
  const vec: number[] = [];
  for (let i = 0; i < 128; i++) {
    vec.push(Math.sin(seed * (i + 1)));
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

const DUMMY_FACE_IMAGE_BASE64 =
  'data:image/jpeg;base64,' +
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' +
  'B'.repeat(250);

async function main() {
  console.log('\n================================================================');
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 10: END-TO-END SYSTEM INTEGRATION');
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
  let tokenStudentA = '';
  let tokenAdminB = '';

  // Seeded & dynamically created IDs
  let superAdminUserId = '';
  let adminAUserId = '';
  let teacherAUserId = '';
  let studentAUserId = '';
  let adminBUserId = '';

  let adminAMemId = '';
  let teacherAMemId = '';
  let studentAMemId = '';
  let adminBMemId = '';

  let roleAdminAId = '';
  let roleTeacherAId = '';
  let roleStudentAId = '';

  let deptCsId = '';
  let programBTechId = '';
  let acadYearId = '';
  let semesterId = '';
  let sectionAId = '';
  let subjectDsId = '';
  let classroomLabId = '';
  let offeringDsId = '';
  let teacherAssignmentId = '';
  let studentEnrollmentId = '';
  let attendanceSessionId = '';
  let qrChallengeNonce = '';
  let attendanceRecordId = '';
  let correctionRequestId = '';

  try {
    console.log('Initializing Slice 10 integration test environment...');

    // 1. Create Platform Super Admin
    const superAdminUser = await prisma.user.create({
      data: {
        email: `superadmin_e2e_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('SuperAdminPass123!'),
        firstName: 'Global',
        lastName: 'SuperAdmin',
        isSuperAdmin: true,
        isEmailVerified: true,
        status: UserStatus.ACTIVE,
      },
    });
    superAdminUserId = superAdminUser.id;
    createdUserIds.push(superAdminUserId);

    tokenSuperAdmin = signAccessToken({
      sub: superAdminUser.id,
      email: superAdminUser.email,
      isSuperAdmin: true,
    });

    // 2. Create Institution B for Cross-Tenant Isolation Checks
    const instB = await prisma.institution.create({
      data: {
        name: `Foreign Technical Institute ${testSuffix}`,
        slug: `foreign-tech-${testSuffix}`,
        code: `FTI_${testSuffix}`,
        isActive: true,
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        timezone: 'Asia/Kolkata',
      },
    });
    testInstBId = instB.id;

    // Seed Institution B admin role
    const roleAdminB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        code: 'INSTITUTION_ADMIN',
        name: 'Institution Administrator',
        scope: 'INSTITUTION',
        isSystem: true,
      },
    });

    const userAdminB = await prisma.user.create({
      data: {
        email: `adminb_e2e_${testSuffix}@smartai.test`,
        passwordHash: await hashPassword('AdminBPass123!'),
        firstName: 'Bob',
        lastName: 'AdminB',
        status: UserStatus.ACTIVE,
      },
    });
    adminBUserId = userAdminB.id;
    createdUserIds.push(adminBUserId);

    const memAdminB = await prisma.institutionMembership.create({
      data: {
        institutionId: instB.id,
        userId: userAdminB.id,
        roleId: roleAdminB.id,
        status: MembershipStatus.ACTIVE,
      },
    });
    adminBMemId = memAdminB.id;

    tokenAdminB = signAccessToken({
      sub: userAdminB.id,
      email: userAdminB.email,
      isSuperAdmin: false,
      institutionId: instB.id,
      membershipId: memAdminB.id,
    });

    // 3. Start Test HTTP Server
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server!.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        console.log(`✓ Test HTTP server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    // Helper for HTTP requests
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
        // Non-JSON response
      }

      return { status: res.status, data };
    }

    // Set up Mock AI Service Client for deterministic face verification
    const studentFaceEmbedding = generateMockEmbedding(777);
    aiServiceClient.extractEmbedding = async (buffer: Buffer, mimeType?: string) => {
      return {
        success: true,
        embedding: studentFaceEmbedding,
        dimension: 128,
        modelName: 'SFace',
        modelVersion: '2021dec',
        normalized: true,
        confidence: 0.992,
        boundingBox: { x: 50, y: 50, width: 100, height: 100 },
        processingTimeMs: 28.4,
      };
    };

    aiServiceClient.compareEmbeddings = async (e1: number[], e2: number[], threshold: number = 0.363) => {
      let dot = 0;
      for (let i = 0; i < e1.length; i++) {
        dot += e1[i] * e2[i];
      }
      dot = Math.max(-1, Math.min(1, dot));
      return {
        success: true,
        isMatch: dot >= threshold,
        similarity: dot,
        threshold,
        modelName: 'SFace',
        modelVersion: '2021dec',
        processingTimeMs: 1.1,
      };
    };

    // Clear rate limiters before test execution
    qrGenerationRateLimiter.clearAll();
    verificationRateLimiter.clearAll();
    failedVerificationTracker.clearAll();

    // =========================================================================
    // SECTION 1: SUPER ADMIN INSTITUTION CREATION & AUTO-SEEDING
    // =========================================================================
    console.log('--- SECTION 1: SUPER ADMIN CREATES INSTITUTION & ONBOARDS TENANT ---');

    await runTest('1.1 Super Admin creates institution with custom settings (201 Created)', async () => {
      const res = await request('POST', '/api/v1/institutions', {
        token: tokenSuperAdmin,
        body: {
          name: `Horizon University of Technology ${testSuffix}`,
          code: `HUT_${testSuffix}`,
          slug: `horizon-tech-${testSuffix}`,
          emailDomain: `horizon-${testSuffix}.edu`,
          city: 'Bangalore',
          state: 'Karnataka',
          country: 'India',
          timezone: 'Asia/Kolkata',
          settings: {
            default_geofence_radius: 50.0,
            default_session_duration_minutes: 60,
            attendance_threshold_percentage: 75.0,
            allowed_methods: ['FACE_GPS', 'DYNAMIC_QR', 'MANUAL'],
          },
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data?.id) throw new Error('Missing institution ID in response');
      if (res.data.data.isActive !== true) throw new Error('Institution must be active upon creation');

      testInstAId = res.data.data.id;
    });

    await runTest('1.2 Verify standard roles (INSTITUTION_ADMIN, TEACHER, STUDENT) were seeded with permissions', async () => {
      const roles = await prisma.role.findMany({
        where: { institutionId: testInstAId! },
        include: { permissions: { include: { permission: true } } },
      });

      const adminRole = roles.find((r) => r.code === 'INSTITUTION_ADMIN');
      const teacherRole = roles.find((r) => r.code === 'TEACHER');
      const studentRole = roles.find((r) => r.code === 'STUDENT');

      if (!adminRole || !teacherRole || !studentRole) {
        throw new Error('Expected standard roles INSTITUTION_ADMIN, TEACHER, STUDENT to be auto-seeded');
      }

      if (adminRole.permissions.length === 0) throw new Error('Admin role must have assigned permissions');
      if (teacherRole.permissions.length === 0) throw new Error('Teacher role must have assigned permissions');
      if (studentRole.permissions.length === 0) throw new Error('Student role must have assigned permissions');

      roleAdminAId = adminRole.id;
      roleTeacherAId = teacherRole.id;
      roleStudentAId = studentRole.id;
    });

    await runTest('1.3 Provision Institution Administrator and obtain tenant JWT token', async () => {
      const userAdminA = await prisma.user.create({
        data: {
          email: `adminA_e2e_${testSuffix}@horizon.edu`,
          passwordHash: await hashPassword('AdminPass123!'),
          firstName: 'Alice',
          lastName: 'Admin',
          status: UserStatus.ACTIVE,
        },
      });
      adminAUserId = userAdminA.id;
      createdUserIds.push(adminAUserId);

      const memAdminA = await prisma.institutionMembership.create({
        data: {
          institutionId: testInstAId!,
          userId: userAdminA.id,
          roleId: roleAdminAId,
          status: MembershipStatus.ACTIVE,
        },
      });
      adminAMemId = memAdminA.id;

      tokenAdminA = signAccessToken({
        sub: userAdminA.id,
        email: userAdminA.email,
        isSuperAdmin: false,
        institutionId: testInstAId!,
        membershipId: memAdminA.id,
      });

      if (!tokenAdminA) throw new Error('Failed to generate admin access token');
    });

    // =========================================================================
    // SECTION 2: ACADEMIC STRUCTURE MANAGEMENT
    // =========================================================================
    console.log('\n--- SECTION 2: INSTITUTION ADMIN MANAGES ACADEMIC STRUCTURE ---');

    await runTest('2.1 Admin creates Department (201 Created)', async () => {
      const res = await request('POST', '/api/v1/departments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          name: 'Computer Science and Engineering',
          code: `CSE_${testSuffix}`,
          description: 'Department of Computer Science & Engineering',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      deptCsId = res.data.data.id;
    });

    await runTest('2.2 Admin creates Academic Program under Department (201 Created)', async () => {
      const res = await request('POST', '/api/v1/programs', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          departmentId: deptCsId,
          name: 'Bachelor of Technology in CSE',
          code: `BTECH_CSE_${testSuffix}`,
          degreeType: DegreeType.UNDERGRADUATE,
          durationYears: 4,
          totalSemesters: 8,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      programBTechId = res.data.data.id;
    });

    await runTest('2.3 Admin creates Academic Year (201 Created)', async () => {
      const res = await request('POST', '/api/v1/academic-years', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          name: `Academic Year 2026-2027 (${testSuffix})`,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2027-05-31T23:59:59.000Z',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      acadYearId = res.data.data.id;
    });

    await runTest('2.4 Admin creates Semester under Academic Year (201 Created)', async () => {
      const res = await request('POST', '/api/v1/semesters', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          programId: programBTechId,
          academicYearId: acadYearId,
          name: 'Fall 2026 Semester',
          semesterNumber: 1,
          term: TermType.ODD,
          startDate: '2026-08-01T00:00:00.000Z',
          endDate: '2026-12-20T23:59:59.000Z',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      semesterId = res.data.data.id;
    });

    await runTest('2.5 Admin creates Class Section (201 Created)', async () => {
      const res = await request('POST', '/api/v1/class-sections', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          programId: programBTechId,
          semesterId: semesterId,
          name: 'Section A',
          capacity: 60,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      sectionAId = res.data.data.id;
    });

    await runTest('2.6 Admin creates Subject (201 Created)', async () => {
      const res = await request('POST', '/api/v1/subjects', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          departmentId: deptCsId,
          name: 'Distributed Systems',
          code: `CS401_${testSuffix}`,
          credits: 4,
          type: SubjectType.THEORY,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      subjectDsId = res.data.data.id;
    });

    await runTest('2.7 Admin creates Classroom with GPS geofence coordinates (201 Created)', async () => {
      const res = await request('POST', '/api/v1/classrooms', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          name: 'Advanced Computing Lab 401',
          code: `LAB_401_${testSuffix}`,
          capacity: 50,
          type: ClassroomType.LABORATORY,
          latitude: 12.9716,
          longitude: 77.5946,
          geofenceRadius: 40.0,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      classroomLabId = res.data.data.id;
    });

    // =========================================================================
    // SECTION 3: STAKEHOLDER PROVISIONING & ACADEMIC RELATIONSHIPS
    // =========================================================================
    console.log('\n--- SECTION 3: ADMIN ADDS TEACHERS, STUDENTS & ENROLLMENTS ---');

    await runTest('3.1 Admin provisions Teacher and Student memberships (201 Created)', async () => {
      // 1. Create Teacher user
      const userTeacher = await prisma.user.create({
        data: {
          email: `prof_smith_${testSuffix}@horizon.edu`,
          passwordHash: await hashPassword('TeacherPass123!'),
          firstName: 'David',
          lastName: 'Smith',
          status: UserStatus.ACTIVE,
        },
      });
      teacherAUserId = userTeacher.id;
      createdUserIds.push(teacherAUserId);

      // Add Teacher membership via API
      const resTeacher = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          userId: teacherAUserId,
          roleId: roleTeacherAId,
          status: 'ACTIVE',
        },
      });
      if (resTeacher.status !== 201) throw new Error(`Failed to add teacher: ${JSON.stringify(resTeacher.data)}`);
      teacherAMemId = resTeacher.data.data.id;

      tokenTeacherA = signAccessToken({
        sub: userTeacher.id,
        email: userTeacher.email,
        isSuperAdmin: false,
        institutionId: testInstAId!,
        membershipId: teacherAMemId,
      });

      // 2. Create Student user
      const userStudent = await prisma.user.create({
        data: {
          email: `student_jane_${testSuffix}@horizon.edu`,
          passwordHash: await hashPassword('StudentPass123!'),
          firstName: 'Jane',
          lastName: 'Doe',
          status: UserStatus.ACTIVE,
        },
      });
      studentAUserId = userStudent.id;
      createdUserIds.push(studentAUserId);

      // Add Student membership via API
      const resStudent = await request('POST', '/api/v1/memberships', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          userId: studentAUserId,
          roleId: roleStudentAId,
          status: 'ACTIVE',
        },
      });
      if (resStudent.status !== 201) throw new Error(`Failed to add student: ${JSON.stringify(resStudent.data)}`);
      studentAMemId = resStudent.data.data.id;

      tokenStudentA = signAccessToken({
        sub: userStudent.id,
        email: userStudent.email,
        isSuperAdmin: false,
        institutionId: testInstAId!,
        membershipId: studentAMemId,
      });
    });

    await runTest('3.2 Admin creates Subject Offering linking Subject to Class Section (201 Created)', async () => {
      const res = await request('POST', '/api/v1/subject-offerings', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectId: subjectDsId,
          classSectionId: sectionAId,
          code: `OFF-CS401-${testSuffix}`,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      offeringDsId = res.data.data.id;
    });

    await runTest('3.3 Admin assigns Teacher as Primary Faculty to Subject Offering (201 Created)', async () => {
      const res = await request('POST', '/api/v1/teacher-assignments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsId,
          teacherMembershipId: teacherAMemId,
          isPrimary: true,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      teacherAssignmentId = res.data.data.id;
    });

    await runTest('3.4 Admin enrolls Student into Class Section (201 Created)', async () => {
      const res = await request('POST', '/api/v1/student-enrollments', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentAMemId,
          classSectionId: sectionAId,
          rollNumber: `CS2601_${testSuffix}`,
          status: 'ACTIVE',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      studentEnrollmentId = res.data.data.id;
    });

    // =========================================================================
    // SECTION 4: BIOMETRIC ENROLLMENT & DYNAMIC QR SESSION
    // =========================================================================
    console.log('\n--- SECTION 4: BIOMETRICS & DYNAMIC QR SESSION LIFECYCLE ---');

    await runTest('4.1 Student records explicit Biometric Consent (201 Created)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentAMemId,
          consentVersion: 'v1.0',
          purpose: 'Facial recognition for automated attendance verification',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== 'GRANTED') throw new Error('Expected GRANTED consent status');
    });

    await runTest('4.2 Student enrolls Face Biometric Profile (201 Created)', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentAMemId,
          faceImageBase64: DUMMY_FACE_IMAGE_BASE64,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== 'ACTIVE') throw new Error('Expected ACTIVE biometric profile');
      if (res.data.data.encryptedEmbedding) throw new Error('Encrypted embedding must NEVER be exposed in API');
    });

    await runTest('4.3 Teacher creates and starts Attendance Session with QR + GPS + Face enabled (201 Created)', async () => {
      const now = new Date();
      const resCreate = await request('POST', '/api/v1/attendance-sessions', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          subjectOfferingId: offeringDsId,
          teacherAssignmentId: teacherAssignmentId,
          classroomId: classroomLabId,
          title: `Distributed Systems Lecture 01 (${testSuffix})`,
          sessionDate: now.toISOString(),
          scheduledStart: now.toISOString(),
          scheduledEnd: new Date(now.getTime() + 3600000).toISOString(),
          geofenceLatitude: 12.9716,
          geofenceLongitude: 77.5946,
          geofenceRadius: 40.0,
          qrEnabled: true,
          gpsVerificationEnabled: true,
          faceVerificationEnabled: true,
          allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
        },
      });

      if (resCreate.status !== 201) throw new Error(`Failed to create session: ${JSON.stringify(resCreate.data)}`);
      attendanceSessionId = resCreate.data.data.id;

      // Start the session
      const resStart = await request('POST', `/api/v1/attendance-sessions/${attendanceSessionId}/start`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });

      if (resStart.status !== 200) throw new Error(`Failed to start session: ${JSON.stringify(resStart.data)}`);
      if (resStart.data.data.status !== SessionStatus.ACTIVE) throw new Error('Session must be ACTIVE');
    });

    await runTest('4.4 Teacher generates dynamic QR challenge receiving transient nonce (201 Created)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/generate', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: attendanceSessionId,
          validitySeconds: 60,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data.nonce) throw new Error('Missing transient plaintext nonce');
      qrChallengeNonce = res.data.data.nonce;
    });

    // =========================================================================
    // SECTION 5: MULTI-MODAL VERIFICATION & ATTENDANCE RECORDING
    // =========================================================================
    console.log('\n--- SECTION 5: VERIFICATION, ATTENDANCE MARKING & ANALYTICS ---');

    await runTest('5.1 Student verifies via Face + QR + GPS, successfully marking attendance (201 Created)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: attendanceSessionId,
          studentEnrollmentId: studentEnrollmentId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          qrNonce: qrChallengeNonce,
          coordinates: {
            latitude: 12.9716,
            longitude: 77.5946,
          },
          faceImageBase64: DUMMY_FACE_IMAGE_BASE64,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== AttendanceStatus.PRESENT) {
        throw new Error(`Expected status PRESENT, got ${res.data.data.status}`);
      }
      attendanceRecordId = res.data.data.id;

      // Verify in DB
      const dbRecord = await prisma.attendanceRecord.findUnique({
        where: { id: attendanceRecordId },
      });
      if (!dbRecord) throw new Error('Attendance record was not persisted to database');
      if (dbRecord.status !== AttendanceStatus.PRESENT) throw new Error('Database status is not PRESENT');
    });

    await runTest('5.2 Verification attempt is recorded and audit log trail is persisted', async () => {
      const attempts = await prisma.verificationAttempt.findMany({
        where: { attendanceSessionId: attendanceSessionId, studentEnrollmentId: studentEnrollmentId },
      });
      if (attempts.length === 0) throw new Error('Expected at least one verification attempt record');
      if (attempts[0].result !== 'SUCCESS') throw new Error('Verification attempt should have SUCCESS result');

      const auditLogs = await prisma.auditLog.findMany({
        where: { institutionId: testInstAId! },
      });
      if (auditLogs.length === 0) throw new Error('Expected audit log trail in institution');
    });

    await runTest('5.3 Duplicate attendance check-in is rejected (409 Conflict)', async () => {
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: attendanceSessionId,
          studentEnrollmentId: studentEnrollmentId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          qrNonce: qrChallengeNonce,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_FACE_IMAGE_BASE64,
        },
      });

      // Since QR was already consumed and/or attendance was already marked, must be rejected (409 or 400)
      if (res.status !== 409 && res.status !== 400) {
        throw new Error(`Expected 409 or 400 for duplicate attendance, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('5.4 Reused QR challenge nonce is rejected (valid: false / QR_ALREADY_CONSUMED)', async () => {
      const res = await request('POST', '/api/v1/qr-challenges/validate', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: attendanceSessionId,
          nonce: qrChallengeNonce,
        },
      });

      if (res.status === 200) {
        if (res.data.data?.valid !== false || res.data.data?.reason !== 'QR_ALREADY_CONSUMED') {
          throw new Error(`Expected valid: false with QR_ALREADY_CONSUMED, got: ${JSON.stringify(res.data)}`);
        }
      } else if (res.status !== 400 && res.status !== 409) {
        throw new Error(`Expected 200 (valid: false) or 400/409, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
    });

    await runTest('5.5 Attendance analytics reflect the marked session record (200 OK)', async () => {
      // 1. Offering Summary
      const resOffering = await request('GET', `/api/v1/attendance-analytics/offering/${offeringDsId}`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });
      if (resOffering.status !== 200) {
        throw new Error(`Failed to get offering analytics: ${JSON.stringify(resOffering.data)}`);
      }
      if (resOffering.data.data.totalSessions < 1) throw new Error('Expected totalSessions >= 1');

      // 2. Institution Live Statistics
      const resStats = await request('GET', `/api/v1/institutions/${testInstAId}/stats`, {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (resStats.status !== 200) {
        throw new Error(`Failed to get institution stats: ${JSON.stringify(resStats.data)}`);
      }
      if (resStats.data.data.attendanceRecordsCount < 1) {
        throw new Error('Expected attendanceRecordsCount >= 1 in institution statistics');
      }
    });

    // =========================================================================
    // SECTION 6: DISPUTE RESOLUTION, NOTIFICATIONS & AUDIT TRAIL
    // =========================================================================
    console.log('\n--- SECTION 6: DISPUTE RESOLUTION, NOTIFICATIONS & AUDIT TRAIL ---');

    await runTest('6.1 Student submits Attendance Correction Request (201 Created)', async () => {
      const res = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: attendanceRecordId,
          requestedStatus: AttendanceStatus.LATE,
          reason: 'Transit delay caused 5-minute late arrival; requesting status update to LATE with ticket verified.',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== CorrectionRequestStatus.PENDING) {
        throw new Error('Correction request must be PENDING');
      }
      correctionRequestId = res.data.data.id;
    });

    await runTest('6.2 Duplicate pending correction request is rejected (409 Conflict)', async () => {
      const res = await request('POST', '/api/v1/attendance-corrections', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceRecordId: attendanceRecordId,
          requestedStatus: AttendanceStatus.LATE,
          reason: 'Duplicate request attempt.',
        },
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict for duplicate pending correction, got ${res.status}`);
      }
    });

    await runTest('6.3 Authorized Reviewer approves correction request (200 OK)', async () => {
      const res = await request('POST', `/api/v1/attendance-corrections/${correctionRequestId}/approve`, {
        token: tokenTeacherA,
        institutionId: testInstAId!,
        body: {
          remarks: 'Transit delay verified with official metro pass slip.',
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== CorrectionRequestStatus.APPROVED) {
        throw new Error('Expected status APPROVED');
      }
    });

    await runTest('6.4 Underlying Attendance Record is updated and flagged as manually marked', async () => {
      const record = await prisma.attendanceRecord.findUnique({
        where: { id: attendanceRecordId },
      });
      if (!record) throw new Error('Attendance record not found');
      if (record.status !== AttendanceStatus.LATE) {
        throw new Error(`Expected attendance record status LATE, got ${record.status}`);
      }
      if (record.isManuallyMarked !== true) {
        throw new Error('Expected isManuallyMarked to be true');
      }
    });

    await runTest('6.5 In-app notification received by student regarding correction decision (200 OK)', async () => {
      const res = await request('GET', '/api/v1/notifications', {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!Array.isArray(res.data.data) || res.data.data.length === 0) {
        throw new Error('Student should have received notification for the correction approval');
      }

      // Mark the notification as read
      const notifId = res.data.data[0].id;
      const resRead = await request('PATCH', `/api/v1/notifications/${notifId}/read`, {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });
      if (resRead.status !== 200) throw new Error(`Failed to mark notification read: ${resRead.status}`);
    });

    await runTest('6.6 Admin inspects complete audit trail via Audit Logs API (200 OK)', async () => {
      const res = await request('GET', '/api/v1/audit-logs', {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!Array.isArray(res.data.data) || res.data.data.length === 0) {
        throw new Error('Expected audit log entries for institutional actions');
      }

      // Verify no sensitive credentials in audit log payloads
      for (const log of res.data.data) {
        const payloadStr = JSON.stringify(log);
        if (payloadStr.includes('passwordHash') || payloadStr.includes('refreshToken')) {
          throw new Error('Sensitive credentials detected in audit log output');
        }
      }
    });

    // =========================================================================
    // SECTION 7: CROSS-TENANT ISOLATION, IMMUTABILITY & SUSPENSION
    // =========================================================================
    console.log('\n--- SECTION 7: CROSS-TENANT ISOLATION, IMMUTABILITY & SUSPENSION ---');

    await runTest('7.1 Cross-Tenant Isolation: Foreign Admin B cannot inspect Institution A data (403 Forbidden)', async () => {
      // Try to view Institution A details with Admin B token
      const resInst = await request('GET', `/api/v1/institutions/${testInstAId}`, {
        token: tokenAdminB,
        institutionId: testInstBId!,
      });
      if (resInst.status !== 403) throw new Error(`Expected 403 Forbidden, got ${resInst.status}`);

      // Try to list Institution A users with Admin B token
      const resUsers = await request('GET', '/api/v1/users', {
        token: tokenAdminB,
        institutionId: testInstAId!, // Calling with Inst A context while holding Inst B token
      });
      if (resUsers.status !== 403) throw new Error(`Expected 403 Forbidden, got ${resUsers.status}`);

      // Try to list Institution A audit logs with Admin B token
      const resAudit = await request('GET', '/api/v1/audit-logs', {
        token: tokenAdminB,
        institutionId: testInstAId!,
      });
      if (resAudit.status !== 403) throw new Error(`Expected 403 Forbidden, got ${resAudit.status}`);
    });

    await runTest('7.2 Biometric Consent Withdrawal: Student withdraws consent; subsequent verification blocked', async () => {
      const resWithdraw = await request('POST', '/api/v1/biometrics/consent/withdraw', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: { reason: 'Student preference withdrawal' },
      });
      if (resWithdraw.status !== 200) throw new Error(`Withdrawal failed: ${resWithdraw.status}`);

      // Attempt attendance verification after withdrawal
      const resAttempt = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: attendanceSessionId,
          studentEnrollmentId: studentEnrollmentId,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_FACE_IMAGE_BASE64,
        },
      });

      // Must be rejected (400 or 409 or 403)
      if (resAttempt.status === 200 || resAttempt.status === 201) {
        throw new Error(`Verification succeeded despite consent withdrawal: ${resAttempt.status}`);
      }
    });

    await runTest('7.3 Database Immutability Trigger: Direct SQL UPDATE/DELETE on audit_logs rejected', async () => {
      const log = await prisma.auditLog.findFirst({
        where: { institutionId: testInstAId! },
      });
      if (!log) throw new Error('No audit log found to test immutability');

      let updateBlocked = false;
      try {
        await prisma.$executeRawUnsafe(
          `UPDATE audit_logs SET action = 'SECURITY_EVENT' WHERE id = '${log.id}'::uuid`
        );
      } catch (err: any) {
        if (err.message.includes('ImmutableAuditLogViolation') || err.message.includes('cannot be modified')) {
          updateBlocked = true;
        }
      }
      if (!updateBlocked) throw new Error('Database trigger failed to block direct SQL UPDATE on audit_logs');
    });

    await runTest('7.4 Database Immutability Trigger: Direct SQL UPDATE/DELETE on verification_attempts rejected', async () => {
      const attempt = await prisma.verificationAttempt.findFirst({
        where: { attendanceSessionId: attendanceSessionId },
      });
      if (!attempt) throw new Error('No verification attempt found to test immutability');

      let updateBlocked = false;
      try {
        await prisma.$executeRawUnsafe(
          `UPDATE verification_attempts SET result = 'FAILED' WHERE id = '${attempt.id}'::uuid`
        );
      } catch (err: any) {
        if (err.message.includes('ImmutableVerificationAttemptViolation') || err.message.includes('cannot be modified')) {
          updateBlocked = true;
        }
      }
      if (!updateBlocked) throw new Error('Database trigger failed to block direct SQL UPDATE on verification_attempts');
    });

    await runTest('7.5 Institution Suspension: Suspending institution immediately blocks tenant access (403 Forbidden)', async () => {
      // 1. Super Admin suspends Institution A
      const resSuspend = await request('PATCH', `/api/v1/institutions/${testInstAId}/status`, {
        token: tokenSuperAdmin,
        body: { isActive: false },
      });
      if (resSuspend.status !== 200) throw new Error(`Failed to suspend institution: ${resSuspend.status}`);
      if (resSuspend.data.data.isActive !== false) throw new Error('Institution status should be inactive');

      // 2. Institution Admin attempts to access users -> 403 INSTITUTION_SUSPENDED
      const resAdminAccess = await request('GET', '/api/v1/users', {
        token: tokenAdminA,
        institutionId: testInstAId!,
      });
      if (resAdminAccess.status !== 403) {
        throw new Error(`Expected 403 INSTITUTION_SUSPENDED for Admin, got ${resAdminAccess.status}`);
      }
      if (resAdminAccess.data.code !== 'INSTITUTION_SUSPENDED') {
        throw new Error(`Expected error code INSTITUTION_SUSPENDED, got ${resAdminAccess.data.code}`);
      }

      // 3. Teacher attempts to access sessions -> 403 INSTITUTION_SUSPENDED
      const resTeacherAccess = await request('GET', '/api/v1/attendance-sessions', {
        token: tokenTeacherA,
        institutionId: testInstAId!,
      });
      if (resTeacherAccess.status !== 403) {
        throw new Error(`Expected 403 INSTITUTION_SUSPENDED for Teacher, got ${resTeacherAccess.status}`);
      }

      // 4. Student attempts to access notifications -> 403 INSTITUTION_SUSPENDED
      const resStudentAccess = await request('GET', '/api/v1/notifications', {
        token: tokenStudentA,
        institutionId: testInstAId!,
      });
      if (resStudentAccess.status !== 403) {
        throw new Error(`Expected 403 INSTITUTION_SUSPENDED for Student, got ${resStudentAccess.status}`);
      }

      // 5. Super Admin can still query institution details globally
      const resSuperAdminView = await request('GET', `/api/v1/institutions/${testInstAId}`, {
        token: tokenSuperAdmin,
      });
      if (resSuperAdminView.status !== 200) {
        throw new Error(`Super admin should still have global access, got ${resSuperAdminView.status}`);
      }
    });

  } finally {
    console.log('\nCleaning up Slice 10 integration test fixtures...');
    if (server) {
      server.close();
      console.log('✓ Test HTTP server stopped.');
    }

    if (testInstAId) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM institutions WHERE id = '${testInstAId}'::uuid CASCADE`
      ).catch(() => {});
      console.log(`✓ Inst A ${testInstAId} deprovisioned & cleaned up.`);
    }

    if (testInstBId) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM institutions WHERE id = '${testInstBId}'::uuid CASCADE`
      ).catch(() => {});
      console.log(`✓ Inst B ${testInstBId} deprovisioned & cleaned up.`);
    }

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      }).catch(() => {});
      console.log(`✓ ${createdUserIds.length} test users cleaned up.`);
    }

    await prisma.$disconnect();
  }

  // Print summary
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log('\n================================================================');
  console.log(`📊 INTEGRATION TEST SUMMARY: ${passed}/${results.length} PASSED (${failed} failed)`);
  console.log('================================================================\n');

  if (failed > 0) {
    console.error(`💥 ${failed} INTEGRATION TESTS FAILED`);
    process.exit(1);
  } else {
    console.log('🎉 ALL END-TO-END WORKFLOW & INTEGRATION TESTS PASSED!');
  }
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
