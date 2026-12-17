# SmartAI 2.0 — Phase 2 Slice 1 Implementation Report
## Identity, Institution & Access Management (IAM)

**Phase:** Phase 2 — Prisma Schema Implementation  
**Slice:** Slice 1 (Organization & IAM)  
**Status:** ✅ COMPLETED & FULLY VERIFIED  
**Date:** November 2026  
**Target Environment:** Zero-Budget Local Development (PostgreSQL 18 + Prisma ORM + Node.js/TypeScript)

---

## 1. Executive Summary

Slice 1 of the SmartAI 2.0 database architecture has been implemented, migrated, seeded, and verified against PostgreSQL. This slice establishes the root multi-tenant foundation and decoupled identity architecture for the entire platform.

All operations were executed in strict adherence to zero-budget local constraints:
- PostgreSQL 18 local instance (`localhost:5432/smartai_db`).
- Zero paid APIs, zero external clouds, zero modified legacy files.
- 6 core relational models + 3 enums deployed and validated.
- 10 out of 10 automated integration tests passed with 100% success rate.

---

## 2. Implemented Database Schema (Slice 1 Models)

All 6 models are defined in `smartai/apps/backend/prisma/schema.prisma` with explicit PostgreSQL mappings, UUID primary keys, and index configurations.

### 2.1 Enums

| Enum Name | Values | Purpose |
|---|---|---|
| `UserStatus` | `ACTIVE`, `INACTIVE`, `SUSPENDED` | User lifecycle states across the platform. |
| `RoleScope` | `GLOBAL`, `INSTITUTION` | Distinguishes platform-wide roles (Super Admin) from tenant-specific roles. |
| `MembershipStatus` | `PENDING`, `ACTIVE`, `SUSPENDED`, `ARCHIVED` | Tenant-level affiliation lifecycle of a user within a specific college. |

### 2.2 Relational Entities

#### 1. `institutions` (Table: `institutions`)
The root tenant boundary for SmartAI 2.0.
- **Primary Key:** `id` (`UUID`, `default(uuid())`)
- **Key Fields:**
  - `slug`: `VARCHAR(64)` UNIQUE — URL-friendly tenant identifier.
  - `name`: `VARCHAR(255)` — Legal institution name.
  - `code`: `VARCHAR(32)` UNIQUE — Institutional accreditation code (e.g., `AIT`, `MSU`).
  - `emailDomain`: `VARCHAR(128)` — Institutional domain for domain-based auto-enrollment / verification.
  - `timezone`: `VARCHAR(64)` Default: `Asia/Kolkata`.
  - `isActive`: `BOOLEAN` Default: `true`.
  - `settings`: `JSONB` Default configuration for geofencing, default session length, attendance threshold (75%), and allowed modes.
  - `createdAt`, `updatedAt`, `deletedAt` (`TIMESTAMPTZ(6)`).

#### 2. `users` (Table: `users`)
Global authentication identity. Independent of colleges or institutions.
- **Primary Key:** `id` (`UUID`, `default(uuid())`)
- **Key Fields:**
  - `email`: `VARCHAR(255)` UNIQUE with `idx_users_email`.
  - `passwordHash`: `VARCHAR(255)` — Secure hashed password.
  - `firstName`: `VARCHAR(100)`, `lastName`: `VARCHAR(100)`.
  - `phone`: `VARCHAR(32)`.
  - `avatarUrl`: `TEXT`.
  - `isSuperAdmin`: `BOOLEAN` Default: `false`.
  - `isEmailVerified`: `BOOLEAN` Default: `false`.
  - `status`: `UserStatus` Default: `ACTIVE`.
  - `createdAt`, `updatedAt`, `deletedAt` (`TIMESTAMPTZ(6)`).

