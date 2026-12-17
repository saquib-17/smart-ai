# SmartAI 2.0 — Comprehensive Database Entity Inventory

**Document Version:** 2.0.0 (Phase 1.1 Refinement)  
**Total Table Count:** **24 Tables** (23 Domain Entities + 1 Junction Table)  
**Database Target:** PostgreSQL 16+  
**ORM:** Prisma ORM  

---

## 1. Entity Reconciliation & Classification

The initial draft listed 18 primary domain entities while the detailed DDL specification articulated 24 tables. This discrepancy is formally reconciled as follows:
- **Core Domain Entities:** 23 tables representing persistent business entities.
- **Associative Junction Table:** 1 table (`role_permissions`) implementing the many-to-many relationship between `roles` and `permissions`.
- **Total Tables:** Exactly **24 tables**, with zero unmapped or orphaned relations.

```
┌────────────────────────────────────────────────────────────────────────┐
│                      24-TABLE COMPLETE INVENTORY                       │
├─────────────────────┬──────────────────────────┬───────────────────────┤
│ 1. ORGANIZATION (1) │ 2. IDENTITY & IAM (5)    │ 3. ACADEMIC DOMAIN (7)│
│  - institutions     │  - users                 │  - departments        │
│                     │  - roles                 │  - programs           │
│                     │  - permissions           │  - academic_years     │
│                     │  - role_permissions [J]  │  - semesters          │
│                     │  - institution_          │  - class_sections     │
│                     │    memberships           │  - subjects           │
│                     │                          │  - classrooms         │
├─────────────────────┼──────────────────────────┼───────────────────────┤
│ 4. ACADEMIC RELS (3)│ 5. ATTENDANCE ENGINE (3) │ 6. BIOMETRICS (2)     │
│  - student_         │  - attendance_sessions   │  - biometric_consents │
│    enrollments      │  - attendance_records    │  - biometric_profiles │
│  - subject_         │  - verification_attempts │                       │
│    offerings        │                          │                       │
│  - teacher_         │                          │                       │
│    assignments      │                          │                       │
├─────────────────────┴──────────────────────────┴───────────────────────┤
│ 7. GOVERNANCE, ALERTS & AUDITING (3)                                   │
│  - attendance_correction_requests                                      │
│  - notifications                                                       │
│  - audit_logs                                                          │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Complete Entity Inventory Matrix

| # | Table Name | Domain | PK | Foreign Keys | Tenant Scoped | Purpose | Relationships | Unique Constraints |
|---|---|---|---|---|---|---|---|---|
| **1** | `institutions` | Organization | `id` (UUID) | None | **Tenant Root** | Represents universities / colleges registering on the SaaS platform. | 1:N with all tenant-owned entities. | `UNIQUE (slug)`, `UNIQUE (code)` |
| **2** | `users` | Identity & IAM | `id` (UUID) | None | No (Global) | Universal user account holding credentials, personal profile, and platform Super Admin flag. | 1:N with `institution_memberships`, `biometric_consents`, `audit_logs`. | `UNIQUE (email)` |
| **3** | `roles` | Identity & IAM | `id` (UUID) | `institution_id` (NULL for global roles) | Hybrid (Global or Tenant) | Defines system roles (SuperAdmin, Admin, Teacher, Student) or tenant-custom roles. | 1:N with `institution_memberships`, N:M with `permissions`. | `UNIQUE NULLS NOT DISTINCT (institution_id, code)` |
| **4** | `permissions` | Identity & IAM | `id` (UUID) | None | No (Global) | Granular permission capabilities (`session:create`, `attendance:override`, etc.). | N:M with `roles`. | `UNIQUE (code)` |
| **5** | `role_permissions` | Identity & IAM | `(role_id, permission_id)` | `role_id`, `permission_id` | Derived | Junction table mapping roles to their assigned permissions. | Many-to-many bridge. | Primary Key: `(role_id, permission_id)` |
| **6** | `institution_memberships` | Identity & IAM | `id` (UUID) | `institution_id`, `user_id`, `role_id` | **Yes** (`institution_id`) | Binds a universal `User` to an `Institution` with a designated `Role`, status, and roll/staff ID. | 1:N with enrollments, assignments, sessions, and records. | `UNIQUE (institution_id, user_id, role_id)`, `UNIQUE (institution_id, member_number)` |
| **7** | `departments` | Academic | `id` (UUID) | `institution_id`, `head_of_department_id` | **Yes** (`institution_id`) | Academic divisions (e.g. Computer Science, Mechanical). | 1:N with `programs`, `subjects`. | `UNIQUE (institution_id, code)` |
| **8** | `programs` | Academic | `id` (UUID) | `institution_id`, `department_id` | **Yes** (`institution_id`) | Degrees/courses offered (e.g., MCA, B.Tech CSE, MBA). | 1:N with `semesters`. | `UNIQUE (institution_id, code)` |
| **9** | `academic_years` | Academic | `id` (UUID) | `institution_id` | **Yes** (`institution_id`) | Academic calendar years (e.g., "2026-2027"). | 1:N with `semesters`. | `UNIQUE (institution_id, name)` |
| **10** | `semesters` | Academic | `id` (UUID) | `institution_id`, `program_id`, `academic_year_id` | **Yes** (`institution_id`) | Specific terms within a program year (e.g., Sem 3 Odd Term). | 1:N with `class_sections`. | `UNIQUE (program_id, academic_year_id, semester_number)` |
| **11** | `class_sections` | Academic | `id` (UUID) | `institution_id`, `semester_id` | **Yes** (`institution_id`) | Student cohorts / class divisions (e.g., Section A, Batch 1). | 1:N with `student_enrollments`, `subject_offerings`. | `UNIQUE (semester_id, name)` |
| **12** | `subjects` | Academic | `id` (UUID) | `institution_id`, `department_id` | **Yes** (`institution_id`) | Curricular subjects/courses with credit values (e.g., CS-501). | 1:N with `subject_offerings`. | `UNIQUE (institution_id, code)` |
| **13** | `classrooms` | Academic | `id` (UUID) | `institution_id` | **Yes** (`institution_id`) | Physical halls/labs with calibrated GPS anchor coordinates and default geofence radii. | 1:N with `attendance_sessions`. | `UNIQUE (institution_id, name)` |
| **14** | `student_enrollments` | Academic Rels | `id` (UUID) | `institution_id`, `student_membership_id`, `class_section_id` | **Yes** (`institution_id`) | Enrolls a student member into a specific section for an academic term with their Roll Number. | Child of Section & Membership. | `UNIQUE (class_section_id, student_membership_id)`, `UNIQUE (class_section_id, roll_number)` |
| **15** | `subject_offerings` | Academic Rels | `id` (UUID) | `institution_id`, `subject_id`, `class_section_id` | **Yes** (`institution_id`) | Intersection of a Subject taught to a Class Section in a semester. | 1:N with `teacher_assignments`, `attendance_sessions`. | `UNIQUE (subject_id, class_section_id)` |
| **16** | `teacher_assignments` | Academic Rels | `id` (UUID) | `institution_id`, `subject_offering_id`, `teacher_membership_id` | **Yes** (`institution_id`) | Assigns faculty instructors to teach a Subject Offering (primary or co-teacher). | Child of Offering & Teacher. | `UNIQUE (subject_offering_id, teacher_membership_id)` |
| **17** | `biometric_consents` | Biometrics | `id` (UUID) | `institution_id`, `student_membership_id`, `recorded_by_membership_id` | **Yes** (`institution_id`) | Cryptographic proof of explicit informed biometric consent before camera use. | 1:N with `biometric_profiles`. | `uq_active_student_biometric_consent` WHERE `status = 'GRANTED'` |
| **18** | `biometric_profiles` | Biometrics | `id` (UUID) | `institution_id`, `student_membership_id`, `biometric_consent_id` | **Yes** (`institution_id`) | Isolated, AES-256-GCM encrypted mathematical vector templates (128-d / 512-d). Zero raw images. | Traces to Consent & Student. | `uq_active_student_biometric_profile` WHERE `status = 'ACTIVE'` |
| **19** | `attendance_sessions` | Attendance | `id` (UUID) | `institution_id`, `subject_offering_id`, `teacher_assignment_id`, `classroom_id` | **Yes** (`institution_id`) | Time-bounded lecture attendance window with GPS coordinates, radius, and dynamic QR secret. | 1:N with `attendance_records`, `verification_attempts`. | Composite index on `(institution_id, status)` |
| **20** | `attendance_records` | Attendance | `id` (UUID) | `institution_id`, `attendance_session_id`, `student_enrollment_id`, `marked_by_membership_id` | **Yes** (`institution_id`) | The verified attendance status (Present, Absent, Late, Excused, Partial) for a student in a session. | Traces to Session & Student. | **`UNIQUE (attendance_session_id, student_enrollment_id)`** (Zero duplicate attendance) |
| **21** | `verification_attempts` | Attendance | `id` (UUID) | `institution_id`, `attendance_session_id`, `student_enrollment_id`, `attendance_record_id` | **Yes** (`institution_id`) | High-resolution security log tracking all check-in attempts (successful, geofence fail, liveness fail, QR expired). | Traces to Session & Student. | Indexed by `(attendance_session_id, student_enrollment_id, attempted_at)` |
| **22** | `attendance_correction_requests` | Governance | `id` (UUID) | `institution_id`, `attendance_record_id`, `student_membership_id`, `reviewed_by_id` | **Yes** (`institution_id`) | Student absence grievance/dispute and faculty review audit trail. | Traces to Record & Student. | Composite index on `(institution_id, status)` |
| **23** | `notifications` | Governance | `id` (UUID) | `institution_id`, `user_id` | **Yes** (`institution_id`) | System notifications, session starting alerts, defaulter warnings. | Traces to User & Tenant. | Composite index on `(user_id, is_read)` |
| **24** | `audit_logs` | Governance | `id` (UUID) | `institution_id` (NULL for global), `actor_user_id` | Hybrid | Append-only compliance ledger recording sensitive administrative overrides and biometric actions. | Traces to Actor & Tenant. | Composite index on `(institution_id, created_at DESC)` |

---

## 3. Referential Integrity & Foreign Key Policies

To ensure historical academic and attendance integrity:
1. **Cascade Deletes (`ON DELETE CASCADE`)**:
   - Only permitted downwards from `institutions` (tenant purge) or from structural parents where child records have no independent existence (e.g. deleting an unapproved `biometric_consent` cascades to its draft profile).
2. **Restricted Deletes (`ON DELETE RESTRICT`)**:
   - `attendance_sessions` referencing `teacher_membership_id`: A faculty member cannot be deleted if historical sessions were conducted by them.
   - `attendance_records` referencing `student_membership_id`: A student cannot be deleted if attendance records exist.
   - `roles` referencing `institution_memberships`: A role cannot be deleted if active members are assigned to it.
3. **Nullifying References (`ON DELETE SET NULL`)**:
   - `attendance_sessions` referencing `classroom_id`: If a physical classroom is decommissioned, historical sessions retain all GPS coordinates and session records, setting `classroom_id` to `NULL`.
   - `attendance_records` referencing `marked_by_id`: If an overriding faculty member's membership is archived, the historical override record is preserved.
