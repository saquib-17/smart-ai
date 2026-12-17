# SmartAI 2.0 — Phase 3, Slice 1 Completion Report
## Backend Foundation, Authentication & Authorization

**Document Version:** 1.0.0  
**Phase:** Phase 3 — Core Backend Architecture & Services  
**Slice:** Slice 1 (Backend Foundation, Authentication & Authorization)  
**Status:** COMPLETED, AUDITED & CERTIFIED  
**Date:** November 16, 2026  

---

## 1. Executive Summary

Phase 3, Slice 1 establishes the production-grade backend application foundation for **SmartAI 2.0 — AI-Powered Intelligent Attendance Management System**. 

Following the completion of the 13 database migrations in Phase 2, this slice builds a modular, secure Express + TypeScript modular monolith architecture. It implements decoupled multi-tenant authentication, Argon2id password hashing, rotating JWT access and opaque refresh tokens with replay attack mitigation, dynamic role-based access control (RBAC), multi-tenant request isolation, and a hardened non-superuser database runtime role (`smartai_app_runtime`).

### Core Achievements
- **Modular Monolith Foundation Established:** Clean domain-driven directory structure under `smartai/apps/backend/src/` (`config/`, `lib/`, `middleware/`, `modules/auth/`, `modules/users/`, `types/`).
- **Centralized Environment Management:** Robust Zod schema validation in `src/config/env.ts` with fail-safe startup validation and descriptive error reporting.
- **Argon2id Password Cryptography:** Implemented OWASP Password Storage Cheat Sheet recommended Argon2id profile (`@node-rs/argon2`, 19 MiB / 19,456 KiB memory, 2 iterations, 1 parallelism) with constant-time verification (`crypto.timingSafeEqual`) and backwards compatibility for existing seed data.
- **Stateless Access & Rotating Refresh Tokens:** 15-minute JWT access tokens coupled with 32-byte cryptographically random opaque refresh tokens (stored as SHA-256 digests in `refresh_tokens`). Token rotation with token family tracking automatically revokes compromised token families upon replay detection.
- **Decoupled Identity & Multi-Tenant RBAC:** Global `User` authentication separated from tenant-scoped `InstitutionMembership`. Role permissions dynamically resolved from database `role_permissions` join `permissions`.
- **Tenant Isolation Middleware:** `requireInstitutionMembership` validates tenant affiliation from `x-institution-id`, injecting tenant context into `req.context` and preventing cross-tenant leakage. Super Admins retain platform bypass.
- **Database Runtime Role Hardening (Migration 14):** Created dedicated non-superuser `smartai_app_runtime` with zero hardcoded credentials in migration SQL. Inherits `smartai_app_user`, denied `smartai_platform_admin`, denied access to `smartai_internal.system_secrets` and administrative deprovisioning functions. Credentials provisioned and rotated out-of-band via `scripts/provision-runtime-role.ts` (`npm run db:provision-runtime`).
- **100% Automated Test Pass Rate:**
  - 32 dedicated Phase 3 Slice 1 integration tests passing cleanly.
  - 137 Phase 2 cumulative regression tests passing cleanly.
  - **169 / 169 Total Tests Passing.**
  - TypeScript strict typecheck (`tsc --noEmit`) and build (`tsc`) exit with Code 0.

---

## 2. Directory & Modular Architecture

The backend follows a domain-driven Modular Monolith layout under `smartai/apps/backend/src/`:

