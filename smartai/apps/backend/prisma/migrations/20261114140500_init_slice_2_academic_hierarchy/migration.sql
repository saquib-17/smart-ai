-- CreateEnum
CREATE TYPE "degree_level" AS ENUM ('DIPLOMA', 'UNDERGRADUATE', 'POSTGRADUATE', 'DOCTORATE');

-- CreateEnum
CREATE TYPE "term_type" AS ENUM ('ODD', 'EVEN', 'SUMMER');

-- CreateEnum
CREATE TYPE "subject_type" AS ENUM ('THEORY', 'PRACTICAL', 'HYBRID', 'ELECTIVE');

-- CreateEnum
CREATE TYPE "classroom_type" AS ENUM ('LECTURE_HALL', 'LABORATORY', 'SEMINAR_HALL', 'AUDITORIUM');

-- CreateTable: departments
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: programs
CREATE TABLE "programs" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "degree_type" "degree_level" NOT NULL DEFAULT 'POSTGRADUATE',
    "duration_years" INTEGER NOT NULL DEFAULT 2,
    "total_semesters" INTEGER NOT NULL DEFAULT 4,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: academic_years
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_academic_year_dates" CHECK ("end_date" > "start_date")
);

-- CreateTable: semesters
CREATE TABLE "semesters" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "semester_number" INTEGER NOT NULL,
    "term" "term_type" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "semesters_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_semester_dates" CHECK ("end_date" > "start_date")
);

-- CreateTable: class_sections
CREATE TABLE "class_sections" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "code" VARCHAR(32),
    "capacity" INTEGER NOT NULL DEFAULT 60,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "class_sections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_class_section_capacity" CHECK ("capacity" > 0)
);

-- CreateTable: subjects
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "description" TEXT,
    "credits" INTEGER NOT NULL DEFAULT 4,
    "type" "subject_type" NOT NULL DEFAULT 'THEORY',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_subject_credits" CHECK ("credits" >= 0)
);

-- CreateTable: classrooms
CREATE TABLE "classrooms" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "building" VARCHAR(100),
    "floor" INTEGER,
    "room_number" VARCHAR(32),
    "capacity" INTEGER NOT NULL DEFAULT 60,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "geofence_radius" DOUBLE PRECISION NOT NULL DEFAULT 35.0,
    "type" "classroom_type" NOT NULL DEFAULT 'LECTURE_HALL',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_classroom_latitude" CHECK ("latitude" BETWEEN -90.0 AND 90.0),
    CONSTRAINT "chk_classroom_longitude" CHECK ("longitude" BETWEEN -180.0 AND 180.0),
    CONSTRAINT "chk_classroom_capacity" CHECK ("capacity" > 0),
    CONSTRAINT "chk_classroom_geofence_radius" CHECK ("geofence_radius" > 0)
);

-- Indexes and Unique Constraints

-- departments
CREATE UNIQUE INDEX "departments_institution_id_code_key" ON "departments"("institution_id", "code");
CREATE INDEX "idx_departments_institution_id" ON "departments"("institution_id");

-- programs
CREATE UNIQUE INDEX "programs_institution_id_code_key" ON "programs"("institution_id", "code");
CREATE INDEX "idx_programs_institution_id" ON "programs"("institution_id");
CREATE INDEX "idx_programs_department_id" ON "programs"("department_id");

-- academic_years
CREATE UNIQUE INDEX "academic_years_institution_id_name_key" ON "academic_years"("institution_id", "name");
CREATE INDEX "idx_academic_years_institution_id" ON "academic_years"("institution_id");
CREATE UNIQUE INDEX "uq_current_academic_year_per_institution" ON "academic_years"("institution_id") WHERE ("is_current" = true);

-- semesters
CREATE UNIQUE INDEX "semesters_program_id_academic_year_id_semester_number_key" ON "semesters"("program_id", "academic_year_id", "semester_number");
CREATE INDEX "idx_semesters_institution_id" ON "semesters"("institution_id");
CREATE INDEX "idx_semesters_program_id" ON "semesters"("program_id");
CREATE INDEX "idx_semesters_academic_year_id" ON "semesters"("academic_year_id");

-- class_sections
CREATE UNIQUE INDEX "class_sections_semester_id_name_key" ON "class_sections"("semester_id", "name");
CREATE INDEX "idx_class_sections_institution_id" ON "class_sections"("institution_id");
CREATE INDEX "idx_class_sections_semester_id" ON "class_sections"("semester_id");
CREATE INDEX "idx_class_sections_program_id" ON "class_sections"("program_id");
CREATE INDEX "idx_class_sections_academic_year_id" ON "class_sections"("academic_year_id");

-- subjects
CREATE UNIQUE INDEX "subjects_institution_id_code_key" ON "subjects"("institution_id", "code");
CREATE INDEX "idx_subjects_institution_id" ON "subjects"("institution_id");
CREATE INDEX "idx_subjects_department_id" ON "subjects"("department_id");

-- classrooms
CREATE UNIQUE INDEX "classrooms_institution_id_code_key" ON "classrooms"("institution_id", "code");
CREATE INDEX "idx_classrooms_institution_id" ON "classrooms"("institution_id");

-- Foreign Keys

