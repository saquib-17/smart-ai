import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const query = `
    SELECT
      tc.table_name,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name,
      rc.delete_rule,
      rc.update_rule,
      tc.constraint_name
    FROM information_schema.table_constraints AS tc
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.referential_constraints AS rc
      ON tc.constraint_name = rc.constraint_name
      AND tc.table_schema = rc.constraint_schema
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.table_name IN (
      'student_enrollments',
      'subject_offerings',
      'teacher_assignments',
      'institution_memberships',
      'academic_years',
      'semesters',
      'class_sections',
      'programs',
      'subjects'
    )
    ORDER BY tc.table_name, kcu.column_name;
  `;

  const rows = await prisma.$queryRawUnsafe<any[]>(query);
  console.log(`TOTAL FOREIGN KEYS INSPECTED: ${rows.length}`);
  console.table(rows);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
