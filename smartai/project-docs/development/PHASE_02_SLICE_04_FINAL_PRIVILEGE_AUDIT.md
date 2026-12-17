# SmartAI 2.0 — Phase 2, Slice 4 Final Privilege & Security Audit

**Document Version:** 1.0.0  
**Phase:** Phase 2 — Database Implementation & Hardening  
**Target:** Migration 9 (`20261116130000_secure_verification_attempt_deprovisioning`) & Migration 10 (`20261116140000_harden_deprovisioning_secrets_and_search_path`)  
**Status:** AUDITED & VERIFIED  
**Date:** November 16, 2026  

---

## 1. Audit Overview & Objectives

Following the implementation of Migration 9, a targeted security audit was conducted on the newly introduced functions, role privileges, and cryptographic secrets. The audit evaluated four specific dimensions:
1. **HMAC Secret Protection**: Discovery resistance, storage isolation, and cryptographic transaction binding.
2. **`SECURITY DEFINER` Integrity**: `search_path` pinning, schema creation boundaries, and trojan-horse prevention.
3. **Database Role Privileges**: Separation between ordinary application connections (`smartai_app_user`) and privileged operator roles (`smartai_platform_admin`).
4. **Deprovisioning Authorization & Replay Defense**: Cross-transaction ticket reuse, forged ticket rejection, and cross-tenant mismatch rejection.

---

## 2. Audit Findings & Remediations

### Finding 1: HMAC Secret Was Hardcoded in Function Definition (Remediated in Migration 10)
- **Vulnerability**: In Migration 9, `_smartai_compute_deprovision_ticket` concatenated `:SMARTAI_HARDENED_DEPROVISION_SECRET_2026` as a static string literal directly in the function body. Because PostgreSQL grants `SELECT` on `pg_proc` to `PUBLIC` by default, any database user (including an ordinary tenant or application connection) querying `SELECT prosrc FROM pg_proc WHERE proname = '_smartai_compute_deprovision_ticket'` could read the plaintext secret string.
- **Remediation (Migration 10)**:
  - Created an isolated private schema `smartai_internal` (`REVOKE ALL ON SCHEMA smartai_internal FROM PUBLIC, smartai_app_user`).
  - Created an encrypted secrets table `smartai_internal.system_secrets` (`REVOKE ALL FROM PUBLIC, smartai_app_user; GRANT SELECT ON TABLE smartai_internal.system_secrets TO smartai_platform_admin`).
  - Seeded a cryptographically random 256-bit secret generated dynamically at migration time via `sha256(gen_random_uuid()::text::bytea || clock_timestamp()::text::bytea)`.
  - Refactored `_smartai_compute_deprovision_ticket` to dynamically read the secret from `smartai_internal.system_secrets`.
  - **Verification**: Tests confirm `smartai_app_user` attempting to read `smartai_internal.system_secrets` is immediately rejected with PostgreSQL error `42501: permission denied for schema smartai_internal`.

### Finding 2: `SECURITY DEFINER` Functions Lacked Pinned `search_path` (Remediated in Migration 10)
- **Vulnerability**: In Migration 9, `_smartai_compute_deprovision_ticket`, `authorize_institution_deprovisioning`, and `deprovision_institution` were declared `SECURITY DEFINER` without an explicit `SET search_path`. In PostgreSQL, a `SECURITY DEFINER` function without a fixed `search_path` resolves unqualified function names and operators using the caller's active search path. If an untrusted caller configured their search path or created shadowing functions in `public`, the privileged function could execute attacker-controlled code under superuser/owner privileges (CWE-426 / Search Path Hijacking).
- **Remediation (Migration 10)**:
  - Every `SECURITY DEFINER` function now pins `search_path` explicitly:
    - `_smartai_compute_deprovision_ticket`: `SET search_path = pg_catalog, smartai_internal`
    - `authorize_institution_deprovisioning`: `SET search_path = pg_catalog, public, smartai_internal`
    - `deprovision_institution`: `SET search_path = pg_catalog, public, smartai_internal`
    - `prevent_verification_attempt_modification`: `SET search_path = pg_catalog, public, smartai_internal`
  - All table references in privileged functions were converted to schema-qualified identifiers (`public.institutions`, `smartai_internal.system_secrets`).
  - Schema creation permissions were revoked from untrusted roles: `REVOKE CREATE ON SCHEMA public FROM PUBLIC, smartai_app_user;`.

### Finding 3: Database Role Boundaries & Application Connection Security
- **Role Isolation Audit**:
  - `smartai_platform_admin` (`NOLOGIN`): Role dedicated strictly to platform operations. Only members of this role (and superusers) possess `EXECUTE` privileges on deprovisioning functions.
  - `smartai_app_user` (`NOLOGIN`): Role representing ordinary application backend execution. Possesses zero administrative privileges:
    - `rolsuper = false`
    - `rolcreaterole = false`
    - `rolcreatedb = false`
    - `rolcanlogin = false` (or dedicated password login in production)
    - `rolbypassrls = false`
    - `pg_has_role('smartai_app_user', 'smartai_platform_admin', 'MEMBER') = false`
  - Explicit `REVOKE ALL ON FUNCTION ... FROM PUBLIC` ensures no role can execute deprovisioning routines unless explicitly granted.

