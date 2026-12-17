# SmartAI 2.0 — Security Architecture & Access Control Specification

**Document Version:** 1.0.0  
**Phase:** Phase 3 — Core Backend Architecture & Services  
**Slice:** Slice 1 — Backend Foundation, Authentication & Authorization  
**Security Posture:** Zero-Trust Modular Monolith, Multi-Tenant Defense-in-Depth  
**Infrastructure Cost:** $0.00 (Zero-Cost Local & Open-Source Security Controls)  

---

## 1. Executive Summary

SmartAI 2.0 enforces a comprehensive, multi-layered security architecture designed to guarantee tenant isolation, cryptographic integrity, timing-attack resistance, credential protection, and strict principle-of-least-privilege database operations.

This document details the security controls implemented across the application runtime, identity and authentication services, role-based authorization engines, and PostgreSQL database privileges.

---

## 2. Identity & Authentication Architecture

### 2.1 Decoupled Identity Model
SmartAI 2.0 strictly decouples global individual authentication from tenant-specific authorization:
- **`User` (Global Identity):** Represents a human entity across the entire system. Identified uniquely by a normalized, case-insensitive email address. Holds global authentication credentials, status flags (`ACTIVE`, `INACTIVE`, `SUSPENDED`), and MFA configurations.
- **`InstitutionMembership` (Tenant Binding):** Represents the relationship between a `User` and an `Institution`. Maps the user to an institution-specific role (`STUDENT`, `TEACHER`, `INSTITUTION_ADMIN`), a member number, and tenant status (`ACTIVE`, `INACTIVE`, `SUSPENDED`).
- **Super Admin Exception:** Platform Super Admins have `isSuperAdmin: true` on the `User` record, granting global platform administration capabilities while retaining the ability to assume tenant context for diagnostics and auditing.

### 2.2 Password Cryptography (Argon2id)
All user passwords are encrypted using state-of-the-art **Argon2id** algorithm (`@node-rs/argon2`), providing maximum resistance against both GPU-based brute-force attacks and side-channel timing attacks:

| Argon2 Parameter | Configuration | Security Standard Justification |
|---|---|---|
| **Algorithm Variant** | Argon2id (Type 2) | Combines Argon2d (data-dependent) and Argon2i (data-independent) to resist side-channel and GPU attacks |
| **Memory Cost** | 19,456 KiB (19 MiB) | OWASP Password Storage recommendation for web applications (resists GPU/ASIC attacks while preventing server RAM exhaustion) |
| **Time Cost (Iterations)** | 2 iterations | OWASP recommendation for interactive web logins (ensures cryptographic diffusion against TMTO) |
| **Parallelism** | 1 thread | Bounded CPU concurrency per hash evaluation |
| **Hash Length** | 32 bytes | 256 bits output entropy |

#### 2.2.1 Argon2id Standards & Parameter Distinction (OWASP vs. RFC 9106)
- **RFC 9106 Context:** RFC 9106 defines baseline reference parameters for dedicated single-tenant or high-memory daemons: Option 1 recommends $m = 2$ GiB ($2,097,152$ KiB), $t = 1$, $p = 4$; Option 2 (memory-constrained) recommends $m = 64$ MiB ($65,536$ KiB), $t = 3$, $p = 4$.
- **OWASP Web Application Profile:** In interactive, multi-tenant web application servers handling concurrent logins, allocating 64 MiB to 2 GiB per authentication request introduces severe risk of memory exhaustion (DoS). SmartAI 2.0 strictly implements the **OWASP Password Storage Cheat Sheet** recommended profile: $m = 19,456$ KiB ($19$ MiB), $t = 2$ iterations, $p = 1$ lane. This strikes the optimal cryptographic balance, providing strong memory-hardness against offline GPU/ASIC cracking while safeguarding host memory stability during peak concurrent login periods.

#### Timing-Safe Verification & Legacy Fallback
- Password verification executes via constant-time buffer comparisons (`crypto.timingSafeEqual`) to defeat timing attacks.
- For development seeds generated prior to Phase 3, the authentication service transparently verifies scrypt hashes (`crypto.scryptSync`) using constant-time evaluation, ensuring seamless developer experience without database resets.
- When an invalid user email is queried, the authentication service executes a dummy Argon2id hash verification to ensure uniform response timing, neutralizing user enumeration attacks.

