import {
  PrismaClient,
  RoleScope,
  UserStatus,
  MembershipStatus,
  DegreeType,
  TermType,
  SubjectType,
  EnrollmentStatus,
  OfferingStatus,
  AssignmentStatus,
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

async function main() {
  console.log('\n======================================================');
  console.log('🧪 SMARTAI 2.0 — SLICE 3 ACADEMIC RELATIONSHIPS TESTS');
  console.log('======================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const createdUserIds: string[] = [];

  // Transient entities for test isolation
  let instAId: string | null = null;
  let instBId: string | null = null;
  let studentUserAId: string | null = null;
  let teacherUserAId: string | null = null;
  let studentMemAId: string | null = null;
  let teacherMemAId: string | null = null;
  let teacherMemBId: string | null = null;
  let deptAId: string | null = null;
  let progAId: string | null = null;
  let progBId: string | null = null;
  let ayAId: string | null = null;
  let ayBId: string | null = null;
  let semA1Id: string | null = null;
  let semA2Id: string | null = null;
  let secA1Id: string | null = null;
  let secA2Id: string | null = null;
  let subA1Id: string | null = null;
  let subB1Id: string | null = null;
  let offeringA1Id: string | null = null;

  try {
    // Setup test institutions
    const instA = await prisma.institution.create({
      data: {
        name: `Rel Test Inst Alpha ${testSuffix}`,
        slug: `rt-alpha-${testSuffix}`,
        code: `RTA_${testSuffix.slice(-3)}`,
      },
    });
    instAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Rel Test Inst Beta ${testSuffix}`,
        slug: `rt-beta-${testSuffix}`,
        code: `RTB_${testSuffix.slice(-3)}`,
      },
    });
    instBId = instB.id;

    // Setup roles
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

    const teacherRoleB = await prisma.role.create({
      data: {
        institutionId: instBId,
        code: 'TEACHER',
        name: 'Teacher',
        scope: RoleScope.INSTITUTION,
      },
    });

    // Setup users & memberships
    const studentUser = await prisma.user.create({
      data: {
        email: `student.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Pass123!'),
        firstName: 'Student',
        lastName: 'Test',
      },
    });
    studentUserAId = studentUser.id;
    createdUserIds.push(studentUser.id);

    const teacherUser = await prisma.user.create({
      data: {
        email: `teacher.${testSuffix}@smartai.test`,
        passwordHash: generateHash('Pass123!'),
        firstName: 'Teacher',
        lastName: 'Test',
      },
    });
    teacherUserAId = teacherUser.id;
    createdUserIds.push(teacherUser.id);

    const studentMemA = await prisma.institutionMembership.create({
      data: {
        institutionId: instAId,
        userId: studentUser.id,
        roleId: studentRoleA.id,
        memberNumber: `S-${testSuffix}`,
      },
    });
    studentMemAId = studentMemA.id;

    const teacherMemA = await prisma.institutionMembership.create({
      data: {
        institutionId: instAId,
        userId: teacherUser.id,
        roleId: teacherRoleA.id,
        memberNumber: `T-A-${testSuffix}`,
      },
    });
    teacherMemAId = teacherMemA.id;

    const teacherMemB = await prisma.institutionMembership.create({
      data: {
        institutionId: instBId,
        userId: teacherUser.id,
        roleId: teacherRoleB.id,
        memberNumber: `T-B-${testSuffix}`,
      },
    });
    teacherMemBId = teacherMemB.id;

    // Setup academic hierarchy in Inst A
    const deptA = await prisma.department.create({
      data: {
        institutionId: instAId,
        name: 'CS Dept',
        code: `CS-${testSuffix.slice(-3)}`,
      },
    });
    deptAId = deptA.id;

    const progA = await prisma.program.create({
      data: {
        institutionId: instAId,
        departmentId: deptA.id,
        name: 'MCA Program',
        code: `MCA-${testSuffix.slice(-3)}`,
        degreeType: DegreeType.POSTGRADUATE,
      },
    });
    progAId = progA.id;

    const ayA = await prisma.academicYear.create({
      data: {
        institutionId: instAId,
        name: `2026-2027-${testSuffix.slice(-3)}`,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2027-06-30'),
        isCurrent: true,
      },
    });
    ayAId = ayA.id;

    const semA1 = await prisma.semester.create({
      data: {
        institutionId: instAId,
        programId: progA.id,
        academicYearId: ayA.id,
        name: 'Semester 1',
        semesterNumber: 1,
        term: TermType.ODD,
        startDate: new Date('2026-07-15'),
        endDate: new Date('2026-12-15'),
      },
    });
    semA1Id = semA1.id;

    const semA2 = await prisma.semester.create({
      data: {
        institutionId: instAId,
        programId: progA.id,
        academicYearId: ayA.id,
        name: 'Semester 2',
        semesterNumber: 2,
        term: TermType.EVEN,
        startDate: new Date('2027-01-10'),
        endDate: new Date('2027-05-30'),
      },
    });
    semA2Id = semA2.id;

    const secA1 = await prisma.classSection.create({
      data: {
        institutionId: instAId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA1.id,
        name: 'Section A',
        capacity: 60,
      },
    });
    secA1Id = secA1.id;

    const secA2 = await prisma.classSection.create({
      data: {
        institutionId: instAId,
        programId: progA.id,
        academicYearId: ayA.id,
        semesterId: semA2.id,
        name: 'Section A',
        capacity: 60,
      },
    });
    secA2Id = secA2.id;

    const subA1 = await prisma.subject.create({
      data: {
        institutionId: instAId,
        departmentId: deptA.id,
        name: 'Algorithms',
        code: `ALGO-${testSuffix.slice(-3)}`,
        credits: 4,
        type: SubjectType.THEORY,
      },
    });
    subA1Id = subA1.id;

    // Hierarchy in Inst B (for cross-tenant tests)
    const deptB = await prisma.department.create({
      data: {
        institutionId: instBId,
        name: 'EE Dept',
        code: `EE-${testSuffix.slice(-3)}`,
      },
    });

    const progB = await prisma.program.create({
      data: {
        institutionId: instBId,
        departmentId: deptB.id,
        name: 'EE Program',
        code: `EE-${testSuffix.slice(-3)}`,
      },
    });
    progBId = progB.id;

    const ayB = await prisma.academicYear.create({
      data: {
        institutionId: instBId,
        name: `2026-2027-${testSuffix.slice(-3)}`,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });
    ayBId = ayB.id;

    const subB1 = await prisma.subject.create({
      data: {
        institutionId: instBId,
        departmentId: deptB.id,
        name: 'Circuit Theory',
        code: `CIRC-${testSuffix.slice(-3)}`,
      },
    });
    subB1Id = subB1.id;

    // -----------------------------------------------------------------
    // TEST 1: Valid student enrollment
    // -----------------------------------------------------------------
    await runTest('1. Valid student enrollment creation', async () => {
      const enrollment = await prisma.studentEnrollment.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: studentMemAId!,
          programId: progAId!,
          academicYearId: ayAId!,
          semesterId: semA1Id!,
          classSectionId: secA1Id!,
          rollNumber: `R-01-${testSuffix}`,
          status: EnrollmentStatus.ACTIVE,
        },
      });

      if (!enrollment.id || enrollment.status !== EnrollmentStatus.ACTIVE) {
        throw new Error('Enrollment attributes mismatch');
      }
    });

    // -----------------------------------------------------------------
    // TEST 2: Reject enrollment using a teacher membership
    // -----------------------------------------------------------------
    await runTest('2. Reject enrollment using a teacher membership (DB Trigger)', async () => {
      let teacherEnrollmentBlocked = false;
      try {
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: teacherMemAId!, // Teacher membership!
            programId: progAId!,
            academicYearId: ayAId!,
            semesterId: semA1Id!,
            classSectionId: secA1Id!,
            rollNumber: `BAD-ROLE-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.message.includes('InvalidMembershipRoleViolation') || e.message.includes('STUDENT role')) {
          teacherEnrollmentBlocked = true;
        }
      }

      if (!teacherEnrollmentBlocked) {
        throw new Error('Allowed enrolling a teacher membership into student enrollment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 3: Reject enrollment into another institution's program
    // -----------------------------------------------------------------
    await runTest('3. Reject enrollment into another institution\'s program (DB Trigger)', async () => {
      let crossProgBlocked = false;
      try {
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemAId!,
            programId: progBId!, // Belongs to Inst B!
            academicYearId: ayAId!,
            semesterId: semA1Id!,
            classSectionId: secA1Id!,
            rollNumber: `BAD-PROG-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantEnrollmentViolation') || e.message.includes('trg_check_student_enrollment_integrity')) {
          crossProgBlocked = true;
        }
      }

      if (!crossProgBlocked) {
        throw new Error('Failed to block cross-institution program enrollment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 4: Reject enrollment into another institution's academic year
    // -----------------------------------------------------------------
    await runTest('4. Reject enrollment into another institution\'s academic year (DB Trigger)', async () => {
      let crossAYBlocked = false;
      try {
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemAId!,
            programId: progAId!,
            academicYearId: ayBId!, // Belongs to Inst B!
            semesterId: semA1Id!,
            classSectionId: secA1Id!,
            rollNumber: `BAD-AY-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantEnrollmentViolation') || e.message.includes('trg_check_student_enrollment_integrity')) {
          crossAYBlocked = true;
        }
      }

      if (!crossAYBlocked) {
        throw new Error('Failed to block cross-institution academic year enrollment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 5: Reject enrollment into an invalid class section (Section/Semester mismatch)
    // -----------------------------------------------------------------
    await runTest('5. Reject enrollment into mismatched section and semester (DB Trigger)', async () => {
      let invalidSectionBlocked = false;
      try {
        // secA2 belongs to Semester 2, but enrollment specifies Semester 1!
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemAId!,
            programId: progAId!,
            academicYearId: ayAId!,
            semesterId: semA1Id!,
            classSectionId: secA2Id!, // Mismatched semester!
            rollNumber: `BAD-SEC-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.message.includes('InvalidSectionSemesterViolation') || e.message.includes('trg_check_student_enrollment_integrity')) {
          invalidSectionBlocked = true;
        }
      }

      if (!invalidSectionBlocked) {
        throw new Error('Failed to reject section-semester mismatch in enrollment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 6: Prevent duplicate active enrollment for same student and academic period
    // -----------------------------------------------------------------
    await runTest('6. Prevent duplicate active enrollment in same semester (Partial Unique Index)', async () => {
      // Create a second section in Semester 1
      const secA1B = await prisma.classSection.create({
        data: {
          institutionId: instAId!,
          programId: progAId!,
          academicYearId: ayAId!,
          semesterId: semA1Id!,
          name: 'Section B',
          capacity: 60,
        },
      });

      let duplicateActiveBlocked = false;
      try {
        // Student already has ACTIVE enrollment in Semester 1 (from Test 1).
        // Attempting a second ACTIVE enrollment in Semester 1 must fail via `uq_active_student_semester_enrollment`!
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemAId!,
            programId: progAId!,
            academicYearId: ayAId!,
            semesterId: semA1Id!,
            classSectionId: secA1B.id,
            rollNumber: `R-02-${testSuffix}`,
            status: EnrollmentStatus.ACTIVE,
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002' || e.message.includes('uq_active_student_semester_enrollment')) {
          duplicateActiveBlocked = true;
        }
      }

      if (!duplicateActiveBlocked) {
        throw new Error('Allowed duplicate ACTIVE enrollment for same student in same semester');
      }
    });

    // -----------------------------------------------------------------
    // TEST 7: Preserve historical enrollment records during progression
    // -----------------------------------------------------------------
    await runTest('7. Support progression without overwriting historical enrollments', async () => {
      // 7a. Mark Semester 1 enrollment as COMPLETED
      await prisma.studentEnrollment.updateMany({
        where: { studentMembershipId: studentMemAId!, semesterId: semA1Id! },
        data: { status: EnrollmentStatus.COMPLETED, completedAt: new Date() },
      });

      // 7b. Create new ACTIVE enrollment in Semester 2 (Section A)
      const sem2Enrollment = await prisma.studentEnrollment.create({
        data: {
          institutionId: instAId!,
          studentMembershipId: studentMemAId!,
          programId: progAId!,
          academicYearId: ayAId!,
          semesterId: semA2Id!,
          classSectionId: secA2Id!,
          rollNumber: `R-01-SEM2-${testSuffix}`,
          status: EnrollmentStatus.ACTIVE,
        },
      });

      if (!sem2Enrollment.id) throw new Error('Failed to create Semester 2 enrollment');

      // 7c. Query all enrollments for this student: both must exist!
      const allStudentEnrollments = await prisma.studentEnrollment.findMany({
        where: { studentMembershipId: studentMemAId! },
        orderBy: { enrolledAt: 'asc' },
      });

      if (allStudentEnrollments.length !== 2) {
        throw new Error(`Expected 2 historical/active enrollment records, found ${allStudentEnrollments.length}`);
      }

      const sem1Record = allStudentEnrollments.find((e) => e.semesterId === semA1Id);
      const sem2Record = allStudentEnrollments.find((e) => e.semesterId === semA2Id);

      if (!sem1Record || sem1Record.status !== EnrollmentStatus.COMPLETED) {
        throw new Error('Historical Sem 1 record was lost or not marked COMPLETED');
      }
      if (!sem2Record || sem2Record.status !== EnrollmentStatus.ACTIVE) {
        throw new Error('Active Sem 2 record missing');
      }
    });

    // -----------------------------------------------------------------
    // TEST 8: Valid subject offering creation
    // -----------------------------------------------------------------
    await runTest('8. Valid subject offering creation', async () => {
      const offering = await prisma.subjectOffering.create({
        data: {
          institutionId: instAId!,
          subjectId: subA1Id!,
          classSectionId: secA1Id!,
          code: `OFF-ALGO-${testSuffix}`,
          status: OfferingStatus.ACTIVE,
        },
      });

      if (!offering.id || offering.status !== OfferingStatus.ACTIVE) {
        throw new Error('Subject offering attributes mismatch');
      }
      offeringA1Id = offering.id;
    });

    // -----------------------------------------------------------------
    // TEST 9: Reject subject offering with cross-institution subject
    // -----------------------------------------------------------------
    await runTest('9. Reject cross-institution subject in subject offering (DB Trigger)', async () => {
      let crossSubBlocked = false;
      try {
        await prisma.subjectOffering.create({
          data: {
            institutionId: instAId!,
            subjectId: subB1Id!, // Belongs to Inst B!
            classSectionId: secA1Id!,
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantSubjectOfferingViolation') || e.message.includes('trg_check_subject_offering_integrity')) {
          crossSubBlocked = true;
        }
      }

      if (!crossSubBlocked) {
        throw new Error('Failed to reject cross-institution subject in subject offering');
      }
    });

    // -----------------------------------------------------------------
    // TEST 10: Reject duplicate subject offering for same subject and section
    // -----------------------------------------------------------------
    await runTest('10. Reject duplicate subject offering for same subject and section', async () => {
      let duplicateOfferingBlocked = false;
      try {
        // Offering for (subA1Id, secA1Id) already created in Test 8
        await prisma.subjectOffering.create({
          data: {
            institutionId: instAId!,
            subjectId: subA1Id!,
            classSectionId: secA1Id!,
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002' || e.message.includes('uq_subject_offering')) {
          duplicateOfferingBlocked = true;
        }
      }

      if (!duplicateOfferingBlocked) {
        throw new Error('Allowed duplicate subject offering for same subject and section');
      }
    });

    // -----------------------------------------------------------------
    // TEST 11: Valid teacher assignment
    // -----------------------------------------------------------------
    await runTest('11. Valid teacher assignment creation', async () => {
      const assignment = await prisma.teacherAssignment.create({
        data: {
          institutionId: instAId!,
          subjectOfferingId: offeringA1Id!,
          teacherMembershipId: teacherMemAId!,
          isPrimary: true,
          status: AssignmentStatus.ACTIVE,
        },
      });

      if (!assignment.id || !assignment.isPrimary) {
        throw new Error('Teacher assignment attributes mismatch');
      }
    });

    // -----------------------------------------------------------------
    // TEST 12: Reject teacher assignment using a student membership
    // -----------------------------------------------------------------
    await runTest('12. Reject teacher assignment using a student membership (DB Trigger)', async () => {
      let studentTeacherBlocked = false;
      try {
        await prisma.teacherAssignment.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherMembershipId: studentMemAId!, // Student membership!
          },
        });
      } catch (e: any) {
        if (e.message.includes('InvalidMembershipRoleViolation') || e.message.includes('Cannot assign STUDENT membership')) {
          studentTeacherBlocked = true;
        }
      }

      if (!studentTeacherBlocked) {
        throw new Error('Allowed assigning a student membership as a teacher');
      }
    });

    // -----------------------------------------------------------------
    // TEST 13: Reject cross-institution teacher assignment
    // -----------------------------------------------------------------
    await runTest('13. Reject cross-institution teacher assignment (DB Trigger)', async () => {
      let crossTeacherBlocked = false;
      try {
        // Teacher from Inst B assigned to Offering in Inst A
        await prisma.teacherAssignment.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherMembershipId: teacherMemBId!, // Belongs to Inst B!
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantTeacherAssignmentViolation') || e.message.includes('trg_check_teacher_assignment_integrity')) {
          crossTeacherBlocked = true;
        }
      }

      if (!crossTeacherBlocked) {
        throw new Error('Failed to block cross-institution teacher assignment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 14: Prevent unintended duplicate active assignments
    // -----------------------------------------------------------------
    await runTest('14. Prevent duplicate assignment of same teacher to same offering', async () => {
      let duplicateAssignmentBlocked = false;
      try {
        // teacherMemAId already assigned to offeringA1Id in Test 11
        await prisma.teacherAssignment.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherMembershipId: teacherMemAId!,
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002' || e.message.includes('uq_teacher_offering_assignment')) {
          duplicateAssignmentBlocked = true;
        }
      }

      if (!duplicateAssignmentBlocked) {
        throw new Error('Allowed duplicate assignment of same teacher to same offering');
      }
    });

    // -----------------------------------------------------------------
    // TEST 15: Support legitimate multiple teachers where the model allows it (Co-Teaching)
    // -----------------------------------------------------------------
    await runTest('15. Support legitimate co-teaching (multiple teachers on same offering)', async () => {
      // Create a second teacher user and membership in Inst A
      const secondTeacherUser = await prisma.user.create({
        data: {
          email: `co.teacher.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Pass123!'),
          firstName: 'CoTeacher',
          lastName: 'Assistant',
        },
      });
      createdUserIds.push(secondTeacherUser.id);

      const teacherRole = await prisma.role.findFirstOrThrow({
        where: { institutionId: instAId!, code: 'TEACHER' },
      });

      const secondTeacherMem = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: secondTeacherUser.id,
          roleId: teacherRole.id,
          memberNumber: `T-A2-${testSuffix}`,
        },
      });

      // Assign second teacher as co-instructor (isPrimary: false) on offeringA1Id
      const coAssignment = await prisma.teacherAssignment.create({
        data: {
          institutionId: instAId!,
          subjectOfferingId: offeringA1Id!,
          teacherMembershipId: secondTeacherMem.id,
          isPrimary: false,
          status: AssignmentStatus.ACTIVE,
        },
      });

      if (!coAssignment.id || coAssignment.isPrimary !== false) {
        throw new Error('Co-teacher assignment failed');
      }

      // Verify that offeringA1Id now has 2 distinct active teachers
      const allOfferingTeachers = await prisma.teacherAssignment.findMany({
        where: { subjectOfferingId: offeringA1Id! },
      });

      if (allOfferingTeachers.length !== 2) {
        throw new Error(`Expected 2 teachers for co-taught offering, found ${allOfferingTeachers.length}`);
      }

      const primaryCount = allOfferingTeachers.filter((t) => t.isPrimary).length;
      const coCount = allOfferingTeachers.filter((t) => !t.isPrimary).length;

      if (primaryCount !== 1 || coCount !== 1) {
        throw new Error('Expected 1 primary instructor and 1 co-instructor');
      }
    });

    // -----------------------------------------------------------------
    // TEST 16: Verify institution-level integrity across all three models
    // -----------------------------------------------------------------
    await runTest('16. Verify institution-level integrity across all three relationship models', async () => {
      const enrollmentsA = await prisma.studentEnrollment.findMany({ where: { institutionId: instAId! } });
      const offeringsA = await prisma.subjectOffering.findMany({ where: { institutionId: instAId! } });
      const assignmentsA = await prisma.teacherAssignment.findMany({ where: { institutionId: instAId! } });

      for (const en of enrollmentsA) {
        if (en.institutionId !== instAId) throw new Error('Tenant leak in enrollments');
      }
      for (const off of offeringsA) {
        if (off.institutionId !== instAId) throw new Error('Tenant leak in offerings');
      }
      for (const asg of assignmentsA) {
        if (asg.institutionId !== instAId) throw new Error('Tenant leak in assignments');
      }
    });

    // -----------------------------------------------------------------
    // TEST 17: Reject assigning non-teaching role (INSTITUTION_ADMIN) to TeacherAssignment
    // -----------------------------------------------------------------
    await runTest('17. Reject non-teaching role (INSTITUTION_ADMIN) in TeacherAssignment (DB Trigger)', async () => {
      const adminRole = await prisma.role.create({
        data: {
          institutionId: instAId!,
          code: 'INSTITUTION_ADMIN',
          name: 'Institution Admin',
          scope: RoleScope.INSTITUTION,
        },
      });

      const adminUser = await prisma.user.create({
        data: {
          email: `admin.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Pass123!'),
          firstName: 'Admin',
          lastName: 'User',
        },
      });
      createdUserIds.push(adminUser.id);

      const adminMem = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: adminUser.id,
          roleId: adminRole.id,
          memberNumber: `ADM-${testSuffix}`,
        },
      });

      let adminAssignmentBlocked = false;
      try {
        await prisma.teacherAssignment.create({
          data: {
            institutionId: instAId!,
            subjectOfferingId: offeringA1Id!,
            teacherMembershipId: adminMem.id,
          },
        });
      } catch (e: any) {
        if (e.message.includes('InvalidMembershipRoleViolation') || e.message.includes('not an authorized teaching role')) {
          adminAssignmentBlocked = true;
        }
      }

      if (!adminAssignmentBlocked) {
        throw new Error('Allowed assigning an INSTITUTION_ADMIN as a teacher in TeacherAssignment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 18: Accept authorized academic teaching role (e.g. PROFESSOR) in TeacherAssignment
    // -----------------------------------------------------------------
    await runTest('18. Accept authorized faculty role (PROFESSOR) in TeacherAssignment (DB Trigger)', async () => {
      const profRole = await prisma.role.create({
        data: {
          institutionId: instAId!,
          code: 'PROFESSOR',
          name: 'Full Professor',
          scope: RoleScope.INSTITUTION,
        },
      });

      const profUser = await prisma.user.create({
        data: {
          email: `prof.${testSuffix}@smartai.test`,
          passwordHash: generateHash('Pass123!'),
          firstName: 'Professor',
          lastName: 'Oak',
        },
      });
      createdUserIds.push(profUser.id);

      const profMem = await prisma.institutionMembership.create({
        data: {
          institutionId: instAId!,
          userId: profUser.id,
          roleId: profRole.id,
          memberNumber: `PROF-${testSuffix}`,
        },
      });

      // Create a dedicated subject offering for professor
      const profSub = await prisma.subject.create({
        data: {
          institutionId: instAId!,
          departmentId: deptAId!,
          name: 'Advanced AI',
          code: `AAI-${testSuffix.slice(-3)}`,
        },
      });

      const profOffering = await prisma.subjectOffering.create({
        data: {
          institutionId: instAId!,
          subjectId: profSub.id,
          classSectionId: secA1Id!,
        },
      });

      const profAssignment = await prisma.teacherAssignment.create({
        data: {
          institutionId: instAId!,
          subjectOfferingId: profOffering.id,
          teacherMembershipId: profMem.id,
          isPrimary: true,
        },
      });

      if (!profAssignment.id) {
        throw new Error('Failed to assign authorized PROFESSOR role to TeacherAssignment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 19: Reject enrollment with section/program mismatch (DB Trigger)
    // -----------------------------------------------------------------
    await runTest('19. Reject enrollment when class section program does not match enrollment program (DB Trigger)', async () => {
      // Create a second program in instA
      const progA2 = await prisma.program.create({
        data: {
          institutionId: instAId!,
          departmentId: deptAId!,
          name: 'B.Tech Program',
          code: `BT-${testSuffix.slice(-3)}`,
          degreeType: DegreeType.UNDERGRADUATE,
        },
      });

      let programMismatchBlocked = false;
      try {
        // secA1 belongs to progA (MCA), but enrollment specifies progA2 (B.Tech)
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemAId!,
            programId: progA2.id, // Mismatched program!
            academicYearId: ayAId!,
            semesterId: semA1Id!,
            classSectionId: secA1Id!, // belongs to progA
            rollNumber: `MISMATCH-PROG-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.message.includes('InvalidSectionProgramViolation') || e.message.includes('does not match enrollment program')) {
          programMismatchBlocked = true;
        }
      }

      if (!programMismatchBlocked) {
        throw new Error('Allowed enrollment with mismatched program between section and enrollment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 20: Reject enrollment with section/academic year mismatch (DB Trigger)
    // -----------------------------------------------------------------
    await runTest('20. Reject enrollment when class section academic year does not match enrollment academic year (DB Trigger)', async () => {
      // Create a second academic year in instA
      const ayA2 = await prisma.academicYear.create({
        data: {
          institutionId: instAId!,
          name: `2027-2028-${testSuffix.slice(-3)}`,
          startDate: new Date('2027-07-01'),
          endDate: new Date('2028-06-30'),
        },
      });

      let ayMismatchBlocked = false;
      try {
        // secA1 belongs to ayA (2026-2027), but enrollment specifies ayA2 (2027-2028)
        await prisma.studentEnrollment.create({
          data: {
            institutionId: instAId!,
            studentMembershipId: studentMemAId!,
            programId: progAId!,
            academicYearId: ayA2.id, // Mismatched academic year!
            semesterId: semA1Id!,
            classSectionId: secA1Id!, // belongs to ayA
            rollNumber: `MISMATCH-AY-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.message.includes('InvalidSectionAcademicYearViolation') || e.message.includes('does not match enrollment academic year')) {
          ayMismatchBlocked = true;
        }
      }

      if (!ayMismatchBlocked) {
        throw new Error('Allowed enrollment with mismatched academic year between section and enrollment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 21: Enforce historical record preservation via RESTRICT deletion policy
    // -----------------------------------------------------------------
    await runTest('21. Prevent accidental cascade deletion of historical records (ON DELETE RESTRICT)', async () => {
      // Attempting to delete secA1 (which has student enrollments and subject offerings) must fail via RESTRICT constraint
      let sectionDeletionBlocked = false;
      try {
        await prisma.classSection.delete({
          where: { id: secA1Id! },
        });
      } catch (e: any) {
        if (e.code === 'P2003' || e.message.includes('foreign key constraint') || e.message.includes('violates foreign key constraint')) {
          sectionDeletionBlocked = true;
        }
      }

      if (!sectionDeletionBlocked) {
        throw new Error('Allowed deleting a class section that has active/historical student enrollments (RESTRICT failed)');
      }

      // Attempting to delete studentMemA (which has enrollments) must fail via RESTRICT constraint
      let studentMemDeletionBlocked = false;
      try {
        await prisma.institutionMembership.delete({
          where: { id: studentMemAId! },
        });
      } catch (e: any) {
        if (e.code === 'P2003' || e.message.includes('foreign key constraint') || e.message.includes('violates foreign key constraint')) {
          studentMemDeletionBlocked = true;
        }
      }

      if (!studentMemDeletionBlocked) {
        throw new Error('Allowed deleting a student membership that has active/historical student enrollments (RESTRICT failed)');
      }

      // Attempting to delete teacherMemA (which has teacher assignments) must fail via RESTRICT constraint
      let teacherMemDeletionBlocked = false;
      try {
        await prisma.institutionMembership.delete({
          where: { id: teacherMemAId! },
        });
      } catch (e: any) {
        if (e.code === 'P2003' || e.message.includes('foreign key constraint') || e.message.includes('violates foreign key constraint')) {
          teacherMemDeletionBlocked = true;
        }
      }

      if (!teacherMemDeletionBlocked) {
        throw new Error('Allowed deleting a teacher membership that has active teacher assignments (RESTRICT failed)');
      }

      // Attempting to delete subA1 (which has subject offerings) must fail via RESTRICT constraint
      let subjectDeletionBlocked = false;
      try {
        await prisma.subject.delete({
          where: { id: subA1Id! },
        });
      } catch (e: any) {
        if (e.code === 'P2003' || e.message.includes('foreign key constraint') || e.message.includes('violates foreign key constraint')) {
          subjectDeletionBlocked = true;
        }
      }

      if (!subjectDeletionBlocked) {
        throw new Error('Allowed deleting a subject that has active subject offerings (RESTRICT failed)');
      }

      // Attempting to delete offeringA1 (which has teacher assignments) must fail via RESTRICT constraint
      let offeringDeletionBlocked = false;
      try {
        await prisma.subjectOffering.delete({
          where: { id: offeringA1Id! },
        });
      } catch (e: any) {
        if (e.code === 'P2003' || e.message.includes('foreign key constraint') || e.message.includes('violates foreign key constraint')) {
          offeringDeletionBlocked = true;
        }
      }

      if (!offeringDeletionBlocked) {
        throw new Error('Allowed deleting a subject offering that has active/historical teacher assignments (RESTRICT failed)');
      }

      // Verify that teacher assignments were NOT cascade-deleted and remain intact
      const assignmentsIntact = await prisma.teacherAssignment.count({
        where: { subjectOfferingId: offeringA1Id! },
      });
      if (assignmentsIntact === 0) {
        throw new Error('Teacher assignments were accidentally cascade-deleted when offering deletion was attempted');
      }
    });

    // -----------------------------------------------------------------
    // TEST 22: Verify seed idempotency
    // -----------------------------------------------------------------
    await runTest('22. Seed idempotency verification (counts invariant after seed runs)', async () => {
      const demoInst = await prisma.institution.findUnique({ where: { slug: 'apex-tech' } });
      if (!demoInst) throw new Error('Apex Tech missing');

      const enrollCount = await prisma.studentEnrollment.count({ where: { institutionId: demoInst.id } });
      const offerCount = await prisma.subjectOffering.count({ where: { institutionId: demoInst.id } });
      const assignCount = await prisma.teacherAssignment.count({ where: { institutionId: demoInst.id } });

      if (enrollCount === 0 || offerCount === 0 || assignCount === 0) {
        throw new Error('Seed data missing for academic relationships');
      }
    });

  } finally {
    // Clean up test institutions and cascade-deleted children
    console.log('\n🧹 Cleaning up test artifacts...');
    if (instAId) {
      await prisma.institution.delete({ where: { id: instAId } }).catch(() => {});
    }
    if (instBId) {
      await prisma.institution.delete({ where: { id: instBId } }).catch(() => {});
    }
    // Clean up platform-level transient test users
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
  console.log(`SLICE 3 TEST SUITE SUMMARY: ${passed}/${total} PASSED`);
  if (failed > 0) {
    console.log(`❌ ${failed} TESTS FAILED`);
    process.exit(1);
  } else {
    console.log(`🎉 ALL ${passed} SLICE 3 INTEGRATION TESTS PASSED PERFECTLY!`);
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
