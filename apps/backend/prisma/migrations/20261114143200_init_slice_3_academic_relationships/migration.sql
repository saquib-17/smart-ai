-- CreateEnum
CREATE TYPE "enrollment_status" AS ENUM ('ACTIVE', 'COMPLETED', 'WITHDRAWN', 'SUSPENDED', 'PROMOTED', 'DETAINED');

-- CreateEnum
CREATE TYPE "offering_status" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "assignment_status" AS ENUM ('ACTIVE', 'COMPLETED', 'TRANSFERRED');

-- CreateTable: student_enrollments
CREATE TABLE "student_enrollments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "class_section_id" UUID NOT NULL,
    "roll_number" VARCHAR(64) NOT NULL,
    "status" "enrollment_status" NOT NULL DEFAULT 'ACTIVE',
    "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: subject_offerings
CREATE TABLE "subject_offerings" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "class_section_id" UUID NOT NULL,
    "code" VARCHAR(64),
    "status" "offering_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subject_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable: teacher_assignments
CREATE TABLE "teacher_assignments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "teacher_membership_id" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "status" "assignment_status" NOT NULL DEFAULT 'ACTIVE',
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end_date" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "teacher_assignments_pkey" PRIMARY KEY ("id")
);

-- Indexes and Unique Constraints: student_enrollments
CREATE UNIQUE INDEX "student_enrollments_class_section_id_student_membership_id_key" ON "student_enrollments"("class_section_id", "student_membership_id");
CREATE UNIQUE INDEX "student_enrollments_class_section_id_roll_number_key" ON "student_enrollments"("class_section_id", "roll_number");
CREATE INDEX "idx_student_enrollments_institution_id" ON "student_enrollments"("institution_id");
CREATE INDEX "idx_student_enrollments_student_membership_id" ON "student_enrollments"("student_membership_id");
CREATE INDEX "idx_student_enrollments_class_section_id" ON "student_enrollments"("class_section_id");
CREATE INDEX "idx_student_enrollments_semester_id" ON "student_enrollments"("semester_id");

-- Partial Unique Index: Prevent duplicate ACTIVE enrollment for same student in same semester
CREATE UNIQUE INDEX "uq_active_student_semester_enrollment" ON "student_enrollments"("student_membership_id", "semester_id") WHERE ("status" = 'ACTIVE');

-- Indexes and Unique Constraints: subject_offerings
CREATE UNIQUE INDEX "subject_offerings_subject_id_class_section_id_key" ON "subject_offerings"("subject_id", "class_section_id");
CREATE INDEX "idx_subject_offerings_institution_id" ON "subject_offerings"("institution_id");
CREATE INDEX "idx_subject_offerings_subject_id" ON "subject_offerings"("subject_id");
CREATE INDEX "idx_subject_offerings_class_section_id" ON "subject_offerings"("class_section_id");

-- Indexes and Unique Constraints: teacher_assignments
CREATE UNIQUE INDEX "teacher_assignments_subject_offering_id_teacher_membership_id_key" ON "teacher_assignments"("subject_offering_id", "teacher_membership_id");
CREATE INDEX "idx_teacher_assignments_institution_id" ON "teacher_assignments"("institution_id");
CREATE INDEX "idx_teacher_assignments_subject_offering_id" ON "teacher_assignments"("subject_offering_id");
CREATE INDEX "idx_teacher_assignments_teacher_membership_id" ON "teacher_assignments"("teacher_membership_id");

-- Foreign Keys: student_enrollments
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_student_membership_id_fkey" FOREIGN KEY ("student_membership_id") REFERENCES "institution_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES "class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Foreign Keys: subject_offerings
ALTER TABLE "subject_offerings" ADD CONSTRAINT "subject_offerings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subject_offerings" ADD CONSTRAINT "subject_offerings_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subject_offerings" ADD CONSTRAINT "subject_offerings_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES "class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Foreign Keys: teacher_assignments
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_subject_offering_id_fkey" FOREIGN KEY ("subject_offering_id") REFERENCES "subject_offerings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_teacher_membership_id_fkey" FOREIGN KEY ("teacher_membership_id") REFERENCES "institution_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ==============================================================================
-- DATABASE TRIGGERS FOR CROSS-TENANT & ROLE INTEGRITY
-- ==============================================================================

