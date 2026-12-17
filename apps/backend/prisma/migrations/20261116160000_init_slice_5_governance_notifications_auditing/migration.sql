-- Migration: 20261116160000_init_slice_5_governance_notifications_auditing
-- Phase 2 - Slice 5: Governance, Notifications & Auditing

-- 1. Create Enums
CREATE TYPE correction_request_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE notification_type AS ENUM ('ATTENDANCE', 'ATTENDANCE_CORRECTION', 'ACADEMIC', 'SYSTEM', 'SECURITY', 'ANNOUNCEMENT');
CREATE TYPE notification_delivery_status AS ENUM ('PENDING', 'SENT', 'FAILED', 'READ');
CREATE TYPE notification_channel AS ENUM ('IN_APP', 'EMAIL');
CREATE TYPE audit_action AS ENUM (
    'CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT',
    'ATTENDANCE_MARKED', 'ATTENDANCE_CORRECTED',
    'CONSENT_GRANTED', 'CONSENT_WITHDRAWN',
    'ROLE_CHANGED', 'INSTITUTION_SETTINGS_CHANGED',
    'SECURITY_EVENT'
);

-- 2. Create Model Tables

-- 2.1 AttendanceCorrectionRequest Table
CREATE TABLE attendance_correction_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    attendance_record_id UUID NOT NULL REFERENCES attendance_records(id) ON DELETE RESTRICT,
    student_enrollment_id UUID NOT NULL REFERENCES student_enrollments(id) ON DELETE RESTRICT,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    requested_status attendance_status NOT NULL DEFAULT 'PRESENT',
    reason TEXT NOT NULL,
    status correction_request_status NOT NULL DEFAULT 'PENDING',
    reviewed_by_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    reviewer_remarks TEXT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_correction_requests_institution_id ON attendance_correction_requests(institution_id);
CREATE INDEX idx_correction_requests_record_id ON attendance_correction_requests(attendance_record_id);
CREATE INDEX idx_correction_requests_enrollment_id ON attendance_correction_requests(student_enrollment_id);
CREATE INDEX idx_correction_requests_student_membership_id ON attendance_correction_requests(student_membership_id);
CREATE INDEX idx_correction_requests_reviewer_id ON attendance_correction_requests(reviewed_by_membership_id);
CREATE INDEX idx_correction_requests_status ON attendance_correction_requests(status);
CREATE INDEX idx_correction_requests_requested_at ON attendance_correction_requests(requested_at);

-- Partial unique index: Exactly one pending correction request per attendance record
CREATE UNIQUE INDEX uq_pending_correction_per_record 
ON attendance_correction_requests(attendance_record_id) 
WHERE (status = 'PENDING');


-- 2.2 Notification Table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    recipient_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type notification_type NOT NULL,
    delivery_status notification_delivery_status NOT NULL DEFAULT 'SENT',
    channel notification_channel NOT NULL DEFAULT 'IN_APP',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    metadata JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_notification_expiry CHECK (expires_at IS NULL OR expires_at > created_at),
    CONSTRAINT chk_notification_read_consistency CHECK ((is_read = FALSE AND read_at IS NULL) OR (is_read = TRUE AND read_at IS NOT NULL))
);

CREATE INDEX idx_notifications_institution_id ON notifications(institution_id);
CREATE INDEX idx_notifications_recipient_read ON notifications(recipient_membership_id, is_read);
CREATE INDEX idx_notifications_recipient_created ON notifications(recipient_membership_id, created_at);
CREATE INDEX idx_notifications_delivery_status ON notifications(delivery_status);
CREATE INDEX idx_notifications_expires_at ON notifications(expires_at);


-- 2.3 AuditLog Table
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NULL REFERENCES institutions(id) ON DELETE CASCADE,
    actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    actor_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    action audit_action NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(128) NULL,
    previous_state JSONB NULL,
    new_state JSONB NULL,
    request_id VARCHAR(128) NULL,
    ip_address VARCHAR(64) NULL,
    user_agent TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_institution_id ON audit_logs(institution_id);
CREATE INDEX idx_audit_logs_actor_user_id ON audit_logs(actor_user_id);
CREATE INDEX idx_audit_logs_actor_membership_id ON audit_logs(actor_membership_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);


-- 3. Integrity Triggers

-- 3.1 AttendanceCorrectionRequest Integrity Trigger
CREATE OR REPLACE FUNCTION check_attendance_correction_request_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_rec_inst_id UUID;
    v_rec_enrollment_id UUID;
    v_enrollment_inst_id UUID;
    v_enrollment_student_membership_id UUID;
    v_reviewer_role_code VARCHAR(64);
    v_reviewer_inst_id UUID;
