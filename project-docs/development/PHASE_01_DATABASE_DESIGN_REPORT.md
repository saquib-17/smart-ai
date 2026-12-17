# SmartAI 2.0 — Phase 1: Database Architecture & Multi-Tenant Design Report

**Document Version:** 1.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Author:** Senior Database Architect & Backend System Designer  
**Date:** November 2026  
**Status:** DESIGN COMPLETE — AWAITING FORMAL ARCHITECTURAL APPROVAL  

---

## 1. Executive Summary

Phase 1 delivers the complete architectural, relational, indexing, and multi-tenant design for SmartAI 2.0. This design addresses every technical deficiency identified in the legacy SmartAI audit:
- The single-tenant MongoDB design has been replaced by a **normalized, third-normal-form (3NF) PostgreSQL 16+ relational schema**.
- Rigid, single-role user models have been decomposed into a clean **Decoupled Identity (`users`) and Membership (`institution_memberships`) architecture**.
- Facial biometrics have been decoupled into an **isolated, encrypted table (`biometric_profiles`) protected by cryptographic consent audit trails (`biometric_consents`)**.
- Duplicate attendance submissions, enrollment conflicts, and cross-tenant foreign key bleed are rendered **mathematically and structurally impossible at the database engine level**.

Per Phase 1 strict scope rules:
- **No Prisma models have been implemented yet.**
- **No database migrations have been executed.**
- **No API endpoints or frontend code have been modified.**

---

## 2. Proposed Entity List & Domain Classification

The database architecture comprises **exactly 24 relational tables** (23 persistent domain entities + 1 associative junction entity) organized into 7 cohesive domains:

| # | Entity Name | Domain | Primary Responsibility |
|---|---|---|---|
| 1 | `institutions` | Organization | Root tenant entity; institutional settings, branding, coordinates. |
| 2 | `users` | Identity & IAM | Universal authentication entity (email, password hash, global profile). |
| 3 | `roles` | Identity & IAM | System roles (SuperAdmin, Admin, Teacher, Student) & custom roles. |
| 4 | `permissions` | Identity & IAM | Granular action flags (e.g. `session:create`, `attendance:override`). |
| 5 | `role_permissions` | Identity & IAM | Associative table linking roles to permissions. |
| 6 | `institution_memberships` | Identity & IAM | Connects a `User` to an `Institution` with an assigned `Role` and Roll/Staff ID. |
| 7 | `departments` | Academic Structure | Academic departments (e.g., Computer Science, Information Technology). |
| 8 | `programs` | Academic Structure | Degree programs (MCA, B.Tech, M.Tech) with semester counts. |
| 9 | `academic_years` | Academic Structure | Academic calendar cycles (e.g., 2026-2027). |
| 10 | `semesters` | Academic Structure | Specific terms for a program in an academic year (e.g., Sem 3, Odd Term). |
| 11 | `class_sections` | Academic Structure | Cohorts/batches of students (e.g., Section A, Batch 1). |
| 12 | `subjects` | Academic Structure | Courses/curriculum units with credit ratings (e.g., Cloud Systems). |
| 13 | `classrooms` | Academic Structure | Physical rooms calibrated with target GPS coordinates and radii. |
| 14 | `student_enrollments` | Academic Rels | Enrolls a student member into a class section with roll number validation. |
| 15 | `subject_offerings` | Academic Rels | Intersection of a Subject taught to a Class Section in a term. |
| 16 | `teacher_assignments` | Academic Rels | Assigns faculty instructors to teach a Subject Offering. |
| 17 | `biometric_consents` | Biometric Privacy | Explicit legal consent agreements with IP and timestamp audit. |
| 18 | `biometric_profiles` | Biometric Privacy | Isolated, AES-256-GCM encrypted mathematical vector templates. |
| 19 | `attendance_sessions` | Attendance Engine | Time-bounded attendance windows with geofencing and dynamic QR seeds. |
| 20 | `attendance_records` | Attendance Engine | Individual verified attendance events (Present, Absent, Late, Excused). |
| 21 | `verification_attempts`| Attendance Engine | High-resolution audit log of all biometric and QR attempts (pass/fail). |
| 22 | `attendance_correction_requests` | Governance | Student absence appeals and faculty review workflows. |
| 23 | `notifications` | Governance | In-app alerts, defaulter warnings, and broadcasts. |
| 24 | `audit_logs` | Governance | Append-only compliance ledger for security-critical actions. |

---

## 3. Key Architectural Innovations & Solutions

### 3.1 Resolving the Identity & Role Dilemma
- **Challenge**: How to support a person who is a Teacher in College A, a Student/Researcher in College B, and an Institution Admin in College C without duplicate passwords or split login portals.
- **Solution**: The `institution_memberships` table completely decouples global authentication credentials (`users`) from institutional permissions. A user logs in once, views their authorized institutions, and passes the active `x-institution-id` context header on subsequent requests.

### 3.2 Elimination of Duplicate Attendance
- **Challenge**: High-concurrency race conditions where students send multiple parallel check-in requests.
- **Solution**: The database engine enforces:
  ```sql
  CONSTRAINT uq_student_attendance_per_session UNIQUE (session_id, student_membership_id)
  ```
  PostgreSQL enforces unique key validation within the check-in transaction, guaranteeing atomic idempotency.