### 2.3 Token Architecture (Access & Refresh Tokens)

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as Backend API
    participant DB as PostgreSQL DB

    Client->>API: POST /api/v1/auth/login { email, password }
    API->>DB: Query User by normalized email
    API->>API: Verify password via Argon2id (timing-safe)
    API->>DB: Insert new RefreshToken (SHA-256 hash, familyId)
    API-->>Client: 200 OK { accessToken (15m), refreshToken (7d), user }

    Note over Client,API: Access Token expires after 15 minutes

    Client->>API: POST /api/v1/auth/refresh { refreshToken }
    API->>API: Hash presented token with SHA-256
    API->>DB: Find RefreshToken by token_hash
    alt Token is valid and unrevoked
        API->>DB: Atomically mark old token isRevoked = true
        API->>DB: Issue new token in same family_id
        API-->>Client: 200 OK { accessToken, refreshToken }
    else Reused / Revoked Token Detected (Replay Attack)
        API->>DB: Revoke ALL tokens matching family_id
        API-->>Client: 401 Unauthorized (Security Alert: Replay Detected)
    end
```

#### Access Token Specifications
- **Format:** JSON Web Token (JWT) signed via HMAC-SHA256 (`HS256`).
- **Lifetime:** 15 minutes (`15m`). Short lifespan strictly limits exposure window if intercepted.
- **Claims:**
  - `sub`: User UUID.
  - `email`: Normalized user email.
  - `role`: Primary/effective role.
  - `institutionId`: Contextual institution UUID (optional or default).
  - `iss`: Configurable issuer (`smartai-auth-service`).
  - `aud`: Configurable audience (`smartai-client-application`).
  - `iat` / `exp`: Issue and expiration unix timestamps.

#### Refresh Token Specifications & Replay Defense
- **Entropy:** 32 cryptographically secure random bytes generated via `crypto.randomBytes(32)` (64-character hexadecimal string).
- **At-Rest Protection:** Refresh tokens are **never stored in plaintext**. The database stores only the SHA-256 digest (`crypto.createHash('sha256').update(token).digest('hex')`). A database read leak does not yield valid refresh tokens.
- **Lifetime:** 7 days (`7d`).
- **Token Rotation:** Every `/api/v1/auth/refresh` request revokes the presented refresh token and issues a fresh pair.
- **Token Family & Replay Attack Detection:**
  - Every token belongs to a cryptographically generated `family_id` (UUID).
  - If a revoked token is presented to `/api/v1/auth/refresh`, the system identifies an attempted token theft/replay.
  - The service **immediately revokes all active tokens in that `family_id`**, terminating all sessions belonging to the compromised chain and forcing re-authentication.

---

## 3. Authorization & Multi-Tenant Access Control

### 3.1 Tiered Role-Based Access Control (RBAC)
SmartAI 2.0 implements a strict 4-tier hierarchical and functional authorization model:

```
Platform Level:
  ┌─────────────────────────────────────────────────────────────┐
  │ SUPER_ADMIN: Global administrative control, tenant bypass   │
  └──────────────────────────────┬──────────────────────────────┘
                                 │ Operates Across
Tenant Level:                    ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ INSTITUTION_ADMIN: Full tenant control, user management     │
  └──────────────────────────────┬──────────────────────────────┘
                                 │ Manages
Course / Session Level:          ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ TEACHER: Assigned courses, attendance sessions, rosters     │
  └──────────────────────────────┬──────────────────────────────┘
                                 │ Conducts For
Participant Level:               ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ STUDENT: Personal attendance, check-in, self-corrections    │
  └─────────────────────────────────────────────────────────────┘
```

### 3.2 Dynamic Permission Resolution
Permissions are dynamically resolved from relational tables (`role_permissions` join `permissions`) rather than hardcoded in application logic:
1. When a user requests a protected resource, `requirePermission(code)` executes.
2. The user's active role within the requested institution is queried.
3. The database role-permission mapping is evaluated.
4. If the permission code exists, access is granted; otherwise, HTTP `403 Forbidden` is returned with `INSUFFICIENT_PERMISSIONS`.

### 3.3 Multi-Tenant Context Isolation
Tenant bleeding is systematically prevented through three mandatory isolation layers:
1. **Header Validation:** Protected tenant endpoints require the `x-institution-id` header.
2. **Membership Verification:** `requireInstitutionMembership` middleware verifies that the authenticated user possesses an `ACTIVE` membership within the specified institution. If the user is inactive, suspended, or not a member, access is rejected with `403 Forbidden`.
3. **RequestContext Injection:** The validated tenant ID is attached to `req.context.institutionId`. Subsequent repository queries must include `institutionId` in their Prisma `where` clauses, ensuring complete cryptographic and query-level isolation.

---

## 4. Database Privilege & Least Privilege Runtime Security

### 4.1 PostgreSQL Role Separation Model

SmartAI 2.0 implements strict role separation at the database layer to ensure that an application-level breach cannot compromise administrative database structures or bypass business integrity triggers:

```mermaid
graph TD
    subgraph PostgreSQL Cluster
        AdminRole["postgres / smartai_user (Superuser / Migration Role)"]
        AppRuntime["smartai_app_runtime (LOGIN, Non-Superuser)"]
        AppGroup["smartai_app_user (NOLOGIN Group Role)"]
        InternalSchema["smartai_internal (Restricted Schema)"]
        PublicSchema["public (Application Domain Schema)"]
    end

    AdminRole -->|Creates & Owns| PublicSchema
    AdminRole -->|Creates & Owns| InternalSchema
    AdminRole -->|Creates & Grants| AppRuntime

    AppRuntime -->|Inherits| AppGroup
    AppGroup -->|CRUD Permissions| PublicSchema
    AppRuntime -.->|REVOKE ALL (Access Denied)| InternalSchema
