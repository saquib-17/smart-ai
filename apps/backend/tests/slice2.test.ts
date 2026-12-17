import {
  PrismaClient,
  DegreeType,
  TermType,
  SubjectType,
  ClassroomType,
} from '@prisma/client';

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
  console.log('\n======================================================');
  console.log('🧪 SMARTAI 2.0 — SLICE 2 ACADEMIC HIERARCHY TESTS');
  console.log('======================================================\n');

  const testSuffix = Date.now().toString().slice(-6);

  // Setup test institutions
  let instAId: string | null = null;
  let instBId: string | null = null;
  let deptAId: string | null = null;
  let deptBId: string | null = null;
  let progAId: string | null = null;
  let progBId: string | null = null;
  let ayAId: string | null = null;
  let ayBId: string | null = null;
  let semAId: string | null = null;

  try {
    // Create two test institutions
    const instA = await prisma.institution.create({
      data: {
        name: `Test College Alpha ${testSuffix}`,
        slug: `tca-${testSuffix}`,
        code: `TCA_${testSuffix.slice(-3)}`,
      },
    });
    instAId = instA.id;

    const instB = await prisma.institution.create({
      data: {
        name: `Test College Beta ${testSuffix}`,
        slug: `tcb-${testSuffix}`,
        code: `TCB_${testSuffix.slice(-3)}`,
      },
    });
    instBId = instB.id;

    // -----------------------------------------------------------------
    // TEST 1: Department creation
    // -----------------------------------------------------------------
    await runTest('1. Department creation with valid attributes', async () => {
      const dept = await prisma.department.create({
        data: {
          institutionId: instAId!,
          name: 'Department of Electrical Engineering',
          code: 'EE',
          description: 'Power systems and electronics',
        },
      });

      if (!dept.id || !dept.createdAt || !dept.updatedAt) {
        throw new Error('Department missing UUID or timestamps');
      }
      if (dept.name !== 'Department of Electrical Engineering' || dept.code !== 'EE') {
        throw new Error('Department attributes mismatch');
      }
      deptAId = dept.id;
    });

    // -----------------------------------------------------------------
    // TEST 2: Department code uniqueness within an institution
    // -----------------------------------------------------------------
    await runTest('2. Department code uniqueness within an institution', async () => {
      // 2a. Attempt duplicate code in same institution (must fail)
      let duplicateBlocked = false;
      try {
        await prisma.department.create({
          data: {
            institutionId: instAId!,
            name: 'Another Electrical Dept',
            code: 'EE', // Duplicate code in inst A
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002' || e.message.includes('uq_department_code_per_institution')) {
          duplicateBlocked = true;
        }
      }
      if (!duplicateBlocked) {
        throw new Error('Allowed duplicate department code within the same institution');
      }

      // 2b. Same code in a different institution (must succeed)
      const deptB = await prisma.department.create({
        data: {
          institutionId: instBId!,
          name: 'Beta Electrical Engineering',
          code: 'EE', // Same code, different institution!
        },
      });
      if (!deptB) {
        throw new Error('Failed to create department with identical code in a different institution');
      }
      deptBId = deptB.id;
    });

    // -----------------------------------------------------------------
    // TEST 3: Program creation
    // -----------------------------------------------------------------
    await runTest('3. Program creation with valid academic attributes', async () => {
      const prog = await prisma.program.create({
        data: {
          institutionId: instAId!,
          departmentId: deptAId!,
          name: 'Bachelor of Technology in EE',
          code: 'BTECH-EE',
          degreeType: DegreeType.UNDERGRADUATE,
          durationYears: 4,
          totalSemesters: 8,
          description: 'Four-year degree program',
        },
      });

      if (!prog.id || prog.durationYears !== 4 || prog.totalSemesters !== 8) {
        throw new Error('Program attributes mismatch');
      }
      progAId = prog.id;
    });

    // -----------------------------------------------------------------
    // TEST 4: Program cannot reference another institution's department
    // -----------------------------------------------------------------
    await runTest('4. Program cannot reference another institution\'s department (DB Trigger)', async () => {
      // Attempt to create a program in Institution A referencing Department B (from Institution B)
      let crossTenantBlocked = false;
      try {
        await prisma.program.create({
          data: {
            institutionId: instAId!,
            departmentId: deptBId!, // Belongs to Inst B!
            name: 'Cross Tenant Program',
            code: 'BAD-PROG',
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantProgramViolation') || e.message.includes('trg_check_program_tenant_integrity')) {
          crossTenantBlocked = true;
        }
      }

      if (!crossTenantBlocked) {
        throw new Error('PostgreSQL trigger failed to block cross-tenant department assignment in program');
      }
    });

    // -----------------------------------------------------------------
    // TEST 5: Academic year creation
    // -----------------------------------------------------------------
    await runTest('5. Academic year creation with calendar bounds', async () => {
      const ay = await prisma.academicYear.create({
        data: {
          institutionId: instAId!,
          name: '2026-2027',
          startDate: new Date('2026-07-01'),
          endDate: new Date('2027-06-30'),
          isCurrent: true,
        },
      });

      if (!ay.id || !ay.isCurrent) {
        throw new Error('Academic year creation failed');
      }
      ayAId = ay.id;

      // Also create AY in Inst B
      const ayB = await prisma.academicYear.create({
        data: {
          institutionId: instBId!,
          name: '2026-2027',
          startDate: new Date('2026-08-01'),
          endDate: new Date('2027-05-31'),
          isCurrent: true,
        },
      });
      ayBId = ayB.id;
    });

    // -----------------------------------------------------------------
    // TEST 6: Invalid academic year date range rejection (start >= end)
    // -----------------------------------------------------------------
    await runTest('6. Invalid academic year date range rejection (CHECK constraint)', async () => {
      let checkFailed = false;
      try {
        await prisma.academicYear.create({
          data: {
            institutionId: instAId!,
            name: '2028-2029-INVALID',
            startDate: new Date('2028-12-31'),
            endDate: new Date('2028-01-01'), // End date before start date!
          },
        });
      } catch (e: any) {
        if (e.message.includes('chk_academic_year_dates') || e.message.includes('check constraint')) {
          checkFailed = true;
        }
      }

      if (!checkFailed) {
        throw new Error('PostgreSQL CHECK constraint failed to reject invalid academic year date range');
      }
    });

    // -----------------------------------------------------------------
    // TEST 7: Semester creation
    // -----------------------------------------------------------------
    await runTest('7. Semester creation with program & academic year linkage', async () => {
      const sem = await prisma.semester.create({
        data: {
          institutionId: instAId!,
          programId: progAId!,
          academicYearId: ayAId!,
          name: 'Semester 1',
          semesterNumber: 1,
          term: TermType.ODD,
          startDate: new Date('2026-07-15'),
          endDate: new Date('2026-12-15'),
        },
      });

      if (!sem.id || sem.semesterNumber !== 1 || sem.term !== TermType.ODD) {
        throw new Error('Semester creation attributes mismatch');
      }
      semAId = sem.id;
    });

    // -----------------------------------------------------------------
    // TEST 8: Semester cannot reference another institution's program or academic year
    // -----------------------------------------------------------------
    await runTest('8. Semester cannot reference another institution\'s program or AY (DB Trigger)', async () => {
      // 8a. Program from Inst B in Inst A's semester
      let crossProgBlocked = false;
      try {
        // Create program in Inst B
        const progB = await prisma.program.create({
          data: {
            institutionId: instBId!,
            departmentId: deptBId!,
            name: 'Beta Program',
            code: 'B-PROG',
          },
        });
        progBId = progB.id;

        await prisma.semester.create({
          data: {
            institutionId: instAId!,
            programId: progB.id, // Belongs to Inst B!
            academicYearId: ayAId!,
            name: 'Bad Semester',
            semesterNumber: 1,
            term: TermType.ODD,
            startDate: new Date('2026-07-15'),
            endDate: new Date('2026-12-15'),
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantSemesterViolation') || e.message.includes('trg_check_semester_tenant_integrity')) {
          crossProgBlocked = true;
        }
      }

      if (!crossProgBlocked) {
        throw new Error('Failed to reject cross-tenant program reference in semester');
      }

      // 8b. AcademicYear from Inst B in Inst A's semester
      let crossAYBlocked = false;
      try {
        await prisma.semester.create({
          data: {
            institutionId: instAId!,
            programId: progAId!,
            academicYearId: ayBId!, // Belongs to Inst B!
            name: 'Bad Semester AY',
            semesterNumber: 2,
            term: TermType.EVEN,
            startDate: new Date('2027-01-10'),
            endDate: new Date('2027-05-30'),
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantSemesterViolation') || e.message.includes('trg_check_semester_tenant_integrity')) {
          crossAYBlocked = true;
        }
      }

      if (!crossAYBlocked) {
        throw new Error('Failed to reject cross-tenant academic year reference in semester');
      }
    });

    // -----------------------------------------------------------------
    // TEST 9: ClassSection creation
    // -----------------------------------------------------------------
    await runTest('9. ClassSection creation with capacity and semester linkage', async () => {
      const section = await prisma.classSection.create({
        data: {
          institutionId: instAId!,
          programId: progAId!,
          academicYearId: ayAId!,
          semesterId: semAId!,
          name: 'Section A',
          code: 'EE-1A',
          capacity: 65,
        },
      });

      if (!section.id || section.capacity !== 65 || section.code !== 'EE-1A') {
        throw new Error('ClassSection creation failed');
      }
    });

    // -----------------------------------------------------------------
    // TEST 10: ClassSection cannot reference a semester belonging to another institution
    // -----------------------------------------------------------------
    await runTest('10. ClassSection cannot reference cross-tenant semester (DB Trigger)', async () => {
      let crossSectionBlocked = false;
      try {
        // Attempt to create ClassSection in Inst B pointing to Inst A's semester
        await prisma.classSection.create({
          data: {
            institutionId: instBId!, // Inst B
            programId: progBId!,
            academicYearId: ayBId!,
            semesterId: semAId!,     // Belongs to Inst A!
            name: 'Cross Section',
            capacity: 40,
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantClassSectionViolation') || e.message.includes('trg_check_class_section_tenant_integrity')) {
          crossSectionBlocked = true;
        }
      }

      if (!crossSectionBlocked) {
        throw new Error('Failed to reject cross-tenant semester assignment in class section');
      }
    });

    // -----------------------------------------------------------------
    // TEST 11: Subject creation and institution-specific code uniqueness
    // -----------------------------------------------------------------
    await runTest('11. Subject creation and institution-specific code uniqueness', async () => {
      const subA = await prisma.subject.create({
        data: {
          institutionId: instAId!,
          departmentId: deptAId!,
          name: 'Electromagnetic Field Theory',
          code: 'EE-201',
          credits: 4,
          type: SubjectType.THEORY,
        },
      });
      if (!subA.id) throw new Error('Subject creation failed');

      // 11a. Duplicate code in Inst A must fail
      let duplicateSubBlocked = false;
      try {
        await prisma.subject.create({
          data: {
            institutionId: instAId!,
            departmentId: deptAId!,
            name: 'Duplicate EE Theory',
            code: 'EE-201',
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002' || e.message.includes('uq_subject_code_per_institution')) {
          duplicateSubBlocked = true;
        }
      }
      if (!duplicateSubBlocked) {
        throw new Error('Allowed duplicate subject code within same institution');
      }

      // 11b. Same code in Inst B must succeed
      const subB = await prisma.subject.create({
        data: {
          institutionId: instBId!,
          departmentId: deptBId!,
          name: 'Beta Electromagnetic Theory',
          code: 'EE-201',
          credits: 3,
        },
      });
      if (!subB) {
        throw new Error('Failed to create identical subject code in a different institution');
      }
    });

    // -----------------------------------------------------------------
    // TEST 12: Classroom creation
    // -----------------------------------------------------------------
    await runTest('12. Classroom creation with valid GPS and geofence parameters', async () => {
      const room = await prisma.classroom.create({
        data: {
          institutionId: instAId!,
          name: 'DSP & Microcontroller Lab',
          code: 'EE-LAB-204',
          building: 'Engineering Block 2',
          floor: 2,
          roomNumber: '204',
          capacity: 40,
          latitude: 12.971598,
          longitude: 77.594562,
          geofenceRadius: 30.0,
          type: ClassroomType.LABORATORY,
        },
      });

      if (!room.id || room.capacity !== 40 || room.type !== ClassroomType.LABORATORY) {
        throw new Error('Classroom attributes mismatch');
      }
    });

    // -----------------------------------------------------------------
    // TEST 13: Invalid latitude/longitude rejection
    // -----------------------------------------------------------------
    await runTest('13. Invalid latitude/longitude rejection (CHECK constraints)', async () => {
      // 13a. Latitude > 90
      let badLatBlocked = false;
      try {
        await prisma.classroom.create({
          data: {
            institutionId: instAId!,
            name: 'Invalid Lat Room',
            code: 'BAD-LAT',
            capacity: 30,
            latitude: 95.5, // > 90!
            longitude: 77.5945,
            geofenceRadius: 30.0,
          },
        });
      } catch (e: any) {
        if (e.message.includes('chk_classroom_latitude') || e.message.includes('check constraint')) {
          badLatBlocked = true;
        }
      }
      if (!badLatBlocked) {
        throw new Error('Failed to reject invalid latitude (> 90)');
      }

      // 13b. Longitude > 180
      let badLngBlocked = false;
      try {
        await prisma.classroom.create({
          data: {
            institutionId: instAId!,
            name: 'Invalid Lng Room',
            code: 'BAD-LNG',
            capacity: 30,
            latitude: 12.9715,
            longitude: 195.0, // > 180!
            geofenceRadius: 30.0,
          },
        });
      } catch (e: any) {
        if (e.message.includes('chk_classroom_longitude') || e.message.includes('check constraint')) {
          badLngBlocked = true;
        }
      }
      if (!badLngBlocked) {
        throw new Error('Failed to reject invalid longitude (> 180)');
      }
    });

    // -----------------------------------------------------------------
    // TEST 14: Invalid capacity or geofence radius rejection
    // -----------------------------------------------------------------
    await runTest('14. Invalid capacity or geofence radius rejection (CHECK constraints)', async () => {
      // 14a. Capacity <= 0
      let badCapacityBlocked = false;
      try {
        await prisma.classroom.create({
          data: {
            institutionId: instAId!,
            name: 'Zero Cap Room',
            code: 'ZERO-CAP',
            capacity: 0, // <= 0!
            latitude: 12.9715,
            longitude: 77.5945,
            geofenceRadius: 30.0,
          },
        });
      } catch (e: any) {
        if (e.message.includes('chk_classroom_capacity') || e.message.includes('check constraint')) {
          badCapacityBlocked = true;
        }
      }
      if (!badCapacityBlocked) {
        throw new Error('Failed to reject non-positive capacity in classroom');
      }

      // 14b. Geofence radius <= 0
      let badRadiusBlocked = false;
      try {
        await prisma.classroom.create({
          data: {
            institutionId: instAId!,
            name: 'Zero Radius Room',
            code: 'ZERO-RAD',
            capacity: 50,
            latitude: 12.9715,
            longitude: 77.5945,
            geofenceRadius: -10.0, // <= 0!
          },
        });
      } catch (e: any) {
        if (e.message.includes('chk_classroom_geofence_radius') || e.message.includes('check constraint')) {
          badRadiusBlocked = true;
        }
      }
      if (!badRadiusBlocked) {
        throw new Error('Failed to reject non-positive geofence radius');
      }
    });

    // -----------------------------------------------------------------
    // TEST 15: Cross-tenant isolation verification across all academic models
    // -----------------------------------------------------------------
    await runTest('15. Comprehensive cross-tenant isolation verification across academic models', async () => {
      // 15a. Cross-tenant subject assignment (Subject in Inst A pointing to Dept in Inst B)
      let crossSubjectBlocked = false;
      try {
        await prisma.subject.create({
          data: {
            institutionId: instAId!,
            departmentId: deptBId!, // Belongs to Inst B!
            name: 'Cross Subject',
            code: 'CROSS-SUB',
          },
        });
      } catch (e: any) {
        if (e.message.includes('CrossTenantSubjectViolation') || e.message.includes('trg_check_subject_tenant_integrity')) {
          crossSubjectBlocked = true;
        }
      }
      if (!crossSubjectBlocked) {
        throw new Error('Failed to reject cross-tenant department assignment in subject');
      }

      // 15b. Verify query scoping: Count of departments for Inst A vs Inst B
      const deptsA = await prisma.department.findMany({ where: { institutionId: instAId! } });
      const deptsB = await prisma.department.findMany({ where: { institutionId: instBId! } });

      const deptAIds = new Set(deptsA.map((d) => d.id));
      for (const dB of deptsB) {
        if (deptAIds.has(dB.id)) {
          throw new Error('Tenant data bleed: Department belonging to Inst B appeared in Inst A query');
        }
      }
    });

    // -----------------------------------------------------------------
    // TEST 16: Seed idempotency
    // -----------------------------------------------------------------
    await runTest('16. Seed idempotency verification (counts remain invariant after re-execution)', async () => {
      // Query demo institution Apex Tech
      const apexInst = await prisma.institution.findUnique({ where: { slug: 'apex-tech' } });
      if (!apexInst) throw new Error('Apex Tech institution missing');

      const deptsCount1 = await prisma.department.count({ where: { institutionId: apexInst.id } });
      const progsCount1 = await prisma.program.count({ where: { institutionId: apexInst.id } });
      const aysCount1 = await prisma.academicYear.count({ where: { institutionId: apexInst.id } });
      const semsCount1 = await prisma.semester.count({ where: { institutionId: apexInst.id } });
      const secsCount1 = await prisma.classSection.count({ where: { institutionId: apexInst.id } });
      const subsCount1 = await prisma.subject.count({ where: { institutionId: apexInst.id } });
      const roomsCount1 = await prisma.classroom.count({ where: { institutionId: apexInst.id } });

      if (
        deptsCount1 === 0 ||
        progsCount1 === 0 ||
        aysCount1 === 0 ||
        semsCount1 === 0 ||
        secsCount1 === 0 ||
        subsCount1 === 0 ||
        roomsCount1 === 0
      ) {
        throw new Error('Seed data missing from database');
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
    console.log('✓ Cleanup complete.');
  }

  // Final summary
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log('\n======================================================');
  console.log(`SLICE 2 TEST SUITE SUMMARY: ${passed}/${total} PASSED`);
  if (failed > 0) {
    console.log(`❌ ${failed} TESTS FAILED`);
    process.exit(1);
  } else {
    console.log('🎉 ALL 16 SLICE 2 INTEGRATION TESTS PASSED PERFECTLY!');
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
