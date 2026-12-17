# SmartAI 2.0 — Multi-Tenant Architecture & Data Isolation Specification

**Document Version:** 1.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Pattern:** Row-Level Discriminator Multi-Tenancy with Decoupled Identity  

---

## 1. Multi-Tenant Architectural Evaluation

### 1.1 Multi-Tenancy Strategy Comparison

In enterprise SaaS systems, three multi-tenancy models exist:

| Strategy | Architecture | Pros | Cons | Verdict for SmartAI 2.0 |
|---|---|---|---|---|
| **Database-per-Tenant** | Each college gets a separate PostgreSQL DB. | Absolute physical isolation. | Prohibitive local RAM overhead; cannot run easily on a single student development laptop ($0 budget). Complex cross-college updates. | **Rejected** |
| **Schema-per-Tenant** | Separate PostgreSQL schemas (`mit_pune.*`, `iit_delhi.*`) in one DB. | Strong logical separation; native namespace routing. | Complex dynamic migration orchestration in Prisma; scaling connection pools across 50+ schemas degrades memory. | **Rejected** |
| **Row-Level Discriminator** | Single shared schema; every tenant record carries `institution_id`. | **Zero-cost, lightweight local execution**; seamless migrations; unified foreign keys; high query performance with composite B-tree indexes. | Requires rigorous query filtering and schema-level composite constraints to avoid tenant bleed. | **SELECTED (Optimal)** |

---

## 2. Decoupled Identity Architecture (`users` vs `institution_memberships`)

### 2.1 The Architectural Problem
In the legacy bachelor's project, `User` combined personal authentication with institution identity (`role: student`, `department: CSE`, `studentId: 101`). This caused three fatal limitations:
1. A faculty member teaching at College A could not be a guest lecturer or research advisor at College B without creating completely separate accounts and passwords.
2. An MCA student graduating and later becoming an instructor at the same university would suffer role collision.
3. System administrators could not switch tenant context seamlessly.

### 2.2 The SmartAI 2.0 Solution: The Membership Pattern

```
┌────────────────────────────────────────────────────────┐
│                        users                           │
│  - id: UUID (PK)                                       │
│  - email: "dr.sharma@gmail.com" (Universal Login)      │
│  - password_hash                                       │
│  - is_super_admin: false                               │
└──────────────┬──────────────────────────┬──────────────┘
               │                          │
               ▼                          ▼
┌───────────────────────────────┐  ┌───────────────────────────────┐
│     institution_memberships   │  │     institution_memberships   │
│  - institution: College A     │  │  - institution: College B     │
│  - role: TEACHER              │  │  - role: INSTITUTION_ADMIN    │
│  - member_number: "FAC-102"   │  │  - member_number: "ADM-004"   │
│  - status: ACTIVE             │  │  - status: ACTIVE             │
└───────────────────────────────┘  └───────────────────────────────┘
```

#### Why This Approach is Superior
1. **Single Universal Login**: Users maintain one verified email and password. Upon logging in, the API returns their authorized `institutions` and memberships.
2. **Contextual Role Switching**: When making API calls, the frontend includes the target `x-institution-id` header. The backend validates that the user possesses an active membership for that institution before granting role permissions.
3. **Audit Clarity**: All attendance records and manual overrides link to `institution_memberships.id`, ensuring full traceability to the exact institutional persona.

---

## 3. Defense-in-Depth Tenant Isolation

SmartAI 2.0 does not rely on a single defensive layer. It enforces tenant isolation at **three independent boundaries**:

```
[ Inbound Request ]
         │
         ▼
[ Layer 1: API Middleware (Tenant Context Extraction) ]
 - Reads JWT and extracts requested `x-institution-id`
 - Asserts that the authenticated user holds an ACTIVE membership in that institution
 - Injects `req.institutionId` and `req.membershipId` into request context
         │
         ▼
[ Layer 2: Service Layer & Prisma Client Extensions ]
 - Prisma client extension automatically injects `where: { institutionId }` into queries
 - Explicit parameter binding in all raw or complex aggregation queries
         │
         ▼
[ Layer 3: Database Engine Composite Foreign Keys & Constraints ]
 - Composite unique constraints: `UNIQUE (institution_id, code)`
 - Prevents foreign key cross-wiring across institutions
```

---

## 4. Preventing Cross-Tenant Foreign Key Cross-Wiring

A critical flaw in naive row-level multi-tenancy occurs when an entity in Institution A references a foreign key belonging to Institution B (e.g., an attendance session in College A referencing a classroom in College B).

SmartAI 2.0 resolves this through **Compound Multi-Tenant Keys**:

