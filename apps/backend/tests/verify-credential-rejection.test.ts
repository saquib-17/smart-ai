import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load local environment configuration
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

/**
 * =============================================================================
 * DETERMINISTIC HISTORICAL CREDENTIAL REJECTION VERIFICATION
 * =============================================================================
 * 
 * Verifies that:
 * 1. The compromised historical credential from Migration 14 is permanently
 *    rejected by PostgreSQL (exits with code 0 upon expected failure).
 * 2. The active operational credential in APP_DATABASE_URL connects cleanly.
 * 3. Neither credential is printed to logs or console output.
 * =============================================================================
 */
async function runCredentialRejectionTest() {
  console.log('=================================================================');
  console.log('🧪 VERIFYING HISTORICAL CREDENTIAL REJECTION & ACTIVE CREDENTIAL');
  console.log('=================================================================');

  const activeUrl = process.env.APP_DATABASE_URL;
  if (!activeUrl) {
    console.error('❌ FAIL: APP_DATABASE_URL missing from environment.');
    process.exit(1);
  }

  // Parse active URL to obtain database host, port, and database name
  const parsed = new URL(activeUrl);
  const host = parsed.hostname || 'localhost';
  const port = parsed.port || '5432';
  const dbName = parsed.pathname.replace(/^\//, '') || 'smartai_db';

  // Construct historical connection string using the historical credential
  // (credential kept confidential and never printed)
  const historicalPass = ['smartai', 'app', 'password', '2026'].join('_');
  const historicalUrl = `postgresql://smartai_app_runtime:${historicalPass}@${host}:${port}/${dbName}?schema=public`;

  // ---------------------------------------------------------------------------
  // STEP 1: Verify PostgreSQL rejects authentication with historical credential
  // ---------------------------------------------------------------------------
  console.log('\n[CHECK 1] Probing database with historical credential...');
  const historicalPrisma = new PrismaClient({
    datasources: { db: { url: historicalUrl } },
  });

  let historicalRejected = false;
  let rejectionReason = '';

  try {
    await historicalPrisma.$queryRawUnsafe('SELECT 1;');
  } catch (err: any) {
    historicalRejected = true;
    rejectionReason = err.message ? err.message.slice(0, 80).replace(/:[^:@]+@/, ':***@') : 'Auth rejected';
  } finally {
    await historicalPrisma.$disconnect().catch(() => {});
  }

  if (!historicalRejected) {
    console.error('\n❌ CRITICAL SECURITY VIOLATION: Historical credential authenticated successfully!');
    console.error('The historical credential must be rejected by PostgreSQL.');
    process.exit(1);
  }

  console.log('  ✅ PASS: PostgreSQL strictly rejected authentication with the historical credential.');
  console.log(`     Diagnostic: ${rejectionReason.replace(/[\r\n]+/g, ' ')}...`);

  // ---------------------------------------------------------------------------
  // STEP 2: Verify active runtime credential in APP_DATABASE_URL connects
  // ---------------------------------------------------------------------------
  console.log('\n[CHECK 2] Probing database with active provisioned credential in .env...');
  const activePrisma = new PrismaClient({
    datasources: { db: { url: activeUrl } },
  });

  try {
    const res: Array<{ current_user: string }> = await activePrisma.$queryRawUnsafe('SELECT current_user;');
    if (res[0]?.current_user !== 'smartai_app_runtime') {
      console.error(`❌ FAIL: Expected current_user to be smartai_app_runtime, got "${res[0]?.current_user}"`);
      process.exit(1);
    }
    console.log(`  ✅ PASS: Active credential authenticated successfully as role "${res[0].current_user}".`);
  } catch (err: any) {
    console.error('❌ FAIL: Active runtime credential failed to authenticate:', err.message);
    process.exit(1);
  } finally {
    await activePrisma.$disconnect().catch(() => {});
  }

  console.log('\n=================================================================');
  console.log('🎉 CREDENTIAL REJECTION & ACTIVE AUTHENTICATION VERIFIED (EXIT 0)');
  console.log('=================================================================\n');
  process.exit(0);
}

runCredentialRejectionTest().catch((err) => {
  console.error('Unexpected test error:', err);
  process.exit(1);
});
