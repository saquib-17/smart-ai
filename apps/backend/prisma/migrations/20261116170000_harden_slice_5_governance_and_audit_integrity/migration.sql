-- Migration: 20261116170000_harden_slice_5_governance_and_audit_integrity
-- Purpose: Complete IAM role/permission authorization for attendance correction reviews,
--          remove READ from notification_delivery_status enum to prevent state contradictions,
--          add recursive/nested/case-variant sensitive payload checking for audit logs and notifications.

-- ==============================================================================
-- 1. NOTIFICATION STATE CONSISTENCY: REMOVE 'READ' FROM DELIVERY STATUS ENUM
-- ==============================================================================

-- Update any existing notifications marked as READ delivery status to SENT
UPDATE public.notifications
SET delivery_status = 'SENT'
WHERE delivery_status::text = 'READ';

-- Create new enum without READ
CREATE TYPE notification_delivery_status_v2 AS ENUM ('PENDING', 'SENT', 'FAILED');

-- Swap column to new enum type
ALTER TABLE public.notifications ALTER COLUMN delivery_status DROP DEFAULT;

ALTER TABLE public.notifications 
ALTER COLUMN delivery_status TYPE notification_delivery_status_v2 
USING delivery_status::text::notification_delivery_status_v2;

ALTER TABLE public.notifications ALTER COLUMN delivery_status SET DEFAULT 'SENT';

-- Drop old enum type and rename new enum
DROP TYPE notification_delivery_status;
ALTER TYPE notification_delivery_status_v2 RENAME TO notification_delivery_status;

-- Add database CHECK constraint ensuring contradictory delivery/read states cannot be stored
ALTER TABLE public.notifications
ADD CONSTRAINT chk_notification_delivery_read_state 
CHECK (NOT (delivery_status IN ('PENDING', 'FAILED') AND is_read = TRUE));


-- ==============================================================================
-- 2. RECURSIVE SENSITIVE PAYLOAD INSPECTION FUNCTION
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.fn_find_sensitive_json_key(p_json JSONB)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_type TEXT;
    v_key TEXT;
    v_val JSONB;
    v_elem JSONB;
    v_sub_key TEXT;
    v_norm_key TEXT;
BEGIN
    IF p_json IS NULL THEN
        RETURN NULL;
    END IF;

    v_type := jsonb_typeof(p_json);

    IF v_type = 'object' THEN
        FOR v_key, v_val IN SELECT key, value FROM jsonb_each(p_json)
        LOOP
            -- Normalize: lower-case and strip separators (_, -, whitespace)
            v_norm_key := lower(regexp_replace(v_key, '[_\-\s]', '', 'g'));

            -- Check for forbidden key stems
            IF v_norm_key IN (
                'password', 'passwordhash', 'passhash', 'passwd', 'secret', 
                'secretbytes', 'secretkey', 'privatekey', 'token', 'accesstoken', 
                'refreshtoken', 'bearer', 'authheader', 'templateciphertext', 
                'biometrictemplate', 'biometricvector', 'facialembedding', 
                'facenetvector', 'encryptionnonce', 'initializationvector', 
                'authtag', 'authenticationtag', 'gcmtag'
            ) OR v_norm_key LIKE '%password%'
              OR v_norm_key LIKE '%secretbytes%'
              OR v_norm_key LIKE '%templateciphertext%'
              OR v_norm_key LIKE '%encryptionnonce%'
              OR v_norm_key LIKE '%authenticationtag%'
              OR v_norm_key LIKE '%biometricvector%'
            THEN
                RETURN v_key;
            END IF;

            -- If value is nested object or array, recurse
            IF jsonb_typeof(v_val) IN ('object', 'array') THEN
                v_sub_key := public.fn_find_sensitive_json_key(v_val);
                IF v_sub_key IS NOT NULL THEN
                    RETURN v_key || '.' || v_sub_key;
                END IF;
            END IF;
        END LOOP;

    ELSIF v_type = 'array' THEN
        FOR v_elem IN SELECT value FROM jsonb_array_elements(p_json)
        LOOP
            IF jsonb_typeof(v_elem) IN ('object', 'array') THEN
                v_sub_key := public.fn_find_sensitive_json_key(v_elem);
                IF v_sub_key IS NOT NULL THEN
                    RETURN '[]' || '.' || v_sub_key;
                END IF;
            END IF;
        END LOOP;
    END IF;

    RETURN NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fn_find_sensitive_json_key(JSONB) TO smartai_app_user;


