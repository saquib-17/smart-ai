-- DropIndex
DROP INDEX IF EXISTS "institution_memberships_institution_id_user_id_role_id_key";

-- CreateIndex: Enforce exactly one membership per user per institution
CREATE UNIQUE INDEX "institution_memberships_institution_id_user_id_key" ON "institution_memberships"("institution_id", "user_id");

-- CreateIndex: Case-insensitive email uniqueness on users
CREATE UNIQUE INDEX IF NOT EXISTS "idx_users_email_lower" ON "users"(LOWER("email"));

-- Cross-Tenant Integrity Trigger:
-- Ensures an institution-specific role belonging to Institution A can NEVER be assigned to a membership in Institution B
CREATE OR REPLACE FUNCTION check_membership_role_tenant()
RETURNS TRIGGER AS $$
DECLARE
    role_inst_id UUID;
BEGIN
    SELECT institution_id INTO role_inst_id
    FROM roles WHERE id = NEW.role_id;

    IF role_inst_id IS NOT NULL AND role_inst_id <> NEW.institution_id THEN
        RAISE EXCEPTION 'CrossTenantRoleViolation: Role % belongs to institution %, cannot be assigned to membership in institution %',
            NEW.role_id, role_inst_id, NEW.institution_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_membership_role_tenant ON institution_memberships;

CREATE TRIGGER trg_check_membership_role_tenant
BEFORE INSERT OR UPDATE OF institution_id, role_id ON institution_memberships
FOR EACH ROW EXECUTE FUNCTION check_membership_role_tenant();