```

### 4.2 Application Runtime Role (`smartai_app_runtime`)
- **Type:** Dedicated `LOGIN` role with high-entropy credential authentication provisioned out-of-band.
- **Superuser Status:** `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT: FALSE`.
- **Group Membership:** Member of `smartai_app_user`.
- **Out-of-Band Credential Provisioning & Rotation:** Migration 14 established the initial role and privilege bindings. To preserve migration history immutability without credential exposure, active credential management and rotation are executed out-of-band via `scripts/provision-runtime-role.ts` (`npm run db:provision-runtime`), generating 256 bits of cryptographic entropy, updating the local environment configuration (`APP_DATABASE_URL`), and immediately invalidating any prior credentials without credential leakage.
- **Explicit Denials:**
  - `smartai_platform_admin` group membership is **explicitly revoked**.
  - `USAGE` and `CREATE` on schema `smartai_internal` are **strictly revoked**.
  - `EXECUTE` on sensitive functions (`_smartai_compute_deprovision_ticket`) is **strictly revoked**.
  - `SELECT`, `INSERT`, `UPDATE`, `DELETE` on `smartai_internal.system_secrets` are **strictly revoked**.

### 4.3 Database Security Audit Verification
The test suite dynamically resolves credentials from `process.env.APP_DATABASE_URL` and executes adversarial probes as `smartai_app_runtime`:
- Verifies `rolsuper = false`, `rolcreaterole = false`, `rolcreatedb = false` in `pg_roles`.
- Verifies zero membership in `smartai_platform_admin` in `pg_auth_members`.
- Attempting to query `smartai_internal.system_secrets` returns SQL error `42501 (permission denied for table system_secrets)`.
- Attempting to invoke `_smartai_compute_deprovision_ticket` returns SQL error `42501 (permission denied for function _smartai_compute_deprovision_ticket)`.
- Attempting to delete from `verification_attempts` is blocked by `trg_protect_verification_attempts` (`ImmutableVerificationAttemptViolation`).
- Attempting to delete from `audit_logs` is blocked by `trg_enforce_audit_log_immutability` (`AuditLogImmutabilityViolation`).
- Ordinary CRUD operations on `public.users`, `public.institutions`, and `public.refresh_tokens` succeed without elevated privileges.

---

## 5. Defense-in-Depth Middleware Pipeline

Every HTTP request traverses an ordered chain of defensive middleware:

```
[Incoming Request]
       │
       ▼
1. Helmet Security Headers (HSTS, NoSniff, XSS Protection, Frameguard)
       │
       ▼
2. CORS Interceptor (Strict Allowed Origins, Explicit Methods & Headers)
       │
       ▼
3. JSON Body Parser (10MB Max Payload Guard to prevent memory exhaustion)
       │
       ▼
4. Request Logger (Correlation ID, HTTP Method, Path, Masked Payload)
       │
       ▼
5. Request Context Populator (Generates unique requestId, extracts tenant headers)
       │
       ▼
6. Zod Schema Validation (Strict type checking, sanitization, unknown field rejection)
       │
       ▼
7. JWT Authentication Guard (`authenticate` - verifies HS256 signature, expiration)
       │
       ▼
8. Tenant Context Guard (`requireInstitutionMembership` - checks active tenant affiliation)
       │
       ▼
9. RBAC Permission Guard (`requirePermission` - validates database role permissions)
       │
       ▼
[Domain Controller Execution]
       │
       ▼
10. Global Error Handler (Hides internal stack traces, formats structured error DTOs)
```

---

## 6. Security Incident & Audit Logging

- **Authentication Auditing:** All successful and failed logins, token refreshes, and logouts emit structured log entries with client IP, user agent, and timestamp.
- **Replay Incident Notification:** Token replay attempts trigger high-severity warning logs and immediate cascade revocation across the affected token family.
- **Masking:** Authentication tokens, password hashes, and biometric vectors are strictly filtered out of log outputs by the custom logger formatter.