---

## 3. Deprovisioning Authorization & Immutability Verification

The expanded Slice 4 test suite (`smartai/apps/backend/tests/slice4.test.ts`) validates all critical authorization pathways across Tests 34–43:

| Test # | Test Name | Invalidation / Verification Scenario | Result |
|---|---|---|---|
| **Test 34** | Direct DELETE Rejection | Direct `DELETE FROM verification_attempts` rejected unconditionally (`ImmutableVerificationAttemptViolation`) | ✅ PASS |
| **Test 35** | Audit Result Immutability | Updating `result` or `failure_reason` rejected unconditionally (`ImmutableVerificationAttemptViolation`) | ✅ PASS |
| **Test 36** | Telemetry Metadata Immutability | Updating `metadata` payload rejected unconditionally (`ImmutableVerificationAttemptViolation`) | ✅ PASS |
| **Test 37** | Permitted Single Linking | Updating `attendance_record_id` once from `NULL` to valid record ID succeeds | ✅ PASS |
| **Test 38** | Re-linking / Unlinking Rejection | Modifying or nullifying established `attendance_record_id` rejected (`ImmutableVerificationAttemptViolation`) | ✅ PASS |
| **Test 39** | Ordinary App Role Denial | Role `smartai_app_user` blocked from: direct delete, invoking authorization function, forging session variables, and reading `smartai_internal.system_secrets` (`42501`) | ✅ PASS |
| **Test 40** | Unauthorized Transaction Context | Rejection when session variable is forged with bogus ticket (`TamperedDeprovisioningTicketViolation`); rejection when target institution does not match row (`MismatchedDeprovisioningViolation`) | ✅ PASS |
| **Test 41** | Cross-Transaction Ticket Reuse Denial | Ticket computed in Transaction 1 cannot be reused in Transaction 2 (rejected with `TamperedDeprovisioningTicketViolation` due to distinct `txid_current()`) | ✅ PASS |
| **Test 42** | Database Role Privilege Audit | Validated `smartai_app_user` attributes in `pg_roles` (`rolsuper=false`, `rolcreaterole=false`, `rolcreatedb=false`, `rolbypassrls=false`) and confirmed `is_member = false` for `smartai_platform_admin` | ✅ PASS |
| **Test 43** | Authorized Deprovisioning Mechanism | Validated that `deprovision_institution` rejects invalid confirmation slugs (`InvalidConfirmationSlugViolation`) and cleanly cascades parent deletion when valid, destroying institution and verification attempts together | ✅ PASS |

---

## 4. Full Regression Results

All four regression test suites pass with 100% success rate:

```
======================================================
Slice 1: npm run test:slice1 -> 12/12 PASSED (Exit Code 0)
Slice 2: npm run test:slice2 -> 16/16 PASSED (Exit Code 0)
Slice 3: npm run test:slice3 -> 22/22 PASSED (Exit Code 0)
Slice 4: npm run test:slice4 -> 47/47 PASSED (Exit Code 0)
======================================================
CUMULATIVE TEST SUITE: 97 / 97 PASSED (100% Success Rate)
```

---

## 5. Migration History & Database Status

`npx prisma migrate status` report:
```
10 migrations found in prisma/migrations
Database schema is up to date!
Exit Code: 0
```

### Complete Migration Ledger
1. `20261114133416_init_slice_1_identity_and_iam`
2. `20261114135500_enforce_single_membership_per_institution`
3. `20261114140500_init_slice_2_academic_hierarchy`
4. `20261114143200_init_slice_3_academic_relationships`
5. `20261114161500_harden_slice_3_academic_integrity`
6. `20261115110000_restrict_teacher_assignment_subject_offering`
7. `20261115120000_init_slice_4_attendance_and_biometrics`
8. `20261116120000_harden_slice_4_security_and_integrity`
9. `20261116130000_secure_verification_attempt_deprovisioning`
10. `20261116140000_harden_deprovisioning_secrets_and_search_path`

---

## 6. Remaining Operating Boundaries

1. **Superuser Omnipotence**: A database superuser (`postgres`) by PostgreSQL design can bypass role restrictions. Production databases must restrict superuser access to automated migrations and emergency maintenance, with day-to-day operations connecting as `smartai_app_user`.
2. **In-Flight Deprovisioning Single-Use Lifecycle**: Authorization parameters registered via `set_config(..., ..., true)` are strictly scoped to the active transaction. Once committed or rolled back, the authorization state immediately vanishes.
3. **Scope Enforced**: No Slice 5 models (`attendance_correction_requests`, `notifications`, `audit_logs`), application APIs, or frontend code were touched. Execution is halted awaiting review.