-- 1. Trigger for StudentEnrollment: Validate institution consistency, section semester, and STUDENT role
CREATE OR REPLACE FUNCTION check_student_enrollment_integrity()
RETURNS TRIGGER AS $$
DECLARE
    mem_inst_id UUID;
    mem_role_code VARCHAR(64);
    prog_inst_id UUID;
    ay_inst_id UUID;
    sem_inst_id UUID;
    sec_inst_id UUID;
    sec_sem_id UUID;
BEGIN
    -- Check student membership institution and role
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

    -- Check program institution
    SELECT institution_id INTO prog_inst_id FROM programs WHERE id = NEW.program_id;
    IF prog_inst_id IS NOT NULL AND prog_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: Program % belongs to institution %, not enrollment institution %',
            NEW.program_id, prog_inst_id, NEW.institution_id;
    END IF;

    -- Check academic year institution
    SELECT institution_id INTO ay_inst_id FROM academic_years WHERE id = NEW.academic_year_id;
    IF ay_inst_id IS NOT NULL AND ay_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: AcademicYear % belongs to institution %, not enrollment institution %',
            NEW.academic_year_id, ay_inst_id, NEW.institution_id;
    END IF;

    -- Check semester institution
    SELECT institution_id INTO sem_inst_id FROM semesters WHERE id = NEW.semester_id;
    IF sem_inst_id IS NOT NULL AND sem_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: Semester % belongs to institution %, not enrollment institution %',
            NEW.semester_id, sem_inst_id, NEW.institution_id;
    END IF;

    -- Check class section institution and semester alignment
    SELECT institution_id, semester_id INTO sec_inst_id, sec_sem_id FROM class_sections WHERE id = NEW.class_section_id;
    IF sec_inst_id IS NOT NULL AND sec_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantEnrollmentViolation: ClassSection % belongs to institution %, not enrollment institution %',
            NEW.class_section_id, sec_inst_id, NEW.institution_id;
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

-- 2. Trigger for SubjectOffering: Validate institution consistency of subject and section
CREATE OR REPLACE FUNCTION check_subject_offering_integrity()
RETURNS TRIGGER AS $$
DECLARE
    sub_inst_id UUID;
    sec_inst_id UUID;
BEGIN
    SELECT institution_id INTO sub_inst_id FROM subjects WHERE id = NEW.subject_id;
    IF sub_inst_id IS NOT NULL AND sub_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSubjectOfferingViolation: Subject % belongs to institution %, not offering institution %',
            NEW.subject_id, sub_inst_id, NEW.institution_id;
    END IF;

    SELECT institution_id INTO sec_inst_id FROM class_sections WHERE id = NEW.class_section_id;
    IF sec_inst_id IS NOT NULL AND sec_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSubjectOfferingViolation: ClassSection % belongs to institution %, not offering institution %',
            NEW.class_section_id, sec_inst_id, NEW.institution_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_subject_offering_integrity ON subject_offerings;
CREATE TRIGGER trg_check_subject_offering_integrity
BEFORE INSERT OR UPDATE OF institution_id, subject_id, class_section_id ON subject_offerings
FOR EACH ROW EXECUTE FUNCTION check_subject_offering_integrity();

-- 3. Trigger for TeacherAssignment: Validate institution consistency and non-STUDENT role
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

    IF tea_role_code = 'STUDENT' THEN
        RAISE EXCEPTION 'InvalidMembershipRoleViolation: Cannot assign STUDENT membership % as teacher',
            NEW.teacher_membership_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_teacher_assignment_integrity ON teacher_assignments;
CREATE TRIGGER trg_check_teacher_assignment_integrity
BEFORE INSERT OR UPDATE OF institution_id, subject_offering_id, teacher_membership_id ON teacher_assignments
FOR EACH ROW EXECUTE FUNCTION check_teacher_assignment_integrity();