### 4.1 Compound Foreign Key Enforcement Example
By incorporating `institution_id` into compound unique constraints and foreign keys, the PostgreSQL query planner guarantees that an entity cannot reference a parent from another tenant:

```sql
-- In classrooms table:
ALTER TABLE classrooms 
ADD CONSTRAINT uq_classroom_tenant_id UNIQUE (id, institution_id);

-- In attendance_sessions table:
ALTER TABLE attendance_sessions
ADD CONSTRAINT fk_session_classroom_same_tenant 
FOREIGN KEY (classroom_id, institution_id) 
REFERENCES classrooms(id, institution_id) 
ON DELETE SET NULL;
```
*Mathematical Proof*: If a malicious actor in Institution `inst_A` attempts to link their attendance session to `classroom_id` belonging to `inst_B`, the PostgreSQL foreign key check fails because `(classroom_id, inst_A)` does not exist in `classrooms`. The cross-tenant reference is rejected at the database engine level.

### 4.2 Database Triggers for Cross-Tenant & Integrity Enforcement (Slices 1, 2, 3 & 4)

In addition to composite unique constraints, PostgreSQL trigger functions enforce active tenant integrity on all relational inserts and updates:
1. `trg_check_membership_role_tenant`: Prevents assigning an institution-scoped role from College A to a membership in College B (`CrossTenantRoleViolation`).
2. `trg_check_program_tenant_integrity`: Ensures a program belongs to a department within the same institution (`CrossTenantProgramViolation`).
3. `trg_check_semester_tenant_integrity`: Ensures both `program_id` and `academic_year_id` belong to the same institution as the semester (`CrossTenantSemesterViolation`).
4. `trg_check_class_section_tenant_integrity`: Ensures `semester_id`, `program_id`, and `academic_year_id` all share the exact `institution_id` of the class section (`CrossTenantClassSectionViolation`).
5. `trg_check_subject_tenant_integrity`: Ensures a subject belongs to a department in the same institution (`CrossTenantSubjectViolation`).
6. `trg_check_student_enrollment_integrity`: Ensures student membership, program, academic year, semester, and section all belong to the same institution (`CrossTenantEnrollmentViolation`). Also asserts that the membership holds a `STUDENT` role (`InvalidMembershipRoleViolation`) and that the section matches the semester (`InvalidSectionSemesterViolation`).
7. `trg_check_subject_offering_integrity`: Ensures subject and class section belong to the offering's institution (`CrossTenantSubjectOfferingViolation`).
8. `trg_check_teacher_assignment_integrity`: Ensures teacher membership and subject offering belong to the assignment's institution (`CrossTenantTeacherAssignmentViolation`), and blocks assigning a student membership as teacher (`InvalidMembershipRoleViolation`).
9. `trg_check_attendance_session_integrity` (Slice 4): Enforces tenant matching across subject offering, teacher assignment, and classroom, and verifies teacher assignment belongs to the offering.
10. `trg_check_attendance_record_integrity` (Slice 4): Enforces tenant matching across session, student enrollment, and marker, and asserts that the student's enrolled section matches the session offering's class section.
11. `trg_check_verification_attempt_integrity` (Slice 4): Enforces tenant matching across session, student enrollment, and optional attendance record.
12. `trg_check_biometric_consent_integrity` (Slice 4): Restricts consents to memberships with role `STUDENT` and verifies tenant alignment.
13. `trg_check_biometric_profile_integrity` (Slice 4): Enforces tenant matching between student and consent, and requires consent status `GRANTED` before any profile can be `ACTIVE`.
14. `trg_check_qr_challenge_integrity` (Slice 4 Hardening): Enforces tenant matching between QR challenge and attendance session (`CrossTenantQrChallengeViolation`), and asserts QR is enabled on the session.
15. `trg_prevent_invalid_qr_challenge_consumption` (Slice 4 Hardening): Enforces single-use atomic consumption, rejecting updates to challenges already consumed (`QrChallengeAlreadyConsumedViolation`), expired (`QrChallengeExpiredViolation`), or revoked (`QrChallengeRevokedViolation`).
16. `trg_prevent_verification_attempt_modification` (Slice 4 Hardening): Prohibits direct deletion of verification attempts (`ImmutableVerificationAttemptViolation`) and blocks updates except single linking of `attendance_record_id` from NULL to a valid record. Authorizes institution deprovisioning cascades exclusively via the privileged `deprovision_institution` procedure using role-based access (`smartai_platform_admin`) and transaction-scoped cryptographic HMAC tickets (`_smartai_compute_deprovision_ticket`), eliminating fragile query-text (`current_query`) inspection.
17. `trg_cascade_consent_withdrawal_to_profiles` (Slice 4 Hardening): On biometric consent withdrawal/revocation, automatically cascades status update to `REVOKED` for all linked active biometric profiles.