BEGIN
    -- 1. Fetch attendance record metadata
    SELECT institution_id, student_enrollment_id 
    INTO v_rec_inst_id, v_rec_enrollment_id
    FROM public.attendance_records
    WHERE id = NEW.attendance_record_id;

    IF v_rec_inst_id IS NULL THEN
        RAISE EXCEPTION 'AttendanceRecordNotFoundViolation: Referenced attendance record % does not exist', NEW.attendance_record_id
            USING ERRCODE = '23503';
    END IF;

    -- Cross-tenant check: Request institution must match attendance record institution
    IF NEW.institution_id <> v_rec_inst_id THEN
        RAISE EXCEPTION 'CrossTenantCorrectionRequestViolation: Request institution (%) does not match attendance record institution (%)',
            NEW.institution_id, v_rec_inst_id
            USING ERRCODE = '23514';
    END IF;

    -- Enrollment check: Request student_enrollment_id must match attendance record enrollment
    IF NEW.student_enrollment_id <> v_rec_enrollment_id THEN
        RAISE EXCEPTION 'MismatchedRecordEnrollmentViolation: Student enrollment (%) does not match attendance record enrollment (%)',
            NEW.student_enrollment_id, v_rec_enrollment_id
            USING ERRCODE = '23514';
    END IF;

    -- 2. Fetch student enrollment metadata
    SELECT institution_id, student_membership_id
    INTO v_enrollment_inst_id, v_enrollment_student_membership_id
    FROM public.student_enrollments
    WHERE id = NEW.student_enrollment_id;

    IF v_enrollment_inst_id IS NULL THEN
        RAISE EXCEPTION 'StudentEnrollmentNotFoundViolation: Referenced student enrollment % does not exist', NEW.student_enrollment_id
            USING ERRCODE = '23503';
    END IF;

    -- Membership check: Request student_membership_id must match enrollment student_membership_id
    IF NEW.student_membership_id <> v_enrollment_student_membership_id THEN
        RAISE EXCEPTION 'MismatchedEnrollmentStudentViolation: Student membership (%) does not match enrollment membership (%)',
            NEW.student_membership_id, v_enrollment_student_membership_id
            USING ERRCODE = '23514';
    END IF;

    -- 3. Reviewer validations (if reviewed_by_membership_id is set)
    IF NEW.reviewed_by_membership_id IS NOT NULL THEN
        -- Self-approval check: Student cannot review their own correction request
        IF NEW.reviewed_by_membership_id = NEW.student_membership_id THEN
            RAISE EXCEPTION 'SelfApprovalCorrectionViolation: Requesting student cannot review or approve their own correction request'
                USING ERRCODE = '23514';
        END IF;

        -- Fetch reviewer's membership and role
        SELECT m.institution_id, r.code
        INTO v_reviewer_inst_id, v_reviewer_role_code
        FROM public.institution_memberships m
        JOIN public.roles r ON m.role_id = r.id
        WHERE m.id = NEW.reviewed_by_membership_id;

        IF v_reviewer_inst_id IS NULL THEN
            RAISE EXCEPTION 'ReviewerMembershipNotFoundViolation: Reviewer membership % does not exist', NEW.reviewed_by_membership_id
                USING ERRCODE = '23503';
        END IF;

        -- Cross-tenant reviewer check: Reviewer must belong to the same institution
        IF v_reviewer_inst_id <> NEW.institution_id THEN
            RAISE EXCEPTION 'CrossTenantReviewerViolation: Reviewer institution (%) does not match request institution (%)',
                v_reviewer_inst_id, NEW.institution_id
                USING ERRCODE = '23514';
        END IF;

        -- Reviewer role check: STUDENT role cannot review correction requests
        IF v_reviewer_role_code = 'STUDENT' THEN
            RAISE EXCEPTION 'UnauthorizedCorrectionReviewerViolation: Reviewer with STUDENT role cannot review correction requests'
                USING ERRCODE = '23514';
        END IF;

        -- Populate reviewed_at timestamp if missing
        IF NEW.status IN ('APPROVED', 'REJECTED') AND NEW.reviewed_at IS NULL THEN
            NEW.reviewed_at := CURRENT_TIMESTAMP;
        END IF;
    END IF;

    -- 4. Status transition and immutability checks on UPDATE
    IF (TG_OP = 'UPDATE') THEN
        -- Once reviewed or cancelled, decisions cannot be re-reviewed or mutated
        IF OLD.status IN ('APPROVED', 'REJECTED', 'CANCELLED') THEN
            IF NEW.status <> OLD.status OR NEW.requested_status <> OLD.requested_status OR NEW.reviewed_by_membership_id <> OLD.reviewed_by_membership_id THEN
                RAISE EXCEPTION 'ReviewedCorrectionRequestImmutableViolation: Correction request is already % and cannot be re-reviewed or modified',
                    OLD.status
                    USING ERRCODE = '23514';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_attendance_correction_request_integrity
