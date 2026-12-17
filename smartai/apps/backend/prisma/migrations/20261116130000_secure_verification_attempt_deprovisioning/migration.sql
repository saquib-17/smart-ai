-- Migration: 20261116130000_secure_verification_attempt_deprovisioning
-- Purpose: Replace query-text inspection (current_query) with role-based and cryptographically verified transaction-scoped authorization for institution deprovisioning

-- 1. Create dedicated database roles
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'smartai_platform_admin') THEN
        CREATE ROLE smartai_platform_admin NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'smartai_app_user') THEN
        CREATE ROLE smartai_app_user NOLOGIN;
    END IF;
END $$;

-- Grant platform admin role to current migration/database owner
GRANT smartai_platform_admin TO CURRENT_USER;

-- 2. Internal Ticket Generation Function (Cryptographically verified)
CREATE OR REPLACE FUNCTION _smartai_compute_deprovision_ticket(p_inst_id UUID, p_txid BIGINT)
RETURNS TEXT AS $$
BEGIN
    RETURN encode(sha256((p_inst_id::text || ':' || p_txid::text || ':SMARTAI_HARDENED_DEPROVISION_SECRET_2026')::bytea), 'hex');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Controlled Authorization Function
CREATE OR REPLACE FUNCTION authorize_institution_deprovisioning(
    p_institution_id UUID,
    p_confirmation_slug VARCHAR(64)
)
RETURNS TEXT AS $$
DECLARE
    v_actual_slug VARCHAR(64);
    v_txid BIGINT;
    v_ticket TEXT;
    v_is_admin BOOLEAN;
BEGIN
    -- Explicit privilege check: caller must be member of smartai_platform_admin or superuser
    v_is_admin := (
        pg_has_role(CURRENT_USER, 'smartai_platform_admin', 'MEMBER')
        OR (SELECT rolsuper FROM pg_roles WHERE rolname = CURRENT_USER)
    );
    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'UnauthorizedDeprovisioningViolation: Role % lacks privilege to authorize institution deprovisioning.', CURRENT_USER
            USING ERRCODE = '42501';
    END IF;

    -- Validate institution existence and confirmation slug
    SELECT slug INTO v_actual_slug FROM institutions WHERE id = p_institution_id;
    IF v_actual_slug IS NULL THEN
        RAISE EXCEPTION 'InstitutionNotFoundViolation: Institution % does not exist.', p_institution_id
            USING ERRCODE = 'P0002';
    END IF;

    IF v_actual_slug <> p_confirmation_slug THEN
        RAISE EXCEPTION 'InvalidConfirmationSlugViolation: Provided slug "%" does not match institution slug "%".',
            p_confirmation_slug, v_actual_slug
            USING ERRCODE = '23514';
    END IF;

    -- Compute transaction-bound cryptographic ticket
    v_txid := txid_current();
    v_ticket := _smartai_compute_deprovision_ticket(p_institution_id, v_txid);

    -- Register strictly transaction-local authorization context (is_local = true)
    PERFORM set_config('smartai.deprovisioning_in_progress', 'true', true);
    PERFORM set_config('smartai.deprovision_target_institution_id', p_institution_id::text, true);
    PERFORM set_config('smartai.deprovision_ticket', v_ticket, true);

    RETURN v_ticket;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Single-Command Deprovisioning Procedure / Function
CREATE OR REPLACE FUNCTION deprovision_institution(
    p_institution_id UUID,
    p_confirmation_slug VARCHAR(64)
)
RETURNS BOOLEAN AS $$
BEGIN
    -- Authorize the deprovisioning for the current transaction
    PERFORM authorize_institution_deprovisioning(p_institution_id, p_confirmation_slug);

    -- Execute cascade deletion of the target institution and its children
    DELETE FROM institutions WHERE id = p_institution_id;

    -- Reset transaction state
    PERFORM set_config('smartai.deprovisioning_in_progress', 'false', true);
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Revoke execution from PUBLIC / ordinary application roles; grant strictly to smartai_platform_admin
REVOKE ALL ON FUNCTION _smartai_compute_deprovision_ticket FROM PUBLIC;
REVOKE ALL ON FUNCTION authorize_institution_deprovisioning FROM PUBLIC;
REVOKE ALL ON FUNCTION deprovision_institution FROM PUBLIC;

GRANT EXECUTE ON FUNCTION _smartai_compute_deprovision_ticket TO smartai_platform_admin;
GRANT EXECUTE ON FUNCTION authorize_institution_deprovisioning TO smartai_platform_admin;
GRANT EXECUTE ON FUNCTION deprovision_institution TO smartai_platform_admin;

