import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.$queryRawUnsafe<any[]>(
    'SELECT id, migration_name, checksum, finished_at, rolled_back_at, applied_steps_count FROM _prisma_migrations ORDER BY finished_at ASC'
  );
  console.log('MIGRATIONS IN _prisma_migrations:');
  console.table(rows);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