### 3.3 Elimination of Duplicate Enrollments
- **Challenge**: A student accidentally enrolled twice in the same semester or assigned duplicate roll numbers.
- **Solution**:
  ```sql
  CONSTRAINT uq_student_section_enrollment UNIQUE (class_section_id, student_membership_id)
  CONSTRAINT uq_roll_number_per_section UNIQUE (class_section_id, roll_number)
  ```

### 3.4 Preventing Cross-Tenant Data Bleed
- **Challenge**: An institution user linking an attendance session to a classroom or course belonging to another university.
- **Solution**: Multi-tenant compound foreign keys:
  ```sql
  FOREIGN KEY (classroom_id, institution_id) REFERENCES classrooms(id, institution_id)
  ```
  Any mismatched `institution_id` between parent and child is rejected at the database engine level.

### 3.5 Biometric Privacy & Legal Compliance
- **Challenge**: Storing facial data ethically without risking identity theft or violating privacy standards.
- **Solution**:
  - Zero raw image retention.
  - Ephemeral memory buffers during extraction.
  - Floating-point vectors encrypted at rest using **AES-256-GCM**.
  - Isolated in `biometric_profiles` with a one-click right-to-erasure purge routine.

---

## 4. Documentation Suite References

Complete documentation has been created in the repository:
1. [`project-docs/database/ENTITY_INVENTORY.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/ENTITY_INVENTORY.md): Complete 24-table inventory matrix, primary keys, foreign keys, tenant ownership, and constraints.
2. [`project-docs/database/DATABASE_DESIGN_REVIEW.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/DATABASE_DESIGN_REVIEW.md): In-depth design review of academic progression, multi-institution auth, attendance integrity, and RLS testing strategy.
3. [`project-docs/database/DATABASE_ARCHITECTURE.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/DATABASE_ARCHITECTURE.md): Full table DDL specifications, foreign keys, transaction boundaries, and deletion lifecycles.
4. [`project-docs/database/ENTITY_RELATIONSHIPS.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/ENTITY_RELATIONSHIPS.md): Cardinalities, composite constraints, and 4 detailed Mermaid ER diagrams.
5. [`project-docs/database/MULTI_TENANT_DESIGN.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/MULTI_TENANT_DESIGN.md): Multi-tenancy comparison, User vs Membership pattern, compound keys, and PostgreSQL RLS evaluation.
6. [`project-docs/database/DATABASE_INDEXING_STRATEGY.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/DATABASE_INDEXING_STRATEGY.md): Index matrix, partial indexes for active sessions, and covering index-only scans for attendance aggregation.
7. [`project-docs/database/BIOMETRIC_DATA_MODEL.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/database/BIOMETRIC_DATA_MODEL.md): Privacy-by-design blueprint, encryption envelope, and right-to-erasure workflows.
8. [`project-docs/architecture/SYSTEM_ARCHITECTURE.md`](file:///F:/AI-ATTENDANCE%20SYSTEM%20PROJECT/project-docs/architecture/SYSTEM_ARCHITECTURE.md): High-level system architecture, 4-tier RBAC matrix, and 5-gate check-in pipeline.

---

## 5. Design Trade-Offs Analyzed

1. **Row-Level Discriminator Multi-Tenancy vs Database-per-Tenant**:
   - *Decision*: Row-level multi-tenancy was chosen to satisfy the $0 zero-budget academic constraint. Running 50 separate database containers or connection pools would exhaust development laptop memory.
   - *Trade-off*: Requires continuous discipline to include `institution_id` in foreign keys and composite unique constraints.
2. **Compound Foreign Keys vs Single-Column Foreign Keys**:
   - *Decision*: Enforcing `(id, institution_id)` compound foreign keys across related entities.
   - *Trade-off*: Slightly wider indexes in exchange for 100% database-enforced cross-tenant relationship isolation.
3. **Decoupled User Identity vs Unified Single User Model**:
   - *Decision*: Separating `users` from `institution_memberships`.
   - *Trade-off*: An extra join table when loading user profiles, but eliminates role collisions and enables multi-institution careers.

---

## 6. Unresolved Questions & Next Steps

1. **Academic Terms Naming Customization**:
   - Some institutions follow Trimester or Annual schemes rather than Semesters (Odd/Even). The current schema supports `term_type` (`ODD`, `EVEN`, `SUMMER`) and configurable `total_semesters`. Is this sufficient, or should term names be freely customizable strings per program?
2. **Biometric Vector Dimensions**:
   - FaceNet outputs 128-d vectors. If the project upgrades to MobileFaceNet or ArcFace in Phase 3, the embedding dimension is 512-d. The schema specifies `embedding_dimension INT` and `encrypted_template TEXT`, which accommodates any dimension without schema changes.

---

🛑 **Phase 1 Database Architecture & Design is complete. We are stopped and awaiting your formal review and approval before proceeding to Phase 2 (Prisma Schema Implementation & Migrations).**