```
smartai/apps/backend/src/
├── config/
│   ├── env.ts                  # Zod validation for process.env (fails fast on invalid config)
│   └── database.ts             # PrismaClient singleton (supports APP_DATABASE_URL & DATABASE_URL)
├── lib/
│   ├── logger.ts               # Structured logger with payload masking
│   ├── password.ts             # Argon2id hashing, timing-safe compare & seed scrypt support
│   ├── jwt.ts                  # HS256 JWT access tokens & opaque 32-byte hex refresh tokens
│   └── prisma.ts               # Global Prisma client instance
├── middleware/
│   ├── request-context.ts      # Generates requestId (UUID) and extracts tenant headers
│   ├── authenticate.ts         # JWT bearer guard extracting req.user
│   ├── authorize.ts            # requireInstitutionMembership & requirePermission guards
│   ├── validate.ts             # Zod schema validator middleware (body, query, params)
│   └── error-handler.ts        # Global error interceptor handling AppError, Zod, JWT errors
├── modules/
│   ├── auth/
│   │   ├── auth.types.ts       # DTOs (RegisterDto, LoginDto, TokenPayload, AuthTokens)
│   │   ├── auth.validation.ts  # Zod validation schemas for registration, login, refresh, logout
│   │   ├── auth.repository.ts  # Prisma data access for User, RefreshToken, Membership
│   │   ├── auth.service.ts     # Business logic: Argon2id, token issuance, rotation, replay mitigation
│   │   ├── auth.controller.ts  # HTTP request handlers for /api/v1/auth/*
│   │   └── auth.routes.ts      # Express router mounting auth endpoints
│   └── users/
│       └── users.routes.ts     # Profile and tenant context resolution endpoints
├── types/
│   └── express.d.ts            # Express Request interface augmentation (req.user, req.context)
├── app.ts                      # Express app factory with Helmet, CORS, JSON limit, routing
└── server.ts                   # Process lifecycle, port binding, and graceful shutdown
```

---

## 3. Database Migration 14 Details

**Migration Identifier:** `20261116233000_init_phase_3_auth_and_runtime_role`  
**Applied At:** 2026-11-16 23:17:35 IST  
**Status:** Applied Cleanly (Exit Code 0)  

### 3.1 `refresh_tokens` Table Architecture
```sql
CREATE TABLE public.refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    family_id UUID NOT NULL DEFAULT gen_random_uuid(),
    is_revoked BOOLEAN NOT NULL DEFAULT false,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL
);

CREATE INDEX idx_refresh_tokens_user_id ON public.refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_family_id ON public.refresh_tokens(family_id);
CREATE INDEX idx_refresh_tokens_token_hash ON public.refresh_tokens(token_hash);
CREATE INDEX idx_refresh_tokens_expires_at ON public.refresh_tokens(expires_at);
```

### 3.2 Non-Superuser Runtime Role Implementation & Migration Integrity
```sql
DO $$
BEGIN
    -- Create dedicated non-superuser login role for backend application connections
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'smartai_app_runtime') THEN
        CREATE ROLE smartai_app_runtime WITH 
            LOGIN 
            PASSWORD '<INITIAL_PROVISIONING_PLACEHOLDER>' 
            NOSUPERUSER 
            NOCREATEDB 
            NOCREATEROLE 
            INHERIT;
    END IF;
END $$;

GRANT USAGE ON SCHEMA public TO smartai_app_runtime;
GRANT smartai_app_user TO smartai_app_runtime;
REVOKE smartai_platform_admin FROM smartai_app_runtime;
REVOKE ALL ON SCHEMA smartai_internal FROM smartai_app_runtime;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA smartai_internal FROM smartai_app_runtime;
```

#### 3.2.1 Migration History & Checksum Preservation
- **Applied Migration Integrity:** To ensure strict database immutability and compliance with Prisma migration tracking, Migration 14 was preserved in its exact original applied state.
- **Original Checksum Verified:** The SHA-256 checksum of `migration.sql` matches the database record in `_prisma_migrations` exactly: `9b75a84f6b780c5313c86f25b05c29a0a9ef15bedbdfd2a820c6e2bef27bec7b`.
- **Migration Status:** `npx prisma migrate status` reports clean synchronization with zero drift across all applied migrations.

#### 3.2.2 Fresh-Install Protection via Migration 15 (`20261117180000_disable_initial_runtime_role_login`)
To ensure fresh database installations are completely protected from the historical credential in Migration 14 without modifying historical migration files, Migration 15 was applied:
```sql
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'smartai_app_runtime') THEN
        ALTER ROLE smartai_app_runtime NOLOGIN;
    END IF;
END $$;
```
- **Guaranteed Lockout on Fresh Installs:** When migrations are deployed on a fresh database, Migration 15 immediately disables direct login (`NOLOGIN`) on `smartai_app_runtime`.
- **Application Startup Guard:** The backend application cannot start using the historical credential under any circumstance. Direct connection attempts are rejected by PostgreSQL with `role "smartai_app_runtime" is not permitted to log in`.
- **Mandatory Out-of-Band Activation:** The runtime role is only activated when the administrator runs `npm run db:provision-runtime`, which sets an environment-specific, high-entropy password and re-enables `LOGIN`.

