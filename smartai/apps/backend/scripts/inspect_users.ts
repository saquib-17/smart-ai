import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      createdAt: true,
      memberships: {
        select: {
          id: true,
          institutionId: true,
          role: { select: { code: true } },
          institution: { select: { code: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  console.log(`TOTAL USERS IN DATABASE: ${users.length}`);
  for (const u of users) {
    const mems = u.memberships.map((m) => `${m.institution.code}:${m.role.code}`).join(', ');
    console.log(`- ${u.email} | Name: ${u.firstName} ${u.lastName} | Created: ${u.createdAt.toISOString()} | Memberships: [${mems || 'NONE'}]`);
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
