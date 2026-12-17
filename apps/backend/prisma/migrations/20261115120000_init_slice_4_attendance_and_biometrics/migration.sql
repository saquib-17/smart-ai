-- ==============================================================================
-- SMARTAI 2.0 — PHASE 2, SLICE 4: ATTENDANCE & BIOMETRIC MANAGEMENT
-- Models: AttendanceSession, AttendanceRecord, VerificationAttempt, BiometricConsent, BiometricProfile
-- ==============================================================================

-- 1. Create Enums
CREATE TYPE "session_status" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED');
CREATE TYPE "attendance_status" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'PARTIAL');
CREATE TYPE "attendance_method" AS ENUM ('FACE_GPS', 'DYNAMIC_QR', 'MANUAL');
CREATE TYPE "attendance_verification_status" AS ENUM ('VERIFIED', 'FLAGGED', 'REJECTED', 'MANUAL_OVERRIDE');
CREATE TYPE "verification_method" AS ENUM ('FACE', 'QR', 'GPS', 'MANUAL');
CREATE TYPE "attempt_result" AS ENUM ('SUCCESS', 'FAILED', 'REJECTED', 'EXPIRED', 'INCONCLUSIVE');
CREATE TYPE "consent_status" AS ENUM ('GRANTED', 'WITHDRAWN', 'REVOKED', 'EXPIRED');
CREATE TYPE "biometric_profile_status" AS ENUM ('ACTIVE', 'INACTIVE', 'REVOKED', 'DELETED');

-- 2. CreateTable: attendance_sessions
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "subject_offering_id" UUID NOT NULL,
    "teacher_assignment_id" UUID NOT NULL,
    "classroom_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "session_date" DATE NOT NULL,
    "scheduled_start" TIMESTAMPTZ(6) NOT NULL,
    "scheduled_end" TIMESTAMPTZ(6) NOT NULL,
    "actual_start" TIMESTAMPTZ(6),
    "actual_end" TIMESTAMPTZ(6),
    "status" "session_status" NOT NULL DEFAULT 'SCHEDULED',
    "allowed_attendance_methods" "attendance_method"[] NOT NULL DEFAULT ARRAY['FACE_GPS'::"attendance_method", 'DYNAMIC_QR'::"attendance_method", 'MANUAL'::"attendance_method"],
    "geofence_latitude" DOUBLE PRECISION NOT NULL,
    "geofence_longitude" DOUBLE PRECISION NOT NULL,
    "geofence_radius" DOUBLE PRECISION NOT NULL DEFAULT 35.0,
    "qr_enabled" BOOLEAN NOT NULL DEFAULT true,
    "face_verification_enabled" BOOLEAN NOT NULL DEFAULT true,
    "gps_verification_enabled" BOOLEAN NOT NULL DEFAULT true,
    "manual_attendance_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- 3. CreateTable: attendance_records
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "student_enrollment_id" UUID NOT NULL,
    "status" "attendance_status" NOT NULL DEFAULT 'PRESENT',
    "attendance_method" "attendance_method" NOT NULL DEFAULT 'FACE_GPS',
    "check_in_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "check_out_at" TIMESTAMPTZ(6),
    "verification_status" "attendance_verification_status" NOT NULL DEFAULT 'VERIFIED',
    "is_manually_marked" BOOLEAN NOT NULL DEFAULT false,
    "marked_by_membership_id" UUID,
    "correction_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- 4. CreateTable: verification_attempts
CREATE TABLE "verification_attempts" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "student_enrollment_id" UUID NOT NULL,
    "attendance_record_id" UUID,
    "verification_method" "verification_method" NOT NULL,
    "result" "attempt_result" NOT NULL,
    "failure_reason" VARCHAR(128),
    "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "request_id" VARCHAR(128),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_attempts_pkey" PRIMARY KEY ("id")
);

-- 5. CreateTable: biometric_consents
CREATE TABLE "biometric_consents" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "consent_version" VARCHAR(32) NOT NULL,
    "purpose" VARCHAR(255) NOT NULL,
    "status" "consent_status" NOT NULL DEFAULT 'GRANTED',
    "consented_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMPTZ(6),
    "recorded_by_membership_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "biometric_consents_pkey" PRIMARY KEY ("id")
);