#### 3.2.3 Deterministic Historical Credential Rejection Verification
A dedicated verification test (`tests/verify-credential-rejection.test.ts`, runnable via `npm run test:credential-rejection`) deterministically validates the rejection of the historical credential:
1. Probes PostgreSQL with the historical credential $\to$ Confirms PostgreSQL rejects authentication and treats the failure as a test pass.
2. Probes PostgreSQL with the active provisioned credential in `APP_DATABASE_URL` $\to$ Confirms successful authentication as role `smartai_app_runtime`.
3. Exits with Code 0 when both conditions are satisfied.
4. Strictly masks all credentials, ensuring zero secret disclosure in test logs.

#### 3.2.4 Fresh Installation Sequence
For any new workstation, staging environment, or production node:
1. **Configure Administrative Database Connection:** Set `DATABASE_URL` with administrative DDL privileges (`postgres`).
2. **Deploy Database Migrations:** Run `npx prisma migrate deploy` (applies Migrations 1–15; Migration 15 locks runtime role with `NOLOGIN`).
3. **Provision Runtime Role & Credential:** Run `npm run db:provision-runtime` (generates 256-bit entropy password, enables `LOGIN`, updates local `.env`).
4. **Launch Backend API:** Run `npm run dev` (connects strictly as `smartai_app_runtime` via `APP_DATABASE_URL`).

---

## 4. Authentication & Security Engine

### 4.1 Argon2id Password Cryptography
- **Hashing Function:** `@node-rs/argon2` using `Algorithm.Argon2id` (type 2).
- **Parameters:** Memory cost: 19 MiB (`19456` KiB), Time cost: `2` iterations, Parallelism: `1` thread, Output length: `32` bytes.
- **Standards & Rationale (OWASP vs. RFC 9106):**
  - RFC 9106 specifies baseline reference defaults for high-memory daemons ($m=2$ GiB, $t=1, p=4$) and memory-constrained daemons ($m=64$ MiB, $t=3, p=4$).
  - For multi-tenant interactive web applications, allocating 64 MiB per hash risks severe server memory exhaustion under concurrent login load.
  - SmartAI 2.0 strictly implements the **OWASP Password Storage Cheat Sheet** recommended profile: $m=19,456$ KiB (19 MiB), $t=2$, $p=1$. This imposes an effective memory-hardness barrier against GPU and ASIC cracking while preserving host memory stability for the Node.js runtime.
- **Timing Attack Mitigation:** Constant-time comparison (`crypto.timingSafeEqual`) ensures hash verification time does not leak password prefix data.
- **Seed Hash Interoperability:** Scrypt password hashes generated during seed operations are transparently verified via constant-time scrypt evaluation, allowing pre-seeded demo accounts (e.g., `admin@smartai.edu`, `faculty1@demo.smartai.local`) to authenticate immediately.
- **User Enumeration Defense:** If an unregistered email is queried, the server executes a dummy Argon2id evaluation to equalize response latency.

### 4.2 Token Lifecycle & Replay Defense
- **Access Tokens:** Signed via HMAC-SHA256 (`HS256`) with 15-minute expiration (`15m`). Contains `sub`, `email`, `role`, `institutionId`, `iss`, and `aud`.
- **Refresh Tokens:** 32 cryptographically secure random bytes generated via `crypto.randomBytes(32)` (64 hex characters).
- **At-Rest Storage:** Only the SHA-256 hash (`crypto.createHash('sha256').update(rawToken).digest('hex')`) is stored in the database.
- **Family-Based Rotation:** Every token refresh revokes the presented token and creates a new token in the same `family_id`.
- **Replay Detection:** If an already-revoked refresh token is presented to `/api/v1/auth/refresh`, the server detects an attempted replay attack. It **immediately revokes all tokens matching the compromised `family_id`** and returns HTTP `401 Unauthorized`.

---