BEFORE INSERT OR UPDATE ON attendance_correction_requests
FOR EACH ROW
EXECUTE FUNCTION check_attendance_correction_request_integrity();


-- 3.2 Notification Integrity Trigger
CREATE OR REPLACE FUNCTION check_notification_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_recipient_inst_id UUID;
    v_meta_keys TEXT[];
    v_forbidden_key TEXT;
BEGIN
    -- 1. Validate recipient membership belongs to same institution
    SELECT institution_id INTO v_recipient_inst_id
    FROM public.institution_memberships
    WHERE id = NEW.recipient_membership_id;

    IF v_recipient_inst_id IS NULL THEN
        RAISE EXCEPTION 'RecipientMembershipNotFoundViolation: Recipient membership % does not exist', NEW.recipient_membership_id
            USING ERRCODE = '23503';
    END IF;

    IF NEW.institution_id <> v_recipient_inst_id THEN
        RAISE EXCEPTION 'CrossTenantNotificationRecipientViolation: Recipient institution (%) does not match notification institution (%)',
            v_recipient_inst_id, NEW.institution_id
            USING ERRCODE = '23514';
    END IF;

    -- 2. Sensitive metadata check
    IF NEW.metadata IS NOT NULL THEN
        SELECT ARRAY(SELECT jsonb_object_keys(NEW.metadata)) INTO v_meta_keys;
        FOREACH v_forbidden_key IN ARRAY ARRAY[
            'password', 'password_hash', 'secret', 'secret_bytes', 'token', 
            'template_ciphertext', 'encryption_nonce', 'authentication_tag', 'biometric_vector'
        ]
        LOOP
            IF v_forbidden_key = ANY(v_meta_keys) THEN
                RAISE EXCEPTION 'SensitiveNotificationMetadataViolation: Metadata contains forbidden sensitive key "%"', v_forbidden_key
                    USING ERRCODE = '23514';
            END IF;
        END LOOP;
    END IF;

    -- 3. Core content immutability on UPDATE
    IF (TG_OP = 'UPDATE') THEN
        IF OLD.title <> NEW.title 
           OR OLD.message <> NEW.message 
           OR OLD.type <> NEW.type 
           OR OLD.institution_id <> NEW.institution_id 
           OR OLD.recipient_membership_id <> NEW.recipient_membership_id 
           OR OLD.channel <> NEW.channel 
           OR OLD.created_at <> NEW.created_at THEN
            RAISE EXCEPTION 'ImmutableNotificationContentViolation: Core notification attributes (title, message, type, recipient, channel, institution, creation time) cannot be modified upon update'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_notification_integrity
BEFORE INSERT OR UPDATE ON notifications
FOR EACH ROW
EXECUTE FUNCTION check_notification_integrity();


-- 3.3 AuditLog Integrity & Sensitive Data Prevention Trigger
CREATE OR REPLACE FUNCTION check_audit_log_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_membership_inst_id UUID;
    v_keys TEXT[];
    v_forbidden_key TEXT;
