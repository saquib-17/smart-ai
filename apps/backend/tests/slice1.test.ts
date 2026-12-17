import { PrismaClient, RoleScope, UserStatus, MembershipStatus } from '@prisma/client';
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
  console.log('🧪 SMARTAI 2.0 — SLICE 1 AUDIT & INTEGRATION TESTS');
  console.log('======================================================\n');

  const testSuffix = Date.now().toString().slice(-6);
  const testEmail1 = `user.alpha.${testSuffix}@smartai.test`;
  const testEmail2 = `user.beta.${testSuffix}@smartai.test`;
  const inst1Code = `T1_${testSuffix.slice(-3)}`;
  const inst1Slug = `test-inst-1-${testSuffix}`;
  const inst2Code = `T2_${testSuffix.slice(-3)}`;
  const inst2Slug = `test-inst-2-${testSuffix}`;

  let createdUserId1: string | null = null;
  let createdUserId2: string | null = null;
  let createdInstId1: string | null = null;
  let createdInstId2: string | null = null;
  let createdRoleId1: string | null = null;
  let createdRoleId2: string | null = null;
  let createdAltRoleIdInInst1: string | null = null;

  try {
    // -----------------------------------------------------------------
    // TEST 1: User creation with valid attributes
    // -----------------------------------------------------------------
    await runTest('1. User creation with valid attributes', async () => {
      const user = await prisma.user.create({
        data: {
          email: testEmail1.toLowerCase(),
          passwordHash: generateHash('Password123!'),
          firstName: 'Alpha',
          lastName: 'Tester',
          phone: '+919999900001',
          status: UserStatus.ACTIVE,
          isEmailVerified: true,
          isSuperAdmin: false,
        },
      });

      if (!user.id || !user.createdAt || !user.updatedAt) {
        throw new Error('User was created without expected timestamp or UUID properties');
      }
      if (user.email !== testEmail1.toLowerCase() || user.status !== UserStatus.ACTIVE) {
        throw new Error('User attributes do not match input data');
      }
      createdUserId1 = user.id;
    });

    // -----------------------------------------------------------------
    // TEST 2: Email uniqueness enforcement (exact duplicate)
    // -----------------------------------------------------------------
    await runTest('2. Email uniqueness enforcement', async () => {
      let threwError = false;
      try {
        await prisma.user.create({
          data: {
            email: testEmail1.toLowerCase(), // Duplicate email
            passwordHash: generateHash('DifferentPassword!'),
            firstName: 'Duplicate',
            lastName: 'User',
          },
        });
      } catch (e: any) {
        threwError = true;
        if (e.code !== 'P2002') {
          throw new Error(`Expected Prisma code P2002, got ${e.code}: ${e.message}`);
        }
      }

      if (!threwError) {
        throw new Error('Duplicate email creation succeeded when it should have been rejected');
      }
    });

    // -----------------------------------------------------------------
    // TEST 3: Institution creation with unique code and slug
    // -----------------------------------------------------------------
    await runTest('3. Institution creation with unique code and slug', async () => {
      const inst1 = await prisma.institution.create({
        data: {
          name: `Test Institute One ${testSuffix}`,
          slug: inst1Slug,
          code: inst1Code,
          emailDomain: 'test1.edu',
          city: 'Bangalore',
          state: 'Karnataka',
          isActive: true,
        },
      });
      createdInstId1 = inst1.id;

      // Duplicate slug test
      let duplicateSlugRejected = false;
      try {
        await prisma.institution.create({
          data: {
            name: 'Another Institute',
            slug: inst1Slug, // duplicate slug
            code: `DIFF_${testSuffix.slice(-3)}`,
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002') {
          duplicateSlugRejected = true;
        }
      }
      if (!duplicateSlugRejected) {
        throw new Error('Failed to reject duplicate institution slug');
      }

      // Duplicate code test
      let duplicateCodeRejected = false;
      try {
        await prisma.institution.create({
          data: {
            name: 'Yet Another Institute',
            slug: `unique-slug-${testSuffix}`,
            code: inst1Code, // duplicate code
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002') {
          duplicateCodeRejected = true;
        }
      }
      if (!duplicateCodeRejected) {
        throw new Error('Failed to reject duplicate institution code');
      }
    });

    // -----------------------------------------------------------------
    // TEST 4: InstitutionMembership creation connecting user, institution, and role
    // -----------------------------------------------------------------
    await runTest('4. InstitutionMembership creation connecting user, institution, and role', async () => {
      if (!createdInstId1 || !createdUserId1) {
        throw new Error('Prerequisites missing from previous tests');
      }

      // Create an institution-scoped TEACHER role in Institution 1
      const role1 = await prisma.role.create({
        data: {
          institutionId: createdInstId1,
          code: 'TEACHER',
          name: 'Faculty Teacher',
          scope: RoleScope.INSTITUTION,
        },
      });
      createdRoleId1 = role1.id;

      const membership = await prisma.institutionMembership.create({
        data: {
          institutionId: createdInstId1,
          userId: createdUserId1,
          roleId: role1.id,
          memberNumber: `MEM1-${testSuffix}`,
          status: MembershipStatus.ACTIVE,
        },
        include: {
          user: true,
          institution: true,
          role: true,
        },
      });

      if (membership.user.id !== createdUserId1) {
        throw new Error('Membership user relation failed');
      }
      if (membership.institution.id !== createdInstId1) {
        throw new Error('Membership institution relation failed');
      }
      if (membership.role.id !== role1.id) {
        throw new Error('Membership role relation failed');
      }
    });

    // -----------------------------------------------------------------
    // TEST 5: User having memberships across two distinct institutions
    // -----------------------------------------------------------------
    await runTest('5. User having memberships across two distinct institutions', async () => {
      if (!createdInstId1 || !createdUserId1) {
        throw new Error('Prerequisites missing');
      }

      // Create Institution 2
      const inst2 = await prisma.institution.create({
        data: {
          name: `Test Institute Two ${testSuffix}`,
          slug: inst2Slug,
          code: inst2Code,
          emailDomain: 'test2.edu',
        },
      });
      createdInstId2 = inst2.id;

      // Create Role in Institution 2
      const role2 = await prisma.role.create({
        data: {
          institutionId: createdInstId2,
          code: 'STUDENT',
          name: 'Enrolled Student',
          scope: RoleScope.INSTITUTION,
        },
      });
      createdRoleId2 = role2.id;

      // Create second membership for SAME user in Institution 2
      await prisma.institutionMembership.create({
        data: {
          institutionId: createdInstId2,
          userId: createdUserId1,
          roleId: role2.id,
          memberNumber: `MEM2-${testSuffix}`,
          status: MembershipStatus.ACTIVE,
        },
      });

      // Query all memberships for user
      const userMemberships = await prisma.institutionMembership.findMany({
        where: { userId: createdUserId1 },
        include: { institution: true },
      });

      if (userMemberships.length !== 2) {
        throw new Error(`Expected 2 memberships across institutions, found ${userMemberships.length}`);
      }

      const instIds = new Set(userMemberships.map((m) => m.institutionId));
      if (instIds.size !== 2) {
        throw new Error('Memberships are not associated with distinct institutions');
      }
    });

    // -----------------------------------------------------------------
    // TEST 6: User having different roles in different institutions
    // -----------------------------------------------------------------
    await runTest('6. User having different roles in different institutions', async () => {
      if (!createdUserId1 || !createdInstId1 || !createdInstId2) {
        throw new Error('Prerequisites missing');
      }

      const mem1 = await prisma.institutionMembership.findFirst({
        where: { userId: createdUserId1, institutionId: createdInstId1 },
        include: { role: true },
      });

      const mem2 = await prisma.institutionMembership.findFirst({
        where: { userId: createdUserId1, institutionId: createdInstId2 },
        include: { role: true },
      });

      if (!mem1 || !mem2) {
        throw new Error('Missing one or both memberships');
      }

      if (mem1.role.code !== 'TEACHER') {
        throw new Error(`Expected role in Inst 1 to be TEACHER, got ${mem1.role.code}`);
      }
      if (mem2.role.code !== 'STUDENT') {
        throw new Error(`Expected role in Inst 2 to be STUDENT, got ${mem2.role.code}`);
      }
      if (mem1.roleId === mem2.roleId) {
        throw new Error('Roles across the two institutions should be distinct role records');
      }
    });

    // -----------------------------------------------------------------
    // TEST 7: Cross-Tenant Role Integrity Enforcement (Database Trigger)
    // -----------------------------------------------------------------
    await runTest('7. Reject cross-tenant assignment of institution-specific role (DB Trigger)', async () => {
      if (!createdInstId1 || !createdInstId2 || !createdRoleId1) {
        throw new Error('Prerequisites missing');
      }

      // Create a second user for this test
      const user2 = await prisma.user.create({
        data: {
          email: testEmail2.toLowerCase(),
          passwordHash: generateHash('Password123!'),
          firstName: 'Beta',
          lastName: 'Tester',
        },
      });
      createdUserId2 = user2.id;

      // Attempt direct assignment of role from Inst 1 to a membership in Inst 2
      // This MUST be blocked by PostgreSQL trigger `trg_check_membership_role_tenant`
      let dbTriggerBlocked = false;
      try {
        await prisma.institutionMembership.create({
          data: {
            institutionId: createdInstId2, // Institution 2
            userId: user2.id,
            roleId: createdRoleId1,        // Role belonging to Institution 1!
          },
        });
      } catch (err: any) {
        if (err.message.includes('CrossTenantRoleViolation') || err.message.includes('trg_check_membership_role_tenant')) {
          dbTriggerBlocked = true;
        }
      }

      if (!dbTriggerBlocked) {
        throw new Error('PostgreSQL trigger failed to block cross-tenant role assignment');
      }
    });

    // -----------------------------------------------------------------
    // TEST 8: Enforce Single Membership per Institution per User
    // -----------------------------------------------------------------
    await runTest('8. Enforce single membership per user per institution (even with different roles)', async () => {
      if (!createdInstId1 || !createdUserId1) {
        throw new Error('Prerequisites missing');
      }

      // Create a second distinct role in Institution 1 (e.g. STUDENT)
      const altRole = await prisma.role.create({
        data: {
          institutionId: createdInstId1,
          code: 'STUDENT',
          name: 'Student Role in Inst 1',
          scope: RoleScope.INSTITUTION,
        },
      });
      createdAltRoleIdInInst1 = altRole.id;

      // User 1 already has a membership in Inst 1 (with TEACHER role)
      // Attempting to create a second membership in Inst 1 for User 1 with STUDENT role MUST fail!
      let duplicateMembershipBlocked = false;
      try {
        await prisma.institutionMembership.create({
          data: {
            institutionId: createdInstId1,
            userId: createdUserId1,
            roleId: altRole.id, // Different role!
            memberNumber: `ALT-NUM-${testSuffix}`,
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002') {
          duplicateMembershipBlocked = true;
        }
      }

      if (!duplicateMembershipBlocked) {
        throw new Error('Allowed duplicate membership record for same user in same institution');
      }
    });

    // -----------------------------------------------------------------
    // TEST 9: Different users can have different roles in the same institution
    // -----------------------------------------------------------------
    await runTest('9. Different users can have different roles in the same institution', async () => {
      if (!createdInstId1 || !createdUserId2 || !createdAltRoleIdInInst1) {
        throw new Error('Prerequisites missing');
      }

      // User 2 joins Inst 1 with STUDENT role (while User 1 is TEACHER in Inst 1)
      const user2Membership = await prisma.institutionMembership.create({
        data: {
          institutionId: createdInstId1,
          userId: createdUserId2,
          roleId: createdAltRoleIdInInst1,
          memberNumber: `STU-USER2-${testSuffix}`,
        },
      });

      if (!user2Membership) {
        throw new Error('Failed to create membership for second user in same institution');
      }

      const memCount = await prisma.institutionMembership.count({
        where: { institutionId: createdInstId1 },
      });

      if (memCount !== 2) {
        throw new Error(`Expected exactly 2 distinct members in Institution 1, found ${memCount}`);
      }
    });

    // -----------------------------------------------------------------
    // TEST 10: Composite constraints validation (member_number uniqueness partitioned by tenant)
    // -----------------------------------------------------------------
    await runTest('10. Composite constraints validation (member_number uniqueness partitioned by tenant)', async () => {
      if (!createdInstId1 || !createdInstId2 || !createdUserId2 || !createdRoleId2) {
        throw new Error('Prerequisites missing');
      }

      // User 2 joins Inst 2 with a memberNumber that matches User 1's memberNumber in Inst 1 (`MEM1-${testSuffix}`)
      // This MUST be allowed because they are in DIFFERENT institutions!
      const user2InInst2 = await prisma.institutionMembership.create({
        data: {
          institutionId: createdInstId2,
          userId: createdUserId2,
          roleId: createdRoleId2,
          memberNumber: `MEM1-${testSuffix}`, // Matches Inst 1's number, but here in Inst 2!
        },
      });

      if (!user2InInst2) {
        throw new Error('Tenant partition failed for memberNumber across institutions');
      }
    });

    // -----------------------------------------------------------------
    // TEST 11: Case-Insensitive Email Uniqueness Enforcement (Database Index)
    // -----------------------------------------------------------------
    await runTest('11. Case-insensitive email uniqueness enforcement (PostgreSQL index)', async () => {
      // testEmail1 was registered in lowercase. Attempt to register uppercase version
      const upperEmail = testEmail1.toUpperCase();
      let caseInsensitiveBlocked = false;

      try {
        await prisma.user.create({
          data: {
            email: upperEmail,
            passwordHash: generateHash('AnotherPassword!'),
            firstName: 'Case',
            lastName: 'Tester',
          },
        });
      } catch (e: any) {
        if (e.code === 'P2002' || e.message.includes('idx_users_email_lower') || e.message.includes('unique constraint')) {
          caseInsensitiveBlocked = true;
        }
      }

      if (!caseInsensitiveBlocked) {
        throw new Error('Failed to enforce case-insensitive email uniqueness at the database level');
      }
    });

    // -----------------------------------------------------------------
    // TEST 12: Super Admin privilege separation (platform user without tenant membership)
    // -----------------------------------------------------------------
    await runTest('12. Super Admin privilege separation (platform user without tenant membership)', async () => {
      const superAdmin = await prisma.user.findUnique({
        where: { email: 'superadmin@smartai.internal' },
        include: { memberships: true },
      });

      if (!superAdmin) {
        throw new Error('Super Admin user not found in database');
      }

      if (!superAdmin.isSuperAdmin) {
        throw new Error('User superadmin@smartai.internal has isSuperAdmin === false');
      }

      if (superAdmin.memberships.length !== 0) {
        throw new Error(
          `Super Admin should exist cleanly without mandatory tenant memberships, but found ${superAdmin.memberships.length} memberships`
        );
      }
    });

  } finally {
    // Clean up test-created transient records
    console.log('\n🧹 Cleaning up test artifacts...');
    if (createdInstId1) {
      await prisma.institution.delete({ where: { id: createdInstId1 } }).catch(() => {});
    }
    if (createdInstId2) {
      await prisma.institution.delete({ where: { id: createdInstId2 } }).catch(() => {});
    }
    if (createdUserId1) {
      await prisma.user.delete({ where: { id: createdUserId1 } }).catch(() => {});
    }
    if (createdUserId2) {
      await prisma.user.delete({ where: { id: createdUserId2 } }).catch(() => {});
    }
    console.log('✓ Cleanup complete.');
  }

  // Final summary
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log('\n======================================================');
  console.log(`AUDIT TEST SUITE SUMMARY: ${passed}/${total} PASSED`);
  if (failed > 0) {
    console.log(`❌ ${failed} TESTS FAILED`);
    process.exit(1);
  } else {
    console.log('🎉 ALL 12 AUDIT & INTEGRATION TESTS PASSED PERFECTLY!');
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