-- 6. CreateTable: biometric_profiles
CREATE TABLE "biometric_profiles" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "biometric_consent_id" UUID NOT NULL,
    "template_ciphertext" TEXT NOT NULL,
    "encryption_nonce" VARCHAR(64) NOT NULL,
    "authentication_tag" VARCHAR(64) NOT NULL,
    "encryption_algorithm" VARCHAR(32) NOT NULL DEFAULT 'AES-256-GCM',
    "encryption_key_version" VARCHAR(32) NOT NULL DEFAULT 'v1',
    "model_name" VARCHAR(64) NOT NULL DEFAULT 'FaceNet-128',
    "model_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "template_version" INTEGER NOT NULL DEFAULT 1,
    "status" "biometric_profile_status" NOT NULL DEFAULT 'ACTIVE',
    "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_verified_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "biometric_profiles_pkey" PRIMARY KEY ("id")
);

-- 7. Indexes & Unique Constraints
-- attendance_sessions
CREATE INDEX "idx_attendance_sessions_institution_id" ON "attendance_sessions"("institution_id");
CREATE INDEX "idx_attendance_sessions_subject_offering_id" ON "attendance_sessions"("subject_offering_id");
CREATE INDEX "idx_attendance_sessions_teacher_assignment_id" ON "attendance_sessions"("teacher_assignment_id");
CREATE INDEX "idx_attendance_sessions_classroom_id" ON "attendance_sessions"("classroom_id");
CREATE INDEX "idx_attendance_sessions_session_date" ON "attendance_sessions"("session_date");
CREATE INDEX "idx_attendance_sessions_status" ON "attendance_sessions"("status");

-- attendance_records
CREATE UNIQUE INDEX "attendance_records_attendance_session_id_student_enrollment_id_key" ON "attendance_records"("attendance_session_id", "student_enrollment_id");
CREATE INDEX "idx_attendance_records_institution_id" ON "attendance_records"("institution_id");
CREATE INDEX "idx_attendance_records_session_id" ON "attendance_records"("attendance_session_id");
CREATE INDEX "idx_attendance_records_enrollment_id" ON "attendance_records"("student_enrollment_id");
CREATE INDEX "idx_attendance_records_status" ON "attendance_records"("status");

-- verification_attempts
CREATE INDEX "idx_verification_attempts_institution_id" ON "verification_attempts"("institution_id");
CREATE INDEX "idx_verification_attempts_session_id" ON "verification_attempts"("attendance_session_id");
CREATE INDEX "idx_verification_attempts_enrollment_id" ON "verification_attempts"("student_enrollment_id");
CREATE INDEX "idx_verification_attempts_record_id" ON "verification_attempts"("attendance_record_id");
CREATE INDEX "idx_verification_attempts_result" ON "verification_attempts"("result");
CREATE INDEX "idx_verification_attempts_attempted_at" ON "verification_attempts"("attempted_at");

-- biometric_consents
CREATE INDEX "idx_biometric_consents_institution_id" ON "biometric_consents"("institution_id");
CREATE INDEX "idx_biometric_consents_student_membership_id" ON "biometric_consents"("student_membership_id");
CREATE INDEX "idx_biometric_consents_status" ON "biometric_consents"("status");
-- Partial Unique Index: Only one GRANTED active consent per student
CREATE UNIQUE INDEX "uq_active_student_biometric_consent" ON "biometric_consents"("student_membership_id") WHERE ("status" = 'GRANTED');

-- biometric_profiles
CREATE INDEX "idx_biometric_profiles_institution_id" ON "biometric_profiles"("institution_id");
CREATE INDEX "idx_biometric_profiles_student_membership_id" ON "biometric_profiles"("student_membership_id");
CREATE INDEX "idx_biometric_profiles_consent_id" ON "biometric_profiles"("biometric_consent_id");
CREATE INDEX "idx_biometric_profiles_status" ON "biometric_profiles"("status");
-- Partial Unique Index: Only one ACTIVE biometric profile per student
CREATE UNIQUE INDEX "uq_active_student_biometric_profile" ON "biometric_profiles"("student_membership_id") WHERE ("status" = 'ACTIVE');

-- 8. CHECK Constraints
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "chk_session_scheduled_times" CHECK ("scheduled_end" > "scheduled_start");
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "chk_session_geofence_lat" CHECK ("geofence_latitude" >= -90.0 AND "geofence_latitude" <= 90.0);
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "chk_session_geofence_lng" CHECK ("geofence_longitude" >= -180.0 AND "geofence_longitude" <= 180.0);
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "chk_session_geofence_radius" CHECK ("geofence_radius" > 0.0);

