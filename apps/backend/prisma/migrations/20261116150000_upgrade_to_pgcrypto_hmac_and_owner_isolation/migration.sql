-- Migration: 20261116150000_upgrade_to_pgcrypto_hmac_and_owner_isolation
-- Purpose: Enable pgcrypto for 256-bit cryptographic entropy (gen_random_bytes), RFC 2104 HMAC-SHA256, and restrict system secret access strictly to trusted function owner

-- 1. Ensure pgcrypto extension is active
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Upgrade system_secrets table with strict 32-byte binary column
ALTER TABLE smartai_internal.system_secrets ADD COLUMN IF NOT EXISTS secret_bytes BYTEA;

-- Seed 32 cryptographically secure random bytes (256 bits of true entropy)
UPDATE smartai_internal.system_secrets
SET secret_bytes = gen_random_bytes(32)
WHERE key_name = 'deprovision_hmac_secret';

-- If row didn't exist, insert with gen_random_bytes(32)
INSERT INTO smartai_internal.system_secrets (key_name, secret_bytes, secret_value)
VALUES ('deprovision_hmac_secret', gen_random_bytes(32), 'SECURED_IN_SECRET_BYTES')
ON CONFLICT (key_name) DO UPDATE
SET secret_bytes = gen_random_bytes(32);

-- Enforce strict 32-byte length check constraint on secret_bytes
ALTER TABLE smartai_internal.system_secrets
DROP CONSTRAINT IF EXISTS chk_secret_bytes_len;

ALTER TABLE smartai_internal.system_secrets
ADD CONSTRAINT chk_secret_bytes_len CHECK (octet_length(secret_bytes) = 32);

-- 3. Restrict secret access strictly to table owner (postgres); revoke from ALL users including smartai_platform_admin
REVOKE ALL ON TABLE smartai_internal.system_secrets FROM PUBLIC;
REVOKE ALL ON TABLE smartai_internal.system_secrets FROM smartai_app_user;
REVOKE ALL ON TABLE smartai_internal.system_secrets FROM smartai_platform_admin;

-- 4. Upgrade _smartai_compute_deprovision_ticket to use RFC 2104 public.hmac() with 32-byte secret
CREATE OR REPLACE FUNCTION _smartai_compute_deprovision_ticket(p_inst_id UUID, p_txid BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, smartai_internal
AS $$
DECLARE
    v_secret BYTEA;
BEGIN
    SELECT secret_bytes INTO v_secret
    FROM smartai_internal.system_secrets
    WHERE key_name = 'deprovision_hmac_secret';

    IF v_secret IS NULL THEN
        RAISE EXCEPTION 'SystemSecretNotFoundViolation: Deprovisioning secret is not configured'
            USING ERRCODE = 'P0002';
    END IF;

    -- Compute true RFC 2104 HMAC-SHA256 using pgcrypto hmac()
    RETURN encode(public.hmac((p_inst_id::text || ':' || p_txid::text)::bytea, v_secret, 'sha256'::text), 'hex');
END;
$$;

-- 5. Re-affirm execute permissions
REVOKE ALL ON FUNCTION _smartai_compute_deprovision_ticket FROM PUBLIC;
GRANT EXECUTE ON FUNCTION _smartai_compute_deprovision_ticket TO smartai_platform_admin;
