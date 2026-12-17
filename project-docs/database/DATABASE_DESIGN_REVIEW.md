# SmartAI 2.0 — Database Design Review & Technical Refinement

**Document Version:** 1.0.0 (Phase 1.1)  
**Author:** Senior Database Architect & Backend System Designer  
**Status:** Architectural Review & Verification  

---

## 1. Academic Hierarchy & Relationship Verification

The academic domain model must support real-world university complexities without structural rigidity or data anomalies.

### 1.1 Academic Progression & Term Transitions
- **Multiple Departments & Programs**: An institution can create unlimited departments (`departments`), each hosting multiple degree programs (`programs`, e.g. B.Tech CSE, B.Tech AI/ML, MCA).
- **Academic Year Transitions**: `academic_years` (e.g. "2025-2026", "2026-2027") structure the calendar. Only one year has `is_current = TRUE` at a given time.
- **Semester & Section Division**: `semesters` represent academic terms. A program's semester is divided into multiple batches or sections (`class_sections`, e.g., "Section A", "Section B").
- **Student Progression Across Years**:
  - When students complete Semester 1 and advance to Semester 2, a new `student_enrollments` record is created for Semester 2.
  - The historical Semester 1 enrollment remains permanently preserved with `status = 'COMPLETED'`.
  - Transcripts, historical attendance rates, and defaulter logs for previous semesters remain completely intact and queryable.
- **Teachers Assigned to Multiple Subjects & Sections**:
  - `teacher_assignments` maps a teacher (`institution_memberships`) to a `subject_offerings` (which binds a Subject to a ClassSection).
  - A professor can teach Data Structures to Section A and Machine Learning to Section B simultaneously.
  - Co-teaching and teaching assistants are supported via the `is_primary` flag.

### 1.2 Historical Context Preservation
A common database failure occurs when attendance records point solely to mutable configuration tables; if a course or teacher assignment is edited later, historical attendance data becomes corrupted.
- In SmartAI 2.0, `attendance_sessions` snapshots critical context at creation time:
  - `latitude`, `longitude`, `radius_meters`: Preserves the exact classroom coordinates calibrated at the moment of the lecture, even if the classroom is later remodeled or relocated.
  - `teacher_membership_id`: Permanently records the specific instructor who conducted the class, even if course faculty assignments change mid-semester.
  - `classroom_id`: References `classrooms(id) ON DELETE SET NULL`, ensuring classroom deletions never cascade to sessions.

---

## 2. Role, Permission & IAM Architecture

### 2.1 Separation of Platform Super Admin vs Institution Roles
- **Platform Super Admin (`users.is_super_admin = TRUE`)**:
  - Operates globally across the SaaS platform.
  - Can register new institutions, suspend violating tenants, view system-wide telemetry, and inspect global audit logs.
  - Does NOT participate in ordinary classroom attendance rosters.
- **Institution Roles (`roles.scope = 'INSTITUTION'`)**:
  - **Institution Admin**: Manages departments, programs, courses, faculty, students, and institutional settings for their specific university.
  - **Teacher**: Schedules sessions, conducts biometric/QR check-ins, monitors live rosters, reviews correction requests.
  - **Student**: Enrolls biometric face templates, presents GPS/QR check-in tokens, inspects personal attendance analytics.

### 2.2 Multi-Institution User Authorization Flow
When a user belongs to multiple colleges (e.g., Professor teaching at University A and serving as guest faculty at University B):

```
[ Inbound Request: GET /api/sessions ]
  Header: Authorization: Bearer <JWT>
  Header: x-institution-id: <College_A_UUID>
         │
         ▼
[ Step 1: JWT Verification ]
  Verify user signature; extract `userId`.
         │
         ▼
[ Step 2: Tenant Membership Lookup ]
  Query: SELECT * FROM institution_memberships
         WHERE user_id = :userId 
           AND institution_id = :institutionId 
           AND status = 'ACTIVE';
         │
         ├── If membership not found: REJECT 403 Forbidden ("Not a member of this institution")
         ├── If status == 'SUSPENDED': REJECT 403 Forbidden ("Membership is suspended")
         ▼
[ Step 3: Role & Permission Hydration ]
  Load role assigned to that specific membership (e.g., role: 'TEACHER').
  Attach `req.user`, `req.institutionId`, `req.membershipId`, and `req.permissions` to context.
         ▼
[ Step 4: Route Permission Guard ]
  Assert required capability (e.g. `session:read`). Proceed to controller.
```

