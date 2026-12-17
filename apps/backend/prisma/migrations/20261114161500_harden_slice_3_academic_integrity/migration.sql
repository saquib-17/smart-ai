-- ==============================================================================
-- PHASE 2 — SLICE 3 FINAL INTEGRITY AUDIT & HARDENING MIGRATION
-- 1. Historical Integrity: Update Foreign Key Deletion Policies from CASCADE to RESTRICT
-- 2. Multi-Level Academic Consistency Triggers (Section/Semester/Program/Year)
-- 3. Teaching Role Whitelist Enforcement Trigger (Reject STUDENT & INSTITUTION_ADMIN)
-- ==============================================================================

-- 1. Foreign Key Constraints: Change to RESTRICT to protect historical academic records
ALTER TABLE "student_enrollments" DROP CONSTRAINT IF EXISTS "student_enrollments_student_membership_id_fkey";
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_student_membership_id_fkey" 
    FOREIGN KEY ("student_membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "student_enrollments" DROP CONSTRAINT IF EXISTS "student_enrollments_program_id_fkey";
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_program_id_fkey" 
    FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "student_enrollments" DROP CONSTRAINT IF EXISTS "student_enrollments_academic_year_id_fkey";
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_academic_year_id_fkey" 
    FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "student_enrollments" DROP CONSTRAINT IF EXISTS "student_enrollments_semester_id_fkey";
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_semester_id_fkey" 
    FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "student_enrollments" DROP CONSTRAINT IF EXISTS "student_enrollments_class_section_id_fkey";
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_class_section_id_fkey" 
    FOREIGN KEY ("class_section_id") REFERENCES "class_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "subject_offerings" DROP CONSTRAINT IF EXISTS "subject_offerings_subject_id_fkey";
ALTER TABLE "subject_offerings" ADD CONSTRAINT "subject_offerings_subject_id_fkey" 
    FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "subject_offerings" DROP CONSTRAINT IF EXISTS "subject_offerings_class_section_id_fkey";
ALTER TABLE "subject_offerings" ADD CONSTRAINT "subject_offerings_class_section_id_fkey" 
    FOREIGN KEY ("class_section_id") REFERENCES "class_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "teacher_assignments" DROP CONSTRAINT IF EXISTS "teacher_assignments_teacher_membership_id_fkey";
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_teacher_membership_id_fkey" 
    FOREIGN KEY ("teacher_membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2. Enhanced Trigger for StudentEnrollment: Complete 4-level hierarchy and tenant consistency
CREATE OR REPLACE FUNCTION check_student_enrollment_integrity()
RETURNS TRIGGER AS $$
DECLARE
    mem_inst_id UUID;
    mem_role_code VARCHAR(64);
    prog_inst_id UUID;
    ay_inst_id UUID;
    sem_inst_id UUID;
    sem_prog_id UUID;
    sem_ay_id UUID;
    sec_inst_id UUID;
    sec_prog_id UUID;
    sec_ay_id UUID;
    sec_sem_id UUID;
BEGIN
    -- 1. Check student membership institution and role
    SELECT im.institution_id, r.code INTO mem_inst_id, mem_role_code
    FROM institution_memberships im
    JOIN roles r ON im.role_id = r.id
    WHERE im.id = NEW.student_membership_id;

    IF mem_inst_id IS NOT NULL AND mem_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: Student membership % belongs to institution %, not enrollment institution %',
            NEW.student_membership_id, mem_inst_id, NEW.institution_id;
    END IF;

    IF mem_role_code <> 'STUDENT' THEN
        RAISE EXCEPTION 'InvalidMembershipRoleViolation: Membership % does not have a STUDENT role (found role: %)',
            NEW.student_membership_id, mem_role_code;
    END IF;

    -- 2. Check program institution
    SELECT institution_id INTO prog_inst_id FROM programs WHERE id = NEW.program_id;
    IF prog_inst_id IS NOT NULL AND prog_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: Program % belongs to institution %, not enrollment institution %',
            NEW.program_id, prog_inst_id, NEW.institution_id;
    END IF;

    -- 3. Check academic year institution
    SELECT institution_id INTO ay_inst_id FROM academic_years WHERE id = NEW.academic_year_id;
    IF ay_inst_id IS NOT NULL AND ay_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: AcademicYear % belongs to institution %, not enrollment institution %',
            NEW.academic_year_id, ay_inst_id, NEW.institution_id;
    END IF;

    -- 4. Check semester institution, program, and academic year alignment
    SELECT institution_id, program_id, academic_year_id INTO sem_inst_id, sem_prog_id, sem_ay_id
    FROM semesters WHERE id = NEW.semester_id;
    
    IF sem_inst_id IS NOT NULL AND sem_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: Semester % belongs to institution %, not enrollment institution %',
            NEW.semester_id, sem_inst_id, NEW.institution_id;
    END IF;

    IF sem_prog_id IS NOT NULL AND sem_prog_id <> NEW.program_id THEN
        RAISE EXCEPTION 'InvalidSemesterProgramViolation: Semester % belongs to program %, does not match enrollment program %',
            NEW.semester_id, sem_prog_id, NEW.program_id;
    END IF;

    IF sem_ay_id IS NOT NULL AND sem_ay_id <> NEW.academic_year_id THEN
        RAISE EXCEPTION 'InvalidSemesterAcademicYearViolation: Semester % belongs to academic year %, does not match enrollment academic year %',
            NEW.semester_id, sem_ay_id, NEW.academic_year_id;
    END IF;

    -- 5. Check class section institution, program, academic year, and semester alignment
    SELECT institution_id, program_id, academic_year_id, semester_id
    INTO sec_inst_id, sec_prog_id, sec_ay_id, sec_sem_id
    FROM class_sections WHERE id = NEW.class_section_id;

    IF sec_inst_id IS NOT NULL AND sec_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: ClassSection % belongs to institution %, not enrollment institution %',
            NEW.class_section_id, sec_inst_id, NEW.institution_id;
    END IF;

    IF sec_prog_id IS NOT NULL AND sec_prog_id <> NEW.program_id THEN
        RAISE EXCEPTION 'InvalidSectionProgramViolation: ClassSection % belongs to program %, does not match enrollment program %',
            NEW.class_section_id, sec_prog_id, NEW.program_id;
    END IF;

    IF sec_ay_id IS NOT NULL AND sec_ay_id <> NEW.academic_year_id THEN
        RAISE EXCEPTION 'InvalidSectionAcademicYearViolation: ClassSection % belongs to academic year %, does not match enrollment academic year %',
            NEW.class_section_id, sec_ay_id, NEW.academic_year_id;
    END IF;

    IF sec_sem_id IS NOT NULL AND sec_sem_id <> NEW.semester_id THEN
        RAISE EXCEPTION 'InvalidSectionSemesterViolation: ClassSection % belongs to semester %, does not match enrollment semester %',
            NEW.class_section_id, sec_sem_id, NEW.semester_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_student_enrollment_integrity ON student_enrollments;
CREATE TRIGGER trg_check_student_enrollment_integrity
BEFORE INSERT OR UPDATE OF institution_id, student_membership_id, program_id, academic_year_id, semester_id, class_section_id ON student_enrollments
FOR EACH ROW EXECUTE FUNCTION check_student_enrollment_integrity();

-- 3. Enhanced Trigger for TeacherAssignment: Whitelist authorized teaching roles
CREATE OR REPLACE FUNCTION check_teacher_assignment_integrity()
RETURNS TRIGGER AS $$
DECLARE
    off_inst_id UUID;
    tea_inst_id UUID;
    tea_role_code VARCHAR(64);
BEGIN
    SELECT institution_id INTO off_inst_id FROM subject_offerings WHERE id = NEW.subject_offering_id;
    IF off_inst_id IS NOT NULL AND off_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantTeacherAssignmentViolation: SubjectOffering % belongs to institution %, not assignment institution %',
            NEW.subject_offering_id, off_inst_id, NEW.institution_id;
    END IF;

    SELECT im.institution_id, r.code INTO tea_inst_id, tea_role_code
    FROM institution_memberships im
    JOIN roles r ON im.role_id = r.id
    WHERE im.id = NEW.teacher_membership_id;

    IF tea_inst_id IS NOT NULL AND tea_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantTeacherAssignmentViolation: Teacher % belongs to institution %, not assignment institution %',
            NEW.teacher_membership_id, tea_inst_id, NEW.institution_id;
    END IF;

    -- Enforce teaching role whitelist:
    -- Teaching appointments are reserved for academic instructional staff.
    -- Rejects STUDENT and INSTITUTION_ADMIN (administrative governance).
    IF tea_role_code NOT IN ('TEACHER', 'PROFESSOR', 'ASSOCIATE_PROFESSOR', 'ASSISTANT_PROFESSOR', 'ADJUNCT_FACULTY', 'LAB_INSTRUCTOR', 'TEACHING_ASSISTANT') THEN
        RAISE EXCEPTION 'InvalidMembershipRoleViolation: Membership % with role % is not an authorized teaching role',
            NEW.teacher_membership_id, tea_role_code;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_teacher_assignment_integrity ON teacher_assignments;
CREATE TRIGGER trg_check_teacher_assignment_integrity
BEFORE INSERT OR UPDATE OF institution_id, subject_offering_id, teacher_membership_id ON teacher_assignments
FOR EACH ROW EXECUTE FUNCTION check_teacher_assignment_integrity();
