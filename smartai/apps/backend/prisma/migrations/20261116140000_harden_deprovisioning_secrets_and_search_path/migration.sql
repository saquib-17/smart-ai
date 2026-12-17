-- Migration: 20261116140000_harden_deprovisioning_secrets_and_search_path
-- Purpose: Protect HMAC secrets in isolated schema, pin search_path on all SECURITY DEFINER functions, and enforce strict role boundaries

-- 1. Create isolated internal schema for sensitive system secrets
CREATE SCHEMA IF NOT EXISTS smartai_internal;

-- Revoke all privileges on smartai_internal from PUBLIC and smartai_app_user
REVOKE ALL ON SCHEMA smartai_internal FROM PUBLIC;
REVOKE ALL ON SCHEMA smartai_internal FROM smartai_app_user;
GRANT USAGE ON SCHEMA smartai_internal TO smartai_platform_admin;

-- 2. Create table for system secrets in smartai_internal
CREATE TABLE IF NOT EXISTS smartai_internal.system_secrets (
    key_name VARCHAR(64) PRIMARY KEY,
    secret_value VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Revoke all privileges on system_secrets from PUBLIC and smartai_app_user
REVOKE ALL ON TABLE smartai_internal.system_secrets FROM PUBLIC;
REVOKE ALL ON TABLE smartai_internal.system_secrets FROM smartai_app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE smartai_internal.system_secrets TO smartai_platform_admin;

-- 3. Initialize high-entropy cryptographic HMAC seed
INSERT INTO smartai_internal.system_secrets (key_name, secret_value)
VALUES ('deprovision_hmac_secret', encode(sha256(gen_random_uuid()::text::bytea || clock_timestamp()::text::bytea), 'hex'))
ON CONFLICT (key_name) DO NOTHING;

-- 4. Replace _smartai_compute_deprovision_ticket with dynamic secret lookup and pinned search_path
CREATE OR REPLACE FUNCTION _smartai_compute_deprovision_ticket(p_inst_id UUID, p_txid BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, smartai_internal
AS $$
DECLARE
    v_secret VARCHAR(255);
BEGIN
    SELECT secret_value INTO v_secret
    FROM smartai_internal.system_secrets
    WHERE key_name = 'deprovision_hmac_secret';

    IF v_secret IS NULL THEN
        RAISE EXCEPTION 'SystemSecretNotFoundViolation: Deprovisioning secret is not configured'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN encode(sha256((p_inst_id::text || ':' || p_txid::text || ':' || v_secret)::bytea), 'hex');
END;
$$;

-- 5. Replace authorize_institution_deprovisioning with pinned search_path
CREATE OR REPLACE FUNCTION authorize_institution_deprovisioning(
    p_institution_id UUID,
    p_confirmation_slug VARCHAR(64)
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, smartai_internal
AS $$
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
    SELECT slug INTO v_actual_slug FROM public.institutions WHERE id = p_institution_id;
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
$$;

-- 6. Replace deprovision_institution with pinned search_path
CREATE OR REPLACE FUNCTION deprovision_institution(
    p_institution_id UUID,
    p_confirmation_slug VARCHAR(64)
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, smartai_internal
AS $$
BEGIN
    -- Authorize the deprovisioning for the current transaction
    PERFORM authorize_institution_deprovisioning(p_institution_id, p_confirmation_slug);

    -- Execute cascade deletion of the target institution and its children
    DELETE FROM public.institutions WHERE id = p_institution_id;

    -- Reset transaction state
    PERFORM set_config('smartai.deprovisioning_in_progress', 'false', true);
    RETURN TRUE;
END;
$$;

-- 7. Replace prevent_verification_attempt_modification trigger function with pinned search_path
CREATE OR REPLACE FUNCTION prevent_verification_attempt_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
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
$$;

-- 8. Explicit permissions hardening
REVOKE ALL ON FUNCTION _smartai_compute_deprovision_ticket FROM PUBLIC;
REVOKE ALL ON FUNCTION authorize_institution_deprovisioning FROM PUBLIC;
REVOKE ALL ON FUNCTION deprovision_institution FROM PUBLIC;

GRANT EXECUTE ON FUNCTION _smartai_compute_deprovision_ticket TO smartai_platform_admin;
GRANT EXECUTE ON FUNCTION authorize_institution_deprovisioning TO smartai_platform_admin;
GRANT EXECUTE ON FUNCTION deprovision_institution TO smartai_platform_admin;

-- Revoke schema creation privileges from public and smartai_app_user to prevent search-path shadowing
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM smartai_app_user;