-- ==============================================================================
-- 3. AUDIT LOG INTEGRITY TRIGGER (RECURSIVE SENSITIVE CHECK)
-- ==============================================================================

CREATE OR REPLACE FUNCTION check_audit_log_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_membership_inst_id UUID;
    v_offending_key TEXT;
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

    -- 2. Sensitive payload check in previous_state (recursive across all depths & case variants)
    IF NEW.previous_state IS NOT NULL THEN
        v_offending_key := public.fn_find_sensitive_json_key(NEW.previous_state);
        IF v_offending_key IS NOT NULL THEN
            RAISE EXCEPTION 'SensitiveAuditPayloadViolation: previous_state contains prohibited sensitive property "%"', v_offending_key
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- 3. Sensitive payload check in new_state (recursive across all depths & case variants)
    IF NEW.new_state IS NOT NULL THEN
        v_offending_key := public.fn_find_sensitive_json_key(NEW.new_state);
        IF v_offending_key IS NOT NULL THEN
            RAISE EXCEPTION 'SensitiveAuditPayloadViolation: new_state contains prohibited sensitive property "%"', v_offending_key
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ==============================================================================
-- 4. NOTIFICATION INTEGRITY TRIGGER (RECURSIVE SENSITIVE CHECK)
-- ==============================================================================

CREATE OR REPLACE FUNCTION check_notification_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_recipient_inst_id UUID;
    v_offending_key TEXT;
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

    -- 2. Sensitive metadata check (recursive across all depths & case variants)
    IF NEW.metadata IS NOT NULL THEN
        v_offending_key := public.fn_find_sensitive_json_key(NEW.metadata);
        IF v_offending_key IS NOT NULL THEN
            RAISE EXCEPTION 'SensitiveNotificationMetadataViolation: Metadata contains forbidden sensitive property "%"', v_offending_key
                USING ERRCODE = '23514';
        END IF;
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


-- ==============================================================================
-- 5. ATTENDANCE CORRECTION REQUEST TRIGGER (COMPLETE IAM AUTHORIZATION)
-- ==============================================================================

CREATE OR REPLACE FUNCTION check_attendance_correction_request_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_rec_inst_id UUID;
    v_rec_enrollment_id UUID;
    v_enrollment_inst_id UUID;
    v_enrollment_student_membership_id UUID;
    v_reviewer_inst_id UUID;
    v_reviewer_role_id UUID;
    v_reviewer_role_code VARCHAR(64);
    v_has_review_privilege BOOLEAN;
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
        SELECT m.institution_id, r.id, r.code
        INTO v_reviewer_inst_id, v_reviewer_role_id, v_reviewer_role_code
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

        -- Complete IAM Authorization Check:
        -- Must reject STUDENT explicitly AND require reviewer to either hold an authorized teaching/admin role
        -- OR possess ATTENDANCE_RECORD_VERIFY / ATTENDANCE_MANUAL_OVERRIDE permission in role_permissions
        v_has_review_privilege := (
            v_reviewer_role_code IN (
                'TEACHER', 'PROFESSOR', 'ASSOCIATE_PROFESSOR', 'ASSISTANT_PROFESSOR',
                'LECTURER', 'INSTRUCTOR', 'FACULTY', 'ADMIN', 'INSTITUTION_ADMIN', 'SUPER_ADMIN'
            )
            OR EXISTS (
                SELECT 1 FROM public.role_permissions rp
                JOIN public.permissions p ON rp.permission_id = p.id
                WHERE rp.role_id = v_reviewer_role_id
                  AND p.code IN ('ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_MANUAL_OVERRIDE')
            )
        ) AND (v_reviewer_role_code <> 'STUDENT');

        IF NOT v_has_review_privilege THEN
            RAISE EXCEPTION 'UnauthorizedCorrectionReviewerViolation: Reviewer role "%" lacks authorization to review attendance correction requests.',
                v_reviewer_role_code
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
