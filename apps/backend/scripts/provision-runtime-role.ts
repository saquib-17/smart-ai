import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

// Load existing environment configuration
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

/**
 * =============================================================================
 * SMARTAI 2.0 — RUNTIME DATABASE ROLE PROVISIONING & ROTATION UTILITY
 * =============================================================================
 * 
 * Purpose:
 *   Provisions and rotates credentials for the dedicated non-superuser login
 *   role `smartai_app_runtime` outside of version-controlled migration files.
 * 
 * Required Administrative Privileges:
 *   - The connection specified in DATABASE_URL must have the `CREATEROLE` or
 *     `SUPERUSER` privilege in PostgreSQL.
 *   - Must have permissions to administer the `smartai_app_user` and
 *     `smartai_platform_admin` group roles (`ADMIN OPTION` or `SUPERUSER`).
 *   - Must have `USAGE` and `GRANT` permissions on schemas `public` and `smartai_internal`.
 * 
 * Security Guarantees:
 *   - Generates 256 bits of cryptographic entropy (crypto.randomBytes(32)).
 *   - Strict input validation (/^[a-f0-9]{64}$/i) and PostgreSQL format(%I, %L)
 *     escaping to guarantee defense-in-depth against SQL injection.
 *   - Never prints, logs, or transmits plaintext credentials.
 *   - Safely updates only APP_DATABASE_URL in the local Git-ignored .env file.
 *   - Verifies the connection and asserts that privilege isolation is active.
 * =============================================================================
 */
async function main() {
  const adminDbUrl = process.env.DATABASE_URL;
  if (!adminDbUrl) {
    throw new Error('DATABASE_URL (admin connection) is required to provision the runtime role.');
  }

  // Parse admin URL to obtain connection host, port, db name (sanitizing logs)
  const adminUrlParsed = new URL(adminDbUrl);
  const host = adminUrlParsed.hostname || 'localhost';
  const port = adminUrlParsed.port || '5432';
  const dbName = adminUrlParsed.pathname.replace(/^\//, '') || 'smartai_db';

  console.log(`[PROVISION] Connecting via administrator account to database "${dbName}" on ${host}:${port}...`);

  const adminPrisma = new PrismaClient({
    datasources: {
      db: { url: adminDbUrl },
    },
  });

  try {
    // 1. Generate strong 256-bit (64-char hex) random credential
    const newPassword = crypto.randomBytes(32).toString('hex');

    // Strict validation of the generated token format before query construction
    if (!/^[a-f0-9]{64}$/i.test(newPassword)) {
      throw new Error('Generated credential failed entropy format validation.');
    }

    // 2. Safely create or alter role using format(%I, %L) within a PL/pgSQL block
    // PostgreSQL DDL utility statements do not support wire-protocol bind parameters ($1).
    // Using PostgreSQL's built-in format() with %I (quote_ident) and %L (quote_literal)
    // provides parameterized-equivalent literal escaping for role operations.
    await adminPrisma.$executeRawUnsafe(`
      DO $$
      DECLARE
        v_role text := 'smartai_app_runtime';
        v_pass text := '${newPassword}';
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = v_role) THEN
          EXECUTE format('CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT;', v_role, v_pass);
        ELSE
          EXECUTE format('ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE;', v_role, v_pass);
        END IF;
      END
      $$;
    `);

    // 3. Ensure role memberships and schema privileges are intact (atomic statements)
    await adminPrisma.$executeRawUnsafe('GRANT smartai_app_user TO smartai_app_runtime;');
    await adminPrisma.$executeRawUnsafe('REVOKE smartai_platform_admin FROM smartai_app_runtime;');
    await adminPrisma.$executeRawUnsafe('GRANT USAGE ON SCHEMA public TO smartai_app_runtime;');
    await adminPrisma.$executeRawUnsafe('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO smartai_app_runtime;');
    await adminPrisma.$executeRawUnsafe('REVOKE ALL ON SCHEMA smartai_internal FROM smartai_app_runtime;');

    console.log('[PROVISION] Database role privileges and credentials successfully applied in PostgreSQL.');

    // 4. Update local .env file safely
    const newAppDbUrl = `postgresql://smartai_app_runtime:${newPassword}@${host}:${port}/${dbName}?schema=public`;

    if (fs.existsSync(envPath)) {
      let envContent = fs.readFileSync(envPath, 'utf8');
      if (envContent.includes('APP_DATABASE_URL=')) {
        envContent = envContent.replace(
          /APP_DATABASE_URL=.*/,
          `APP_DATABASE_URL="${newAppDbUrl}"`
        );
      } else {
        envContent += `\nAPP_DATABASE_URL="${newAppDbUrl}"\n`;
      }
      fs.writeFileSync(envPath, envContent, 'utf8');
      console.log('[PROVISION] Updated APP_DATABASE_URL in local .env file.');
    } else {
      console.warn('[PROVISION] Warning: .env file not found. Set APP_DATABASE_URL in your environment.');
    }

    // 5. Verify the new connection and role permissions as smartai_app_runtime
    console.log('[VERIFY] Verifying connection using the newly configured runtime credential...');
    const runtimePrisma = new PrismaClient({
      datasources: {
        db: { url: newAppDbUrl },
      },
    });

    try {
      const userRes: Array<{ current_user: string }> = await runtimePrisma.$queryRawUnsafe(
        'SELECT current_user;'
      );
      if (userRes[0]?.current_user !== 'smartai_app_runtime') {
        throw new Error(`Expected current_user to be smartai_app_runtime, got ${userRes[0]?.current_user}`);
      }
      console.log('[VERIFY] Successfully authenticated as non-superuser role: smartai_app_runtime.');

      // Verify that access to smartai_internal is blocked
      let secretsBlocked = false;
      try {
        await runtimePrisma.$queryRawUnsafe('SELECT * FROM smartai_internal.system_secrets LIMIT 1;');
      } catch (err: any) {
        if (err.message && (err.message.includes('permission denied') || err.message.includes('42501'))) {
          secretsBlocked = true;
        }
      }

      if (!secretsBlocked) {
        throw new Error('SECURITY VIOLATION: smartai_app_runtime was able to access smartai_internal.system_secrets!');
      }
      console.log('[VERIFY] Verified security isolation: Access to smartai_internal is strictly denied.');

    } finally {
      await runtimePrisma.$disconnect();
    }

    console.log('[SUCCESS] Runtime database credential provisioning and verification completed successfully.');
  } finally {
    await adminPrisma.$disconnect();
  }
}

main().catch((err) => {
  // Never expose connection strings or credentials in error messages
  const sanitizedMsg = err.message ? err.message.replace(/:[^:@]+@/, ':***@') : 'Unknown error';
  console.error('[ERROR] Failed to provision runtime role:', sanitizedMsg);
  process.exit(1);
});