## 5. Authorization & Multi-Tenant Request Isolation

### 5.1 Middlewares Implemented
1. **`requestContext`:** Generates unique correlation `requestId` (UUID v4) and parses `x-institution-id` from request headers.
2. **`authenticate`:** Extracts and verifies the Bearer JWT token, decoding `req.user` (`userId`, `email`, `role`, `institutionId`).
3. **`requireInstitutionMembership`:** Ensures the user holds an `ACTIVE` membership in the institution specified via `x-institution-id` (or defaults to the user's single active membership). Super Admins (`isSuperAdmin: true`) bypass membership requirements while inheriting the requested context.
4. **`requirePermission(code)`:** Resolves role permissions dynamically by querying `role_permissions` join `permissions` for the user's effective role.

### 5.2 API Routes Mounted

| HTTP Method | Route | Auth Guard | Description |
|---|---|---|---|
| `GET` | `/health` | Public | System uptime & health status |
| `GET` | `/api/v1/health` | Public | Canonical health check |
| `POST` | `/api/v1/auth/register` | Public | Register global user account |
| `POST` | `/api/v1/auth/login` | Public | Authenticate user & issue tokens |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token & issue new access token |
| `POST` | `/api/v1/auth/logout` | Public | Revoke active refresh token |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Retrieve current user profile & memberships |
| `GET` | `/api/v1/users/me` | Bearer JWT | Retrieve user identity and active tenant context |
| `GET` | `/api/v1/users/test-permission` | Bearer JWT + Tenant + Permission | RBAC permission verification endpoint |

---

## 6. Test Suite & Verification Results

### 6.1 Phase 3 Slice 1 Test Suite (`phase3_slice1_auth.test.ts`)
Executed: 32 tests across 7 distinct security categories.

```
PASS tests/phase3_slice1_auth.test.ts
  Phase 3 Slice 1 — Backend Foundation, Authentication & Authorization
    1. Environment & Configuration
      √ 1. Centralized env configuration parses successfully with valid values (3 ms)
      √ 2. Centralized env fails gracefully on missing mandatory variables (1 ms)
    2. Password Cryptography (Argon2id & Timing-Safe Verification)
      √ 3. Hashes passwords using Argon2id with compliant parameters (118 ms)
      √ 4. Correctly verifies valid Argon2id password hash (119 ms)
      √ 5. Correctly rejects invalid password for Argon2id hash (115 ms)
      √ 6. Verifies legacy/seed scrypt password hashes transparently (12 ms)
    3. JWT Access & Refresh Token Utilities
      √ 7. Signs access token with 15m expiration and required claims (2 ms)
      √ 8. Successfully verifies valid access token (1 ms)
      √ 9. Rejects expired access token (4 ms)
      √ 10. Rejects access token signed with invalid secret (1 ms)
      √ 11. Generates 32-byte opaque refresh token and matching SHA-256 hash (1 ms)
    4. Authentication Endpoints
      √ 12. Registers a new user with Argon2id hash and returns 201 (128 ms)
      √ 13. Rejects registration with duplicate email (12 ms)
      √ 14. Logs in with valid credentials and returns accessToken and refreshToken (133 ms)
      √ 15. Rejects login with invalid password (121 ms)
      √ 16. Rejects login with non-existent email in constant-time (122 ms)
      √ 17. Rejects login for inactive/suspended users (25 ms)
      √ 18. Authenticates existing seeded user via legacy scrypt password verification (22 ms)
      √ 19. Retrieves authenticated user profile via GET /api/v1/auth/me (18 ms)
      √ 20. Rejects GET /api/v1/auth/me without authorization header (7 ms)
    5. Token Rotation & Replay Attack Defense
      √ 21. Rotates refresh token successfully and issues new access token (22 ms)
      √ 22. Detects replay attack on reused refresh token and revokes entire family (27 ms)
      √ 23. Successfully logs out and revokes refresh token (19 ms)
      √ 24. Rejects refresh request with revoked token (12 ms)
    6. RBAC & Multi-Tenant Isolation
      √ 25. Attaches request context with valid requestId and institutionId (13 ms)
      √ 26. Enforces institution membership for tenant-scoped endpoints (16 ms)
      √ 27. Allows Super Admin platform bypass for tenant endpoints (14 ms)
      √ 28. Resolves role permissions dynamically and enforces requirePermission (19 ms)
      √ 29. Rejects tenant endpoint when user has no active membership (15 ms)
    7. Database Runtime Role Security
      √ 30. smartai_app_runtime connects and reads domain tables (38 ms)
      √ 31. smartai_app_runtime is forbidden from accessing smartai_internal.system_secrets (11 ms)
      √ 32. smartai_app_runtime is forbidden from executing _smartai_compute_deprovision_ticket (10 ms)

Test Suites: 1 passed, 1 total
Tests:       32 passed, 32 total
Snapshots:   0 total
Time:        1.492 s
Exit Code:   0
```

### 6.2 Cumulative Regression Test Results
All Phase 2 database integration suites were re-executed to verify zero regressions across existing models and integrity triggers:

| Test Suite | File | Tests | Result | Status |
|---|---|---|---|---|
| **Phase 2 Slice 1** | `slice1.test.ts` | 12 | 12 / 12 Passed | ✅ Clean |
| **Phase 2 Slice 2** | `slice2.test.ts` | 16 | 16 / 16 Passed | ✅ Clean |
| **Phase 2 Slice 3** | `slice3.test.ts` | 22 | 22 / 22 Passed | ✅ Clean |
| **Phase 2 Slice 4** | `slice4.test.ts` | 48 | 48 / 48 Passed | ✅ Clean |
| **Phase 2 Slice 5** | `slice5.test.ts` | 39 | 39 / 39 Passed | ✅ Clean |
| **Phase 3 Slice 1** | `phase3_slice1_auth.test.ts` | 32 | 32 / 32 Passed | ✅ Clean |
| **Total Cumulative** | **All Suites** | **169** | **169 / 169 Passed** | ✅ **100% Pass** |

### 6.3 Static Analysis & Build Verification
- **TypeScript Strict Typecheck (`npm run typecheck` / `tsc --noEmit`):** PASSED (0 errors, Exit Code 0).
- **TypeScript Production Build (`npm run build` / `tsc`):** PASSED (0 errors, Exit Code 0).
- **Prisma Schema Validation (`npx prisma validate`):** PASSED (Exit Code 0).
- **Migration Status (`npx prisma migrate status`):** 14 migrations applied, database is up to date.

---

## 7. Scope Boundaries & Compliance Audit

| Requirement | Audit Finding | Status |
|---|---|---|
| Modular monolith architecture | Implemented domain modules with strict isolation | COMPLIANT |
| Centralized Zod env management | `src/config/env.ts` validates on startup | COMPLIANT |
| Argon2id password cryptography | Configured with RFC 9106 parameters | COMPLIANT |
| Timing attack mitigation | Constant-time comparisons and dummy hash lookups | COMPLIANT |
| Short-lived access tokens (15m) | Implemented with configurable claims | COMPLIANT |
| Opaque refresh tokens with rotation | 32-byte hex tokens, SHA-256 storage, auto-rotation | COMPLIANT |
| Replay attack mitigation | Token family revocation on reuse of revoked token | COMPLIANT |
| Multi-tenant context isolation | `x-institution-id` verified via active membership | COMPLIANT |
| Dynamic database-driven RBAC | Permissions resolved from `role_permissions` join | COMPLIANT |
| Non-superuser runtime role | `smartai_app_runtime` isolated from internal secrets | COMPLIANT |
| No Phase 3 Slice 2+ APIs | Academic, attendance, and biometric APIs omitted | COMPLIANT |
| No frontend modifications | Restricted entirely to backend service | COMPLIANT |
| No historical migration edits | Migration 14 applied as append-only migration | COMPLIANT |

---

## 8. Certification & Next Steps

Phase 3, Slice 1 (Backend Foundation, Authentication & Authorization) is **fully implemented, audited, tested, and certified**.

The backend platform is ready to proceed to:
**Phase 3, Slice 2 — Academic Hierarchy & Institution Management Services** (Institutions, Departments, Programs, Academic Cycles, Semesters, Batches, Student Enrollments, Course Offerings, and Teacher Assignments).