BEGIN
    -- 1. Tenant boundary validation
    IF NEW.institution_id IS NOT NULL AND NEW.actor_membership_id IS NOT NULL THEN
        SELECT institution_id INTO v_membership_inst_id
        FROM public.institution_memberships
        WHERE id = NEW.actor_membership_id;

        IF v_membership_inst_id IS NOT NULL AND v_membership_inst_id <> NEW.institution_id THEN
            RAISE EXCEPTION 'CrossTenantAuditLogViolation: Actor membership institution (%) does not match audit log institution (%)',
                v_membership_inst_id, NEW.institution_id
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- 2. Sensitive payload check in previous_state
    IF NEW.previous_state IS NOT NULL THEN
        SELECT ARRAY(SELECT jsonb_object_keys(NEW.previous_state)) INTO v_keys;
        FOREACH v_forbidden_key IN ARRAY ARRAY[
            'password', 'password_hash', 'secret', 'secret_bytes', 'token', 
            'template_ciphertext', 'encryption_nonce', 'authentication_tag', 'biometric_vector'
        ]
        LOOP
            IF v_forbidden_key = ANY(v_keys) THEN
                RAISE EXCEPTION 'SensitiveAuditPayloadViolation: previous_state contains forbidden sensitive key "%"', v_forbidden_key
                    USING ERRCODE = '23514';
            END IF;
        END LOOP;
    END IF;

    -- 3. Sensitive payload check in new_state
    IF NEW.new_state IS NOT NULL THEN
        SELECT ARRAY(SELECT jsonb_object_keys(NEW.new_state)) INTO v_keys;
        FOREACH v_forbidden_key IN ARRAY ARRAY[
            'password', 'password_hash', 'secret', 'secret_bytes', 'token', 
            'template_ciphertext', 'encryption_nonce', 'authentication_tag', 'biometric_vector'
        ]
        LOOP
            IF v_forbidden_key = ANY(v_keys) THEN
                RAISE EXCEPTION 'SensitiveAuditPayloadViolation: new_state contains forbidden sensitive key "%"', v_forbidden_key
                    USING ERRCODE = '23514';
            END IF;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_audit_log_integrity
BEFORE INSERT OR UPDATE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION check_audit_log_integrity();


-- 3.4 AuditLog Immutability & Deprovisioning Authorization Trigger
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, smartai_internal
AS $$
DECLARE
    v_in_progress TEXT;
    v_target_id_str TEXT;
    v_target_id UUID;
    v_ticket TEXT;
    v_expected_ticket TEXT;
    v_txid BIGINT;
    v_is_admin BOOLEAN;
BEGIN
    -- Reject ALL updates unconditionally (audit logs are strictly append-only)
    IF (TG_OP = 'UPDATE') THEN
        RAISE EXCEPTION 'ImmutableAuditLogViolation: Audit logs are append-only and cannot be updated.'
            USING ERRCODE = '23514';
    END IF;

    -- Handle DELETE operations
    IF (TG_OP = 'DELETE') THEN
        -- Platform-level audit logs can NEVER be deleted under any circumstance
        IF OLD.institution_id IS NULL THEN
            RAISE EXCEPTION 'PlatformAuditLogPermanentViolation: Platform-level audit logs are permanent and cannot be deleted.'
                USING ERRCODE = '23514';
        END IF;

        -- Tenant audit logs can ONLY be deleted during authorized institution deprovisioning
        v_in_progress := COALESCE(current_setting('smartai.deprovisioning_in_progress', true), 'false');
        v_target_id_str := NULLIF(current_setting('smartai.deprovision_target_institution_id', true), '');
        v_ticket := NULLIF(current_setting('smartai.deprovision_ticket', true), '');

        IF (v_in_progress = 'true' AND v_target_id_str IS NOT NULL AND v_ticket IS NOT NULL) THEN
            -- Privilege check: caller must hold platform admin role or superuser
            v_is_admin := (
                pg_has_role(CURRENT_USER, 'smartai_platform_admin', 'MEMBER')
                OR (SELECT rolsuper FROM pg_roles WHERE rolname = CURRENT_USER)
            );
            IF NOT v_is_admin THEN
                RAISE EXCEPTION 'UnauthorizedDeprovisioningViolation: Role % lacks privileges to deprovision audit logs.', CURRENT_USER
                    USING ERRCODE = '42501';
            END IF;

            -- Target institution check
            v_target_id := v_target_id_str::UUID;
            IF (OLD.institution_id <> v_target_id) THEN
                RAISE EXCEPTION 'MismatchedDeprovisioningViolation: Audit log belongs to institution %, but active deprovisioning is for institution %.',
                    OLD.institution_id, v_target_id
                    USING ERRCODE = '23514';
            END IF;

            -- Cryptographic ticket verification
            v_txid := txid_current();
            v_expected_ticket := _smartai_compute_deprovision_ticket(v_target_id, v_txid);
            IF (v_ticket <> v_expected_ticket) THEN
                RAISE EXCEPTION 'TamperedDeprovisioningTicketViolation: Invalid or forged transaction deprovisioning ticket.'
                    USING ERRCODE = '23514';
            END IF;

            RETURN OLD;
        ELSE
            RAISE EXCEPTION 'ImmutableAuditLogViolation: Audit logs are immutable records and cannot be deleted.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_prevent_audit_log_modification
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_modification();


-- 4. Grant table access to ordinary application user (smartai_app_user)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE attendance_correction_requests TO smartai_app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE notifications TO smartai_app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE audit_logs TO smartai_app_user;