-- departments -> institutions
ALTER TABLE "departments" ADD CONSTRAINT "departments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- programs -> institutions, departments
ALTER TABLE "programs" ADD CONSTRAINT "programs_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "programs" ADD CONSTRAINT "programs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- academic_years -> institutions
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- semesters -> institutions, programs, academic_years
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- class_sections -> institutions, programs, academic_years, semesters
ALTER TABLE "class_sections" ADD CONSTRAINT "class_sections_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_sections" ADD CONSTRAINT "class_sections_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_sections" ADD CONSTRAINT "class_sections_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_sections" ADD CONSTRAINT "class_sections_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- subjects -> institutions, departments
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- classrooms -> institutions
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ==============================================================================
-- CROSS-TENANT INTEGRITY TRIGGERS
-- ==============================================================================

-- 1. Trigger for Programs: Ensure department belongs to same institution
CREATE OR REPLACE FUNCTION check_program_tenant_integrity()
RETURNS TRIGGER AS $$
DECLARE
    dept_inst_id UUID;
BEGIN
    SELECT institution_id INTO dept_inst_id FROM departments WHERE id = NEW.department_id;
    IF dept_inst_id IS NOT NULL AND dept_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantProgramViolation: Department % belongs to institution %, cannot be assigned to program in institution %',
            NEW.department_id, dept_inst_id, NEW.institution_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_program_tenant_integrity ON programs;
CREATE TRIGGER trg_check_program_tenant_integrity
BEFORE INSERT OR UPDATE OF institution_id, department_id ON programs
FOR EACH ROW EXECUTE FUNCTION check_program_tenant_integrity();

-- 2. Trigger for Semesters: Ensure program & academic_year belong to same institution
CREATE OR REPLACE FUNCTION check_semester_tenant_integrity()
RETURNS TRIGGER AS $$
DECLARE
    prog_inst_id UUID;
    ay_inst_id UUID;
BEGIN
    SELECT institution_id INTO prog_inst_id FROM programs WHERE id = NEW.program_id;
    IF prog_inst_id IS NOT NULL AND prog_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSemesterViolation: Program % belongs to institution %, cannot be assigned to semester in institution %',
            NEW.program_id, prog_inst_id, NEW.institution_id;
    END IF;

    SELECT institution_id INTO ay_inst_id FROM academic_years WHERE id = NEW.academic_year_id;
    IF ay_inst_id IS NOT NULL AND ay_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSemesterViolation: AcademicYear % belongs to institution %, cannot be assigned to semester in institution %',
            NEW.academic_year_id, ay_inst_id, NEW.institution_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_semester_tenant_integrity ON semesters;
CREATE TRIGGER trg_check_semester_tenant_integrity
BEFORE INSERT OR UPDATE OF institution_id, program_id, academic_year_id ON semesters
FOR EACH ROW EXECUTE FUNCTION check_semester_tenant_integrity();

-- 3. Trigger for ClassSections: Ensure semester, program & academic_year belong to same institution
CREATE OR REPLACE FUNCTION check_class_section_tenant_integrity()
RETURNS TRIGGER AS $$
DECLARE
    sem_inst_id UUID;
    prog_inst_id UUID;
    ay_inst_id UUID;
BEGIN
    SELECT institution_id INTO sem_inst_id FROM semesters WHERE id = NEW.semester_id;
    IF sem_inst_id IS NOT NULL AND sem_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantClassSectionViolation: Semester % belongs to institution %, cannot be assigned to class_section in institution %',
            NEW.semester_id, sem_inst_id, NEW.institution_id;
    END IF;

    SELECT institution_id INTO prog_inst_id FROM programs WHERE id = NEW.program_id;
    IF prog_inst_id IS NOT NULL AND prog_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantClassSectionViolation: Program % belongs to institution %, cannot be assigned to class_section in institution %',
            NEW.program_id, prog_inst_id, NEW.institution_id;
    END IF;

    SELECT institution_id INTO ay_inst_id FROM academic_years WHERE id = NEW.academic_year_id;
    IF ay_inst_id IS NOT NULL AND ay_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantClassSectionViolation: AcademicYear % belongs to institution %, cannot be assigned to class_section in institution %',
            NEW.academic_year_id, ay_inst_id, NEW.institution_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_class_section_tenant_integrity ON class_sections;
CREATE TRIGGER trg_check_class_section_tenant_integrity
BEFORE INSERT OR UPDATE OF institution_id, semester_id, program_id, academic_year_id ON class_sections
FOR EACH ROW EXECUTE FUNCTION check_class_section_tenant_integrity();

-- 4. Trigger for Subjects: Ensure department belongs to same institution
CREATE OR REPLACE FUNCTION check_subject_tenant_integrity()
RETURNS TRIGGER AS $$
DECLARE
    dept_inst_id UUID;
BEGIN
    SELECT institution_id INTO dept_inst_id FROM departments WHERE id = NEW.department_id;
    IF dept_inst_id IS NOT NULL AND dept_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSubjectViolation: Department % belongs to institution %, cannot be assigned to subject in institution %',
            NEW.department_id, dept_inst_id, NEW.institution_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_subject_tenant_integrity ON subjects;
CREATE TRIGGER trg_check_subject_tenant_integrity
BEFORE INSERT OR UPDATE OF institution_id, department_id ON subjects
FOR EACH ROW EXECUTE FUNCTION check_subject_tenant_integrity();
