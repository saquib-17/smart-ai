import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const seedUsers = await prisma.user.findMany({
    where: { email: { endsWith: '@smartai.internal' } },
  });
  console.log(`Intentional Seed Users count: ${seedUsers.length}`);

  const testUsers = await prisma.user.findMany({
    where: { email: { endsWith: '@smartai.test' } },
    include: { memberships: true },
  });
  console.log(`Orphaned Test Users count: ${testUsers.length}`);

  const testUsersWithMemberships = testUsers.filter((u) => u.memberships.length > 0);
  console.log(`Test users with active memberships: ${testUsersWithMemberships.length}`);

  if (testUsersWithMemberships.length > 0) {
    console.error('Warning: some test users have memberships attached!');
  } else {
    console.log('All test users are unattached orphan rows from prior test runs.');
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