#### 3. `roles` (Table: `roles`)
Hierarchical authorization roles supporting both global platform and tenant-scoped roles.
- **Primary Key:** `id` (`UUID`, `default(uuid())`)
- **Key Fields:**
  - `institutionId`: `UUID` NULLABLE — Foreign key to `institutions(id) ON DELETE CASCADE`. If `null`, role is global.
  - `code`: `VARCHAR(64)` — Role identifier (e.g., `SUPER_ADMIN`, `INSTITUTION_ADMIN`, `TEACHER`, `STUDENT`).
  - `name`: `VARCHAR(100)`.
  - `description`: `TEXT`.
  - `scope`: `RoleScope` Default: `INSTITUTION`.
  - `isSystem`: `BOOLEAN` Default: `false` — Prevents deletion of core roles.
  - `createdAt`, `updatedAt` (`TIMESTAMPTZ(6)`).
- **Constraints & Indexes:**
  - `@@unique([institutionId, code], name: "uq_role_code_per_institution")` — Tenant partition for role names.
  - `@@index([institutionId], name: "idx_roles_institution_id")`.

#### 4. `permissions` (Table: `permissions`)
Granular platform permissions across all functional modules.
- **Primary Key:** `id` (`UUID`, `default(uuid())`)
- **Key Fields:**
  - `code`: `VARCHAR(64)` UNIQUE — e.g., `ATTENDANCE_SESSION_CREATE`, `USER_READ`.
  - `module`: `VARCHAR(64)` — Domain grouping (`USER`, `INSTITUTION`, `ACADEMIC`, `ATTENDANCE`, `REPORT`, `AUDIT`, `SYSTEM`).
  - `description`: `TEXT`.
  - `createdAt` (`TIMESTAMPTZ(6)`).

#### 5. `role_permissions` (Table: `role_permissions`)
Junction table linking roles with permissions.
- **Primary Key:** Composite `@@id([roleId, permissionId])`.
- **Foreign Keys:**
  - `roleId REFERENCES roles(id) ON DELETE CASCADE`.
  - `permissionId REFERENCES permissions(id) ON DELETE CASCADE`.
- **Indexes:** `idx_role_permissions_permission_id`.

#### 6. `institution_memberships` (Table: `institution_memberships`)
The critical bridge between global `users` and specific `institutions`. Enables users to have distinct roles across multiple colleges.
- **Primary Key:** `id` (`UUID`, `default(uuid())`)
- **Key Fields:**
  - `institutionId`: `UUID` NOT NULL — Foreign key to `institutions(id) ON DELETE CASCADE`.
  - `userId`: `UUID` NOT NULL — Foreign key to `users(id) ON DELETE CASCADE`.
  - `roleId`: `UUID` NOT NULL — Foreign key to `roles(id) ON DELETE RESTRICT`.
  - `memberNumber`: `VARCHAR(64)` NULLABLE — College-assigned ID (Roll No / Employee ID).
  - `status`: `MembershipStatus` Default: `ACTIVE`.
  - `joinedAt`: `TIMESTAMPTZ(6)` Default: `now()`.
  - `createdAt`, `updatedAt` (`TIMESTAMPTZ(6)`).
- **Constraints & Indexes:**
  - `@@unique([institutionId, userId, roleId], name: "uq_user_role_per_institution")` — Prevents duplicate role assignment per tenant.
  - `@@unique([institutionId, memberNumber], name: "uq_member_number_per_institution")` — Roll number unique within the institution.
  - `@@index([institutionId, userId], name: "idx_memberships_tenant_user")` — High-speed auth lookup.
  - `@@index([institutionId, roleId], name: "idx_memberships_tenant_role")` — Fast role membership scanning.

---

## 3. Migration Details

- **Migration Name:** `20261114133416_init_slice_1_identity_and_iam`
- **Migration Location:** `apps/backend/prisma/migrations/20261114133416_init_slice_1_identity_and_iam/migration.sql`
- **Execution Command:** `npx prisma migrate dev --name init_slice_1_identity_and_iam`
- **Status:** Applied successfully to database `smartai_db`.
- **Client Generation:** `@prisma/client` v5.22.0 compiled and synchronized.

---

