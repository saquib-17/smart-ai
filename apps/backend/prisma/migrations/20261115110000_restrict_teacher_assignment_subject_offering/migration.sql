-- ==============================================================================
-- TARGETED CORRECTION: ENFORCE RESTRICT ON TEACHER ASSIGNMENTS -> SUBJECT OFFERINGS
-- Prevents accidental cascade-deletion of historical teacher assignments when a subject offering is deleted
-- ==============================================================================

ALTER TABLE "teacher_assignments" DROP CONSTRAINT IF EXISTS "teacher_assignments_subject_offering_id_fkey";

ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_subject_offering_id_fkey" 
    FOREIGN KEY ("subject_offering_id") REFERENCES "subject_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