-- 9. Foreign Keys with Historical Safeguards (RESTRICT)
-- attendance_sessions
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_subject_offering_id_fkey" FOREIGN KEY ("subject_offering_id") REFERENCES "subject_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_teacher_assignment_id_fkey" FOREIGN KEY ("teacher_assignment_id") REFERENCES "teacher_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- attendance_records
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_student_enrollment_id_fkey" FOREIGN KEY ("student_enrollment_id") REFERENCES "student_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_marked_by_membership_id_fkey" FOREIGN KEY ("marked_by_membership_id") REFERENCES "institution_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- verification_attempts
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_student_enrollment_id_fkey" FOREIGN KEY ("student_enrollment_id") REFERENCES "student_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_attendance_record_id_fkey" FOREIGN KEY ("attendance_record_id") REFERENCES "attendance_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- biometric_consents
ALTER TABLE "biometric_consents" ADD CONSTRAINT "biometric_consents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "biometric_consents" ADD CONSTRAINT "biometric_consents_student_membership_id_fkey" FOREIGN KEY ("student_membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "biometric_consents" ADD CONSTRAINT "biometric_consents_recorded_by_membership_id_fkey" FOREIGN KEY ("recorded_by_membership_id") REFERENCES "institution_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- biometric_profiles
ALTER TABLE "biometric_profiles" ADD CONSTRAINT "biometric_profiles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "biometric_profiles" ADD CONSTRAINT "biometric_profiles_student_membership_id_fkey" FOREIGN KEY ("student_membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "biometric_profiles" ADD CONSTRAINT "biometric_profiles_biometric_consent_id_fkey" FOREIGN KEY ("biometric_consent_id") REFERENCES "biometric_consents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 10. Database Triggers for Cross-Tenant & Business Logic Integrity

-- Trigger 1: AttendanceSession Integrity
CREATE OR REPLACE FUNCTION check_attendance_session_integrity()
RETURNS TRIGGER AS $$
DECLARE
    off_inst_id UUID;
    asg_inst_id UUID;
    asg_off_id UUID;
    asg_status VARCHAR(64);
    cls_inst_id UUID;
BEGIN
    -- 1. Check subject offering institution
    SELECT institution_id INTO off_inst_id FROM subject_offerings WHERE id = NEW.subject_offering_id;
    IF off_inst_id IS NOT NULL AND off_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSessionViolation: SubjectOffering % belongs to institution %, not session institution %',
            NEW.subject_offering_id, off_inst_id, NEW.institution_id;
    END IF;

    -- 2. Check teacher assignment institution and offering assignment
    SELECT institution_id, subject_offering_id, status::text INTO asg_inst_id, asg_off_id, asg_status
    FROM teacher_assignments WHERE id = NEW.teacher_assignment_id;

    IF asg_inst_id IS NOT NULL AND asg_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantSessionViolation: TeacherAssignment % belongs to institution %, not session institution %',
            NEW.teacher_assignment_id, asg_inst_id, NEW.institution_id;
    END IF;

    IF asg_off_id IS NOT NULL AND asg_off_id <> NEW.subject_offering_id THEN
        RAISE EXCEPTION 'UnauthorizedTeacherSessionViolation: TeacherAssignment % is assigned to offering %, not session offering %',
            NEW.teacher_assignment_id, asg_off_id, NEW.subject_offering_id;
    END IF;

    IF asg_status IS NOT NULL AND asg_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'InactiveTeacherAssignmentViolation: TeacherAssignment % is not ACTIVE (status: %)',
            NEW.teacher_assignment_id, asg_status;
    END IF;

    -- 3. Check classroom institution if specified
    IF NEW.classroom_id IS NOT NULL THEN
        SELECT institution_id INTO cls_inst_id FROM classrooms WHERE id = NEW.classroom_id;
        IF cls_inst_id IS NOT NULL AND cls_inst_id <> NEW.institution_id THEN
            RAISE EXCEPTION 'CrossTenantSessionViolation: Classroom % belongs to institution %, not session institution %',
                NEW.classroom_id, cls_inst_id, NEW.institution_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_attendance_session_integrity ON attendance_sessions;
CREATE TRIGGER trg_check_attendance_session_integrity
BEFORE INSERT OR UPDATE OF institution_id, subject_offering_id, teacher_assignment_id, classroom_id ON attendance_sessions
FOR EACH ROW EXECUTE FUNCTION check_attendance_session_integrity();