### 2.3 Membership Lifecycle Rules
- `PENDING`: Invited by institution admin; email verification or onboarding pending.
- `ACTIVE`: Fully verified and authorized to participate in academic sessions.
- `SUSPENDED`: Temporarily locked by administrator; cannot check in or start sessions.
- `ARCHIVED`: Graduated student or departed faculty; read-only access to historical records. Cannot be deleted to preserve academic transcripts.

---

## 3. Attendance Verification & Concurrency Integrity

### 3.1 Concurrency & Race Condition Defense
During the opening 3 minutes of a lecture, 60–120 students concurrently submit check-in requests. SmartAI 2.0 prevents duplicate attendance via two layers:
1. **Application Pre-check**: Fast index lookup on `attendance_records` for `(session_id, student_membership_id)`.
2. **Database Engine Invariant**:
   ```sql
   CONSTRAINT uq_student_attendance_per_session UNIQUE (session_id, student_membership_id)
   ```
   If two concurrent requests bypass the application pre-check simultaneously, PostgreSQL transaction serialization triggers a unique key violation on the second request. The backend catches error code `23505` and returns:
   `HTTP 409 Conflict: Attendance already recorded for this session.`

### 3.2 Dynamic QR Rotation & Replay Attack Defense
- To prevent students from photographing a QR code and texting it to absent friends:
  - The teacher's dashboard displays a QR code containing an HMAC token derived from `attendance_sessions.qr_secret` and the current Unix timestamp divided by 15.
  - The token rotates every 15 seconds.
  - A student must scan the QR code and transmit it to the API within its 15-second validity window.
  - The backend validates the HMAC token and asserts student geofence coordinates before marking attendance.

### 3.3 Manual Overrides & Correction Auditing
- When a teacher overrides attendance manually (e.g. student camera broken):
  - `attendance_records.status` is set to `PRESENT`.
  - `verification_method` is set to `MANUAL_TEACHER`.
  - `marked_by_id` stores the teacher's `institution_memberships.id`.
  - An entry is committed to `audit_logs`.
- When a student disputes an absence:
  - Student files an `attendance_correction_requests` record with reason and document URL.
  - Reviewing faculty approves or rejects with remarks.
  - Approval updates `attendance_records.status = 'EXCUSED'` or `'PRESENT'` with `verification_method = 'CORRECTION_OVERRIDE'`.

---

## 4. Biometric Privacy & Security Implementation

### 4.1 Cryptographic Key Separation
- In compliance with strict privacy standards, **biometric encryption keys are never stored inside the database**.
- Keys are derived from an environment secret (`BIOMETRIC_MASTER_KEY` in `.env`) combined with the institution's UUID using HKDF (HMAC-based Extract-and-Expand Key Derivation Function).
- Even if an unauthorized party gains complete read access to the PostgreSQL database dump, the `encrypted_template` column remains completely unreadable and irreversible.

### 4.2 Biometric Purge vs Attendance History Decoupling
- Under GDPR Article 17 and DPDP Act 2023, users have the right to revoke biometric consent and demand deletion of facial data.
- **Architectural Safeguard**:
  - Revoking biometric consent updates `biometric_consents.status = 'REVOKED'`.
  - It permanently deletes or overwrites `biometric_profiles.encrypted_template` with a tombstone digest.
  - **It does NOT delete historical `attendance_records`**.
  - The historical attendance records maintain `status = 'PRESENT'` and `verification_method = 'BIOMETRIC_GPS'`. The historical validity of past classroom sessions is fully preserved without violating privacy laws.
  - Subsequent attendance check-ins for that student automatically fall back to **Dynamic QR Code** or **Manual Teacher Verification**.

