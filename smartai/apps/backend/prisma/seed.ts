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
  CorrectionRequestStatus,
  NotificationType,
  NotificationDeliveryStatus,
  NotificationChannel,
  AuditAction,
} from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

// Deterministic password hash representation (scrypt or precomputed mock)
function generatePasswordHash(password: string): string {
  const salt = 'smartai_salt_slice1_2026';
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

const DEFAULT_HASH = generatePasswordHash('SmartAI@2026!');

async function main() {
  console.log('🌱 Starting SmartAI 2.0 Database Seed (Slice 1: Identity & IAM)...');

  // ==========================================
  // 1. SEED SYSTEM PERMISSIONS
  // ==========================================
  console.log('\n[1/6] Seeding Permissions...');
  const permissionsData = [
    // USER module
    { code: 'USER_CREATE', module: 'USER', description: 'Create new users' },
    { code: 'USER_READ', module: 'USER', description: 'View user profiles' },
    { code: 'USER_UPDATE', module: 'USER', description: 'Update user profiles' },
    { code: 'USER_DELETE', module: 'USER', description: 'Deactivate or soft-delete users' },
    { code: 'USER_MANAGE_STATUS', module: 'USER', description: 'Change user account status' },
    // INSTITUTION module
    { code: 'INSTITUTION_CREATE', module: 'INSTITUTION', description: 'Create new institution' },
    { code: 'INSTITUTION_READ', module: 'INSTITUTION', description: 'View institution profile' },
    { code: 'INSTITUTION_UPDATE', module: 'INSTITUTION', description: 'Update institution profile' },
    { code: 'INSTITUTION_DELETE', module: 'INSTITUTION', description: 'Archive institution' },
    { code: 'INSTITUTION_MANAGE_SETTINGS', module: 'INSTITUTION', description: 'Configure institution geofence and attendance policies' },
    // ACADEMIC module
    { code: 'DEPARTMENT_MANAGE', module: 'ACADEMIC', description: 'Manage departments' },
    { code: 'PROGRAM_MANAGE', module: 'ACADEMIC', description: 'Manage academic programs and courses' },
    { code: 'SEMESTER_MANAGE', module: 'ACADEMIC', description: 'Manage academic years and semesters' },
    { code: 'SUBJECT_MANAGE', module: 'ACADEMIC', description: 'Manage subjects and curriculum' },
    { code: 'CLASSROOM_MANAGE', module: 'ACADEMIC', description: 'Manage classrooms and physical boundaries' },
    { code: 'ENROLLMENT_MANAGE', module: 'ACADEMIC', description: 'Manage student course enrollments' },
    // ATTENDANCE module
    { code: 'ATTENDANCE_SESSION_CREATE', module: 'ATTENDANCE', description: 'Initiate attendance sessions' },
    { code: 'ATTENDANCE_RECORD_SUBMIT', module: 'ATTENDANCE', description: 'Submit own attendance' },
    { code: 'ATTENDANCE_RECORD_VERIFY', module: 'ATTENDANCE', description: 'Verify student attendance submissions' },
    { code: 'ATTENDANCE_MANUAL_OVERRIDE', module: 'ATTENDANCE', description: 'Manually mark or override attendance' },
    { code: 'ATTENDANCE_READ_OWN', module: 'ATTENDANCE', description: 'View own attendance history' },
    { code: 'ATTENDANCE_READ_ALL', module: 'ATTENDANCE', description: 'View all institutional attendance records' },
    // REPORT module
    { code: 'REPORT_GENERATE', module: 'REPORT', description: 'Generate attendance and audit reports' },
    { code: 'REPORT_VIEW_ANALYTICS', module: 'REPORT', description: 'View real-time and aggregate analytics' },
    { code: 'REPORT_EXPORT', module: 'REPORT', description: 'Export tabular reports to CSV/PDF' },
    // AUDIT module
    { code: 'AUDIT_LOG_READ', module: 'AUDIT', description: 'View compliance and security audit logs' },
    { code: 'SECURITY_LOG_READ', module: 'AUDIT', description: 'View platform security and authentication logs' },
    // SYSTEM module
    { code: 'SYSTEM_CONFIG_MANAGE', module: 'SYSTEM', description: 'Platform level system configuration' },
    { code: 'DATABASE_MAINTENANCE', module: 'SYSTEM', description: 'Maintenance and backup operations' },
  ];

  const seededPermissions = new Map<string, string>();
  for (const perm of permissionsData) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
    seededPermissions.set(record.code, record.id);
  }
  console.log(`✓ Seeded ${seededPermissions.size} system permissions`);

  // ==========================================
  // 2. SEED INSTITUTIONS
  // ==========================================
  console.log('\n[2/6] Seeding Institutions...');
  const apexTech = await prisma.institution.upsert({
    where: { slug: 'apex-tech' },
    update: {
      name: 'Apex Institute of Technology',
      code: 'AIT',
      emailDomain: 'apex.edu',
      city: 'Bangalore',
      state: 'Karnataka',
      country: 'India',
      timezone: 'Asia/Kolkata',
      isActive: true,
      settings: {
        default_geofence_radius: 40.0,
        default_session_duration_minutes: 50,
        attendance_threshold_percentage: 75.0,
        allowed_methods: ['BIOMETRIC_GPS', 'DYNAMIC_QR', 'MANUAL'],
      },
    },
    create: {
      slug: 'apex-tech',
      name: 'Apex Institute of Technology',
      code: 'AIT',
      emailDomain: 'apex.edu',
      city: 'Bangalore',
      state: 'Karnataka',
      country: 'India',
      timezone: 'Asia/Kolkata',
      isActive: true,
      settings: {
        default_geofence_radius: 40.0,
        default_session_duration_minutes: 50,
        attendance_threshold_percentage: 75.0,
        allowed_methods: ['BIOMETRIC_GPS', 'DYNAMIC_QR', 'MANUAL'],
      },
    },
  });

  const metroState = await prisma.institution.upsert({
    where: { slug: 'metro-state' },
    update: {
      name: 'Metro State University',
      code: 'MSU',
      emailDomain: 'metro.edu',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      timezone: 'Asia/Kolkata',
      isActive: true,
      settings: {
        default_geofence_radius: 30.0,
        default_session_duration_minutes: 45,
        attendance_threshold_percentage: 80.0,
        allowed_methods: ['BIOMETRIC_GPS', 'DYNAMIC_QR'],
      },
    },
    create: {
      slug: 'metro-state',
      name: 'Metro State University',
      code: 'MSU',
      emailDomain: 'metro.edu',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      timezone: 'Asia/Kolkata',
      isActive: true,
      settings: {
        default_geofence_radius: 30.0,
        default_session_duration_minutes: 45,
        attendance_threshold_percentage: 80.0,
        allowed_methods: ['BIOMETRIC_GPS', 'DYNAMIC_QR'],
      },
    },
  });
  console.log(`✓ Seeded Institution 1: ${apexTech.name} [ID: ${apexTech.id}, Code: ${apexTech.code}]`);
  console.log(`✓ Seeded Institution 2: ${metroState.name} [ID: ${metroState.id}, Code: ${metroState.code}]`);

  // ==========================================
  // 3. SEED ROLES & ROLE PERMISSIONS
  // ==========================================
  console.log('\n[3/6] Seeding Roles & Role Permissions...');

  // Helper to upsert role and sync permissions
  async function upsertRoleWithPermissions(
    institutionId: string | null,
    code: string,
    name: string,
    description: string,
    scope: RoleScope,
    permissionCodes: string[]
  ) {
    let role = await prisma.role.findFirst({
      where: {
        institutionId: institutionId,
        code: code,
      },
    });

    if (!role) {
      role = await prisma.role.create({
        data: {
          institutionId,
          code,
          name,
          description,
          scope,
          isSystem: true,
        },
      });
    } else {
      role = await prisma.role.update({
        where: { id: role.id },
        data: { name, description, scope, isSystem: true },
      });
    }

    // Attach permissions
    for (const pCode of permissionCodes) {
      const pId = seededPermissions.get(pCode);
      if (pId) {
        await prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: pId,
            },
          },
          update: {},
          create: {
            roleId: role.id,
            permissionId: pId,
          },
        });
      }
    }

    return role;
  }

  // 3a. Global SUPER_ADMIN role (no institution)
  const superAdminRole = await upsertRoleWithPermissions(
    null,
    'SUPER_ADMIN',
    'Platform Super Administrator',
    'Full unconditional platform access across all tenants and system administration',
    RoleScope.GLOBAL,
    Array.from(seededPermissions.keys())
  );
  console.log(`✓ Seeded Global Role: ${superAdminRole.name} [${superAdminRole.code}]`);

  // Institution Admin permissions
  const instAdminPerms = [
    'INSTITUTION_READ', 'INSTITUTION_UPDATE', 'INSTITUTION_MANAGE_SETTINGS',
    'USER_CREATE', 'USER_READ', 'USER_UPDATE', 'USER_DELETE', 'USER_MANAGE_STATUS',
    'DEPARTMENT_MANAGE', 'PROGRAM_MANAGE', 'SEMESTER_MANAGE', 'SUBJECT_MANAGE', 'CLASSROOM_MANAGE', 'ENROLLMENT_MANAGE',
    'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_READ_ALL',
    'REPORT_GENERATE', 'REPORT_VIEW_ANALYTICS', 'REPORT_EXPORT',
    'AUDIT_LOG_READ'
  ];

  // Teacher permissions
  const teacherPerms = [
    'USER_READ',
    'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_RECORD_VERIFY',
    'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_READ_ALL',
    'REPORT_VIEW_ANALYTICS'
  ];

  // Student permissions
  const studentPerms = [
    'ATTENDANCE_RECORD_SUBMIT',
    'ATTENDANCE_READ_OWN',
    'REPORT_VIEW_ANALYTICS'
  ];

  // 3b. Seed roles for Apex Tech
  const apexAdminRole = await upsertRoleWithPermissions(
    apexTech.id, 'INSTITUTION_ADMIN', 'Institution Administrator', 'Apex Tech Institutional Administrator', RoleScope.INSTITUTION, instAdminPerms
  );
  const apexTeacherRole = await upsertRoleWithPermissions(
    apexTech.id, 'TEACHER', 'Faculty Member', 'Apex Tech Academic Faculty', RoleScope.INSTITUTION, teacherPerms
  );
  const apexStudentRole = await upsertRoleWithPermissions(
    apexTech.id, 'STUDENT', 'Enrolled Student', 'Apex Tech Enrolled Undergraduate/Postgraduate', RoleScope.INSTITUTION, studentPerms
  );
  console.log(`✓ Seeded Apex Tech Roles: ADMIN [${apexAdminRole.id}], TEACHER [${apexTeacherRole.id}], STUDENT [${apexStudentRole.id}]`);

  // 3c. Seed roles for Metro State
  const metroAdminRole = await upsertRoleWithPermissions(
    metroState.id, 'INSTITUTION_ADMIN', 'Institution Administrator', 'Metro State Institutional Administrator', RoleScope.INSTITUTION, instAdminPerms
  );
  const metroTeacherRole = await upsertRoleWithPermissions(
    metroState.id, 'TEACHER', 'Faculty Member', 'Metro State Academic Faculty', RoleScope.INSTITUTION, teacherPerms
  );
  const metroStudentRole = await upsertRoleWithPermissions(
    metroState.id, 'STUDENT', 'Enrolled Student', 'Metro State Enrolled Undergraduate/Postgraduate', RoleScope.INSTITUTION, studentPerms
  );
  console.log(`✓ Seeded Metro State Roles: ADMIN [${metroAdminRole.id}], TEACHER [${metroTeacherRole.id}], STUDENT [${metroStudentRole.id}]`);

  // ==========================================
  // 4. SEED USERS
  // ==========================================
  console.log('\n[4/6] Seeding Users...');

  // 4a. Super Admin (is_super_admin: true, no mandatory institution)
  const superAdminUser = await prisma.user.upsert({
    where: { email: 'superadmin@smartai.internal' },
    update: {
      firstName: 'System',
      lastName: 'SuperAdmin',
      isSuperAdmin: true,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: 'superadmin@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'System',
      lastName: 'SuperAdmin',
      isSuperAdmin: true,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  // 4b. Institution Admins
  const apexAdminUser = await prisma.user.upsert({
    where: { email: 'admin.apex@smartai.internal' },
    update: {
      firstName: 'Apex',
      lastName: 'Administrator',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: 'admin.apex@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Apex',
      lastName: 'Administrator',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  const metroAdminUser = await prisma.user.upsert({
    where: { email: 'admin.metro@smartai.internal' },
    update: {
      firstName: 'Metro',
      lastName: 'Administrator',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: 'admin.metro@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Metro',
      lastName: 'Administrator',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  // 4c. Dual-Institution Faculty (Dr. Rajesh Sharma)
  const dualFacultyUser = await prisma.user.upsert({
    where: { email: 'dr.sharma@smartai.internal' },
    update: {
      firstName: 'Rajesh',
      lastName: 'Sharma',
      phone: '+919876543210',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: 'dr.sharma@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Rajesh',
      lastName: 'Sharma',
      phone: '+919876543210',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  // 4d. Student (Aryan Verma at Apex Tech)
  const studentUser = await prisma.user.upsert({
    where: { email: 'aryan.verma@smartai.internal' },
    update: {
      firstName: 'Aryan',
      lastName: 'Verma',
      phone: '+919876543211',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: 'aryan.verma@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Aryan',
      lastName: 'Verma',
      phone: '+919876543211',
      isSuperAdmin: false,
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  console.log(`✓ Seeded SuperAdmin: ${superAdminUser.email} [ID: ${superAdminUser.id}]`);
  console.log(`✓ Seeded Apex Admin: ${apexAdminUser.email} [ID: ${apexAdminUser.id}]`);
  console.log(`✓ Seeded Metro Admin: ${metroAdminUser.email} [ID: ${metroAdminUser.id}]`);
  console.log(`✓ Seeded Faculty: ${dualFacultyUser.email} [ID: ${dualFacultyUser.id}]`);
  console.log(`✓ Seeded Student: ${studentUser.email} [ID: ${studentUser.id}]`);

  // ==========================================
  // 5. SEED INSTITUTION MEMBERSHIPS
  // ==========================================
  console.log('\n[5/6] Seeding Institution Memberships...');

  // Helper for upserting memberships
  async function upsertMembership(
    institutionId: string,
    userId: string,
    roleId: string,
    memberNumber: string,
    status: MembershipStatus = MembershipStatus.ACTIVE
  ) {
    return prisma.institutionMembership.upsert({
      where: {
        uq_user_per_institution: {
          institutionId,
          userId,
        },
      },
      update: { roleId, memberNumber, status },
      create: {
        institutionId,
        userId,
        roleId,
        memberNumber,
        status,
      },
    });
  }

  // 5a. Apex Tech Admin Membership
  const apexAdminMem = await upsertMembership(
    apexTech.id, apexAdminUser.id, apexAdminRole.id, 'ADM-AIT-001'
  );

  // 5b. Metro State Admin Membership
  const metroAdminMem = await upsertMembership(
    metroState.id, metroAdminUser.id, metroAdminRole.id, 'ADM-MSU-001'
  );

  // 5c. Dr. Sharma at Apex Tech (Teacher)
  const sharmaApexMem = await upsertMembership(
    apexTech.id, dualFacultyUser.id, apexTeacherRole.id, 'FAC-AIT-101'
  );

  // 5d. Dr. Sharma at Metro State (Teacher / Visiting Faculty)
  const sharmaMetroMem = await upsertMembership(
    metroState.id, dualFacultyUser.id, metroTeacherRole.id, 'FAC-MSU-205'
  );

  // 5e. Aryan Verma at Apex Tech (Student)
  const aryanApexMem = await upsertMembership(
    apexTech.id, studentUser.id, apexStudentRole.id, 'STU-AIT-2024-042'
  );

  console.log(`✓ Apex Admin Membership: [ID: ${apexAdminMem.id}, Member#: ${apexAdminMem.memberNumber}]`);
  console.log(`✓ Metro Admin Membership: [ID: ${metroAdminMem.id}, Member#: ${metroAdminMem.memberNumber}]`);
  console.log(`✓ Dr. Sharma Apex Membership: [ID: ${sharmaApexMem.id}, Member#: ${sharmaApexMem.memberNumber}]`);
  console.log(`✓ Dr. Sharma Metro Membership: [ID: ${sharmaMetroMem.id}, Member#: ${sharmaMetroMem.memberNumber}]`);
  console.log(`✓ Aryan Verma Apex Membership: [ID: ${aryanApexMem.id}, Member#: ${aryanApexMem.memberNumber}]`);

  // ==========================================
  // 6. SEED ACADEMIC HIERARCHY (SLICE 2)
  // ==========================================
  console.log('\n[6/7] Seeding Academic Hierarchy (Slice 2)...');

  // --- 6A. APEX INSTITUTE OF TECHNOLOGY ACADEMIC STRUCTURE ---
  console.log('  -> Seeding Apex Tech Academic Structure...');

  // Departments
  const apexDeptCSE = await prisma.department.upsert({
    where: { uq_department_code_per_institution: { institutionId: apexTech.id, code: 'CSE' } },
    update: { name: 'Department of Computer Science & Engineering', description: 'Core CS and AI Research' },
    create: { institutionId: apexTech.id, name: 'Department of Computer Science & Engineering', code: 'CSE', description: 'Core CS and AI Research' },
  });

  const apexDeptIT = await prisma.department.upsert({
    where: { uq_department_code_per_institution: { institutionId: apexTech.id, code: 'IT' } },
    update: { name: 'Department of Information Technology', description: 'Applied IT and Enterprise Systems' },
    create: { institutionId: apexTech.id, name: 'Department of Information Technology', code: 'IT', description: 'Applied IT and Enterprise Systems' },
  });

  const apexDeptDMS = await prisma.department.upsert({
    where: { uq_department_code_per_institution: { institutionId: apexTech.id, code: 'DMS' } },
    update: { name: 'Department of Management Studies', description: 'Technology Management and Business' },
    create: { institutionId: apexTech.id, name: 'Department of Management Studies', code: 'DMS', description: 'Technology Management and Business' },
  });

  // Programs
  const apexProgMCA = await prisma.program.upsert({
    where: { uq_program_code_per_institution: { institutionId: apexTech.id, code: 'MCA' } },
    update: { name: 'Master of Computer Applications', departmentId: apexDeptCSE.id, degreeType: DegreeType.POSTGRADUATE, durationYears: 2, totalSemesters: 4 },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptCSE.id,
      name: 'Master of Computer Applications',
      code: 'MCA',
      degreeType: DegreeType.POSTGRADUATE,
      durationYears: 2,
      totalSemesters: 4,
      description: 'Advanced postgraduate software engineering and AI curriculum',
    },
  });

  const apexProgBTech = await prisma.program.upsert({
    where: { uq_program_code_per_institution: { institutionId: apexTech.id, code: 'BTECH-CSE' } },
    update: { name: 'Bachelor of Technology in CSE', departmentId: apexDeptCSE.id, degreeType: DegreeType.UNDERGRADUATE, durationYears: 4, totalSemesters: 8 },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptCSE.id,
      name: 'Bachelor of Technology in CSE',
      code: 'BTECH-CSE',
      degreeType: DegreeType.UNDERGRADUATE,
      durationYears: 4,
      totalSemesters: 8,
      description: 'Undergraduate Computer Science curriculum',
    },
  });

  const apexProgMBA = await prisma.program.upsert({
    where: { uq_program_code_per_institution: { institutionId: apexTech.id, code: 'MBA' } },
    update: { name: 'Master of Business Administration', departmentId: apexDeptDMS.id, degreeType: DegreeType.POSTGRADUATE, durationYears: 2, totalSemesters: 4 },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptDMS.id,
      name: 'Master of Business Administration',
      code: 'MBA',
      degreeType: DegreeType.POSTGRADUATE,
      durationYears: 2,
      totalSemesters: 4,
      description: 'Management & IT strategy',
    },
  });

  // Academic Years
  const apexAYPast = await prisma.academicYear.upsert({
    where: { uq_academic_year_per_institution: { institutionId: apexTech.id, name: '2025-2026' } },
    update: { startDate: new Date('2025-07-01'), endDate: new Date('2026-06-30'), isCurrent: false },
    create: { institutionId: apexTech.id, name: '2025-2026', startDate: new Date('2025-07-01'), endDate: new Date('2026-06-30'), isCurrent: false },
  });

  const apexAYCurrent = await prisma.academicYear.upsert({
    where: { uq_academic_year_per_institution: { institutionId: apexTech.id, name: '2026-2027' } },
    update: { startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), isCurrent: true },
    create: { institutionId: apexTech.id, name: '2026-2027', startDate: new Date('2026-07-01'), endDate: new Date('2027-06-30'), isCurrent: true },
  });

  // Semesters
  const apexSemMCA1 = await prisma.semester.upsert({
    where: {
      uq_semester_per_program_year: {
        programId: apexProgMCA.id,
        academicYearId: apexAYCurrent.id,
        semesterNumber: 1,
      },
    },
    update: { name: 'MCA Semester 1', term: TermType.ODD, startDate: new Date('2026-07-15'), endDate: new Date('2026-12-15') },
    create: {
      institutionId: apexTech.id,
      programId: apexProgMCA.id,
      academicYearId: apexAYCurrent.id,
      name: 'MCA Semester 1',
      semesterNumber: 1,
      term: TermType.ODD,
      startDate: new Date('2026-07-15'),
      endDate: new Date('2026-12-15'),
    },
  });

  const apexSemMCA2 = await prisma.semester.upsert({
    where: {
      uq_semester_per_program_year: {
        programId: apexProgMCA.id,
        academicYearId: apexAYCurrent.id,
        semesterNumber: 2,
      },
    },
    update: { name: 'MCA Semester 2', term: TermType.EVEN, startDate: new Date('2027-01-10'), endDate: new Date('2027-05-30') },
    create: {
      institutionId: apexTech.id,
      programId: apexProgMCA.id,
      academicYearId: apexAYCurrent.id,
      name: 'MCA Semester 2',
      semesterNumber: 2,
      term: TermType.EVEN,
      startDate: new Date('2027-01-10'),
      endDate: new Date('2027-05-30'),
    },
  });

  const apexSemBTech1 = await prisma.semester.upsert({
    where: {
      uq_semester_per_program_year: {
        programId: apexProgBTech.id,
        academicYearId: apexAYCurrent.id,
        semesterNumber: 1,
      },
    },
    update: { name: 'B.Tech CSE Semester 1', term: TermType.ODD, startDate: new Date('2026-07-15'), endDate: new Date('2026-12-15') },
    create: {
      institutionId: apexTech.id,
      programId: apexProgBTech.id,
      academicYearId: apexAYCurrent.id,
      name: 'B.Tech CSE Semester 1',
      semesterNumber: 1,
      term: TermType.ODD,
      startDate: new Date('2026-07-15'),
      endDate: new Date('2026-12-15'),
    },
  });

  // Class Sections
  const apexSecMCA1A = await prisma.classSection.upsert({
    where: { uq_section_name_per_semester: { semesterId: apexSemMCA1.id, name: 'Section A' } },
    update: { code: 'MCA-1A', capacity: 60 },
    create: {
      institutionId: apexTech.id,
      programId: apexProgMCA.id,
      academicYearId: apexAYCurrent.id,
      semesterId: apexSemMCA1.id,
      name: 'Section A',
      code: 'MCA-1A',
      capacity: 60,
    },
  });

  const apexSecMCA1B = await prisma.classSection.upsert({
    where: { uq_section_name_per_semester: { semesterId: apexSemMCA1.id, name: 'Section B' } },
    update: { code: 'MCA-1B', capacity: 60 },
    create: {
      institutionId: apexTech.id,
      programId: apexProgMCA.id,
      academicYearId: apexAYCurrent.id,
      semesterId: apexSemMCA1.id,
      name: 'Section B',
      code: 'MCA-1B',
      capacity: 60,
    },
  });

  const apexSecBTech1A = await prisma.classSection.upsert({
    where: { uq_section_name_per_semester: { semesterId: apexSemBTech1.id, name: 'Section A' } },
    update: { code: 'BTECH-1A', capacity: 60 },
    create: {
      institutionId: apexTech.id,
      programId: apexProgBTech.id,
      academicYearId: apexAYCurrent.id,
      semesterId: apexSemBTech1.id,
      name: 'Section A',
      code: 'BTECH-1A',
      capacity: 60,
    },
  });

  // Subjects
  await prisma.subject.upsert({
    where: { uq_subject_code_per_institution: { institutionId: apexTech.id, code: 'MCA-101' } },
    update: { name: 'Distributed Cloud Architecture', credits: 4, type: SubjectType.THEORY },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptCSE.id,
      name: 'Distributed Cloud Architecture',
      code: 'MCA-101',
      credits: 4,
      type: SubjectType.THEORY,
      description: 'Microservices, fault-tolerance, and scalable cloud systems',
    },
  });

  await prisma.subject.upsert({
    where: { uq_subject_code_per_institution: { institutionId: apexTech.id, code: 'MCA-102' } },
    update: { name: 'Deep Learning & Computer Vision', credits: 4, type: SubjectType.THEORY },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptCSE.id,
      name: 'Deep Learning & Computer Vision',
      code: 'MCA-102',
      credits: 4,
      type: SubjectType.THEORY,
      description: 'Neural networks, embeddings, and real-time biometric pipelines',
    },
  });

  await prisma.subject.upsert({
    where: { uq_subject_code_per_institution: { institutionId: apexTech.id, code: 'MCA-103L' } },
    update: { name: 'AI & Facial Recognition Lab', credits: 2, type: SubjectType.PRACTICAL },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptCSE.id,
      name: 'AI & Facial Recognition Lab',
      code: 'MCA-103L',
      credits: 2,
      type: SubjectType.PRACTICAL,
      description: 'Hands-on edge liveness, OpenCV, and facial feature verification',
    },
  });

  await prisma.subject.upsert({
    where: { uq_subject_code_per_institution: { institutionId: apexTech.id, code: 'IT-201' } },
    update: { name: 'Enterprise Software Engineering', credits: 3, type: SubjectType.THEORY },
    create: {
      institutionId: apexTech.id,
      departmentId: apexDeptIT.id,
      name: 'Enterprise Software Engineering',
      code: 'IT-201',
      credits: 3,
      type: SubjectType.THEORY,
    },
  });

  // Classrooms
  await prisma.classroom.upsert({
    where: { uq_classroom_code_per_institution: { institutionId: apexTech.id, code: 'LH-101' } },
    update: { name: 'Main Lecture Hall 101', capacity: 75, latitude: 12.9716, longitude: 77.5946, geofenceRadius: 35.0, type: ClassroomType.LECTURE_HALL },
    create: {
      institutionId: apexTech.id,
      name: 'Main Lecture Hall 101',
      code: 'LH-101',
      building: 'Aryabhata Academic Block',
      floor: 1,
      roomNumber: '101',
      capacity: 75,
      latitude: 12.9716,
      longitude: 77.5946,
      geofenceRadius: 35.0,
      type: ClassroomType.LECTURE_HALL,
    },
  });

  await prisma.classroom.upsert({
    where: { uq_classroom_code_per_institution: { institutionId: apexTech.id, code: 'LAB-302' } },
    update: { name: 'Turing AI & Vision Lab', capacity: 45, latitude: 12.9719, longitude: 77.5949, geofenceRadius: 25.0, type: ClassroomType.LABORATORY },
    create: {
      institutionId: apexTech.id,
      name: 'Turing AI & Vision Lab',
      code: 'LAB-302',
      building: 'Tech Innovation Tower',
      floor: 3,
      roomNumber: '302',
      capacity: 45,
      latitude: 12.9719,
      longitude: 77.5949,
      geofenceRadius: 25.0,
      type: ClassroomType.LABORATORY,
    },
  });

  // --- 6B. METRO STATE UNIVERSITY ACADEMIC STRUCTURE ---
  console.log('  -> Seeding Metro State Academic Structure...');

  // Departments
  const metroDeptDCI = await prisma.department.upsert({
    where: { uq_department_code_per_institution: { institutionId: metroState.id, code: 'DCI' } },
    update: { name: 'Department of Computing & Informatics' },
    create: { institutionId: metroState.id, name: 'Department of Computing & Informatics', code: 'DCI', description: 'Computing foundations and software' },
  });

  const metroDeptDDS = await prisma.department.upsert({
    where: { uq_department_code_per_institution: { institutionId: metroState.id, code: 'DDS' } },
    update: { name: 'Department of Data Science' },
    create: { institutionId: metroState.id, name: 'Department of Data Science', code: 'DDS', description: 'Big data and applied intelligence' },
  });

  // Programs
  const metroProgMSDS = await prisma.program.upsert({
    where: { uq_program_code_per_institution: { institutionId: metroState.id, code: 'MS-DS' } },
    update: { name: 'Master of Science in Data Science', departmentId: metroDeptDDS.id, degreeType: DegreeType.POSTGRADUATE, durationYears: 2, totalSemesters: 4 },
    create: {
      institutionId: metroState.id,
      departmentId: metroDeptDDS.id,
      name: 'Master of Science in Data Science',
      code: 'MS-DS',
      degreeType: DegreeType.POSTGRADUATE,
      durationYears: 2,
      totalSemesters: 4,
    },
  });

  const metroProgBSIS = await prisma.program.upsert({
    where: { uq_program_code_per_institution: { institutionId: metroState.id, code: 'BS-IS' } },
    update: { name: 'Bachelor of Science in Information Systems', departmentId: metroDeptDCI.id, degreeType: DegreeType.UNDERGRADUATE, durationYears: 3, totalSemesters: 6 },
    create: {
      institutionId: metroState.id,
      departmentId: metroDeptDCI.id,
      name: 'Bachelor of Science in Information Systems',
      code: 'BS-IS',
      degreeType: DegreeType.UNDERGRADUATE,
      durationYears: 3,
      totalSemesters: 6,
    },
  });

  // Academic Years
  await prisma.academicYear.upsert({
    where: { uq_academic_year_per_institution: { institutionId: metroState.id, name: '2025-2026' } },
    update: { startDate: new Date('2025-08-01'), endDate: new Date('2026-05-31'), isCurrent: false },
    create: { institutionId: metroState.id, name: '2025-2026', startDate: new Date('2025-08-01'), endDate: new Date('2026-05-31'), isCurrent: false },
  });

  const metroAYCurrent = await prisma.academicYear.upsert({
    where: { uq_academic_year_per_institution: { institutionId: metroState.id, name: '2026-2027' } },
    update: { startDate: new Date('2026-08-01'), endDate: new Date('2027-05-31'), isCurrent: true },
    create: { institutionId: metroState.id, name: '2026-2027', startDate: new Date('2026-08-01'), endDate: new Date('2027-05-31'), isCurrent: true },
  });

  // Semesters
  const metroSemMSDS1 = await prisma.semester.upsert({
    where: {
      uq_semester_per_program_year: {
        programId: metroProgMSDS.id,
        academicYearId: metroAYCurrent.id,
        semesterNumber: 1,
      },
    },
    update: { name: 'MS-DS Semester 1', term: TermType.ODD, startDate: new Date('2026-08-10'), endDate: new Date('2026-12-20') },
    create: {
      institutionId: metroState.id,
      programId: metroProgMSDS.id,
      academicYearId: metroAYCurrent.id,
      name: 'MS-DS Semester 1',
      semesterNumber: 1,
      term: TermType.ODD,
      startDate: new Date('2026-08-10'),
      endDate: new Date('2026-12-20'),
    },
  });

  // Class Sections
  await prisma.classSection.upsert({
    where: { uq_section_name_per_semester: { semesterId: metroSemMSDS1.id, name: 'Section A' } },
    update: { code: 'MSDS-1A', capacity: 40 },
    create: {
      institutionId: metroState.id,
      programId: metroProgMSDS.id,
      academicYearId: metroAYCurrent.id,
      semesterId: metroSemMSDS1.id,
      name: 'Section A',
      code: 'MSDS-1A',
      capacity: 40,
    },
  });

  // Subjects
  await prisma.subject.upsert({
    where: { uq_subject_code_per_institution: { institutionId: metroState.id, code: 'DS-501' } },
    update: { name: 'Statistical Machine Learning', credits: 4, type: SubjectType.THEORY },
    create: {
      institutionId: metroState.id,
      departmentId: metroDeptDDS.id,
      name: 'Statistical Machine Learning',
      code: 'DS-501',
      credits: 4,
      type: SubjectType.THEORY,
    },
  });

  await prisma.subject.upsert({
    where: { uq_subject_code_per_institution: { institutionId: metroState.id, code: 'DS-502L' } },
    update: { name: 'Advanced Python for Analytics Lab', credits: 2, type: SubjectType.PRACTICAL },
    create: {
      institutionId: metroState.id,
      departmentId: metroDeptDDS.id,
      name: 'Advanced Python for Analytics Lab',
      code: 'DS-502L',
      credits: 2,
      type: SubjectType.PRACTICAL,
    },
  });

  // Classrooms
  await prisma.classroom.upsert({
    where: { uq_classroom_code_per_institution: { institutionId: metroState.id, code: 'AUD-01' } },
    update: { name: 'Central University Auditorium', capacity: 250, latitude: 19.0760, longitude: 72.8777, geofenceRadius: 50.0, type: ClassroomType.AUDITORIUM },
    create: {
      institutionId: metroState.id,
      name: 'Central University Auditorium',
      code: 'AUD-01',
      building: 'Metro Academic Complex',
      floor: 1,
      capacity: 250,
      latitude: 19.0760,
      longitude: 72.8777,
      geofenceRadius: 50.0,
      type: ClassroomType.AUDITORIUM,
    },
  });

  await prisma.classroom.upsert({
    where: { uq_classroom_code_per_institution: { institutionId: metroState.id, code: 'LAB-104' } },
    update: { name: 'Ada Lovelace Computing Center', capacity: 50, latitude: 19.0763, longitude: 72.8780, geofenceRadius: 30.0, type: ClassroomType.LABORATORY },
    create: {
      institutionId: metroState.id,
      name: 'Ada Lovelace Computing Center',
      code: 'LAB-104',
      building: 'Science Wing B',
      floor: 2,
      capacity: 50,
      latitude: 19.0763,
      longitude: 72.8780,
      geofenceRadius: 30.0,
      type: ClassroomType.LABORATORY,
    },
  });

  console.log('✓ Academic Hierarchy seeded successfully for Apex Tech & Metro State');

  // ==========================================
  // 7. SEED ACADEMIC RELATIONSHIPS (SLICE 3)
  // ==========================================
  console.log('\n[7/8] Seeding Academic Relationships (Slice 3)...');

  // 7a. Additional faculty member at Apex Tech for Co-Teaching (Dr. Meera Nambiar)
  const coTeacherUser = await prisma.user.upsert({
    where: { email: 'dr.nambiar@smartai.internal' },
    update: { firstName: 'Meera', lastName: 'Nambiar', isEmailVerified: true, status: UserStatus.ACTIVE },
    create: {
      email: 'dr.nambiar@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Meera',
      lastName: 'Nambiar',
      phone: '+919876543212',
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  const nambiarApexMem = await upsertMembership(
    apexTech.id, coTeacherUser.id, apexTeacherRole.id, 'FAC-AIT-102'
  );

  // 7b. Additional student at Apex Tech (Priya Nair) & Metro State (Rohan Gupta)
  // Clean up any historical misplaced Metro membership/enrollment for Priya if present
  await prisma.studentEnrollment.deleteMany({
    where: {
      institutionId: metroState.id,
      studentMembership: { user: { email: 'priya.nair@smartai.internal' } },
    },
  });
  await prisma.institutionMembership.deleteMany({
    where: {
      institutionId: metroState.id,
      user: { email: 'priya.nair@smartai.internal' },
    },
  });

  const priyaUser = await prisma.user.upsert({
    where: { email: 'priya.nair@smartai.internal' },
    update: { firstName: 'Priya', lastName: 'Nair', isEmailVerified: true, status: UserStatus.ACTIVE },
    create: {
      email: 'priya.nair@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Priya',
      lastName: 'Nair',
      phone: '+919876543213',
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  const priyaApexMem = await upsertMembership(
    apexTech.id, priyaUser.id, apexStudentRole.id, 'STU-AIT-2024-043'
  );

  const rohanUser = await prisma.user.upsert({
    where: { email: 'rohan.gupta@smartai.internal' },
    update: { firstName: 'Rohan', lastName: 'Gupta', isEmailVerified: true, status: UserStatus.ACTIVE },
    create: {
      email: 'rohan.gupta@smartai.internal',
      passwordHash: DEFAULT_HASH,
      firstName: 'Rohan',
      lastName: 'Gupta',
      phone: '+919876543214',
      isEmailVerified: true,
      status: UserStatus.ACTIVE,
    },
  });

  const rohanMetroMem = await upsertMembership(
    metroState.id, rohanUser.id, metroStudentRole.id, 'STU-MSU-2024-089'
  );

  // 7c. Student Enrollments at Apex Tech
  // Aryan Verma enrolled in MCA Sem 1 (Section A)
  const aryanEnrollment = await prisma.studentEnrollment.upsert({
    where: {
      uq_student_section_enrollment: {
        classSectionId: apexSecMCA1A.id,
        studentMembershipId: aryanApexMem.id,
      },
    },
    update: { rollNumber: 'AIT-2026-MCA-01', status: EnrollmentStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      studentMembershipId: aryanApexMem.id,
      programId: apexProgMCA.id,
      academicYearId: apexAYCurrent.id,
      semesterId: apexSemMCA1.id,
      classSectionId: apexSecMCA1A.id,
      rollNumber: 'AIT-2026-MCA-01',
      status: EnrollmentStatus.ACTIVE,
    },
  });

  // Priya Nair enrolled in MCA Sem 1 (Section A)
  const priyaApexEnrollment = await prisma.studentEnrollment.upsert({
    where: {
      uq_student_section_enrollment: {
        classSectionId: apexSecMCA1A.id,
        studentMembershipId: priyaApexMem.id,
      },
    },
    update: { rollNumber: 'AIT-2026-MCA-02', status: EnrollmentStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      studentMembershipId: priyaApexMem.id,
      programId: apexProgMCA.id,
      academicYearId: apexAYCurrent.id,
      semesterId: apexSemMCA1.id,
      classSectionId: apexSecMCA1A.id,
      rollNumber: 'AIT-2026-MCA-02',
      status: EnrollmentStatus.ACTIVE,
    },
  });
  console.log(`✓ Seeded Apex Student Enrollments: Aryan Verma [Roll: ${aryanEnrollment.rollNumber}], Priya Nair [Roll: ${priyaApexEnrollment.rollNumber}]`);

  // 7d. Student Enrollment at Metro State University
  // Rohan Gupta enrolled in MS-DS Sem 1 (Section A)
  const rohanEnrollment = await prisma.studentEnrollment.upsert({
    where: {
      uq_student_section_enrollment: {
        classSectionId: (await prisma.classSection.findFirstOrThrow({ where: { institutionId: metroState.id, code: 'MSDS-1A' } })).id,
        studentMembershipId: rohanMetroMem.id,
      },
    },
    update: { rollNumber: 'MSU-2026-DS-01', status: EnrollmentStatus.ACTIVE },
    create: {
      institutionId: metroState.id,
      studentMembershipId: rohanMetroMem.id,
      programId: metroProgMSDS.id,
      academicYearId: metroAYCurrent.id,
      semesterId: metroSemMSDS1.id,
      classSectionId: (await prisma.classSection.findFirstOrThrow({ where: { institutionId: metroState.id, code: 'MSDS-1A' } })).id,
      rollNumber: 'MSU-2026-DS-01',
      status: EnrollmentStatus.ACTIVE,
    },
  });
  console.log(`✓ Seeded Metro Student Enrollment: Rohan Gupta [ID: ${rohanEnrollment.id}, Roll: ${rohanEnrollment.rollNumber}]`);

  // 7e. Subject Offerings at Apex Tech
  const subMCA101 = await prisma.subject.findFirstOrThrow({ where: { institutionId: apexTech.id, code: 'MCA-101' } });
  const subMCA102 = await prisma.subject.findFirstOrThrow({ where: { institutionId: apexTech.id, code: 'MCA-102' } });
  const subMCA103L = await prisma.subject.findFirstOrThrow({ where: { institutionId: apexTech.id, code: 'MCA-103L' } });

  const offeringMCA101 = await prisma.subjectOffering.upsert({
    where: { uq_subject_offering: { subjectId: subMCA101.id, classSectionId: apexSecMCA1A.id } },
    update: { code: 'MCA-101-1A', status: OfferingStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      subjectId: subMCA101.id,
      classSectionId: apexSecMCA1A.id,
      code: 'MCA-101-1A',
      status: OfferingStatus.ACTIVE,
    },
  });

  const offeringMCA102 = await prisma.subjectOffering.upsert({
    where: { uq_subject_offering: { subjectId: subMCA102.id, classSectionId: apexSecMCA1A.id } },
    update: { code: 'MCA-102-1A', status: OfferingStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      subjectId: subMCA102.id,
      classSectionId: apexSecMCA1A.id,
      code: 'MCA-102-1A',
      status: OfferingStatus.ACTIVE,
    },
  });

  const offeringMCA103L = await prisma.subjectOffering.upsert({
    where: { uq_subject_offering: { subjectId: subMCA103L.id, classSectionId: apexSecMCA1A.id } },
    update: { code: 'MCA-103L-1A', status: OfferingStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      subjectId: subMCA103L.id,
      classSectionId: apexSecMCA1A.id,
      code: 'MCA-103L-1A',
      status: OfferingStatus.ACTIVE,
    },
  });
  console.log(`✓ Seeded Apex Subject Offerings: MCA-101, MCA-102, MCA-103L`);

  // 7f. Subject Offering at Metro State University
  const subDS501 = await prisma.subject.findFirstOrThrow({ where: { institutionId: metroState.id, code: 'DS-501' } });
  const secMSDS1A = await prisma.classSection.findFirstOrThrow({ where: { institutionId: metroState.id, code: 'MSDS-1A' } });

  const offeringDS501 = await prisma.subjectOffering.upsert({
    where: { uq_subject_offering: { subjectId: subDS501.id, classSectionId: secMSDS1A.id } },
    update: { code: 'DS-501-1A', status: OfferingStatus.ACTIVE },
    create: {
      institutionId: metroState.id,
      subjectId: subDS501.id,
      classSectionId: secMSDS1A.id,
      code: 'DS-501-1A',
      status: OfferingStatus.ACTIVE,
    },
  });
  console.log(`✓ Seeded Metro State Subject Offering: DS-501 in MSDS-1A`);

  // 7g. Teacher Assignments at Apex Tech
  // Dr. Rajesh Sharma teaching MCA-101 (Primary)
  await prisma.teacherAssignment.upsert({
    where: {
      uq_teacher_offering_assignment: {
        subjectOfferingId: offeringMCA101.id,
        teacherMembershipId: sharmaApexMem.id,
      },
    },
    update: { isPrimary: true, status: AssignmentStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      subjectOfferingId: offeringMCA101.id,
      teacherMembershipId: sharmaApexMem.id,
      isPrimary: true,
      status: AssignmentStatus.ACTIVE,
    },
  });

  // Co-Teaching on MCA-103L (AI Lab): Dr. Sharma (Lead) & Dr. Nambiar (Co-Instructor)
  await prisma.teacherAssignment.upsert({
    where: {
      uq_teacher_offering_assignment: {
        subjectOfferingId: offeringMCA103L.id,
        teacherMembershipId: sharmaApexMem.id,
      },
    },
    update: { isPrimary: true, status: AssignmentStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      subjectOfferingId: offeringMCA103L.id,
      teacherMembershipId: sharmaApexMem.id,
      isPrimary: true,
      status: AssignmentStatus.ACTIVE,
    },
  });

  await prisma.teacherAssignment.upsert({
    where: {
      uq_teacher_offering_assignment: {
        subjectOfferingId: offeringMCA103L.id,
        teacherMembershipId: nambiarApexMem.id,
      },
    },
    update: { isPrimary: false, status: AssignmentStatus.ACTIVE },
    create: {
      institutionId: apexTech.id,
      subjectOfferingId: offeringMCA103L.id,
      teacherMembershipId: nambiarApexMem.id,
      isPrimary: false,
      status: AssignmentStatus.ACTIVE,
    },
  });
  console.log(`✓ Seeded Apex Teacher Assignments (including Co-Teaching on AI Lab)`);

  // 7h. Teacher Assignment at Metro State University
  // Dr. Rajesh Sharma teaching DS-501 at Metro State
  await prisma.teacherAssignment.upsert({
    where: {
      uq_teacher_offering_assignment: {
        subjectOfferingId: offeringDS501.id,
        teacherMembershipId: sharmaMetroMem.id,
      },
    },
    update: { isPrimary: true, status: AssignmentStatus.ACTIVE },
    create: {
      institutionId: metroState.id,
      subjectOfferingId: offeringDS501.id,
      teacherMembershipId: sharmaMetroMem.id,
      isPrimary: true,
      status: AssignmentStatus.ACTIVE,
    },
  });
  console.log(`✓ Seeded Metro State Teacher Assignment: Dr. Sharma for DS-501`);

  // ==========================================
  // 8. SEED SLICE 4: ATTENDANCE & BIOMETRIC MANAGEMENT
  // ==========================================
  console.log('\n[8/9] Seeding Attendance & Biometric Management (Slice 4)...');

  // Helper for mock AES-256-GCM encryption of synthetic embeddings
  function generateMockEncryptedBiometricVector() {
    const mockKey = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12); // 96-bit nonce
    const cipher = crypto.createCipheriv('aes-256-gcm', mockKey, iv);
    // 512 synthetic floating point numbers (NEVER real biometric data)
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
      modelName: 'Facenet512-v1',
      modelVersion: '1.0.0',
      templateVersion: 1,
    };
  }

  // 8a. Demo Biometric Consents
  // Aryan Verma - Historical WITHDRAWN consent
  let aryanConsentWithdrawn = await prisma.biometricConsent.findFirst({
    where: {
      institutionId: apexTech.id,
      studentMembershipId: aryanApexMem.id,
      consentVersion: 'v0.9',
    },
  });
  if (!aryanConsentWithdrawn) {
    aryanConsentWithdrawn = await prisma.biometricConsent.create({
      data: {
        institutionId: apexTech.id,
        studentMembershipId: aryanApexMem.id,
        consentVersion: 'v0.9',
        purpose: 'Trial automated facial recognition attendance pilot',
        status: ConsentStatus.WITHDRAWN,
        consentedAt: new Date(Date.now() - 60 * 86400000),
        withdrawnAt: new Date(Date.now() - 30 * 86400000),
        recordedByMembershipId: apexAdminMem.id,
      },
    });
  }

  // Aryan Verma - Active GRANTED consent
  let aryanConsentGranted = await prisma.biometricConsent.findFirst({
    where: {
      institutionId: apexTech.id,
      studentMembershipId: aryanApexMem.id,
      consentVersion: 'v1.0',
      status: ConsentStatus.GRANTED,
    },
  });
  if (!aryanConsentGranted) {
    aryanConsentGranted = await prisma.biometricConsent.create({
      data: {
        institutionId: apexTech.id,
        studentMembershipId: aryanApexMem.id,
        consentVersion: 'v1.0',
        purpose: 'Production facial verification for academic attendance tracking',
        status: ConsentStatus.GRANTED,
        consentedAt: new Date(Date.now() - 25 * 86400000),
        recordedByMembershipId: apexAdminMem.id,
      },
    });
  }

  // Priya Nair - Active GRANTED consent at Apex Tech
  let priyaConsentGranted = await prisma.biometricConsent.findFirst({
    where: {
      institutionId: apexTech.id,
      studentMembershipId: priyaApexMem.id,
      consentVersion: 'v1.0',
      status: ConsentStatus.GRANTED,
    },
  });
  if (!priyaConsentGranted) {
    priyaConsentGranted = await prisma.biometricConsent.create({
      data: {
        institutionId: apexTech.id,
        studentMembershipId: priyaApexMem.id,
        consentVersion: 'v1.0',
        purpose: 'Production facial verification for academic attendance tracking',
        status: ConsentStatus.GRANTED,
        consentedAt: new Date(Date.now() - 20 * 86400000),
        recordedByMembershipId: apexAdminMem.id,
      },
    });
  }

  // Rohan Gupta - Active GRANTED consent at Metro State
  let rohanConsentGranted = await prisma.biometricConsent.findFirst({
    where: {
      institutionId: metroState.id,
      studentMembershipId: rohanMetroMem.id,
      consentVersion: 'v1.0',
      status: ConsentStatus.GRANTED,
    },
  });
  if (!rohanConsentGranted) {
    rohanConsentGranted = await prisma.biometricConsent.create({
      data: {
        institutionId: metroState.id,
        studentMembershipId: rohanMetroMem.id,
        consentVersion: 'v1.0',
        purpose: 'Production facial verification for academic attendance tracking',
        status: ConsentStatus.GRANTED,
        consentedAt: new Date(Date.now() - 15 * 86400000),
        recordedByMembershipId: metroAdminMem.id,
      },
    });
  }
  console.log(`✓ Seeded Biometric Consents (1 WITHDRAWN and 3 active GRANTED)`);

  // 8b. Demo Biometric Profiles (Active synthetic encrypted templates)
  const mockAryanEnc = generateMockEncryptedBiometricVector();
  let aryanProfile = await prisma.biometricProfile.findFirst({
    where: {
      institutionId: apexTech.id,
      studentMembershipId: aryanApexMem.id,
      status: BiometricProfileStatus.ACTIVE,
    },
  });
  if (!aryanProfile) {
    aryanProfile = await prisma.biometricProfile.create({
      data: {
        institutionId: apexTech.id,
        studentMembershipId: aryanApexMem.id,
        biometricConsentId: aryanConsentGranted.id,
        ...mockAryanEnc,
        status: BiometricProfileStatus.ACTIVE,
        enrolledAt: new Date(Date.now() - 25 * 86400000),
        lastVerifiedAt: new Date(Date.now() - 86400000),
      },
    });
  }

  const mockPriyaEnc = generateMockEncryptedBiometricVector();
  let priyaProfile = await prisma.biometricProfile.findFirst({
    where: {
      institutionId: apexTech.id,
      studentMembershipId: priyaApexMem.id,
      status: BiometricProfileStatus.ACTIVE,
    },
  });
  if (!priyaProfile) {
    priyaProfile = await prisma.biometricProfile.create({
      data: {
        institutionId: apexTech.id,
        studentMembershipId: priyaApexMem.id,
        biometricConsentId: priyaConsentGranted.id,
        ...mockPriyaEnc,
        status: BiometricProfileStatus.ACTIVE,
        enrolledAt: new Date(Date.now() - 20 * 86400000),
        lastVerifiedAt: new Date(Date.now() - 86400000),
      },
    });
  }

  const mockRohanEnc = generateMockEncryptedBiometricVector();
  let rohanProfile = await prisma.biometricProfile.findFirst({
    where: {
      institutionId: metroState.id,
      studentMembershipId: rohanMetroMem.id,
      status: BiometricProfileStatus.ACTIVE,
    },
  });
  if (!rohanProfile) {
    rohanProfile = await prisma.biometricProfile.create({
      data: {
        institutionId: metroState.id,
        studentMembershipId: rohanMetroMem.id,
        biometricConsentId: rohanConsentGranted.id,
        ...mockRohanEnc,
        status: BiometricProfileStatus.ACTIVE,
        enrolledAt: new Date(Date.now() - 15 * 86400000),
        lastVerifiedAt: new Date(Date.now() - 86400000),
      },
    });
  }
  console.log(`✓ Seeded Synthetic Encrypted Biometric Profiles (Aryan, Priya, Rohan)`);

  // 8c. Demo Attendance Sessions
  const classroomLH101 = await prisma.classroom.findFirstOrThrow({ where: { institutionId: apexTech.id, code: 'LH-101' } });
  const classroomLAB302 = await prisma.classroom.findFirstOrThrow({ where: { institutionId: apexTech.id, code: 'LAB-302' } });
  const classroomAUD01 = await prisma.classroom.findFirstOrThrow({ where: { institutionId: metroState.id, code: 'AUD-01' } });

  const taSharmaMCA101 = await prisma.teacherAssignment.findFirstOrThrow({
    where: { subjectOfferingId: offeringMCA101.id, teacherMembershipId: sharmaApexMem.id },
  });
  const taSharmaMCA103L = await prisma.teacherAssignment.findFirstOrThrow({
    where: { subjectOfferingId: offeringMCA103L.id, teacherMembershipId: sharmaApexMem.id },
  });
  const taSharmaDS501 = await prisma.teacherAssignment.findFirstOrThrow({
    where: { subjectOfferingId: offeringDS501.id, teacherMembershipId: sharmaMetroMem.id },
  });

  const nowTime = Date.now();
  const yesterdayDate = new Date(nowTime - 86400000);
  const sessionDateYesterday = new Date(yesterdayDate.toISOString().split('T')[0] + 'T00:00:00.000Z');
  const scheduledStartYesterday = new Date(sessionDateYesterday.getTime() + 10 * 3600 * 1000); // 10:00 AM UTC
  const scheduledEndYesterday = new Date(sessionDateYesterday.getTime() + 11 * 3600 * 1000);   // 11:00 AM UTC
  const actualStartYesterday = new Date(sessionDateYesterday.getTime() + (10 * 3600 + 120) * 1000); // 10:02 AM UTC
  const actualEndYesterday = new Date(sessionDateYesterday.getTime() + (10 * 3600 + 3480) * 1000);  // 10:58 AM UTC

  const todayDate = new Date(nowTime);
  const sessionDateToday = new Date(todayDate.toISOString().split('T')[0] + 'T00:00:00.000Z');
  const scheduledStartToday = new Date(sessionDateToday.getTime() + 9 * 3600 * 1000); // 09:00 AM UTC
  const scheduledEndToday = new Date(sessionDateToday.getTime() + 11 * 3600 * 1000);  // 11:00 AM UTC
  const actualStartToday = new Date(sessionDateToday.getTime() + (9 * 3600 + 300) * 1000); // 09:05 AM UTC

  // 1. Apex Tech Session 1 (Completed): MCA-101 Lecture
  let sessionApexCompleted = await prisma.attendanceSession.findFirst({
    where: {
      institutionId: apexTech.id,
      subjectOfferingId: offeringMCA101.id,
      title: 'MCA-101 Lecture: Analysis of Algorithms',
    },
  });
  if (!sessionApexCompleted) {
    sessionApexCompleted = await prisma.attendanceSession.create({
      data: {
        institutionId: apexTech.id,
        subjectOfferingId: offeringMCA101.id,
        teacherAssignmentId: taSharmaMCA101.id,
        classroomId: classroomLH101.id,
        title: 'MCA-101 Lecture: Analysis of Algorithms',
        description: 'Regular lecture session on asymptotic analysis and divide-and-conquer algorithms.',
        sessionDate: sessionDateYesterday,
        scheduledStart: scheduledStartYesterday,
        scheduledEnd: scheduledEndYesterday,
        actualStart: actualStartYesterday,
        actualEnd: actualEndYesterday,
        status: SessionStatus.COMPLETED,
        allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
        geofenceLatitude: classroomLH101.latitude,
        geofenceLongitude: classroomLH101.longitude,
        geofenceRadius: classroomLH101.geofenceRadius,
        qrEnabled: true,
        faceVerificationEnabled: true,
        gpsVerificationEnabled: true,
        manualAttendanceEnabled: true,
      },
    });
  }

  // 2. Apex Tech Session 2 (Active): MCA-103L Lab
  let sessionApexActive = await prisma.attendanceSession.findFirst({
    where: {
      institutionId: apexTech.id,
      subjectOfferingId: offeringMCA103L.id,
      title: 'MCA-103L Lab: Deep Learning Foundations',
    },
  });
  if (!sessionApexActive) {
    sessionApexActive = await prisma.attendanceSession.create({
      data: {
        institutionId: apexTech.id,
        subjectOfferingId: offeringMCA103L.id,
        teacherAssignmentId: taSharmaMCA103L.id,
        classroomId: classroomLAB302.id,
        title: 'MCA-103L Lab: Deep Learning Foundations',
        description: 'Hands-on practical session in AI Systems Lab.',
        sessionDate: sessionDateToday,
        scheduledStart: scheduledStartToday,
        scheduledEnd: scheduledEndToday,
        actualStart: actualStartToday,
        status: SessionStatus.ACTIVE,
        allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
        geofenceLatitude: classroomLAB302.latitude,
        geofenceLongitude: classroomLAB302.longitude,
        geofenceRadius: classroomLAB302.geofenceRadius,
        qrEnabled: true,
        faceVerificationEnabled: true,
        gpsVerificationEnabled: true,
        manualAttendanceEnabled: true,
      },
    });
  }

  // 3. Metro State Session (Completed): DS-501 Lecture
  const metroScheduledStartYesterday = new Date(sessionDateYesterday.getTime() + 14 * 3600 * 1000); // 14:00 UTC
  const metroScheduledEndYesterday = new Date(sessionDateYesterday.getTime() + (15 * 3600 + 1800) * 1000); // 15:30 UTC
  const metroActualStartYesterday = new Date(sessionDateYesterday.getTime() + 14 * 3600 * 1000);
  const metroActualEndYesterday = new Date(sessionDateYesterday.getTime() + (15 * 3600 + 1500) * 1000); // 15:25 UTC

  let sessionMetroCompleted = await prisma.attendanceSession.findFirst({
    where: {
      institutionId: metroState.id,
      subjectOfferingId: offeringDS501.id,
      title: 'DS-501 Lecture: Advanced Machine Learning',
    },
  });
  if (!sessionMetroCompleted) {
    sessionMetroCompleted = await prisma.attendanceSession.create({
      data: {
        institutionId: metroState.id,
        subjectOfferingId: offeringDS501.id,
        teacherAssignmentId: taSharmaDS501.id,
        classroomId: classroomAUD01.id,
        title: 'DS-501 Lecture: Advanced Machine Learning',
        description: 'Supervised vs Unsupervised architectures and gradient descent optimization.',
        sessionDate: sessionDateYesterday,
        scheduledStart: metroScheduledStartYesterday,
        scheduledEnd: metroScheduledEndYesterday,
        actualStart: metroActualStartYesterday,
        actualEnd: metroActualEndYesterday,
        status: SessionStatus.COMPLETED,
        allowedAttendanceMethods: [AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL],
        geofenceLatitude: classroomAUD01.latitude,
        geofenceLongitude: classroomAUD01.longitude,
        geofenceRadius: classroomAUD01.geofenceRadius,
        qrEnabled: true,
        faceVerificationEnabled: true,
        gpsVerificationEnabled: true,
        manualAttendanceEnabled: true,
      },
    });
  }
  console.log(`✓ Seeded Attendance Sessions (Apex Completed, Apex Active, Metro Completed)`);

  // 8d. Demo Attendance Records
  // Apex Completed Session -> Aryan Verma (FACE_GPS, VERIFIED)
  const recordAryan = await prisma.attendanceRecord.upsert({
    where: {
      uq_student_session_attendance: {
        attendanceSessionId: sessionApexCompleted.id,
        studentEnrollmentId: aryanEnrollment.id,
      },
    },
    update: {
      status: AttendanceStatus.PRESENT,
      attendanceMethod: AttendanceMethod.FACE_GPS,
      verificationStatus: AttendanceVerificationStatus.VERIFIED,
      isManuallyMarked: false,
    },
    create: {
      institutionId: apexTech.id,
      attendanceSessionId: sessionApexCompleted.id,
      studentEnrollmentId: aryanEnrollment.id,
      status: AttendanceStatus.PRESENT,
      attendanceMethod: AttendanceMethod.FACE_GPS,
      checkInAt: actualStartYesterday,
      verificationStatus: AttendanceVerificationStatus.VERIFIED,
      isManuallyMarked: false,
    },
  });

  // Apex Completed Session -> Priya Nair (DYNAMIC_QR, VERIFIED)
  const recordPriya = await prisma.attendanceRecord.upsert({
    where: {
      uq_student_session_attendance: {
        attendanceSessionId: sessionApexCompleted.id,
        studentEnrollmentId: priyaApexEnrollment.id,
      },
    },
    update: {
      status: AttendanceStatus.PRESENT,
      attendanceMethod: AttendanceMethod.DYNAMIC_QR,
      verificationStatus: AttendanceVerificationStatus.VERIFIED,
      isManuallyMarked: false,
    },
    create: {
      institutionId: apexTech.id,
      attendanceSessionId: sessionApexCompleted.id,
      studentEnrollmentId: priyaApexEnrollment.id,
      status: AttendanceStatus.PRESENT,
      attendanceMethod: AttendanceMethod.DYNAMIC_QR,
      checkInAt: new Date(actualStartYesterday.getTime() + 180000), // +3 mins
      verificationStatus: AttendanceVerificationStatus.VERIFIED,
      isManuallyMarked: false,
    },
  });

  // Metro Completed Session -> Rohan Gupta (MANUAL, VERIFIED)
  const recordRohan = await prisma.attendanceRecord.upsert({
    where: {
      uq_student_session_attendance: {
        attendanceSessionId: sessionMetroCompleted.id,
        studentEnrollmentId: rohanEnrollment.id,
      },
    },
    update: {
      status: AttendanceStatus.PRESENT,
      attendanceMethod: AttendanceMethod.MANUAL,
      verificationStatus: AttendanceVerificationStatus.VERIFIED,
      isManuallyMarked: true,
      markedByMembershipId: sharmaMetroMem.id,
      correctionReason: 'Biometric verification offline; verified identity physically in hall.',
    },
    create: {
      institutionId: metroState.id,
      attendanceSessionId: sessionMetroCompleted.id,
      studentEnrollmentId: rohanEnrollment.id,
      status: AttendanceStatus.PRESENT,
      attendanceMethod: AttendanceMethod.MANUAL,
      checkInAt: metroActualStartYesterday,
      verificationStatus: AttendanceVerificationStatus.VERIFIED,
      isManuallyMarked: true,
      markedByMembershipId: sharmaMetroMem.id,
      correctionReason: 'Biometric verification offline; verified identity physically in hall.',
    },
  });
  console.log(`✓ Seeded Attendance Records (Aryan: FACE_GPS, Priya: DYNAMIC_QR, Rohan: MANUAL)`);

  // 8e. Demo Verification Attempts
  // 1. Successful attempt for Aryan (FACE)
  let attemptAryanSuccess = await prisma.verificationAttempt.findFirst({
    where: {
      attendanceSessionId: sessionApexCompleted.id,
      studentEnrollmentId: aryanEnrollment.id,
      requestId: 'req-apex-face-aryan-01',
    },
  });
  if (!attemptAryanSuccess) {
    attemptAryanSuccess = await prisma.verificationAttempt.create({
      data: {
        institutionId: apexTech.id,
        attendanceSessionId: sessionApexCompleted.id,
        studentEnrollmentId: aryanEnrollment.id,
        attendanceRecordId: recordAryan.id,
        verificationMethod: VerificationMethod.FACE,
        result: AttemptResult.SUCCESS,
        attemptedAt: actualStartYesterday,
        requestId: 'req-apex-face-aryan-01',
        metadata: {
          confidence_score: 0.942,
          liveness_score: 0.98,
          distance_meters: 14.2,
          model_version: 'Facenet512-v1',
        },
      },
    });
  }

  // 2. Successful attempt for Priya (QR)
  let attemptPriyaSuccess = await prisma.verificationAttempt.findFirst({
    where: {
      attendanceSessionId: sessionApexCompleted.id,
      studentEnrollmentId: priyaApexEnrollment.id,
      requestId: 'req-apex-qr-priya-01',
    },
  });
  if (!attemptPriyaSuccess) {
    attemptPriyaSuccess = await prisma.verificationAttempt.create({
      data: {
        institutionId: apexTech.id,
        attendanceSessionId: sessionApexCompleted.id,
        studentEnrollmentId: priyaApexEnrollment.id,
        attendanceRecordId: recordPriya.id,
        verificationMethod: VerificationMethod.QR,
        result: AttemptResult.SUCCESS,
        attemptedAt: new Date(actualStartYesterday.getTime() + 180000),
        requestId: 'req-apex-qr-priya-01',
        metadata: {
          qr_nonce_valid: true,
          scan_latency_ms: 245,
          signature_valid: true,
        },
      },
    });
  }

  // 3. Failed attempt for Aryan (GPS out of geofence - audit log test)
  let attemptAryanFailed = await prisma.verificationAttempt.findFirst({
    where: {
      attendanceSessionId: sessionApexCompleted.id,
      studentEnrollmentId: aryanEnrollment.id,
      requestId: 'req-apex-gps-aryan-fail',
    },
  });
  if (!attemptAryanFailed) {
    attemptAryanFailed = await prisma.verificationAttempt.create({
      data: {
        institutionId: apexTech.id,
        attendanceSessionId: sessionApexCompleted.id,
        studentEnrollmentId: aryanEnrollment.id,
        attendanceRecordId: null,
        verificationMethod: VerificationMethod.GPS,
        result: AttemptResult.FAILED,
        failureReason: 'OUT_OF_GEOFENCE',
        attemptedAt: new Date(actualStartYesterday.getTime() - 120000),
        requestId: 'req-apex-gps-aryan-fail',
        metadata: {
          measured_latitude: 12.9730,
          measured_longitude: 77.5970,
          distance_meters: 98.4,
          max_allowed_radius: 35.0,
        },
      },
    });
  }
  console.log(`✓ Seeded Verification Attempts (2 SUCCESS, 1 FAILED OUT_OF_GEOFENCE)`);

  // 8f. Demo QR Challenges
  const sampleNonce1 = crypto.randomBytes(32).toString('hex');
  const nonceHash1 = crypto.createHash('sha256').update(sampleNonce1).digest('hex');
  let challengeApexActive = await prisma.qrChallenge.findFirst({
    where: { attendanceSessionId: sessionApexActive.id, status: QrChallengeStatus.ACTIVE },
  });
  if (!challengeApexActive) {
    challengeApexActive = await prisma.qrChallenge.create({
      data: {
        institutionId: apexTech.id,
        attendanceSessionId: sessionApexActive.id,
        nonceHash: nonceHash1,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60000), // 60s validity
        status: QrChallengeStatus.ACTIVE,
      },
    });
  }

  const sampleNonce2 = crypto.randomBytes(32).toString('hex');
  const nonceHash2 = crypto.createHash('sha256').update(sampleNonce2).digest('hex');
  let challengeApexConsumed = await prisma.qrChallenge.findFirst({
    where: { attendanceSessionId: sessionApexCompleted.id, status: QrChallengeStatus.CONSUMED },
  });
  if (!challengeApexConsumed) {
    challengeApexConsumed = await prisma.qrChallenge.create({
      data: {
        institutionId: apexTech.id,
        attendanceSessionId: sessionApexCompleted.id,
        nonceHash: nonceHash2,
        issuedAt: actualStartYesterday,
        expiresAt: new Date(actualStartYesterday.getTime() + 30000),
        consumedAt: new Date(actualStartYesterday.getTime() + 15000),
        status: QrChallengeStatus.CONSUMED,
      },
    });
  }
  console.log(`✓ Seeded QR Challenges (1 ACTIVE, 1 CONSUMED)`);

  // ==========================================
  // 9. SEED GOVERNANCE, NOTIFICATIONS & AUDITING (SLICE 5)
  // ==========================================
  console.log('\n[9/10] Seeding Governance, Notifications & Auditing (Slice 5)...');

  // 9a. Seed AttendanceCorrectionRequest
  let correctionPriya = await prisma.attendanceCorrectionRequest.findFirst({
    where: {
      attendanceRecordId: recordPriya.id,
    },
  });
  if (!correctionPriya) {
    correctionPriya = await prisma.attendanceCorrectionRequest.create({
      data: {
        institutionId: apexTech.id,
        attendanceRecordId: recordPriya.id,
        studentEnrollmentId: priyaApexEnrollment.id,
        studentMembershipId: priyaApexMem.id,
        requestedStatus: AttendanceStatus.PRESENT,
        reason: 'QR scanner timed out initially; faculty verified presence in lab.',
        status: CorrectionRequestStatus.APPROVED,
        reviewedByMembershipId: sharmaApexMem.id,
        reviewerRemarks: 'Verified student attended lab session.',
        reviewedAt: new Date(),
      },
    });
  }
  console.log(`✓ Seeded Attendance Correction Requests (1 APPROVED)`);

  // 9b. Seed Notifications
  let notifAryan = await prisma.notification.findFirst({
    where: {
      recipientMembershipId: aryanApexMem.id,
      title: 'Attendance Recorded',
    },
  });
  if (!notifAryan) {
    notifAryan = await prisma.notification.create({
      data: {
        institutionId: apexTech.id,
        recipientMembershipId: aryanApexMem.id,
        title: 'Attendance Recorded',
        message: 'Your attendance for MCA-101 was verified via FACE_GPS.',
        type: NotificationType.ATTENDANCE,
        deliveryStatus: NotificationDeliveryStatus.SENT,
        channel: NotificationChannel.IN_APP,
        isRead: true,
        readAt: new Date(),
        metadata: {
          sessionId: sessionApexCompleted.id,
          verificationMethod: 'FACE_GPS',
        },
      },
    });
  }

  let notifSharma = await prisma.notification.findFirst({
    where: {
      recipientMembershipId: sharmaApexMem.id,
      title: 'Correction Request Approved',
    },
  });
  if (!notifSharma) {
    notifSharma = await prisma.notification.create({
      data: {
        institutionId: apexTech.id,
        recipientMembershipId: sharmaApexMem.id,
        title: 'Correction Request Approved',
        message: 'You approved the attendance correction request for Priya Nair.',
        type: NotificationType.ATTENDANCE_CORRECTION,
        deliveryStatus: NotificationDeliveryStatus.SENT,
        channel: NotificationChannel.IN_APP,
        isRead: false,
        metadata: {
          correctionRequestId: correctionPriya.id,
        },
      },
    });
  }
  console.log(`✓ Seeded In-App Notifications (1 READ, 1 UNREAD)`);

  // 9c. Seed Audit Logs (Append-Only)
  let auditCorrection = await prisma.auditLog.findFirst({
    where: {
      action: AuditAction.ATTENDANCE_CORRECTED,
      entityId: correctionPriya.id,
    },
  });
  if (!auditCorrection) {
    auditCorrection = await prisma.auditLog.create({
      data: {
        institutionId: apexTech.id,
        actorUserId: dualFacultyUser.id,
        actorMembershipId: sharmaApexMem.id,
        action: AuditAction.ATTENDANCE_CORRECTED,
        entityType: 'attendance_correction_requests',
        entityId: correctionPriya.id,
        previousState: { status: 'PENDING' },
        newState: { status: 'APPROVED' },
        requestId: 'req-audit-corr-01',
        ipAddress: '192.168.1.105',
        userAgent: 'SmartAI Faculty Portal / Chrome 120.0',
      },
    });
  }

  let auditPlatformLogin = await prisma.auditLog.findFirst({
    where: {
      action: AuditAction.LOGIN,
      actorUserId: superAdminUser.id,
      institutionId: null,
    },
  });
  if (!auditPlatformLogin) {
    auditPlatformLogin = await prisma.auditLog.create({
      data: {
        institutionId: null, // Platform-level event
        actorUserId: superAdminUser.id,
        actorMembershipId: null,
        action: AuditAction.LOGIN,
        entityType: 'users',
        entityId: superAdminUser.id,
        newState: { auth_mechanism: 'PASSWORD_PBKDF2_MFA' },
        requestId: 'req-platform-auth-01',
        ipAddress: '10.0.0.1',
        userAgent: 'SmartAI SuperAdmin Console / SecureTerminal 2.0',
      },
    });
  }
  console.log(`✓ Seeded Audit Logs (1 Tenant ATTENDANCE_CORRECTED, 1 Platform LOGIN)`);

  // ==========================================
  // 10. SUMMARY REPORT
  // ==========================================
  console.log('\n[10/10] Verifying Seed Database Totals...');
  const countInstitutions = await prisma.institution.count();
  const countUsers = await prisma.user.count();
  const countRoles = await prisma.role.count();
  const countPermissions = await prisma.permission.count();
  const countRolePerms = await prisma.rolePermission.count();
  const countMemberships = await prisma.institutionMembership.count();
  const countDepartments = await prisma.department.count();
  const countPrograms = await prisma.program.count();
  const countAcademicYears = await prisma.academicYear.count();
  const countSemesters = await prisma.semester.count();
  const countClassSections = await prisma.classSection.count();
  const countSubjects = await prisma.subject.count();
  const countClassrooms = await prisma.classroom.count();
  const countStudentEnrollments = await prisma.studentEnrollment.count();
  const countSubjectOfferings = await prisma.subjectOffering.count();
  const countTeacherAssignments = await prisma.teacherAssignment.count();
  const countAttendanceSessions = await prisma.attendanceSession.count();
  const countAttendanceRecords = await prisma.attendanceRecord.count();
  const countVerificationAttempts = await prisma.verificationAttempt.count();
  const countBiometricConsents = await prisma.biometricConsent.count();
  const countBiometricProfiles = await prisma.biometricProfile.count();
  const countQrChallenges = await prisma.qrChallenge.count();
  const countCorrectionRequests = await prisma.attendanceCorrectionRequest.count();
  const countNotifications = await prisma.notification.count();
  const countAuditLogs = await prisma.auditLog.count();

  console.log('====================================================');
  console.log('✅ SEED COMPLETED SUCCESSFULLY (SLICES 1, 2, 3, 4 & 5)');
  console.log(`Institutions:                 ${countInstitutions}`);
  console.log(`Users:                        ${countUsers}`);
  console.log(`Roles:                        ${countRoles}`);
  console.log(`Permissions:                  ${countPermissions}`);
  console.log(`Role-Permissions Mapped:      ${countRolePerms}`);
  console.log(`Institution Memberships:      ${countMemberships}`);
  console.log('----------------------------------------------------');
  console.log(`Departments:                  ${countDepartments}`);
  console.log(`Programs:                     ${countPrograms}`);
  console.log(`Academic Years:               ${countAcademicYears}`);
  console.log(`Semesters:                    ${countSemesters}`);
  console.log(`Class Sections:               ${countClassSections}`);
  console.log(`Subjects:                     ${countSubjects}`);
  console.log(`Classrooms / Labs:            ${countClassrooms}`);
  console.log('----------------------------------------------------');
  console.log(`Student Enrollments:          ${countStudentEnrollments}`);
  console.log(`Subject Offerings:            ${countSubjectOfferings}`);
  console.log(`Teacher Assignments:          ${countTeacherAssignments}`);
  console.log('----------------------------------------------------');
  console.log(`Attendance Sessions:          ${countAttendanceSessions}`);
  console.log(`Attendance Records:           ${countAttendanceRecords}`);
  console.log(`Verification Attempts:        ${countVerificationAttempts}`);
  console.log(`Biometric Consents:           ${countBiometricConsents}`);
  console.log(`Biometric Profiles:           ${countBiometricProfiles}`);
  console.log(`QR Challenges:                ${countQrChallenges}`);
  console.log('----------------------------------------------------');
  console.log(`Attendance Correction Reqs:   ${countCorrectionRequests}`);
  console.log(`Notifications:                ${countNotifications}`);
  console.log(`Audit Logs (Append-Only):     ${countAuditLogs}`);
  console.log('====================================================\n');
}

main()
  .catch((e) => {
    console.error('❌ Error during database seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