-- Grant ordinary permissions to smartai_app_user
GRANT USAGE ON SCHEMA public TO smartai_app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO smartai_app_user;

-- 6. Replace Trigger Function on verification_attempts (removing all current_query text inspection)
CREATE OR REPLACE FUNCTION prevent_verification_attempt_modification()
RETURNS TRIGGER AS $$
DECLARE
    v_in_progress TEXT;
    v_target_id_str TEXT;
    v_target_id UUID;
    v_ticket TEXT;
    v_expected_ticket TEXT;
    v_txid BIGINT;
    v_is_admin BOOLEAN;
BEGIN
    -- Protect against DELETE operations
    IF (TG_OP = 'DELETE') THEN
        -- 1. Read transaction-local settings
        v_in_progress := COALESCE(current_setting('smartai.deprovisioning_in_progress', true), 'false');
        v_target_id_str := NULLIF(current_setting('smartai.deprovision_target_institution_id', true), '');
        v_ticket := NULLIF(current_setting('smartai.deprovision_ticket', true), '');

        -- 2. If deprovisioning is signaled, validate all security boundaries rigorously
        IF (v_in_progress = 'true' AND v_target_id_str IS NOT NULL AND v_ticket IS NOT NULL) THEN
            -- A. Privilege check: caller must hold platform admin role or superuser
            v_is_admin := (
                pg_has_role(CURRENT_USER, 'smartai_platform_admin', 'MEMBER')
                OR (SELECT rolsuper FROM pg_roles WHERE rolname = CURRENT_USER)
            );
            IF NOT v_is_admin THEN
                RAISE EXCEPTION 'UnauthorizedDeprovisioningViolation: Role % lacks privileges to deprovision verification attempts.', CURRENT_USER
                    USING ERRCODE = '42501';
            END IF;

            -- B. Target institution check: the row being deleted MUST belong to the deprovisioned institution
            v_target_id := v_target_id_str::UUID;
            IF (OLD.institution_id <> v_target_id) THEN
                RAISE EXCEPTION 'MismatchedDeprovisioningViolation: Attempt belongs to institution %, but active deprovisioning is for institution %.',
                    OLD.institution_id, v_target_id
                    USING ERRCODE = '23514';
            END IF;

            -- C. Validate the cryptographic ticket for this exact transaction ID
            v_txid := txid_current();
            v_expected_ticket := _smartai_compute_deprovision_ticket(v_target_id, v_txid);
            IF (v_ticket <> v_expected_ticket) THEN
                RAISE EXCEPTION 'TamperedDeprovisioningTicketViolation: Invalid or forged transaction deprovisioning ticket.'
                    USING ERRCODE = '23514';
            END IF;

            -- Authorized deprovisioning cascade: allow deletion
            RETURN OLD;
        END IF;

        -- In ALL other cases (direct DELETE, ordinary application queries, unauthorized sessions), strictly reject
        RAISE EXCEPTION 'ImmutableVerificationAttemptViolation: Verification attempts are immutable audit records and cannot be deleted.'
            USING ERRCODE = '23514';
    END IF;

    -- Protect against ordinary UPDATE
    IF (TG_OP = 'UPDATE') THEN
        -- Allow ONLY linking attendance_record_id from NULL to non-NULL
        IF (OLD.attendance_record_id IS NULL AND NEW.attendance_record_id IS NOT NULL) THEN
            -- Check that NO OTHER field changed
            IF (OLD.id = NEW.id
                AND OLD.institution_id = NEW.institution_id
                AND OLD.attendance_session_id = NEW.attendance_session_id
                AND OLD.student_enrollment_id = NEW.student_enrollment_id
                AND OLD.verification_method = NEW.verification_method
                AND OLD.result = NEW.result
                AND ((OLD.failure_reason IS NULL AND NEW.failure_reason IS NULL) OR (OLD.failure_reason = NEW.failure_reason))
                AND OLD.attempted_at = NEW.attempted_at
                AND ((OLD.request_id IS NULL AND NEW.request_id IS NULL) OR (OLD.request_id = NEW.request_id))
                AND ((OLD.metadata IS NULL AND NEW.metadata IS NULL) OR (OLD.metadata = NEW.metadata))
                AND OLD.created_at = NEW.created_at) THEN
                RETURN NEW;
            ELSE
                RAISE EXCEPTION 'ImmutableVerificationAttemptViolation: Cannot modify verification attempt fields during attendance record linking.'
                    USING ERRCODE = '23514';
            END IF;
        ELSE
            RAISE EXCEPTION 'ImmutableVerificationAttemptViolation: Verification attempts are immutable audit records and cannot be updated once linked or modified.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
