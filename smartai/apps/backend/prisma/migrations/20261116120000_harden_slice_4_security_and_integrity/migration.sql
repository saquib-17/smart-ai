-- Migration: 20261116120000_harden_slice_4_security_and_integrity
-- Purpose: Implement QR Challenge Replay Protection, VerificationAttempt Immutability, and Biometric Consent Withdrawal Cascade

-- ==============================================================================
-- 1. TASK 1: QR CHALLENGE REPLAY PROTECTION
-- ==============================================================================

-- Create Enum qr_challenge_status
CREATE TYPE "qr_challenge_status" AS ENUM ('ACTIVE', 'CONSUMED', 'EXPIRED', 'REVOKED');

-- Create Table qr_challenges
CREATE TABLE "qr_challenges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "nonce_hash" VARCHAR(64) NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "status" "qr_challenge_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_challenges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "uq_qr_challenge_nonce_hash" UNIQUE ("nonce_hash")
);

-- Foreign Keys for qr_challenges
ALTER TABLE "qr_challenges"
ADD CONSTRAINT "qr_challenges_institution_id_fkey"
FOREIGN KEY ("institution_id") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "qr_challenges"
ADD CONSTRAINT "qr_challenges_attendance_session_id_fkey"
FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Indexes for qr_challenges
CREATE INDEX "idx_qr_challenges_institution_id" ON "qr_challenges"("institution_id");
CREATE INDEX "idx_qr_challenges_session_status" ON "qr_challenges"("attendance_session_id", "status");
CREATE INDEX "idx_qr_challenges_expires_at" ON "qr_challenges"("expires_at");

-- CHECK constraint for qr_challenges
ALTER TABLE "qr_challenges"
ADD CONSTRAINT "chk_qr_challenge_expiry"
CHECK ("expires_at" > "issued_at");

-- Trigger: Check QrChallenge Integrity (Tenant isolation and session QR enabled)
CREATE OR REPLACE FUNCTION check_qr_challenge_integrity()
RETURNS TRIGGER AS $$
DECLARE
    sess_inst_id UUID;
    sess_qr_enabled BOOLEAN;
BEGIN
    SELECT institution_id, qr_enabled 
    INTO sess_inst_id, sess_qr_enabled
    FROM attendance_sessions
    WHERE id = NEW.attendance_session_id;

    IF sess_inst_id IS NOT NULL AND sess_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantQrChallengeViolation: Session % belongs to institution %, not challenge institution %',
            NEW.attendance_session_id, sess_inst_id, NEW.institution_id;
    END IF;

    IF sess_qr_enabled IS NOT NULL AND sess_qr_enabled = FALSE THEN
        RAISE EXCEPTION 'QrDisabledSessionViolation: Session % has QR attendance disabled',
            NEW.attendance_session_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_qr_challenge_integrity ON qr_challenges;
CREATE TRIGGER trg_check_qr_challenge_integrity
BEFORE INSERT OR UPDATE OF institution_id, attendance_session_id ON qr_challenges
FOR EACH ROW EXECUTE FUNCTION check_qr_challenge_integrity();

-- Trigger: Prevent Invalid QrChallenge Consumption (Reuse, Expired, Revoked)
CREATE OR REPLACE FUNCTION prevent_invalid_qr_challenge_consumption()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status = 'CONSUMED' AND NEW.status = 'CONSUMED' AND OLD.consumed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'QrChallengeAlreadyConsumedViolation: Challenge has already been consumed at %', OLD.consumed_at
            USING ERRCODE = '23514';
    END IF;

    IF (NEW.status = 'CONSUMED' AND OLD.expires_at <= CURRENT_TIMESTAMP) THEN
        RAISE EXCEPTION 'QrChallengeExpiredViolation: Challenge expired at %', OLD.expires_at
            USING ERRCODE = '23514';
    END IF;

    IF (OLD.status = 'REVOKED' AND NEW.status = 'CONSUMED') THEN
        RAISE EXCEPTION 'QrChallengeRevokedViolation: Challenge has been revoked'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_invalid_qr_challenge_consumption ON qr_challenges;
CREATE TRIGGER trg_prevent_invalid_qr_challenge_consumption
BEFORE UPDATE OF status, consumed_at ON qr_challenges
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_qr_challenge_consumption();

-- ==============================================================================
-- 2. TASK 2: VERIFICATIONATTEMPT IMMUTABILITY PROTECTION
-- ==============================================================================

CREATE OR REPLACE FUNCTION prevent_verification_attempt_modification()
RETURNS TRIGGER AS $$
DECLARE
    c_query TEXT;
BEGIN
    -- Protect against direct DELETE of verification attempts
    IF (TG_OP = 'DELETE') THEN
        c_query := current_query();
        -- Allow cascade deletions when dropping/deleting a tenant institution
        IF (c_query ILIKE '%verification_attempts%') THEN
            RAISE EXCEPTION 'ImmutableVerificationAttemptViolation: Verification attempts are immutable audit records and cannot be deleted.'
                USING ERRCODE = '23514';
        END IF;
        RETURN OLD;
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

DROP TRIGGER IF EXISTS trg_prevent_verification_attempt_modification ON verification_attempts;
CREATE TRIGGER trg_prevent_verification_attempt_modification
BEFORE UPDATE OR DELETE ON verification_attempts
FOR EACH ROW EXECUTE FUNCTION prevent_verification_attempt_modification();

-- ==============================================================================
-- 3. TASK 3: BIOMETRIC CONSENT WITHDRAWAL CASCADE TRIGGER
-- ==============================================================================

CREATE OR REPLACE FUNCTION cascade_consent_withdrawal_to_profiles()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status = 'GRANTED' AND NEW.status IN ('WITHDRAWN', 'REVOKED', 'EXPIRED')) THEN
        UPDATE biometric_profiles
        SET status = 'REVOKED',
            updated_at = CURRENT_TIMESTAMP
        WHERE biometric_consent_id = NEW.id
          AND status = 'ACTIVE';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cascade_consent_withdrawal_to_profiles ON biometric_consents;
CREATE TRIGGER trg_cascade_consent_withdrawal_to_profiles
AFTER UPDATE OF status ON biometric_consents
FOR EACH ROW EXECUTE FUNCTION cascade_consent_withdrawal_to_profiles();
