import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const query = `
    SELECT
      t.tgname AS trigger_name,
      c.relname AS table_name,
      p.proname AS function_name,
      pg_get_triggerdef(t.oid) AS definition
    FROM pg_trigger t
    JOIN pg_class c ON t.tgrelid = c.oid
    JOIN pg_proc p ON t.tgfoid = p.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND NOT t.tgisinternal
    ORDER BY c.relname, t.tgname;
  `;

  const rows = await prisma.$queryRawUnsafe<any[]>(query);
  console.log(`TOTAL USER TRIGGERS INSTALLED: ${rows.length}`);
  for (const r of rows) {
    console.log(`\n------------------------------------------------------------`);
    console.log(`Trigger:  ${r.trigger_name} ON ${r.table_name}`);
    console.log(`Function: ${r.function_name}`);
    console.log(`Def:      ${r.definition}`);
  }

  // Also query the source code of check_teacher_assignment_integrity and check_student_enrollment_integrity
  const funcs = await prisma.$queryRawUnsafe<any[]>(`
    SELECT proname, prosrc
    FROM pg_proc
    WHERE proname IN (
      'check_teacher_assignment_integrity',
      'check_student_enrollment_integrity',
      'check_subject_offering_integrity',
      'check_program_tenant_integrity',
      'check_semester_tenant_integrity',
      'check_class_section_tenant_integrity',
      'check_subject_tenant_integrity',
      'check_membership_role_tenant'
    );
  `);

  console.log('\n============================================================');
  console.log(`VERIFIED TRIGGER FUNCTIONS IN DATABASE: ${funcs.length}`);
  for (const f of funcs) {
    console.log(`\n>>> FUNCTION: ${f.proname}`);
    console.log(f.prosrc);
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
