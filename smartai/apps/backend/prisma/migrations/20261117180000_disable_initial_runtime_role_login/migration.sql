-- Migration: 20261117180000_disable_initial_runtime_role_login
-- Purpose: Protect fresh database installations from the historical runtime credential.
--          Disables direct LOGIN for smartai_app_runtime until an environment-specific
--          cryptographically secure credential is provisioned via the provisioning utility.
--          This preserves the immutable checksum and historical SQL of Migration 14 while
--          guaranteeing that the historical credential cannot authenticate in any environment.

DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'smartai_app_runtime') THEN
        ALTER ROLE smartai_app_runtime NOLOGIN;
    END IF;
END
$$;
