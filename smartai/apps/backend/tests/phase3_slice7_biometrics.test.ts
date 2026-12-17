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
  AttendanceVerificationStatus,
  AttendanceMethod,
  VerificationMethod,
  AttemptResult,
  ConsentStatus,
  BiometricProfileStatus,
  QrChallengeStatus,
} from '@prisma/client';
import { createApp } from '../src/app';
import { hashPassword } from '../src/lib/password';
import { signAccessToken } from '../src/lib/jwt';
import { aiServiceClient } from '../src/modules/biometrics/client/ai-service.client';
import { biometricCryptoService } from '../src/modules/biometrics/crypto/biometric-crypto.service';
import { failedVerificationTracker } from '../src/modules/attendance/verification/rate-limiter/verification-rate-limiter';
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

// Helper to generate a normalized 128-d mock embedding vector
function generateMockEmbedding(seed: number = 42): number[] {
  const vec: number[] = [];
  for (let i = 0; i < 128; i++) {
    vec.push(Math.sin(seed * (i + 1)));
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

// Helper for valid mock JPEG base64
const DUMMY_JPEG_BASE64 =
  'data:image/jpeg;base64,' +
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' +
  'A'.repeat(200);

async function main() {
  console.log('\n================================================================');
  console.log('🧪 SMARTAI 2.0 — PHASE 3 SLICE 7: BIOMETRICS & FACE VERIFICATION');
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
  let tokenStudentB = '';

  // Seeded IDs
  let studentA1MemId = '';
  let studentA2MemId = '';
  let studentBMemId = '';
  let enrollmentA1Id = '';
  let enrollmentA2Id = '';
  let activeSessionId = '';
  let qrChallengeNonce = '';

  // Target mock embeddings
  const studentA1Embedding = generateMockEmbedding(101);
  const studentA2Embedding = generateMockEmbedding(202);
  const differentPersonEmbedding = generateMockEmbedding(999);

  try {
    // -------------------------------------------------------------
    // SEED FIXTURES
    // -------------------------------------------------------------
    console.log('Creating Slice 7 test fixtures...');

    // 1. Create Institutions A and B
    const instA = await prisma.institution.create({
      data: {
        name: `Apex Biometrics Inst A ${testSuffix}`,
        slug: `apex-bio-${testSuffix}`,
        code: `APXB_${testSuffix}`,
        isActive: true,
      },
    });
    testInstAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Metro Biometrics Inst B ${testSuffix}`,
        slug: `metro-bio-${testSuffix}`,
        code: `METB_${testSuffix}`,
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

    const roleStudentB = await prisma.role.create({
      data: {
        institutionId: instB.id,
        name: 'Student B',
        code: 'STUDENT',
        scope: RoleScope.INSTITUTION,
        isSystem: true,
      },
    });

    // Attach basic attendance permissions
    const perms = await prisma.permission.findMany({
      where: {
        code: {
          in: ['ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_READ_OWN', 'ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'],
        },
      },
    });

    for (const p of perms) {
      if (['ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_READ_OWN'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleStudentA.id, permissionId: p.id } });
        await prisma.rolePermission.create({ data: { roleId: roleStudentB.id, permissionId: p.id } });
      }
      if (['ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'].includes(p.code)) {
        await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: p.id } });
        await prisma.rolePermission.create({ data: { roleId: roleTeacherA.id, permissionId: p.id } });
      }
    }

    // 3. Create Users & Memberships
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
    const memAdminA = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userAdminA.id, roleId: roleAdminA.id, status: MembershipStatus.ACTIVE },
    });
    tokenAdminA = signAccessToken({ sub: userAdminA.id, email: userAdminA.email, isSuperAdmin: false, institutionId: instA.id, membershipId: memAdminA.id });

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
    tokenTeacherA = signAccessToken({ sub: userTeacherA.id, email: userTeacherA.email, isSuperAdmin: false, institutionId: instA.id, membershipId: memTeacherA.id });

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
    const memStudentA1 = await prisma.institutionMembership.create({
      data: { institutionId: instA.id, userId: userStudentA1.id, roleId: roleStudentA.id, status: MembershipStatus.ACTIVE },
    });
    studentA1MemId = memStudentA1.id;
    tokenStudentA1 = signAccessToken({ sub: userStudentA1.id, email: userStudentA1.email, isSuperAdmin: false, institutionId: instA.id, membershipId: memStudentA1.id });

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
    tokenStudentA2 = signAccessToken({ sub: userStudentA2.id, email: userStudentA2.email, isSuperAdmin: false, institutionId: instA.id, membershipId: memStudentA2.id });

    // Student B (different tenant)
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
    tokenStudentB = signAccessToken({ sub: userStudentB.id, email: userStudentB.email, isSuperAdmin: false, institutionId: instB.id, membershipId: memStudentB.id });

    // 4. Academic Hierarchy for Sessions
    const deptA = await prisma.department.create({ data: { institutionId: instA.id, name: 'Computer Science', code: `CS_${testSuffix.slice(-3)}` } });
    const progA = await prisma.program.create({ data: { institutionId: instA.id, departmentId: deptA.id, name: 'MCA', code: `MCA_${testSuffix.slice(-3)}`, degreeType: DegreeType.POSTGRADUATE, totalSemesters: 4, durationYears: 2 } });
    const ayA = await prisma.academicYear.create({ data: { institutionId: instA.id, name: `2026-2027 ${testSuffix}`, startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), isCurrent: true } });
    const semA = await prisma.semester.create({ data: { institutionId: instA.id, programId: progA.id, academicYearId: ayA.id, name: `Sem 1 ${testSuffix}`, semesterNumber: 1, term: TermType.ODD, startDate: new Date('2026-08-01'), endDate: new Date('2026-12-31') } });
    const secA = await prisma.classSection.create({ data: { institutionId: instA.id, programId: progA.id, academicYearId: ayA.id, semesterId: semA.id, name: `Sec A ${testSuffix}`, capacity: 60 } });
    const subDs = await prisma.subject.create({ data: { institutionId: instA.id, departmentId: deptA.id, name: 'AI & Vision', code: `AI201_${testSuffix.slice(-3)}`, credits: 4, type: SubjectType.THEORY } });
    const classroomA = await prisma.classroom.create({ data: { institutionId: instA.id, name: 'Lab 1', code: `L1_${testSuffix.slice(-3)}`, building: 'Block A', capacity: 60, latitude: 12.9716, longitude: 77.5946, geofenceRadius: 40.0 } });
    const offeringA = await prisma.subjectOffering.create({ data: { institutionId: instA.id, subjectId: subDs.id, classSectionId: secA.id, code: `OFF_${testSuffix.slice(-3)}`, status: OfferingStatus.ACTIVE } });
    const assignmentA = await prisma.teacherAssignment.create({ data: { institutionId: instA.id, subjectOfferingId: offeringA.id, teacherMembershipId: memTeacherA.id, isPrimary: true, status: AssignmentStatus.ACTIVE } });

    // Enroll Student A1 in section A
    const enrA1 = await prisma.studentEnrollment.create({
      data: {
        institutionId: instA.id,
        studentMembershipId: studentA1MemId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: secA.id,
        rollNumber: `R-A1-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA1Id = enrA1.id;

    // Enroll Student A2 in section A
    const enrA2 = await prisma.studentEnrollment.create({
      data: {
        institutionId: instA.id,
        studentMembershipId: studentA2MemId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA.id,
        classSectionId: secA.id,
        rollNumber: `R-A2-${testSuffix}`,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    enrollmentA2Id = enrA2.id;

    // Create Active Attendance Session with QR + GPS + Face Verification Enabled
    const now = new Date();
    const session = await prisma.attendanceSession.create({
      data: {
        institutionId: instA.id,
        subjectOfferingId: offeringA.id,
        teacherAssignmentId: assignmentA.id,
        classroomId: classroomA.id,
        title: `Biometric Attendance Session ${testSuffix}`,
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
        faceVerificationEnabled: true,
        allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
      },
    });
    activeSessionId = session.id;

    // Create an active QR challenge for the session
    qrChallengeNonce = crypto.randomBytes(16).toString('hex');
    const nonceHash = crypto.createHash('sha256').update(qrChallengeNonce).digest('hex');
    await prisma.qrChallenge.create({
      data: {
        institutionId: instA.id,
        attendanceSessionId: activeSessionId,
        nonceHash,
        issuedAt: now,
        expiresAt: new Date(now.getTime() + 60000),
        status: QrChallengeStatus.ACTIVE,
      },
    });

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

    // HTTP Helper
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

    // Set up Mock AI Service Client methods for deterministic testing
    let mockMode: 'normal' | 'no_face' | 'multiple_faces' | 'blurry' | 'timeout' | 'unavailable' | 'mismatch' = 'normal';

    const originalExtract = aiServiceClient.extractEmbedding.bind(aiServiceClient);
    const originalCompare = aiServiceClient.compareEmbeddings.bind(aiServiceClient);

    aiServiceClient.extractEmbedding = async (buffer: Buffer, mimeType?: string) => {
      if (mockMode === 'unavailable') {
        const { AppError } = await import('../src/middleware/error-handler');
        throw new AppError('Biometric AI service is currently unreachable', 503, true, 'AI_SERVICE_UNAVAILABLE');
      }
      if (mockMode === 'timeout') {
        const { AppError } = await import('../src/middleware/error-handler');
        throw new AppError('Biometric AI service timed out', 504, true, 'AI_SERVICE_TIMEOUT');
      }
      if (mockMode === 'no_face') {
        const { AppError } = await import('../src/middleware/error-handler');
        throw AppError.badRequest('No face detected', 'FACE_NOT_FOUND');
      }
      if (mockMode === 'multiple_faces') {
        const { AppError } = await import('../src/middleware/error-handler');
        throw AppError.badRequest('Multiple faces detected', 'MULTIPLE_FACES_DETECTED');
      }
      if (mockMode === 'blurry') {
        const { AppError } = await import('../src/middleware/error-handler');
        throw AppError.badRequest('Image is too blurry', 'IMAGE_QUALITY_INSUFFICIENT');
      }
      if (mockMode === 'mismatch') {
        return {
          success: true,
          embedding: differentPersonEmbedding,
          dimension: 128,
          modelName: 'SFace',
          modelVersion: '2021dec',
          normalized: true,
          confidence: 0.95,
          boundingBox: { x: 50, y: 50, width: 100, height: 100 },
          processingTimeMs: 45.2,
        };
      }
      return {
        success: true,
        embedding: studentA1Embedding,
        dimension: 128,
        modelName: 'SFace',
        modelVersion: '2021dec',
        normalized: true,
        confidence: 0.985,
        boundingBox: { x: 50, y: 50, width: 100, height: 100 },
        processingTimeMs: 42.5,
      };
    };

    let onCompareHook: (() => Promise<void>) | null = null;

    aiServiceClient.compareEmbeddings = async (e1: number[], e2: number[], threshold: number = 0.363) => {
      if (onCompareHook) {
        const fn = onCompareHook;
        onCompareHook = null;
        await fn();
      }
      // Calculate dot product
      let dot = 0;
      for (let i = 0; i < e1.length; i++) {
        dot += e1[i] * e2[i];
      }
      dot = Math.max(-1, Math.min(1, dot));
      const isMatch = dot >= threshold;
      return {
        success: true,
        isMatch,
        similarityScore: Number(dot.toFixed(4)),
        distance: Number((1 - dot).toFixed(4)),
        thresholdUsed: threshold,
        metric: 'cosine',
        isProvisionalThreshold: true,
        processingTimeMs: 0.4,
      };
    };

    // -------------------------------------------------------------
    // SECTION 1: BIOMETRIC CONSENT WORKFLOWS
    // -------------------------------------------------------------
    console.log('--- SECTION 1: BIOMETRIC CONSENT WORKFLOWS ---');

    let consentA1Id = '';

    await runTest('1.1 Student grants explicit biometric consent (201 Created)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          consentVersion: 'v1.0',
          purpose: 'Facial recognition for attendance verification',
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== 'GRANTED') throw new Error(`Expected GRANTED status, got ${res.data.data.status}`);
      consentA1Id = res.data.data.id;

      // Verify audit log
      const audit = await prisma.auditLog.findFirst({
        where: { entityType: 'biometric_consents', entityId: consentA1Id },
      });
      if (!audit || audit.action !== 'CONSENT_GRANTED') throw new Error('Missing CONSENT_GRANTED audit log');
    });

    await runTest('1.2 Administrator cannot grant consent on behalf of a student (403 Forbidden)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA2MemId,
          consentVersion: 'v1.0',
          purpose: 'Admin attempting forced consent',
        },
      });

      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CONSENT_STUDENT_ONLY') throw new Error(`Expected CONSENT_STUDENT_ONLY, got ${code}`);
    });

    await runTest('1.3 Student granting consent again when already active returns existing consent (200 OK)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          consentVersion: 'v1.0',
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
      if (res.data.data.id !== consentA1Id) throw new Error('Expected same consent ID returned');
    });

    await runTest('1.4 Student retrieves current active consent status (200 OK)', async () => {
      const res = await request('GET', '/api/v1/biometrics/consent', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
      if (res.data.data.hasActiveConsent !== true) throw new Error('Expected hasActiveConsent=true');
      if (res.data.data.activeConsent.id !== consentA1Id) throw new Error('Active consent ID mismatch');
    });

    await runTest('1.5 Student A2 grants consent (201 Created)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          consentVersion: 'v1.0',
          purpose: 'Attendance verification for Student A2',
        },
      });
      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}`);
    });

    await runTest('1.6 Student A2 withdraws consent (200 OK)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent/withdraw', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          reason: 'Student choice to opt-out',
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
      if (res.data.data.status !== 'WITHDRAWN') throw new Error(`Expected WITHDRAWN, got ${res.data.data.status}`);

      // Verify audit log
      const audit = await prisma.auditLog.findFirst({
        where: { entityType: 'biometric_consents', entityId: res.data.data.id, action: 'CONSENT_WITHDRAWN' },
      });
      if (!audit) throw new Error('Missing CONSENT_WITHDRAWN audit log');
    });

    await runTest('1.7 Student A2 withdrawing again when no active consent exists rejects (400 NO_ACTIVE_CONSENT)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent/withdraw', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {},
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'NO_ACTIVE_CONSENT') throw new Error(`Expected NO_ACTIVE_CONSENT, got ${code}`);
    });

    await runTest('1.8 Student A2 grants fresh consent after withdrawal (201 Created)', async () => {
      const res = await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          consentVersion: 'v2.0',
          purpose: 'Re-granted biometric consent',
        },
      });
      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}`);
    });

    await runTest('1.9 Student views chronological consent audit history (200 OK)', async () => {
      const res = await request('GET', '/api/v1/biometrics/consent/history', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
      if (!Array.isArray(res.data.data) || res.data.data.length < 2) {
        throw new Error(`Expected at least 2 historical consent records, got ${res.data.data?.length}`);
      }
    });

    // -------------------------------------------------------------
    // SECTION 2: BIOMETRIC ENROLLMENT WORKFLOWS
    // -------------------------------------------------------------
    console.log('\n--- SECTION 2: BIOMETRIC ENROLLMENT WORKFLOWS ---');

    let profileA1Id = '';

    await runTest('2.1 Student A1 enrolls facial biometrics with active consent (201 Created)', async () => {
      mockMode = 'normal';
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== 'ACTIVE') throw new Error(`Expected status ACTIVE, got ${res.data.data.status}`);
      if (res.data.data.templateVersion !== 1) throw new Error(`Expected templateVersion 1, got ${res.data.data.templateVersion}`);
      profileA1Id = res.data.data.id;
    });

    await runTest('2.2 Response Sanitization: Public response NEVER exposes ciphertext, tags, or vectors', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      const bodyStr = JSON.stringify(res.data);
      if (bodyStr.includes('templateCiphertext') || bodyStr.includes('encryptionNonce') || bodyStr.includes('authenticationTag') || bodyStr.includes('embedding')) {
        throw new Error('Response exposed sensitive cryptographic or vector fields!');
      }
    });

    await runTest('2.3 Enrollment fails without active consent (Student B without consent -> 400 CONSENT_REQUIRED)', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentB,
        institutionId: testInstBId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CONSENT_REQUIRED') throw new Error(`Expected CONSENT_REQUIRED, got ${code}`);
    });

    await runTest('2.4 Unauthorized enrollment: Admin cannot enroll biometrics for another student (403 Forbidden)', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenAdminA,
        institutionId: testInstAId!,
        body: {
          studentMembershipId: studentA1MemId,
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'ENROLLMENT_OWNERSHIP_DENIED') throw new Error(`Expected ENROLLMENT_OWNERSHIP_DENIED, got ${code}`);
    });

    await runTest('2.5 Duplicate active profile protection: Repeated enrollment without replaceExisting rejects (409 Conflict)', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: false,
        },
      });

      if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'ACTIVE_PROFILE_EXISTS') throw new Error(`Expected ACTIVE_PROFILE_EXISTS, got ${code}`);
    });

    await runTest('2.6 Audited profile replacement increments templateVersion and deactivates prior (201 Created)', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}`);
      if (res.data.data.templateVersion < 2) throw new Error(`Expected templateVersion >= 2, got ${res.data.data.templateVersion}`);

      // Verify DB constraint: only 1 ACTIVE profile exists
      const activeCount = await prisma.biometricProfile.count({
        where: { studentMembershipId: studentA1MemId, status: BiometricProfileStatus.ACTIVE },
      });
      if (activeCount !== 1) throw new Error(`Expected exactly 1 ACTIVE profile, found ${activeCount}`);
    });

    await runTest('2.7 Invalid image payload rejection (empty / corrupted string -> 400 Bad Request)', async () => {
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: 'invalid_short_not_base64',
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
    });

    await runTest('2.8 AI Service Error Mapping: No face detected -> 400 FACE_NOT_FOUND', async () => {
      mockMode = 'no_face';
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'FACE_NOT_FOUND') throw new Error(`Expected FACE_NOT_FOUND, got ${code}`);
    });

    await runTest('2.9 AI Service Error Mapping: Multiple faces detected -> 400 MULTIPLE_FACES_DETECTED', async () => {
      mockMode = 'multiple_faces';
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'MULTIPLE_FACES_DETECTED') throw new Error(`Expected MULTIPLE_FACES_DETECTED, got ${code}`);
    });

    await runTest('2.10 AI Service Error Mapping: Blurry image -> 400 IMAGE_QUALITY_INSUFFICIENT', async () => {
      mockMode = 'blurry';
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'IMAGE_QUALITY_INSUFFICIENT') throw new Error(`Expected IMAGE_QUALITY_INSUFFICIENT, got ${code}`);
    });

    await runTest('2.11 AI Service Error Mapping: Service unavailable -> 503 AI_SERVICE_UNAVAILABLE', async () => {
      mockMode = 'unavailable';
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      if (res.status !== 503) throw new Error(`Expected 503 Service Unavailable, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'AI_SERVICE_UNAVAILABLE') throw new Error(`Expected AI_SERVICE_UNAVAILABLE, got ${code}`);
    });

    await runTest('2.12 AI Service Error Mapping: Request timeout -> 504 AI_SERVICE_TIMEOUT', async () => {
      mockMode = 'timeout';
      const res = await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          faceImageBase64: DUMMY_JPEG_BASE64,
          replaceExisting: true,
        },
      });

      if (res.status !== 504) throw new Error(`Expected 504 Gateway Timeout, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'AI_SERVICE_TIMEOUT') throw new Error(`Expected AI_SERVICE_TIMEOUT, got ${code}`);
    });

    await runTest('2.13 Student views active profile metadata (200 OK)', async () => {
      mockMode = 'normal';
      const res = await request('GET', '/api/v1/biometrics/profile', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
      if (res.data.data.status !== 'ACTIVE') throw new Error(`Expected status ACTIVE, got ${res.data.data?.status}`);
      if (res.data.data.modelName !== 'SFace') throw new Error(`Expected SFace, got ${res.data.data?.modelName}`);
    });

    await runTest('2.14 Consent withdrawal cascade: Withdrawing consent automatically revokes active profile via DB trigger', async () => {
      // Withdraw consent for Student A1
      const resWithdraw = await request('POST', '/api/v1/biometrics/consent/withdraw', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: { reason: 'Exercising privacy opt-out' },
      });
      if (resWithdraw.status !== 200) throw new Error(`Expected 200, got ${resWithdraw.status}`);

      // Verify that database trigger trg_cascade_consent_withdrawal_to_profiles updated profile to REVOKED
      const profile = await prisma.biometricProfile.findFirst({
        where: { studentMembershipId: studentA1MemId },
        orderBy: { enrolledAt: 'desc' },
      });
      if (profile?.status !== BiometricProfileStatus.REVOKED) {
        throw new Error(`Expected profile status REVOKED from cascade trigger, got ${profile?.status}`);
      }

      // Re-grant consent and re-enroll for subsequent verification tests
      await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: { consentVersion: 'v3.0', purpose: 'Attendance' },
      });
      await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: true },
      });
    });

    await runTest('2.15 Right to Erasure / GDPR shredding (DELETE /api/v1/biometrics/profile -> 200 OK)', async () => {
      // First enroll student A2
      await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { faceImageBase64: DUMMY_JPEG_BASE64 },
      });

      // Now delete profile for student A2
      const res = await request('DELETE', '/api/v1/biometrics/profile', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);

      // Verify cryptographic shredding in DB
      const deletedProfile = await prisma.biometricProfile.findFirst({
        where: { studentMembershipId: studentA2MemId },
        orderBy: { enrolledAt: 'desc' },
      });

      if (deletedProfile?.status !== BiometricProfileStatus.DELETED) {
        throw new Error(`Expected DELETED status, got ${deletedProfile?.status}`);
      }
      if (deletedProfile.templateCiphertext !== '[SCRUBBED_GDPR_COMPLIANCE]') {
        throw new Error('Ciphertext was not shredded with GDPR compliance sentinel!');
      }
    });

    // -------------------------------------------------------------
    // SECTION 3: FACE VERIFICATION & ATTENDANCE INTEGRATION
    // -------------------------------------------------------------
    console.log('\n--- SECTION 3: FACE VERIFICATION & ATTENDANCE INTEGRATION ---');

    await runTest('3.1 Standalone Face Verification: Matching student face succeeds (200 OK, isMatch=true)', async () => {
      mockMode = 'normal';
      const res = await request('POST', '/api/v1/biometrics/verify-face', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA1Id,
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.isMatch !== true) throw new Error('Expected isMatch=true');
      if (res.data.data.similarityScore < 0.363) throw new Error(`Expected similarity >= 0.363, got ${res.data.data.similarityScore}`);

      // Check VerificationAttempt created in DB with SUCCESS
      const attempt = await prisma.verificationAttempt.findFirst({
        where: { id: res.data.data.verificationAttemptId },
      });
      if (!attempt || attempt.result !== AttemptResult.SUCCESS || attempt.verificationMethod !== VerificationMethod.FACE) {
        throw new Error('VerificationAttempt was not properly recorded as SUCCESS');
      }
    });

    await runTest('3.2 Standalone Face Verification: Non-matching face fails (400 FACE_VERIFICATION_FAILED)', async () => {
      mockMode = 'mismatch'; // Returns different person embedding
      const res = await request('POST', '/api/v1/biometrics/verify-face', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA1Id,
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'FACE_VERIFICATION_FAILED') throw new Error(`Expected FACE_VERIFICATION_FAILED, got ${code}`);

      // Check VerificationAttempt created in DB with FAILED
      const attempt = await prisma.verificationAttempt.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA1Id, result: AttemptResult.FAILED },
        orderBy: { attemptedAt: 'desc' },
      });
      if (!attempt || attempt.failureReason !== 'FACE_MATCH_FAILED') {
        throw new Error('VerificationAttempt was not recorded with FAILED FACE_MATCH_FAILED');
      }
    });

    await runTest('3.3 Verification rejected if student has no active biometric profile (400 BIOMETRIC_PROFILE_NOT_FOUND)', async () => {
      // Student A2 has deleted profile
      const res = await request('POST', '/api/v1/biometrics/verify-face', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA2Id,
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'BIOMETRIC_PROFILE_NOT_FOUND') {
        throw new Error(`Expected code BIOMETRIC_PROFILE_NOT_FOUND, got ${code}`);
      }
    });

    await runTest('3.4 Attendance Check-in: Session requiring Face + QR + GPS verifies all three (201 Created)', async () => {
      mockMode = 'normal';
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA1,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA1Id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          qrNonce: qrChallengeNonce,
          coordinates: {
            latitude: 12.9716,
            longitude: 77.5946,
          },
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.status !== AttendanceStatus.PRESENT) throw new Error(`Expected status PRESENT, got ${res.data.data.status}`);

      // Verify attendance record exists in DB
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA1Id },
      });
      if (!record) throw new Error('AttendanceRecord was not persisted in database');
    });

    await runTest('3.5 Face verification cannot bypass QR requirement on session (400 Bad Request)', async () => {
      // Create fresh enrollment for Student A2
      await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { faceImageBase64: DUMMY_JPEG_BASE64 },
      });

      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // Attempt attendance without required QR nonce
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
          // Omitting qrNonce on qrEnabled session
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'QR_NONCE_REQUIRED') throw new Error(`Expected QR_NONCE_REQUIRED, got ${code}`);

      // Confirm NO attendance record created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrA2.id },
      });
      if (record) throw new Error('AttendanceRecord was created despite missing QR nonce!');
    });

    await runTest('3.6 Face verification cannot bypass GPS geofence requirement (400 GEOFENCE_EXCEEDED)', async () => {
      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // Fresh QR nonce
      const newNonce = crypto.randomBytes(16).toString('hex');
      const newHash = crypto.createHash('sha256').update(newNonce).digest('hex');
      await prisma.qrChallenge.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSessionId,
          nonceHash: newHash,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          qrNonce: newNonce,
          coordinates: {
            latitude: 13.0500, // ~10km away
            longitude: 77.5946,
          },
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'GEOFENCE_EXCEEDED') throw new Error(`Expected GEOFENCE_EXCEEDED, got ${code}`);

      // Confirm NO attendance record created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrA2.id },
      });
      if (record) throw new Error('AttendanceRecord was created despite geofence violation!');
    });

    await runTest('3.7 Attendance Check-in: Face image omitted when face verification is mandatory on session (400 FACE_IMAGE_REQUIRED)', async () => {
      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // Fresh QR nonce
      const newNonce = crypto.randomBytes(16).toString('hex');
      const newHash = crypto.createHash('sha256').update(newNonce).digest('hex');
      await prisma.qrChallenge.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSessionId,
          nonceHash: newHash,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      // Attempt attendance on session where faceVerificationEnabled=true without faceImageBase64
      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          qrNonce: newNonce,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          // faceImageBase64 omitted
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'FACE_IMAGE_REQUIRED') throw new Error(`Expected FACE_IMAGE_REQUIRED, got ${code}`);

      // Verify FAILED verification attempt recorded
      const failedAttempt = await prisma.verificationAttempt.findFirst({
        where: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          result: AttemptResult.FAILED,
          failureReason: 'FACE_IMAGE_REQUIRED',
        },
      });
      if (!failedAttempt) throw new Error('Expected FAILED verification attempt to be logged');

      // Verify NO attendance record created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrA2.id },
      });
      if (record) throw new Error('Security failure: AttendanceRecord created despite missing required face image!');
    });

    await runTest('3.8 Attendance Check-in: Empty/whitespace face image rejected (400 FACE_IMAGE_REQUIRED)', async () => {
      failedVerificationTracker.clearAll();
      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: ' '.repeat(64),
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'FACE_IMAGE_REQUIRED') throw new Error(`Expected FACE_IMAGE_REQUIRED, got ${code}`);
    });

    await runTest('3.9 Attendance Check-in: Malformed base64 image rejected (400 INVALID_IMAGE_PAYLOAD)', async () => {
      failedVerificationTracker.clearAll();
      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: 'not_valid_base64_chars!@#$%^&*()_+{}|:<>?~`'.repeat(2),
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'INVALID_IMAGE_PAYLOAD') throw new Error(`Expected INVALID_IMAGE_PAYLOAD, got ${code}`);
    });

    await runTest('3.10 Attendance Check-in: Face verification rejected when consent is missing or withdrawn (400 CONSENT_REQUIRED)', async () => {
      failedVerificationTracker.clearAll();
      // Withdraw consent for Student A2
      await request('POST', '/api/v1/biometrics/consent/withdraw', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
      });

      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CONSENT_REQUIRED') throw new Error(`Expected CONSENT_REQUIRED, got ${code}`);

      // Re-grant consent for Student A2 to restore state
      await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { consentVersion: '1.0' },
      });
    });

    await runTest('3.11 Attendance Check-in: Face verification rejected when active profile is missing (400 BIOMETRIC_PROFILE_NOT_FOUND)', async () => {
      failedVerificationTracker.clearAll();
      // Student A2 profile was revoked upon consent withdrawal
      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'BIOMETRIC_PROFILE_NOT_FOUND') throw new Error(`Expected BIOMETRIC_PROFILE_NOT_FOUND, got ${code}`);
    });

    await runTest('3.12 Attendance Check-in: Face verification handles AI service timeout (504 AI_SERVICE_TIMEOUT)', async () => {
      failedVerificationTracker.clearAll();
      // Re-enroll Student A2 with mock embeddings
      await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { faceImageBase64: DUMMY_JPEG_BASE64 },
      });

      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // Switch to timeout mode
      mockMode = 'timeout';

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      // Restore normal mode
      mockMode = 'normal';

      if (res.status !== 504) throw new Error(`Expected 504 Gateway Timeout, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'AI_SERVICE_TIMEOUT') throw new Error(`Expected AI_SERVICE_TIMEOUT, got ${code}`);

      // Verify NO attendance record created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrA2.id },
      });
      if (record) throw new Error('AttendanceRecord created despite AI service timeout!');
    });

    await runTest('3.13 Cross-student face verification defense: Student A2 cannot verify Student A1 enrollment (403 ACCESS_DENIED)', async () => {
      const res = await request('POST', '/api/v1/biometrics/verify-face', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA1Id,
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'ACCESS_DENIED') throw new Error(`Expected ACCESS_DENIED, got ${code}`);
    });

    await runTest('3.14 Face verification anti-abuse: 5 consecutive failures triggers 429 RATE_LIMIT_EXCEEDED', async () => {
      mockMode = 'mismatch';

      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // 5 consecutive failures
      for (let i = 0; i < 5; i++) {
        await request('POST', '/api/v1/biometrics/verify-face', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: {
            attendanceSessionId: activeSessionId,
            studentEnrollmentId: enrA2.id,
            faceImageBase64: DUMMY_JPEG_BASE64,
          },
        });
      }

      // 6th attempt should be blocked by rate limiter
      const res = await request('POST', '/api/v1/biometrics/verify-face', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          faceImageBase64: DUMMY_JPEG_BASE64,
        },
      });

      mockMode = 'normal';

      if (res.status !== 429) throw new Error(`Expected 429 RATE_LIMIT_EXCEEDED, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'RATE_LIMIT_EXCEEDED') throw new Error(`Expected RATE_LIMIT_EXCEEDED, got ${code}`);
    });

    await runTest('3.15 Concurrency defense: Consent withdrawal concurrent with face verification rejects (400 CONSENT_REQUIRED)', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Ensure Student A2 has active consent and an active profile
      await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { consentVersion: 'v1.0', purpose: 'Attendance' },
      });

      await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: true },
      });

      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // Create a valid active QR challenge for the session
      const qrNonce = crypto.randomBytes(16).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(qrNonce).digest('hex');
      await prisma.qrChallenge.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSessionId,
          nonceHash,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      // Hook: during comparison (in-flight face verification), withdraw consent concurrently
      onCompareHook = async () => {
        const withdrawRes = await request('POST', '/api/v1/biometrics/consent/withdraw', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: { reason: 'Concurrent withdrawal during verification' },
        });
        if (withdrawRes.status !== 200) {
          throw new Error(`Failed to withdraw consent in hook: ${withdrawRes.status}`);
        }
      };

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
          qrNonce,
        },
      });

      onCompareHook = null;

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}: ${JSON.stringify(res.data)}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'CONSENT_REQUIRED') throw new Error(`Expected CONSENT_REQUIRED, got ${code}`);

      // Verify NO attendance record created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrA2.id },
      });
      if (record) throw new Error('AttendanceRecord created despite concurrent consent withdrawal!');
    });

    await runTest('3.16 Concurrency defense: Profile deletion concurrent with face verification rejects (400 BIOMETRIC_PROFILE_NOT_FOUND)', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Re-grant consent and re-enroll Student A2
      await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { consentVersion: 'v1.0', purpose: 'Attendance' },
      });

      await request('POST', '/api/v1/biometrics/enroll', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: true },
      });

      const enrA2 = await prisma.studentEnrollment.findFirstOrThrow({
        where: { studentMembershipId: studentA2MemId },
      });

      // Create a valid active QR challenge for the session
      const qrNonce = crypto.randomBytes(16).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(qrNonce).digest('hex');
      await prisma.qrChallenge.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSessionId,
          nonceHash,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      // Hook: during comparison (in-flight face verification), delete profile concurrently
      onCompareHook = async () => {
        const deleteRes = await request('DELETE', '/api/v1/biometrics/profile', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: { reason: 'Concurrent profile deletion during verification' },
        });
        if (deleteRes.status !== 200) {
          throw new Error(`Failed to delete profile in hook: ${deleteRes.status}`);
        }
      };

      const res = await request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrA2.id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
          qrNonce,
        },
      });

      onCompareHook = null;

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}: ${JSON.stringify(res.data)}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'BIOMETRIC_PROFILE_NOT_FOUND') throw new Error(`Expected BIOMETRIC_PROFILE_NOT_FOUND, got ${code}`);

      // Verify NO attendance record created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrA2.id },
      });
      if (record) throw new Error('AttendanceRecord created despite concurrent profile deletion!');
    });

    await runTest('3.17 Concurrency defense: Simultaneous enrollment without replaceExisting produces exactly one 201 and one 409', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Student A2 currently has no active profile (deleted in 3.16). Ensure active consent.
      await request('POST', '/api/v1/biometrics/consent', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: { consentVersion: 'v1.0', purpose: 'Attendance' },
      });

      // Submit two simultaneous enrollments without replaceExisting
      const [res1, res2] = await Promise.all([
        request('POST', '/api/v1/biometrics/enroll', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: false },
        }),
        request('POST', '/api/v1/biometrics/enroll', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: false },
        }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      if (statuses[0] !== 201 || statuses[1] !== 409) {
        throw new Error(`Expected [201, 409], got [${res1.status}, ${res2.status}]: ${JSON.stringify({ res1: res1.data, res2: res2.data })}`);
      }

      const conflictRes = res1.status === 409 ? res1 : res2;
      const code = conflictRes.data.code || conflictRes.data.error?.code;
      if (code !== 'ACTIVE_PROFILE_EXISTS') throw new Error(`Expected ACTIVE_PROFILE_EXISTS, got ${code}`);

      // Verify database invariant: exactly 1 active profile exists
      const activeProfiles = await prisma.biometricProfile.findMany({
        where: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          status: BiometricProfileStatus.ACTIVE,
        },
      });
      if (activeProfiles.length !== 1) {
        throw new Error(`Expected exactly 1 active profile, found ${activeProfiles.length}`);
      }
    });

    await runTest('3.18 Concurrency defense: Simultaneous profile replacement (replaceExisting=true) yields sequential versions with exactly one active profile', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Student A2 currently has 1 active profile (templateVersion = 1).
      // Submit two simultaneous replacement requests
      const [rep1, rep2] = await Promise.all([
        request('POST', '/api/v1/biometrics/enroll', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: true },
        }),
        request('POST', '/api/v1/biometrics/enroll', {
          token: tokenStudentA2,
          institutionId: testInstAId!,
          body: { faceImageBase64: DUMMY_JPEG_BASE64, replaceExisting: true },
        }),
      ]);

      if (rep1.status !== 201 || rep2.status !== 201) {
        throw new Error(`Expected both replacements to succeed with 201, got [${rep1.status}, ${rep2.status}]: ${JSON.stringify({ rep1: rep1.data, rep2: rep2.data })}`);
      }

      // Verify database invariant: exactly 1 active profile exists
      const activeProfiles = await prisma.biometricProfile.findMany({
        where: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          status: BiometricProfileStatus.ACTIVE,
        },
      });
      if (activeProfiles.length !== 1) {
        throw new Error(`Expected exactly 1 active profile, found ${activeProfiles.length}`);
      }

      // Verify templateVersion is 3 (1 initial + 2 sequential replacements)
      if (activeProfiles[0].templateVersion !== 3) {
        throw new Error(`Expected active templateVersion=3, got ${activeProfiles[0].templateVersion}`);
      }

      // Verify all non-active profiles are in deactivated/replaced/deleted state
      const nonActiveProfiles = await prisma.biometricProfile.findMany({
        where: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          status: { not: BiometricProfileStatus.ACTIVE },
        },
      });
      for (const p of nonActiveProfiles) {
        if (
          p.status !== BiometricProfileStatus.INACTIVE &&
          p.status !== BiometricProfileStatus.REPLACED &&
          p.status !== BiometricProfileStatus.DELETED &&
          p.status !== BiometricProfileStatus.REVOKED
        ) {
          throw new Error(`Superseded profile has invalid status: ${p.status}`);
        }
      }
    });

    await runTest('3.19 Genuine Concurrency: When verification transaction holds FOR SHARE, concurrent consent withdrawal blocks until verification commits', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // 1. Setup clean active consent and profile for Student A2
      await prisma.attendanceRecord.deleteMany({
        where: { studentEnrollmentId: enrollmentA2Id },
      });
      await prisma.biometricProfile.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });
      await prisma.biometricConsent.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });

      const consent = await prisma.biometricConsent.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          consentVersion: 'v1.0',
          purpose: 'Attendance verification',
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
          recordedByMembershipId: studentA2MemId,
        },
      });

      const sampleVector19 = generateMockEmbedding(319);
      const envelope19 = biometricCryptoService.encryptVector(testInstAId!, sampleVector19);
      const profile = await prisma.biometricProfile.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          biometricConsentId: consent.id,
          templateCiphertext: envelope19.templateCiphertext,
          encryptionNonce: envelope19.encryptionNonce,
          authenticationTag: envelope19.authenticationTag,
          encryptionAlgorithm: envelope19.encryptionAlgorithm,
          encryptionKeyVersion: envelope19.encryptionKeyVersion,
          modelName: 'SFace',
          modelVersion: '2021dec',
          templateVersion: 1,
          status: BiometricProfileStatus.ACTIVE,
          enrolledAt: new Date(),
        },
      });

      let verifyLocked = false;
      let unblockVerify: () => void;
      const verifyHoldPromise = new Promise<void>((resolve) => { unblockVerify = resolve; });

      let withdrawalCompleted = false;

      // Transaction 1: Verification holds FOR SHARE
      const verifyPromise = prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR SHARE`,
          studentA2MemId
        );
        await tx.$queryRawUnsafe(
          `SELECT id, status FROM biometric_consents WHERE id = $1::uuid AND status = 'GRANTED' FOR SHARE`,
          consent.id
        );
        await tx.$queryRawUnsafe(
          `SELECT id, status FROM biometric_profiles WHERE id = $1::uuid AND status = 'ACTIVE' FOR SHARE`,
          profile.id
        );
        verifyLocked = true;

        // Hold transaction open until we verify withdrawal is blocked
        await verifyHoldPromise;

        // Create AttendanceRecord within this verified transaction
        return tx.attendanceRecord.create({
          data: {
            institutionId: testInstAId!,
            attendanceSessionId: activeSessionId,
            studentEnrollmentId: enrollmentA2Id,
            status: AttendanceStatus.PRESENT,
            attendanceMethod: AttendanceMethod.FACE_GPS,
            verificationStatus: AttendanceVerificationStatus.VERIFIED,
            checkInAt: new Date(),
          },
        });
      });

      // Wait until verify holds FOR SHARE
      while (!verifyLocked) {
        await new Promise((r) => setTimeout(r, 10));
      }

      // Transaction 2: Consent withdrawal attempting FOR UPDATE
      const withdrawPromise = prisma.$transaction(async (tx) => {
        // This query MUST BLOCK because verify holds FOR SHARE on institution_memberships
        await tx.$queryRawUnsafe(
          `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
          studentA2MemId
        );
        await tx.$queryRawUnsafe(
          `UPDATE biometric_consents SET status = 'WITHDRAWN'::consent_status, withdrawn_at = NOW() WHERE id = $1::uuid`,
          consent.id
        );
        withdrawalCompleted = true;
        return { id: consent.id };
      });

      // Sleep 80ms and verify withdrawal has NOT completed (it is genuinely blocked waiting on the lock)
      await new Promise((r) => setTimeout(r, 80));
      if (withdrawalCompleted) {
        throw new Error('Lock failure: Withdrawal transaction did NOT wait for verification transaction holding FOR SHARE!');
      }

      // Unblock verification transaction so it commits
      unblockVerify!();
      const createdRecord = await verifyPromise;
      if (!createdRecord) throw new Error('Verification failed to create attendance record');

      // Now withdrawal transaction unblocks and completes
      await withdrawPromise;
      if (!withdrawalCompleted) throw new Error('Withdrawal failed to complete after verification committed');

      // Verify attendance record was successfully persisted
      const savedRecord = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA2Id },
      });
      if (!savedRecord) throw new Error('Attendance record was not committed');

      // Verify consent is now WITHDRAWN
      const updatedConsent = await prisma.biometricConsent.findUnique({ where: { id: consent.id } });
      if (updatedConsent?.status !== ConsentStatus.WITHDRAWN) throw new Error('Consent was not withdrawn');

      // Cleanup record for next tests
      await prisma.attendanceRecord.deleteMany({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA2Id },
      });
    });

    await runTest('3.20 Genuine Concurrency: When verification transaction holds FOR SHARE, concurrent profile deletion blocks until verification commits', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Clean prior records/profiles/consents
      await prisma.attendanceRecord.deleteMany({
        where: { studentEnrollmentId: enrollmentA2Id },
      });
      await prisma.biometricProfile.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });
      await prisma.biometricConsent.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });

      // Setup active consent and profile
      const consent = await prisma.biometricConsent.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          consentVersion: 'v1.0',
          purpose: 'Attendance verification',
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
          recordedByMembershipId: studentA2MemId,
        },
      });

      const sampleVector20 = generateMockEmbedding(320);
      const envelope20 = biometricCryptoService.encryptVector(testInstAId!, sampleVector20);
      const profile = await prisma.biometricProfile.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          biometricConsentId: consent.id,
          templateCiphertext: envelope20.templateCiphertext,
          encryptionNonce: envelope20.encryptionNonce,
          authenticationTag: envelope20.authenticationTag,
          encryptionAlgorithm: envelope20.encryptionAlgorithm,
          encryptionKeyVersion: envelope20.encryptionKeyVersion,
          modelName: 'SFace',
          modelVersion: '2021dec',
          templateVersion: 1,
          status: BiometricProfileStatus.ACTIVE,
          enrolledAt: new Date(),
        },
      });

      let verifyLocked = false;
      let unblockVerify: () => void;
      const verifyHoldPromise = new Promise<void>((resolve) => { unblockVerify = resolve; });

      let deletionCompleted = false;

      // Transaction 1: Verification holds FOR SHARE
      const verifyPromise = prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR SHARE`,
          studentA2MemId
        );
        await tx.$queryRawUnsafe(
          `SELECT id, status FROM biometric_profiles WHERE id = $1::uuid AND status = 'ACTIVE' FOR SHARE`,
          profile.id
        );
        verifyLocked = true;

        await verifyHoldPromise;

        return tx.attendanceRecord.create({
          data: {
            institutionId: testInstAId!,
            attendanceSessionId: activeSessionId,
            studentEnrollmentId: enrollmentA2Id,
            status: AttendanceStatus.PRESENT,
            attendanceMethod: AttendanceMethod.FACE_GPS,
            verificationStatus: AttendanceVerificationStatus.VERIFIED,
            checkInAt: new Date(),
          },
        });
      });

      while (!verifyLocked) {
        await new Promise((r) => setTimeout(r, 10));
      }

      // Transaction 2: Profile deletion attempting FOR UPDATE
      const deletePromise = prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
          studentA2MemId
        );
        await tx.$queryRawUnsafe(
          `UPDATE biometric_profiles SET status = 'DELETED'::biometric_profile_status, deleted_at = NOW() WHERE id = $1::uuid`,
          profile.id
        );
        deletionCompleted = true;
        return { id: profile.id };
      });

      // Verify deletion is blocked while verification holds lock
      await new Promise((r) => setTimeout(r, 80));
      if (deletionCompleted) {
        throw new Error('Lock failure: Deletion transaction did NOT wait for verification transaction holding FOR SHARE!');
      }

      unblockVerify!();
      await verifyPromise;
      await deletePromise;

      if (!deletionCompleted) throw new Error('Deletion failed to complete after verification committed');

      // Verify attendance record exists
      const savedRecord = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA2Id },
      });
      if (!savedRecord) throw new Error('Attendance record was not committed');

      // Verify profile is now DELETED
      const updatedProfile = await prisma.biometricProfile.findUnique({ where: { id: profile.id } });
      if (updatedProfile?.status !== BiometricProfileStatus.DELETED) throw new Error('Profile was not marked DELETED');

      // Cleanup record
      await prisma.attendanceRecord.deleteMany({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA2Id },
      });
    });

    await runTest('3.21 Genuine Concurrency: When consent withdrawal holds FOR UPDATE, concurrent verification blocks and rejects (400 CONSENT_REQUIRED) without creating attendance', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Clean prior records/profiles/consents
      await prisma.attendanceRecord.deleteMany({
        where: { studentEnrollmentId: enrollmentA2Id },
      });
      await prisma.biometricProfile.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });
      await prisma.biometricConsent.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });

      // Setup active consent and profile
      const consent = await prisma.biometricConsent.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          consentVersion: 'v1.0',
          purpose: 'Attendance verification',
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
          recordedByMembershipId: studentA2MemId,
        },
      });

      const envelope21 = biometricCryptoService.encryptVector(testInstAId!, studentA1Embedding);
      await prisma.biometricProfile.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          biometricConsentId: consent.id,
          templateCiphertext: envelope21.templateCiphertext,
          encryptionNonce: envelope21.encryptionNonce,
          authenticationTag: envelope21.authenticationTag,
          encryptionAlgorithm: envelope21.encryptionAlgorithm,
          encryptionKeyVersion: envelope21.encryptionKeyVersion,
          modelName: 'SFace',
          modelVersion: '2021dec',
          templateVersion: 1,
          status: BiometricProfileStatus.ACTIVE,
          enrolledAt: new Date(),
        },
      });

      // Create a valid QR challenge
      const qrNonce = crypto.randomBytes(16).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(qrNonce).digest('hex');
      await prisma.qrChallenge.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSessionId,
          nonceHash,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      let withdrawalLocked = false;
      let unblockWithdrawal: () => void;
      const withdrawalHoldPromise = new Promise<void>((resolve) => { unblockWithdrawal = resolve; });

      // Transaction 1: Consent withdrawal holds FOR UPDATE
      const withdrawPromise = prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
          studentA2MemId
        );
        await tx.$queryRawUnsafe(
          `SELECT id, status FROM biometric_consents WHERE id = $1::uuid FOR UPDATE`,
          consent.id
        );
        withdrawalLocked = true;

        await withdrawalHoldPromise;

        await tx.$queryRawUnsafe(
          `UPDATE biometric_consents SET status = 'WITHDRAWN'::consent_status, withdrawn_at = NOW() WHERE id = $1::uuid`,
          consent.id
        );
        return { id: consent.id };
      });

      while (!withdrawalLocked) {
        await new Promise((r) => setTimeout(r, 10));
      }

      // Concurrently dispatch HTTP attendance marking request (which will attempt FOR SHARE and block)
      let markResponse: any = null;
      let markFinished = false;

      const markPromise = request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA2Id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
          qrNonce,
        },
      }).then((res) => {
        markResponse = res;
        markFinished = true;
      });

      // Verify marking request is blocked while withdrawal holds lock
      await new Promise((r) => setTimeout(r, 80));
      if (markFinished) {
        throw new Error('Lock failure: Attendance marking did NOT block on concurrent consent withdrawal holding FOR UPDATE!');
      }

      // Now unblock withdrawal so it commits
      unblockWithdrawal!();
      await withdrawPromise;

      // Now marking request unblocks, sees consent WITHDRAWN, and rejects
      await markPromise;

      if (!markResponse) throw new Error('Mark attendance request did not return a response');
      if (markResponse.status !== 400) {
        throw new Error(`Expected 400 Bad Request, got ${markResponse.status}: ${JSON.stringify(markResponse.data)}`);
      }
      const code = markResponse.data.code || markResponse.data.error?.code;
      if (code !== 'CONSENT_REQUIRED') throw new Error(`Expected CONSENT_REQUIRED, got ${code}`);

      // Verify NO attendance record was created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA2Id },
      });
      if (record) throw new Error('Security failure: Attendance record was created despite consent withdrawal!');
    });

    await runTest('3.22 Genuine Concurrency: When profile deletion holds FOR UPDATE, concurrent verification blocks and rejects (400 BIOMETRIC_PROFILE_NOT_FOUND) without creating attendance', async () => {
      failedVerificationTracker.clearAll();
      mockMode = 'normal';

      // Clean prior records/profiles/consents
      await prisma.attendanceRecord.deleteMany({
        where: { studentEnrollmentId: enrollmentA2Id },
      });
      await prisma.biometricProfile.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });
      await prisma.biometricConsent.deleteMany({
        where: { studentMembershipId: studentA2MemId },
      });

      // Setup active consent and profile
      const consent = await prisma.biometricConsent.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          consentVersion: 'v1.0',
          purpose: 'Attendance verification',
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
          recordedByMembershipId: studentA2MemId,
        },
      });

      const envelope22 = biometricCryptoService.encryptVector(testInstAId!, studentA1Embedding);
      const profile = await prisma.biometricProfile.create({
        data: {
          institutionId: testInstAId!,
          studentMembershipId: studentA2MemId,
          biometricConsentId: consent.id,
          templateCiphertext: envelope22.templateCiphertext,
          encryptionNonce: envelope22.encryptionNonce,
          authenticationTag: envelope22.authenticationTag,
          encryptionAlgorithm: envelope22.encryptionAlgorithm,
          encryptionKeyVersion: envelope22.encryptionKeyVersion,
          modelName: 'SFace',
          modelVersion: '2021dec',
          templateVersion: 1,
          status: BiometricProfileStatus.ACTIVE,
          enrolledAt: new Date(),
        },
      });

      const qrNonce = crypto.randomBytes(16).toString('hex');
      const nonceHash = crypto.createHash('sha256').update(qrNonce).digest('hex');
      await prisma.qrChallenge.create({
        data: {
          institutionId: testInstAId!,
          attendanceSessionId: activeSessionId,
          nonceHash,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
          status: QrChallengeStatus.ACTIVE,
        },
      });

      let deletionLocked = false;
      let unblockDeletion: () => void;
      const deletionHoldPromise = new Promise<void>((resolve) => { unblockDeletion = resolve; });

      // Transaction 1: Profile deletion holds FOR UPDATE
      const deletePromise = prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
          studentA2MemId
        );
        await tx.$queryRawUnsafe(
          `SELECT id, status FROM biometric_profiles WHERE id = $1::uuid FOR UPDATE`,
          profile.id
        );
        deletionLocked = true;

        await deletionHoldPromise;

        await tx.$queryRawUnsafe(
          `UPDATE biometric_profiles SET status = 'DELETED'::biometric_profile_status, deleted_at = NOW() WHERE id = $1::uuid`,
          profile.id
        );
        return { id: profile.id };
      });

      while (!deletionLocked) {
        await new Promise((r) => setTimeout(r, 10));
      }

      // Concurrently dispatch HTTP attendance marking request (which will attempt FOR SHARE and block)
      let markResponse: any = null;
      let markFinished = false;

      const markPromise = request('POST', '/api/v1/attendance-records/mark', {
        token: tokenStudentA2,
        institutionId: testInstAId!,
        body: {
          attendanceSessionId: activeSessionId,
          studentEnrollmentId: enrollmentA2Id,
          attendanceMethod: AttendanceMethod.FACE_GPS,
          coordinates: { latitude: 12.9716, longitude: 77.5946 },
          faceImageBase64: DUMMY_JPEG_BASE64,
          qrNonce,
        },
      }).then((res) => {
        markResponse = res;
        markFinished = true;
      });

      // Verify marking request is blocked while deletion holds lock
      await new Promise((r) => setTimeout(r, 80));
      if (markFinished) {
        throw new Error('Lock failure: Attendance marking did NOT block on concurrent profile deletion holding FOR UPDATE!');
      }

      // Now unblock deletion so it commits
      unblockDeletion!();
      await deletePromise;

      // Marking request unblocks, sees profile DELETED, and rejects
      await markPromise;

      if (!markResponse) throw new Error('Mark attendance request did not return a response');
      if (markResponse.status !== 400) {
        throw new Error(`Expected 400 Bad Request, got ${markResponse.status}: ${JSON.stringify(markResponse.data)}`);
      }
      const code = markResponse.data.code || markResponse.data.error?.code;
      if (code !== 'BIOMETRIC_PROFILE_NOT_FOUND') throw new Error(`Expected BIOMETRIC_PROFILE_NOT_FOUND, got ${code}`);

      // Verify NO attendance record was created
      const record = await prisma.attendanceRecord.findFirst({
        where: { attendanceSessionId: activeSessionId, studentEnrollmentId: enrollmentA2Id },
      });
      if (record) throw new Error('Security failure: Attendance record was created despite profile deletion!');
    });

    // -------------------------------------------------------------
    // SECTION 4: CROSS-TENANT & PRIVACY SECURITY
    // -------------------------------------------------------------
    console.log('\n--- SECTION 4: CROSS-TENANT & PRIVACY SECURITY ---');

    await runTest('4.1 Cross-tenant isolation: Tenant B student cannot access Tenant A biometric profile (403/404)', async () => {
      const res = await request('GET', `/api/v1/biometrics/profile?studentMembershipId=${studentA1MemId}`, {
        token: tokenStudentB,
        institutionId: testInstBId!, // Querying from Tenant B context
      });

      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404 for cross-tenant profile access, got ${res.status}`);
      }
    });

    await runTest('4.2 Cross-tenant isolation: Tenant B student cannot access Tenant A consent audit history (403/404)', async () => {
      const res = await request('GET', `/api/v1/biometrics/consent/history?studentMembershipId=${studentA1MemId}`, {
        token: tokenStudentB,
        institutionId: testInstBId!,
      });

      if (res.status !== 403 && res.status !== 404) {
        throw new Error(`Expected 403 or 404 for cross-tenant consent history access, got ${res.status}`);
      }
    });

    await runTest('4.3 Cryptographic integrity: Tampered ciphertext or tag causes decryption failure', async () => {
      const sampleVector = generateMockEmbedding(777);
      const envelope = biometricCryptoService.encryptVector(testInstAId!, sampleVector);

      // Tamper with authentication tag
      const tamperedTag = envelope.authenticationTag.slice(0, -4) + 'ffff';

      let caught = false;
      try {
        biometricCryptoService.decryptVector(testInstAId!, {
          ...envelope,
          authenticationTag: tamperedTag,
        });
      } catch (err: any) {
        caught = true;
        if (err.code !== 'CRYPTO_INTEGRITY_FAILURE') {
          throw new Error(`Expected CRYPTO_INTEGRITY_FAILURE, got ${err.code}`);
        }
      }
      if (!caught) throw new Error('Tampered ciphertext was decrypted without throwing integrity error!');
    });

    await runTest('4.4 HKDF Key Derivation: Key isolation across distinct institutions', async () => {
      const keyA = biometricCryptoService.deriveTenantKey(testInstAId!);
      const keyB = biometricCryptoService.deriveTenantKey(testInstBId!);

      if (keyA.equals(keyB)) {
        throw new Error('Cryptographic isolation failure: Tenant A and Tenant B derived identical keys!');
      }
      if (keyA.length !== 32 || keyB.length !== 32) {
        throw new Error('Derived key length must be exactly 32 bytes (256 bits)');
      }
    });

    await runTest('4.5 HKDF Key Derivation: Deterministic key derivation within the same institution', async () => {
      const key1 = biometricCryptoService.deriveTenantKey(testInstAId!);
      const key2 = biometricCryptoService.deriveTenantKey(testInstAId!);

      if (!key1.equals(key2)) {
        throw new Error('Key derivation is non-deterministic for the same institution!');
      }
    });

    await runTest('4.6 HKDF Key Derivation: Master key entropy enforcement (<32 characters rejected)', async () => {
      let caught = false;
      try {
        new (biometricCryptoService.constructor as any)('short_insecure_key_123');
      } catch (err: any) {
        caught = true;
      }
      if (!caught) throw new Error('BiometricCryptoService must reject master keys shorter than 32 characters');
    });

    await runTest('4.7 AES-GCM Tampering: Nonce tampering, truncated tag, corrupted ciphertext detection', async () => {
      const sampleVector = generateMockEmbedding(888);
      const envelope = biometricCryptoService.encryptVector(testInstAId!, sampleVector);

      // 1. Invalid nonce length (not 12 bytes / 24 hex chars)
      let caught = false;
      try {
        biometricCryptoService.decryptVector(testInstAId!, {
          ...envelope,
          encryptionNonce: '00'.repeat(8), // 8 bytes instead of 12
        });
      } catch (err: any) {
        caught = true;
        if (err.code !== 'INVALID_NONCE_LENGTH') throw new Error(`Expected INVALID_NONCE_LENGTH, got ${err.code}`);
      }
      if (!caught) throw new Error('Failed to reject invalid nonce length');

      // 2. Invalid tag length (not 16 bytes / 32 hex chars)
      caught = false;
      try {
        biometricCryptoService.decryptVector(testInstAId!, {
          ...envelope,
          authenticationTag: '00'.repeat(12), // 12 bytes instead of 16
        });
      } catch (err: any) {
        caught = true;
        if (err.code !== 'INVALID_TAG_LENGTH') throw new Error(`Expected INVALID_TAG_LENGTH, got ${err.code}`);
      }
      if (!caught) throw new Error('Failed to reject invalid tag length');

      // 3. Corrupted ciphertext
      caught = false;
      try {
        const corruptedCiphertext = Buffer.from('corrupted_bytes_12345').toString('base64');
        biometricCryptoService.decryptVector(testInstAId!, {
          ...envelope,
          templateCiphertext: corruptedCiphertext,
        });
      } catch (err: any) {
        caught = true;
        if (err.code !== 'CRYPTO_INTEGRITY_FAILURE') throw new Error(`Expected CRYPTO_INTEGRITY_FAILURE, got ${err.code}`);
      }
      if (!caught) throw new Error('Failed to reject corrupted ciphertext');
    });

    await runTest('4.8 GDPR Scrubbed Profile: Decrypting scrubbed template returns 410 PROFILE_DELETED', async () => {
      const scrubbed = biometricCryptoService.getScrubbedValues();
      let caught = false;
      try {
        biometricCryptoService.decryptVector(testInstAId!, scrubbed);
      } catch (err: any) {
        caught = true;
        if (err.code !== 'PROFILE_DELETED' && err.statusCode !== 410) {
          throw new Error(`Expected PROFILE_DELETED / 410, got code ${err.code}, status ${err.statusCode}`);
        }
      }
      if (!caught) throw new Error('Decrypting scrubbed template did not throw PROFILE_DELETED error');
    });

    await runTest('4.9 Cross-student profile access defense: Student A2 cannot read Student A1 profile (403 ACCESS_DENIED)', async () => {
      const res = await request('GET', `/api/v1/biometrics/profile?studentMembershipId=${studentA1MemId}`, {
        token: tokenStudentA2,
        institutionId: testInstAId!,
      });

      if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      const code = res.data.code || res.data.error?.code;
      if (code !== 'ACCESS_DENIED') throw new Error(`Expected ACCESS_DENIED, got ${code}`);
    });

    // Restore original client methods
    aiServiceClient.extractEmbedding = originalExtract;
    aiServiceClient.compareEmbeddings = originalCompare;
  } finally {
    // -------------------------------------------------------------
    // CLEANUP
    // -------------------------------------------------------------
    console.log('\nCleaning up Slice 7 test fixtures...');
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

  // Summary
  console.log('\n================================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`📊 TEST SUMMARY: ${passedCount}/${results.length} PASSED (${failedCount} failed)`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    console.error('❌ SOME PHASE 3 SLICE 7 TESTS FAILED!');
    process.exit(1);
  } else {
    console.log('🎉 ALL PHASE 3 SLICE 7 BIOMETRIC & FACE VERIFICATION TESTS PASSED!\n');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Unhandled test suite error:', err);
  process.exit(1);
});
