import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  try {
    const migration14File = path.resolve(
      __dirname,
      '../prisma/migrations/20261116233000_init_phase_3_auth_and_runtime_role/migration.sql'
    );
    const content = fs.readFileSync(migration14File, 'utf8');
    const computedHash = crypto.createHash('sha256').update(content).digest('hex');
    const expectedHash = '9b75a84f6b780c5313c86f25b05c29a0a9ef15bedbdfd2a820c6e2bef27bec7b';

    const dbRecord: Array<{ checksum: string }> = await prisma.$queryRawUnsafe(
      'SELECT checksum FROM _prisma_migrations WHERE migration_name = $1',
      '20261116233000_init_phase_3_auth_and_runtime_role'
    );

    const dbHash = dbRecord[0]?.checksum;

    console.log('Migration 14 Computed Hash: ', computedHash);
    console.log('Migration 14 Database Hash: ', dbHash);
    console.log('Migration 14 Expected Hash: ', expectedHash);

    if (computedHash !== expectedHash) {
      console.error('❌ FAIL: Migration 14 file hash does not match original applied checksum!');
      process.exit(1);
    }
    if (dbHash !== expectedHash) {
      console.error('❌ FAIL: Migration 14 database checksum does not match original applied checksum!');
      process.exit(1);
    }

    console.log('✅ PASS: Migration 14 original checksum is 100% preserved and verified.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