---

## 5. Multi-Tenant Security & PostgreSQL Row-Level Security (RLS)

### 5.1 Defense-in-Depth Implementation
SmartAI 2.0 does not depend on a single security layer for tenant isolation.

#### Layer 1: Compound Foreign Keys
Every relational child enforces compound multi-tenant foreign keys:
```sql
ALTER TABLE attendance_sessions
ADD CONSTRAINT fk_session_offering_same_tenant
FOREIGN KEY (subject_offering_id, institution_id)
REFERENCES subject_offerings(id, institution_id);
```
*Result*: An Institution Admin in College A cannot attach an attendance session to a course offering in College B.

#### Layer 2: Prisma Client Tenant Extension
```typescript
export const getTenantPrisma = (institutionId: string) => {
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (isTenantModel(model) && 'where' in args) {
            args.where = { ...args.where, institutionId };
          }
          return query(args);
        },
      },
    },
  });
};
```

#### Layer 3: Transaction-Scoped PostgreSQL Row-Level Security (RLS)
For maximum defense-in-depth, PostgreSQL RLS can be activated on tenant tables:
```sql
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON attendance_records
FOR ALL
USING (institution_id = NULLIF(current_setting('app.current_institution_id', true), '')::uuid);
```
When an HTTP request enters a database transaction, the backend executes:
```typescript
await tx.$executeRawUnsafe(`SET LOCAL app.current_institution_id = '${institutionId}';`);
```
Because `SET LOCAL` is scoped strictly to the current transaction block, the setting automatically vanishes upon `COMMIT` or `ROLLBACK`, eliminating any risk of connection pool context leakage to subsequent requests.

### 5.2 Tenant Isolation Automated Test Strategy
To prove tenant isolation during software engineering evaluations and placements:
1. **Cross-Tenant Read Test**: User authenticated under College A attempts `GET /api/students` with `x-institution-id: College_B`. Must receive `403 Forbidden`.
2. **Cross-Tenant Injection Test**: User authenticated under College A attempts `POST /api/sessions` with payload referencing `classroomId` belonging to College B. PostgreSQL compound foreign key must reject with foreign key violation.
3. **Prisma Scope Test**: Direct query without explicit where clause under Tenant A must never return Tenant B records.

---

## 6. Index Justification & Query Pattern Optimization

Every index in `smartai` corresponds directly to an active production query pattern:

| Index Name | Table | Columns | Justification & Query Pattern |
|---|---|---|---|
| `idx_users_email_lower` | `users` | `(LOWER(email))` | Case-insensitive login authentication. |
| `idx_memberships_tenant_user` | `institution_memberships` | `(institution_id, user_id)` | Context resolution on every authenticated request. |
| `idx_sessions_tenant_active` | `attendance_sessions` | `(institution_id, status) WHERE status = 'ACTIVE'` | **High-frequency**: Check-in requests querying active sessions. Partial index keeps index size tiny. |
| `idx_records_session_student` | `attendance_records` | `(session_id, student_membership_id)` | **Zero-duplicate guard**: Checked on every student check-in frame. |
| `idx_records_student_history` | `attendance_records` | `(student_membership_id, verified_at DESC)` | Student portal dashboard loading 30-day attendance timeline. |
| `idx_records_analytics_covering` | `attendance_records` | `(session_id, status) INCLUDE (student_membership_id, verification_method)` | **Covering Index**: Fast lecture percentage calculations directly in RAM index cache. |
| `idx_bio_profile_user_active` | `biometric_profiles` | `(user_id, institution_id) WHERE status = 'ACTIVE'` | AI verification: Quickly fetches active vector for decryption. |
| `idx_audit_logs_tenant_date` | `audit_logs` | `(institution_id, created_at DESC)` | Admin compliance and security auditing paginated query. |