-- Trigger 2: AttendanceRecord Integrity
CREATE OR REPLACE FUNCTION check_attendance_record_integrity()
RETURNS TRIGGER AS $$
DECLARE
    sess_inst_id UUID;
    off_sec_id UUID;
    enr_inst_id UUID;
    enr_sec_id UUID;
    enr_status VARCHAR(64);
    marker_inst_id UUID;
BEGIN
    -- 1. Check session institution and retrieve section ID from the session's offering
    SELECT s.institution_id, so.class_section_id INTO sess_inst_id, off_sec_id
    FROM attendance_sessions s
    JOIN subject_offerings so ON s.subject_offering_id = so.id
    WHERE s.id = NEW.attendance_session_id;

    IF sess_inst_id IS NOT NULL AND sess_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantAttendanceRecordViolation: Session % belongs to institution %, not record institution %',
            NEW.attendance_session_id, sess_inst_id, NEW.institution_id;
    END IF;

    -- 2. Check student enrollment institution, section match, and status
    SELECT institution_id, class_section_id, status::text INTO enr_inst_id, enr_sec_id, enr_status
    FROM student_enrollments WHERE id = NEW.student_enrollment_id;

    IF enr_inst_id IS NOT NULL AND enr_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantAttendanceRecordViolation: StudentEnrollment % belongs to institution %, not record institution %',
            NEW.student_enrollment_id, enr_inst_id, NEW.institution_id;
    END IF;

    IF off_sec_id IS NOT NULL AND enr_sec_id IS NOT NULL AND enr_sec_id <> off_sec_id THEN
        RAISE EXCEPTION 'EnrollmentSectionMismatchViolation: StudentEnrollment % belongs to section %, but session offering is for section %',
            NEW.student_enrollment_id, enr_sec_id, off_sec_id;
    END IF;

    IF enr_status IS NOT NULL AND enr_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'InactiveEnrollmentViolation: StudentEnrollment % is not ACTIVE (status: %)',
            NEW.student_enrollment_id, enr_status;
    END IF;

    -- 3. Check marker membership institution if specified
    IF NEW.marked_by_membership_id IS NOT NULL THEN
        SELECT institution_id INTO marker_inst_id FROM institution_memberships WHERE id = NEW.marked_by_membership_id;
        IF marker_inst_id IS NOT NULL AND marker_inst_id <> NEW.institution_id THEN
            RAISE EXCEPTION 'CrossTenantAttendanceRecordViolation: Marker membership % belongs to institution %, not record institution %',
                NEW.marked_by_membership_id, marker_inst_id, NEW.institution_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_attendance_record_integrity ON attendance_records;
CREATE TRIGGER trg_check_attendance_record_integrity
BEFORE INSERT OR UPDATE OF institution_id, attendance_session_id, student_enrollment_id, marked_by_membership_id ON attendance_records
FOR EACH ROW EXECUTE FUNCTION check_attendance_record_integrity();

-- Trigger 3: VerificationAttempt Integrity
CREATE OR REPLACE FUNCTION check_verification_attempt_integrity()
RETURNS TRIGGER AS $$
DECLARE
    sess_inst_id UUID;
    enr_inst_id UUID;
    rec_sess_id UUID;
    rec_enr_id UUID;
BEGIN
    SELECT institution_id INTO sess_inst_id FROM attendance_sessions WHERE id = NEW.attendance_session_id;
    IF sess_inst_id IS NOT NULL AND sess_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantVerificationAttemptViolation: Session % belongs to institution %, not attempt institution %',
            NEW.attendance_session_id, sess_inst_id, NEW.institution_id;
    END IF;

    SELECT institution_id INTO enr_inst_id FROM student_enrollments WHERE id = NEW.student_enrollment_id;
    IF enr_inst_id IS NOT NULL AND enr_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantVerificationAttemptViolation: StudentEnrollment % belongs to institution %, not attempt institution %',
            NEW.student_enrollment_id, enr_inst_id, NEW.institution_id;
    END IF;

    IF NEW.attendance_record_id IS NOT NULL THEN
        SELECT attendance_session_id, student_enrollment_id INTO rec_sess_id, rec_enr_id
        FROM attendance_records WHERE id = NEW.attendance_record_id;

        IF rec_sess_id IS NOT NULL AND (rec_sess_id <> NEW.attendance_session_id OR rec_enr_id <> NEW.student_enrollment_id) THEN
            RAISE EXCEPTION 'VerificationRecordMismatchViolation: AttendanceRecord % does not match session % and enrollment %',
                NEW.attendance_record_id, NEW.attendance_session_id, NEW.student_enrollment_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_verification_attempt_integrity ON verification_attempts;