## 4. Idempotent Seed Script Execution

- **Script Path:** `apps/backend/prisma/seed.ts`
- **Package Configuration:** Added `"prisma": { "seed": "tsx prisma/seed.ts" }`
- **CLI Command:** `npm run prisma:seed` (or `npx prisma db seed`)
- **Execution Log Summary:**

```
🌱 Starting SmartAI 2.0 Database Seed (Slice 1: Identity & IAM)...

[1/6] Seeding Permissions...
✓ Seeded 29 system permissions across 7 domain modules

[2/6] Seeding Institutions...
✓ Seeded Institution 1: Apex Institute of Technology [ID: 84dccb42-6925-4144-bb20-d24c5791be75, Code: AIT]
✓ Seeded Institution 2: Metro State University [ID: 7fdc03cf-2c90-4f13-ad2d-1b709c45c401, Code: MSU]

[3/6] Seeding Roles & Role Permissions...
✓ Seeded Global Role: Platform Super Administrator [SUPER_ADMIN]
✓ Seeded Apex Tech Roles: ADMIN [7505fa2c...], TEACHER [e51d623b...], STUDENT [9d70c1f5...]
✓ Seeded Metro State Roles: ADMIN [cfd2f741...], TEACHER [48936b71...], STUDENT [c0077fd1...]

[4/6] Seeding Users...
✓ Seeded SuperAdmin: superadmin@smartai.internal [ID: 3352ed9f-ccfc-4c1f-b840-bc703f555f28]
✓ Seeded Apex Admin: admin.apex@smartai.internal [ID: cc431364-6c58-4bef-97d2-67df05b5d056]
✓ Seeded Metro Admin: admin.metro@smartai.internal [ID: 00ac1d4e-3273-41fa-b816-d5cbbbeb69ef]
✓ Seeded Faculty: dr.sharma@smartai.internal [ID: 4910f0c4-9bc2-486a-943e-f2515c2983d7]
✓ Seeded Student: aryan.verma@smartai.internal [ID: 87b86a1d-ec0f-46b9-adc3-0ebc91d486ad]

[5/6] Seeding Institution Memberships...
✓ Apex Admin Membership: [ID: a7461628..., Member#: ADM-AIT-001]
✓ Metro Admin Membership: [ID: 7ec9d4a3..., Member#: ADM-MSU-001]
✓ Dr. Sharma Apex Membership: [ID: 74250e86..., Member#: FAC-AIT-101]
✓ Dr. Sharma Metro Membership: [ID: 8bb03c82..., Member#: FAC-MSU-205]
✓ Aryan Verma Apex Membership: [ID: c28a1f7b..., Member#: STU-AIT-2024-042]

[6/6] Verifying Seed Database Totals...
====================================================
✅ SEED COMPLETED SUCCESSFULLY
Institutions:            2
Users:                   5
Roles:                   7
Permissions:             29
Role-Permissions Mapped: 93
Institution Memberships: 5
====================================================
```

**Idempotency Verification:**  
The seed script was executed consecutively twice. Both runs produced identical record counts with 0 errors or constraint violations.

---

## 5. Automated Verification & Test Suite Results

- **Test Suite Path:** `apps/backend/tests/slice1.test.ts`
- **Execution Script:** `npm run test:slice1` (via `tsx tests/slice1.test.ts`)
- **Execution Date:** 2026-11-14
- **Result:** **10/10 Tests Passed** (0 Failures)

### Test Results Breakdown

