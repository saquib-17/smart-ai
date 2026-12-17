-- Migration: 20261116233000_init_phase_3_auth_and_runtime_role
-- Purpose: Implement refresh token session management for Phase 3 Slice 1,
--          establish dedicated non-superuser LOGIN role (smartai_app_runtime),
--          and maintain strict privilege separation.

-- ==============================================================================
-- 1. REFRESH TOKENS TABLE (SESSION MANAGEMENT & ROTATION)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    family_id UUID NOT NULL DEFAULT gen_random_uuid(),
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ(6) NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(64) NULL,
    user_agent TEXT NULL,
    CONSTRAINT fk_refresh_tokens_user
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

-- Performance and lookup indexes
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON public.refresh_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON public.refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id ON public.refresh_tokens(family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires_at ON public.refresh_tokens(expires_at);

-- Grant permissions to standard application user group
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.refresh_tokens TO smartai_app_user;


-- ==============================================================================
-- 2. DEDICATED APPLICATION RUNTIME LOGIN ROLE (NON-SUPERUSER)
-- ==============================================================================

DO $$
BEGIN
    -- Create dedicated non-superuser login role for backend application connections
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'smartai_app_runtime') THEN
        CREATE ROLE smartai_app_runtime WITH 
            LOGIN 
            PASSWORD 'smartai_app_password_2026' 
            NOSUPERUSER 
            NOCREATEDB 
            NOCREATEROLE 
            INHERIT;
    END IF;
END
$$;

-- Grant membership in smartai_app_user (grants CRUD on public domain tables)
GRANT smartai_app_user TO smartai_app_runtime;

-- Guarantee that runtime role CANNOT inherit platform administrator privileges
REVOKE smartai_platform_admin FROM smartai_app_runtime;

-- Schema usage permissions
GRANT USAGE ON SCHEMA public TO smartai_app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO smartai_app_runtime;

-- Strictly isolate internal schema and secrets from application runtime role
REVOKE ALL ON SCHEMA smartai_internal FROM smartai_app_runtime;