---

## 5. PostgreSQL Row-Level Security (RLS) Evaluation

### 5.1 What is RLS?
PostgreSQL Row-Level Security allows database administrators to attach security policies directly to tables:
```sql
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON attendance_records
FOR ALL
USING (institution_id = NULLIF(current_setting('app.current_institution_id', true), '')::uuid);
```

### 5.2 Technical Trade-Offs for SmartAI 2.0

| Factor | Native RLS | Prisma Extension / App-Level Isolation |
|---|---|---|
| **Defense Guarantee** | Kernel-level guarantee; cannot be bypassed even if backend code has a bug. | High guarantee if centralized in Prisma middleware. |
| **Connection Pooling Compatibility** | Requires setting `SET LOCAL app.current_institution_id = '...'` inside an explicit transaction block on every pooled connection (e.g. via PgBouncer or standard Prisma pools). Failure to reset leaks state to next request. | Native compatibility with Prisma connection pooling; zero connection-reset overhead. |
| **Local Dev Complexity ($0 Budget)** | High. Difficult to debug with generic DB GUI tools (DBeaver/pgAdmin) without running manual session parameter commands. | Zero. Standard SQL statements; transparent debugging and seeding. |
| **Performance Overhead** | Minor per-query policy evaluation cost. | Zero database policy overhead. |

### 5.3 Verdict for SmartAI 2.0
- **Primary Mechanism**: **Prisma Client Multi-Tenant Query Extension** paired with **Compound Foreign Keys** (`(id, institution_id)`) and **Database Triggers**. This delivers 100% tenant isolation with zero connection pool leakage risks and zero local development overhead.
- **Optional RLS Enablement**: The schema DDL is designed with RLS compatibility so that institutions demanding strict defense-in-depth can enable PostgreSQL RLS policies without altering table columns.

### 5.4 Deferred RLS Implementation Checklist

PostgreSQL Row-Level Security remains intentionally deferred during database schema implementation to avoid local connection pooling overhead and debugging friction. Incomplete or partially applied RLS policies are strictly prohibited.

When RLS is activated in a future hardening phase, the following tenant-scoped tables must be enabled with standardized policies:

| Slice | Table Name | RLS Enablement DDL | Isolation Policy Filter | Status |
|---|---|---|---|---|
| **Slice 1** | `roles` | `ALTER TABLE roles ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid OR institution_id IS NULL` | ⏸️ Deferred |
| **Slice 1** | `institution_memberships` | `ALTER TABLE institution_memberships ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `departments` | `ALTER TABLE departments ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `programs` | `ALTER TABLE programs ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `academic_years` | `ALTER TABLE academic_years ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `semesters` | `ALTER TABLE semesters ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `class_sections` | `ALTER TABLE class_sections ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `subjects` | `ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 2** | `classrooms` | `ALTER TABLE classrooms ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 3** | `student_enrollments` | `ALTER TABLE student_enrollments ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 3** | `subject_offerings` | `ALTER TABLE subject_offerings ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 3** | `teacher_assignments` | `ALTER TABLE teacher_assignments ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 4** | `attendance_sessions` | `ALTER TABLE attendance_sessions ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 4** | `attendance_records` | `ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 4** | `verification_attempts` | `ALTER TABLE verification_attempts ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 4** | `biometric_consents` | `ALTER TABLE biometric_consents ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 4** | `biometric_profiles` | `ALTER TABLE biometric_profiles ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 4 Hardening** | `qr_challenges` | `ALTER TABLE qr_challenges ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 5** | `attendance_correction_requests` | `ALTER TABLE attendance_correction_requests ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 5** | `notifications` | `ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;` | `institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |
| **Slice 5** | `audit_logs` | `ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;` | `institution_id IS NULL OR institution_id = current_setting('app.current_institution_id')::uuid` | ⏸️ Deferred |

---

## 6. Tenant-Scoped Query Patterns

### 6.1 Standard Tenant-Scoped Read
```typescript
// Prisma Extension automatically transforms:
const activeSessions = await prisma.attendanceSession.findMany({
  where: {
    status: 'ACTIVE',
  },
});