| # | Test Scenario | Execution Time | Result | Key Assertion |
|---|---|---|---|---|
| 1 | User creation with valid attributes | 531 ms | ✅ PASS | Created user has valid UUID, timestamps, and active status |
| 2 | Email uniqueness enforcement | 299 ms | ✅ PASS | Duplicate email rejected via Prisma `P2002` error |
| 3 | Institution creation with unique code & slug | 27 ms | ✅ PASS | Duplicate `slug` and duplicate `code` both rejected via `P2002` |
| 4 | Membership creation linking user, institution, role | 61 ms | ✅ PASS | Foreign keys resolve to correct user, institution, and role |
| 5 | Dual memberships across distinct institutions | 23 ms | ✅ PASS | Single user successfully linked to 2 independent institutions |
| 6 | User having different roles across institutions | 8 ms | ✅ PASS | User is Teacher in Inst 1, Student in Inst 2 |
| 7 | Reject cross-tenant assignment of institution role | 165 ms | ✅ PASS | Tenant isolation prevents assigning Inst 1's role to Inst 2 |
| 8 | Duplicate membership prevention | 8 ms | ✅ PASS | Re-assigning same `(institution, user, role)` throws `P2002` |
| 9 | Composite constraints validation | 26 ms | ✅ PASS | `memberNumber` collides inside tenant, but identical roll # allowed across distinct tenants |
| 10 | Super Admin privilege separation | 10 ms | ✅ PASS | Platform Super Admin exists with `isSuperAdmin: true` and 0 memberships |

---

## 6. Multi-Tenant Data Isolation Analysis

1. **Decoupled Identity Model**:
   - `users` stores platform identity without hardcoding an `institution_id`.
   - `institution_memberships` establishes tenant boundaries.
   - A professor (e.g., `dr.sharma@smartai.internal`) can teach at Apex Tech (Employee ID `FAC-AIT-101`) and simultaneously be adjunct faculty at Metro State (Employee ID `FAC-MSU-205`) under one login credential.

2. **Tenant Partitioning of Identifiers**:
   - Both Apex Tech and Metro State can have student roll number `STU-2024-001`. The constraint `UNIQUE(institution_id, member_number)` ensures no conflict across colleges while strictly enforcing uniqueness within each college.
   - Custom roles (e.g. `HOD`, `LAB_ASSISTANT`) are partitioned via `UNIQUE(institution_id, code)`.

3. **Super Admin Platform Access**:
   - Super Admins are not forced to belong to any specific college, avoiding artificial dummy tenant assignments.

---

## 7. Known Edge Cases & Mitigations

| Edge Case | Risk | Mitigation Implemented |
|---|---|---|
| **Accidental Role Deletion** | Deleting a role cascade-deleting all memberships and losing attendance access | Foreign key `roleId` in `institution_memberships` has `onDelete: RESTRICT`. Active roles cannot be deleted. |
| **Cross-Tenant Role Bleed** | An admin assigns an institution-specific role from College A to a user in College B | Validated at domain layer: `role.scope === 'INSTITUTION' && role.institutionId !== targetInstitutionId` is rejected. |
| **Email Domain Collisions** | Different users claiming identical emails across colleges | Universal email uniqueness on `users(email)` ensures single sign-on simplicity. |
| **Soft Delete Lifecycle** | Inactive institutions leaving orphan users | Institutions and users support `deleted_at TIMESTAMPTZ NULL` for graceful deactivation without violating referential integrity. |

---

## 8. Next Steps: Phase 2 Slice 2 (Academic Hierarchy)

With Slice 1 verified, the database is ready for Slice 2:
1. `departments` (`institution_id`, `code`, `name`)
2. `programs` (`institution_id`, `department_id`, `code`, `name`, `degree_level`, `total_semesters`)
3. `academic_years` (`institution_id`, `name`, `start_date`, `end_date`, `is_current`)
4. `semesters` (`institution_id`, `program_id`, `academic_year_id`, `semester_number`, `term`)
5. `class_sections` (`institution_id`, `semester_id`, `name`, `capacity`)
6. `subjects` (`institution_id`, `department_id`, `code`, `name`, `credits`, `type`)
7. `classrooms` (`institution_id`, `code`, `name`, `building`, `floor`, `capacity`, `latitude`, `longitude`, `geofence_radius`)

> [!IMPORTANT]
> **STOP CRITERIA SATISFIED**: Slice 1 is complete. Development is halted awaiting user review and approval before beginning Slice 2.