CREATE TRIGGER trg_check_verification_attempt_integrity
BEFORE INSERT OR UPDATE OF institution_id, attendance_session_id, student_enrollment_id, attendance_record_id ON verification_attempts
FOR EACH ROW EXECUTE FUNCTION check_verification_attempt_integrity();

-- Trigger 4: BiometricConsent Integrity
CREATE OR REPLACE FUNCTION check_biometric_consent_integrity()
RETURNS TRIGGER AS $$
DECLARE
    mem_inst_id UUID;
    mem_role_code VARCHAR(64);
    rec_inst_id UUID;
BEGIN
    SELECT im.institution_id, r.code INTO mem_inst_id, mem_role_code
    FROM institution_memberships im
    JOIN roles r ON im.role_id = r.id
    WHERE im.id = NEW.student_membership_id;

    IF mem_inst_id IS NOT NULL AND mem_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantConsentViolation: Student membership % belongs to institution %, not consent institution %',
            NEW.student_membership_id, mem_inst_id, NEW.institution_id;
    END IF;

    IF mem_role_code <> 'STUDENT' THEN
        RAISE EXCEPTION 'InvalidConsentMembershipRoleViolation: Membership % with role % is not a STUDENT',
            NEW.student_membership_id, mem_role_code;
    END IF;

    IF NEW.recorded_by_membership_id IS NOT NULL THEN
        SELECT institution_id INTO rec_inst_id FROM institution_memberships WHERE id = NEW.recorded_by_membership_id;
        IF rec_inst_id IS NOT NULL AND rec_inst_id <> NEW.institution_id THEN
            RAISE EXCEPTION 'CrossTenantConsentViolation: Recorder membership % belongs to institution %, not consent institution %',
                NEW.recorded_by_membership_id, rec_inst_id, NEW.institution_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_biometric_consent_integrity ON biometric_consents;
CREATE TRIGGER trg_check_biometric_consent_integrity
BEFORE INSERT OR UPDATE OF institution_id, student_membership_id, recorded_by_membership_id ON biometric_consents
FOR EACH ROW EXECUTE FUNCTION check_biometric_consent_integrity();

-- Trigger 5: BiometricProfile Integrity
CREATE OR REPLACE FUNCTION check_biometric_profile_integrity()
RETURNS TRIGGER AS $$
DECLARE
    mem_inst_id UUID;
    con_inst_id UUID;
    con_mem_id UUID;
    con_status VARCHAR(64);
BEGIN
    SELECT institution_id INTO mem_inst_id FROM institution_memberships WHERE id = NEW.student_membership_id;
    IF mem_inst_id IS NOT NULL AND mem_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantBiometricProfileViolation: Student membership % belongs to institution %, not profile institution %',
            NEW.student_membership_id, mem_inst_id, NEW.institution_id;
    END IF;

    SELECT institution_id, student_membership_id, status::text INTO con_inst_id, con_mem_id, con_status
    FROM biometric_consents WHERE id = NEW.biometric_consent_id;

    IF con_inst_id IS NOT NULL AND con_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantBiometricProfileViolation: BiometricConsent % belongs to institution %, not profile institution %',
            NEW.biometric_consent_id, con_inst_id, NEW.institution_id;
    END IF;

    IF con_mem_id IS NOT NULL AND con_mem_id <> NEW.student_membership_id THEN
        RAISE EXCEPTION 'ConsentMembershipMismatchViolation: BiometricConsent % is for membership %, not profile membership %',
            NEW.biometric_consent_id, con_mem_id, NEW.student_membership_id;
    END IF;

    -- Valid consent required for ACTIVE profile
    IF NEW.status = 'ACTIVE' AND con_status <> 'GRANTED' THEN
        RAISE EXCEPTION 'InvalidConsentForActiveProfileViolation: Cannot activate biometric profile without GRANTED consent (consent % status is %)',
            NEW.biometric_consent_id, con_status;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_biometric_profile_integrity ON biometric_profiles;
CREATE TRIGGER trg_check_biometric_profile_integrity
BEFORE INSERT OR UPDATE OF institution_id, student_membership_id, biometric_consent_id, status ON biometric_profiles
FOR EACH ROW EXECUTE FUNCTION check_biometric_profile_integrity();