// Into the tenant-isolated SQL query:
// SELECT * FROM attendance_sessions 
// WHERE status = 'ACTIVE' AND institution_id = $1;
```

### 6.2 Global Super Admin Cross-Tenant Read
For platform monitoring by Super Admins:
```typescript
// Explicit super-admin client bypasses default tenant scope:
const platformStats = await superAdminPrisma.institution.findMany({
  include: {
    _count: {
      select: {
        memberships: true,
        attendanceSessions: true,
      },
    },
  },
});
```

---

## 7. Transaction-Scoped PostgreSQL RLS & Test Strategy

### 7.1 Transaction-Scoped Tenant Parameterization
When PostgreSQL Row-Level Security is enabled, connection pool contamination is prevented by binding the tenant context strictly within an explicit SQL transaction:

```typescript
export async function withTenantContext<T>(
  institutionId: string,
  operation: (tx: PrismaClient) => Promise<T>
): Promise<T> {
  return await prisma.$transaction(async (tx) => {
    // SET LOCAL is automatically discarded when the transaction commits or aborts
    await tx.$executeRawUnsafe(
      `SET LOCAL app.current_institution_id = '${institutionId}';`
    );
    return await operation(tx);
  });
}
```

### 7.2 Automated Tenant Isolation Testing Strategy
To empirically verify isolation during CI/CD test suites:
1. **Cross-Tenant Read Isolation Test**:
   - Seed College A and College B.
   - User authenticated under College A queries `/api/students` with `x-institution-id: College_B`.
   - Assert: Returns `403 Forbidden`.
2. **Compound Key Foreign Key Rejection Test**:
   - Execute an INSERT for an attendance session in College A referencing a classroom belonging to College B.
   - Assert: Fails at database level with `foreign_key_violation` (code `23503`).
3. **Prisma Middleware Scope Test**:
   - Issue a raw query without explicit where clause under Tenant A context.
   - Assert: Result set contains zero rows with `institution_id != Tenant_A`.

---

## 8. Privileged Tenant Deprovisioning & Secret Isolation

### 8.1 Immutability vs Deprovisioning Paradox
Multi-tenant security demands that forensic tables such as `verification_attempts` remain strictly immutable (preventing rogue teachers or tenant admins from erasing spoof records). However, when a tenant institution is legally offboarded or deprovisioned, foreign key constraints (`ON DELETE CASCADE`) require cascading deletion of the entire tenant partition.

### 8.2 Defense-in-Depth Deprovisioning Architecture
To reconcile immutability with tenant deprovisioning without relying on fragile query-text inspection:
1. **Cryptographic HMAC Transaction Binding**:
   - Authorized deprovisioning generates an RFC 2104 HMAC-SHA256 ticket bound to `(institution_id || ':' || txid_current())`.
   - The ticket cannot be replayed in any other transaction because `txid_current()` is distinct.
2. **True 256-Bit Cryptographic Entropy**:
   - Seeded using PostgreSQL `pgcrypto` `public.gen_random_bytes(32)`.
   - Enforced by database constraint `chk_secret_bytes_len CHECK (octet_length(secret_bytes) = 32)`.
3. **Owner-Only Secret Isolation**:
   - Stored in `smartai_internal.system_secrets`.
   - Direct access is revoked from `PUBLIC`, `smartai_app_user`, and `smartai_platform_admin`.
   - Mediated strictly by owner-privileged `SECURITY DEFINER` function with pinned `search_path = pg_catalog, public, smartai_internal`.
4. **Role Privilege Boundaries**:
   - Ordinary application traffic runs under `smartai_app_user` with zero administrative permissions.
   - Platform operations execute via `smartai_platform_admin`, requiring exact confirmation slug validation (`deprovision_institution(inst_id, slug)`).

### 8.3 Slice 5 Governance, Notifications & Audit Multi-Tenant Controls
1. **Attendance Correction IAM Boundaries**:
   - Both student and reviewer memberships are validated against the request's `institution_id`.
   - Self-approval is rejected at database trigger level (`SelfApprovalCorrectionViolation`).
   - Reviewer role must not be `STUDENT` and must either hold an authorized teaching/admin role or possess `ATTENDANCE_RECORD_VERIFY` / `ATTENDANCE_MANUAL_OVERRIDE` in `role_permissions`.
2. **Notification Isolation & State Decoupling**:
   - Recipient membership must belong to the issuing tenant (`CrossTenantNotificationRecipientViolation`).
   - Delivery lifecycle (`PENDING`, `SENT`, `FAILED`) is completely decoupled from read state (`isRead`, `readAt`), backed by CHECK `chk_notification_delivery_read_state`.
   - Metadata is screened recursively for credentials or biometrics via `public.fn_find_sensitive_json_key(JSONB)`.
3. **Audit Log Invariants & Permanent Platform Retention**:
   - Append-only enforcement: `UPDATE` is unconditionally blocked.
   - Platform-level audit logs (`institution_id IS NULL`) are permanently undeletable under all circumstances (even during tenant deprovisioning).
   - Tenant logs can only be deleted during cryptographic HMAC-authorized deprovisioning matching the exact tenant ID.
   - Previous and new state JSONB payloads are recursively screened against credential leakage.

