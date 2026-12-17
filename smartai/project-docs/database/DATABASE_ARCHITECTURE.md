# SmartAI 2.0 — Database Architecture & Schema Specification

**Document Version:** 1.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Target RDBMS:** PostgreSQL 16+ (Normalized Relational Architecture)  
**ORM:** Prisma ORM with Multi-Tenant Extensions  

---

## 1. Architectural Principles & Technology Foundation

SmartAI 2.0 requires a normalized, enterprise-grade relational database architecture capable of supporting SaaS-style multi-tenancy across independent higher educational institutions while operating within a **zero-budget local development environment**.

### Core Architecture Tenets
1. **Third Normal Form (3NF) Normalization**: Elimination of data anomalies, denormalized duplicates, and loose string dependencies found in the legacy MongoDB prototype.
2. **Row-Level Discriminator Multi-Tenancy**: Every institution-scoped table carries a non-nullable foreign key `institutionId REFERENCES institutions(id) ON DELETE CASCADE`.
3. **Compound Key Integrity**: Critical business constraints (such as course codes, roll numbers, student enrollments, and attendance events) enforce composite unique constraints combining `institutionId` with domain attributes to prevent cross-tenant collisions.
4. **Decoupled User Identity & Institution Membership**: A global `users` table handles authentication credentials, while `institution_memberships` manages institution-specific roles (Super Admin, Institution Admin, Teacher, Student).
5. **Privacy-Conscious Biometrics**: Zero raw image persistence. Facial embeddings are isolated into encrypted `biometric_profiles` with cryptographically recorded user consent (`biometric_consents`).
6. **Immutable Security Auditability**: Administrative overrides, attendance modifications, and biometric lifecycles generate append-only `audit_logs` records.

---

## 2. Global Conventions & Standards

| Standard | Rule / Specification | Example / Rationale |
|---|---|---|
| **Primary Keys** | `UUIDv4` (`gen_random_uuid()`) | Globally unique across distributed nodes; prevents sequential enumeration attacks. |
| **Table Naming** | Lowercase, plural, snake_case | `institutions`, `attendance_sessions`, `student_enrollments` |
| **Column Naming** | Lowercase, singular, snake_case | `institution_id`, `created_at`, `confidence_score` |
| **Foreign Keys** | Singular entity name + `_id` | `class_section_id REFERENCES class_sections(id)` |
| **Timestamps** | `TIMESTAMPTZ` (`TIMESTAMP WITH TIME ZONE`) | All audit and lifecycle dates recorded in UTC. |
| **Booleans** | Prefixed with `is_` or `has_` | `is_active`, `is_primary`, `is_verified` |
| **Soft Deletes** | `deleted_at TIMESTAMPTZ NULL` | Used on organizational entities (`institutions`, `departments`, `users`) to preserve historical integrity. |
| **Hard Deletes** | Restricted to non-audited caches | Biometric templates when legally purged under privacy compliance. |

---

## 3. Domain Model Decomposition & Table Reconciliation

The database schema is partitioned into seven cohesive domain modules comprising **exactly 24 relational tables** (23 persistent domain entities + 1 associative junction table):

```
┌────────────────────────────────────────────────────────────────────────┐
│                        DOMAIN MODULE ARCHITECTURE                      │
├─────────────────────┬──────────────────────────┬───────────────────────┤
│ 1. ORGANIZATION     │ 2. IDENTITY & IAM        │ 3. ACADEMIC STRUCTURE │
│  - institutions     │  - users                 │  - departments        │
│                     │  - roles                 │  - programs           │
│                     │  - permissions           │  - academic_years     │
│                     │  - role_permissions      │  - semesters          │
│                     │  - institution_          │  - class_sections     │
│                     │    memberships           │  - subjects           │
│                     │                          │  - classrooms         │
├─────────────────────┼──────────────────────────┼───────────────────────┤
│ 4. ACADEMIC RELS    │ 5. ATTENDANCE & VERIFY   │ 6. BIOMETRICS         │
│  - student_         │  - attendance_sessions   │  - biometric_consents │
│    enrollments      │  - attendance_records    │  - biometric_profiles │
│  - subject_         │  - verification_attempts │                       │
│    offerings        │                          │                       │
│  - teacher_         │                          │                       │
│    assignments      │                          │                       │
├─────────────────────┴──────────────────────────┴───────────────────────┤
│ 7. GOVERNANCE & AUDIT                                                  │
│  - attendance_correction_requests                                      │
│  - notifications                                                       │
│  - audit_logs                                                          │
└────────────────────────────────────────────────────────────────────────┘
```

### Implementation & Migration Status Tracker

| Domain / Table Name | Slice | Status | Migration Reference | Notes |
|---|---|---|---|---|
| **`institutions`** | Slice 1 | ✅ **Implemented & Migrated** | `20261114133416_init_slice_1_identity_and_iam` | Root tenant entity with JSONB settings |
| **`users`** | Slice 1 | ✅ **Implemented & Migrated** | `20261114133416_init_slice_1_identity_and_iam` | Global authentication identity |
| **`roles`** | Slice 1 | ✅ **Implemented & Migrated** | `20261114133416_init_slice_1_identity_and_iam` | Supports Global & Institution scopes |
| **`permissions`** | Slice 1 | ✅ **Implemented & Migrated** | `20261114133416_init_slice_1_identity_and_iam` | 29 granular platform permissions |
| **`role_permissions`** | Slice 1 | ✅ **Implemented & Migrated** | `20261114133416_init_slice_1_identity_and_iam` | Associative table linking roles & permissions |
| **`institution_memberships`** | Slice 1 | ✅ **Implemented & Migrated** | `20261114135500_enforce_single_membership_per_institution` | Multi-tenant user-college bridge |
| **`departments`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Academic department hierarchy |
| **`programs`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Degree / course offerings |
| **`academic_years`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Calendar cycles with date CHECK |
| **`semesters`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Term partitions with date CHECK |
| **`class_sections`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Cohort sections with capacity CHECK |
| **`subjects`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Courses with credit CHECK |
| **`classrooms`** | Slice 2 | ✅ **Implemented & Migrated** | `20261114140500_init_slice_2_academic_hierarchy` | Rooms with GPS/geofence CHECK |
| **`student_enrollments`** | Slice 3 | ✅ **Implemented & Migrated** | `20261114143200_init_slice_3_academic_relationships` | Student section enrollments & progression |
| **`subject_offerings`** | Slice 3 | ✅ **Implemented & Migrated** | `20261114143200_init_slice_3_academic_relationships` | Course section offerings |
| **`teacher_assignments`** | Slice 3 | ✅ **Implemented & Migrated** | `20261114143200_init_slice_3_academic_relationships` | Faculty subject assignments & co-teaching |
| **`attendance_sessions`** | Slice 4 | ✅ **Implemented & Migrated** | `20261115120000_init_slice_4_attendance_and_biometrics` | Live & completed attendance windows with geofencing |
| **`attendance_records`** | Slice 4 | ✅ **Implemented & Migrated** | `20261115120000_init_slice_4_attendance_and_biometrics` | Student attendance records with unique session-student constraint |
| **`verification_attempts`** | Slice 4 | ✅ **Implemented & Migrated** | `20261115120000_init_slice_4_attendance_and_biometrics` | High-resolution telemetry & audit of success/failure attempts |
| **`biometric_consents`** | Slice 4 | ✅ **Implemented & Migrated** | `20261115120000_init_slice_4_attendance_and_biometrics` | DPDP/GDPR compliant cryptographic user consents |
| **`biometric_profiles`** | Slice 4 | ✅ **Implemented & Migrated** | `20261115120000_init_slice_4_attendance_and_biometrics` | AES-256-GCM encrypted synthetic/face embeddings with zero raw images |
| **`qr_challenges`** | Slice 4 Hardening | ✅ **Implemented & Migrated** | `20261116120000_harden_slice_4_security_and_integrity` | Dynamic single-use session QR replay protection with atomic consumption |
| **`attendance_correction_requests`** | Slice 5 | ✅ **Implemented & Migrated** | `20261116160000_init_slice_5_governance_notifications_auditing` | Student dispute workflows with full IAM role/permission review authorization |
| **`notifications`** | Slice 5 | ✅ **Implemented & Migrated** | `20261116160000_init_slice_5_governance_notifications_auditing` | Multi-channel notification delivery decoupled from read state (`SENT`/`PENDING`/`FAILED`) |
| **`audit_logs`** | Slice 5 | ✅ **Implemented & Migrated** | `20261116160000_init_slice_5_governance_notifications_auditing` | Append-only audit trail with recursive sensitive payload screening & permanent platform logs |

---

## 4. Complete Table DDL Specifications

### 4.1 Organization Domain

#### `institutions`
The root tenant entity. Every academic department, course, session, and record belongs to an institution.
```sql
CREATE TABLE institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    email_domain VARCHAR(128) NULL,
    logo_url TEXT NULL,
    address TEXT NULL,
    city VARCHAR(100) NULL,
    state VARCHAR(100) NULL,
    country VARCHAR(100) DEFAULT 'India',
    timezone VARCHAR(64) DEFAULT 'Asia/Kolkata',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    settings JSONB NOT NULL DEFAULT '{
        "default_geofence_radius": 35.0,
        "default_session_duration_minutes": 45,
        "attendance_threshold_percentage": 75.0,
        "allowed_methods": ["BIOMETRIC_GPS", "DYNAMIC_QR", "MANUAL"],
        "allow_offline_sync": false
    }'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ NULL
);
```

---

### 4.2 Identity & Access Management (IAM) Domain

#### `users`
Global platform identity. Stores authentication credentials and universal user profile data independent of any specific college.
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(32) NULL,
    avatar_url TEXT NULL,
    is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ NULL
);
```

#### `roles`
Role definitions supporting platform-wide system roles and institution-specific custom roles.
```sql
CREATE TYPE role_scope AS ENUM ('GLOBAL', 'INSTITUTION');

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NULL REFERENCES institutions(id) ON DELETE CASCADE,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT NULL,
    scope role_scope NOT NULL DEFAULT 'INSTITUTION',
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_role_code_per_institution UNIQUE NULLS NOT DISTINCT (institution_id, code)
);
```

#### `permissions` & `role_permissions`
Fine-grained capability flags assigned to roles.
```sql
CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    module VARCHAR(64) NOT NULL,
    description TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (role_id, permission_id)
);
```

#### `institution_memberships`
The critical tenant-association table. Maps a universal `User` to an `Institution` with a designated `Role` and roll/staff identifier.
```sql
CREATE TYPE membership_status AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');

CREATE TABLE institution_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    member_number VARCHAR(64) NULL, -- Roll No (Student) or Employee Code (Teacher/Admin)
    status membership_status NOT NULL DEFAULT 'ACTIVE',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_per_institution UNIQUE (institution_id, user_id),
    CONSTRAINT uq_member_number_per_institution UNIQUE (institution_id, member_number)
);

CREATE INDEX idx_memberships_tenant_user ON institution_memberships(institution_id, user_id);
CREATE INDEX idx_memberships_tenant_role ON institution_memberships(institution_id, role_id);
```

> [!NOTE]
> **Single Membership Uniqueness**: In accordance with the Phase 2 Slice 1 audit, a user possesses exactly one membership per institution (`UNIQUE(institution_id, user_id)`). Cross-tenant role assignment is prevented at the database engine level via trigger `trg_check_membership_role_tenant`. Case-insensitive email uniqueness is enforced via index `idx_users_email_lower`.
```

---

### 4.3 Academic Management Domain

#### `departments`
Academic departments (e.g., Computer Science, Mechanical Engineering, Commerce).
```sql
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(32) NOT NULL,
    description TEXT NULL,
    head_of_department_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ NULL,
    CONSTRAINT uq_department_code_per_institution UNIQUE (institution_id, code)
);
```

#### `programs`
Degrees / courses offered by a department (e.g., MCA, B.Tech, MBA).
```sql
CREATE TYPE degree_level AS ENUM ('DIPLOMA', 'UNDERGRADUATE', 'POSTGRADUATE', 'DOCTORATE');

CREATE TABLE programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(32) NOT NULL,
    degree_level degree_level NOT NULL DEFAULT 'POSTGRADUATE',
    duration_years INT NOT NULL DEFAULT 2,
    total_semesters INT NOT NULL DEFAULT 4,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_program_code_per_institution UNIQUE (institution_id, code)
);
```

#### `academic_years`
Calendar/Academic cycles (e.g., 2026-2027).
```sql
CREATE TABLE academic_years (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    name VARCHAR(64) NOT NULL, -- "2026-2027"
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_academic_year_per_institution UNIQUE (institution_id, name),
    CONSTRAINT chk_academic_year_dates CHECK (end_date > start_date)
);
```

#### `semesters`
Specific terms within an academic year for a program (e.g., Semester 3, Fall 2026).
```sql
CREATE TYPE term_type AS ENUM ('ODD', 'EVEN', 'SUMMER');

CREATE TABLE semesters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    semester_number INT NOT NULL, -- 1 through 8
    term term_type NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_semester_per_program_year UNIQUE (program_id, academic_year_id, semester_number),
    CONSTRAINT chk_semester_dates CHECK (end_date > start_date)
);
```

#### `class_sections`
Cohorts / Batches of students attending classes together (e.g., MCA-III Section A).
```sql
CREATE TABLE class_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
    name VARCHAR(64) NOT NULL, -- "Section A", "Batch 1"
    capacity INT NOT NULL DEFAULT 60,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_section_name_per_semester UNIQUE (semester_id, name)
);
```

#### `subjects`
Curricular courses (e.g., CS-501: Distributed Cloud Systems).
```sql
CREATE TYPE subject_type AS ENUM ('THEORY', 'PRACTICAL', 'HYBRID', 'ELECTIVE');

CREATE TABLE subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(32) NOT NULL,
    credits INT NOT NULL DEFAULT 4,
    type subject_type NOT NULL DEFAULT 'THEORY',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_subject_code_per_institution UNIQUE (institution_id, code)
);
```

#### `classrooms`
Physical lecture halls or labs with verified GPS coordinates.
```sql
CREATE TABLE classrooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL, -- "Lecture Hall 401", "AI/ML Lab"
    building VARCHAR(100) NULL,
    floor INT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    default_radius DOUBLE PRECISION NOT NULL DEFAULT 35.0,
    capacity INT NOT NULL DEFAULT 70,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_classroom_per_institution UNIQUE (institution_id, name)
);
```

---

### 4.4 Academic Relationships Domain

#### `student_enrollments`
Enrolls a student member into a specific class section for an academic term.
```sql
CREATE TYPE enrollment_status AS ENUM ('ENROLLED', 'PROMOTED', 'DETAINED', 'WITHDRAWN', 'COMPLETED');

CREATE TABLE student_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE RESTRICT,
    academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
    semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
    class_section_id UUID NOT NULL REFERENCES class_sections(id) ON DELETE RESTRICT,
    roll_number VARCHAR(64) NOT NULL,
    status enrollment_status NOT NULL DEFAULT 'ACTIVE',
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_student_section_enrollment UNIQUE (class_section_id, student_membership_id),
    CONSTRAINT uq_roll_number_per_section UNIQUE (class_section_id, roll_number)
);
```

#### `subject_offerings`
The intersection of a Subject taught to a ClassSection in a given semester.
```sql
CREATE TABLE subject_offerings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    class_section_id UUID NOT NULL REFERENCES class_sections(id) ON DELETE RESTRICT,
    code VARCHAR(64),
    status offering_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_subject_offering UNIQUE (subject_id, class_section_id)
);
```

#### `teacher_assignments`
Assigns one or more instructors to teach a SubjectOffering.
```sql
CREATE TABLE teacher_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    subject_offering_id UUID NOT NULL REFERENCES subject_offerings(id) ON DELETE RESTRICT,
    teacher_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    status assignment_status NOT NULL DEFAULT 'ACTIVE',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    end_date TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_teacher_offering_assignment UNIQUE (subject_offering_id, teacher_membership_id)
);
```

---

### 4.5 Attendance & Verification Domain (Slice 4)

#### `attendance_sessions`
Represents an attendance window opened by a teacher for a scheduled lecture or lab session.
```sql
CREATE TYPE session_status AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED');
CREATE TYPE attendance_method AS ENUM ('FACE_GPS', 'DYNAMIC_QR', 'MANUAL');

CREATE TABLE attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    subject_offering_id UUID NOT NULL REFERENCES subject_offerings(id) ON DELETE RESTRICT,
    teacher_assignment_id UUID NOT NULL REFERENCES teacher_assignments(id) ON DELETE RESTRICT,
    classroom_id UUID NULL REFERENCES classrooms(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NULL,
    session_date DATE NOT NULL,
    scheduled_start TIMESTAMPTZ NOT NULL,
    scheduled_end TIMESTAMPTZ NOT NULL,
    actual_start TIMESTAMPTZ NULL,
    actual_end TIMESTAMPTZ NULL,
    status session_status NOT NULL DEFAULT 'SCHEDULED',
    allowed_attendance_methods attendance_method[] NOT NULL DEFAULT '{FACE_GPS,DYNAMIC_QR,MANUAL}',
    geofence_latitude DOUBLE PRECISION NOT NULL,
    geofence_longitude DOUBLE PRECISION NOT NULL,
    geofence_radius DOUBLE PRECISION NOT NULL DEFAULT 35.0,
    qr_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    face_verification_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    gps_verification_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    manual_attendance_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_session_scheduled_times CHECK (scheduled_end > scheduled_start),
    CONSTRAINT chk_session_geofence_lat CHECK (geofence_latitude BETWEEN -90.0 AND 90.0),
    CONSTRAINT chk_session_geofence_lng CHECK (geofence_longitude BETWEEN -180.0 AND 180.0),
    CONSTRAINT chk_session_geofence_radius CHECK (geofence_radius > 0.0)
);
```

#### `attendance_records`
The authoritative recorded attendance status for an enrolled student in a specific session.
```sql
CREATE TYPE attendance_status AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'PARTIAL');
CREATE TYPE attendance_verification_status AS ENUM ('VERIFIED', 'FLAGGED', 'REJECTED', 'MANUAL_OVERRIDE');

CREATE TABLE attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    attendance_session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE RESTRICT,
    student_enrollment_id UUID NOT NULL REFERENCES student_enrollments(id) ON DELETE RESTRICT,
    status attendance_status NOT NULL DEFAULT 'PRESENT',
    attendance_method attendance_method NOT NULL DEFAULT 'FACE_GPS',
    check_in_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    check_out_at TIMESTAMPTZ NULL,
    verification_status attendance_verification_status NOT NULL DEFAULT 'VERIFIED',
    is_manually_marked BOOLEAN NOT NULL DEFAULT FALSE,
    marked_by_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    correction_reason TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_student_session_attendance UNIQUE (attendance_session_id, student_enrollment_id)
);
```

#### `verification_attempts`
High-resolution security and telemetry log tracking all failed and successful verification attempts for forensic auditability and proxy detection.
```sql
CREATE TYPE verification_method AS ENUM ('FACE', 'QR', 'GPS', 'MANUAL');
CREATE TYPE attempt_result AS ENUM ('SUCCESS', 'FAILED', 'REJECTED', 'EXPIRED', 'INCONCLUSIVE');

CREATE TABLE verification_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    attendance_session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE RESTRICT,
    student_enrollment_id UUID NOT NULL REFERENCES student_enrollments(id) ON DELETE RESTRICT,
    attendance_record_id UUID NULL REFERENCES attendance_records(id) ON DELETE SET NULL,
    verification_method verification_method NOT NULL,
    result attempt_result NOT NULL,
    failure_reason VARCHAR(128) NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    request_id VARCHAR(128) NULL,
    metadata JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

> [!IMPORTANT]
> **Implemented — VerificationAttempt Immutability Guarantee**:  
> `verification_attempts` serves as an immutable security ledger. Direct deletion and ordinary field modifications are strictly prevented at the database engine level via trigger `trg_prevent_verification_attempt_modification` (implemented in migration `20261116120000_harden_slice_4_security_and_integrity`, hardened against query-text inspection in `20261116130000_secure_verification_attempt_deprovisioning`, schema-isolated in `20261116140000_harden_deprovisioning_secrets_and_search_path`, and cryptographically upgraded in `20261116150000_upgrade_to_pgcrypto_hmac_and_owner_isolation`).
> - **Zero Query-Text Inspection**: Fragile reliance on `current_query()` has been eliminated.
> - **Cryptographically Bound Deprovisioning Ticket**: Institutional deprovisioning cascade is authorized strictly via the security-definer procedure `deprovision_institution(inst_id, slug)` or `authorize_institution_deprovisioning(inst_id, slug)`, which enforces privileged database role checks (`smartai_platform_admin`), validates the institution's confirmation slug, and generates a transaction-bound cryptographic HMAC ticket (`_smartai_compute_deprovision_ticket`).
> - **True 256-Bit Cryptographic Entropy**: The HMAC secret is generated via PostgreSQL `pgcrypto` `public.gen_random_bytes(32)` providing 256 bits of true CSPRNG entropy, stored as `secret_bytes BYTEA` with CHECK constraint `octet_length(secret_bytes) = 32`.
> - **Owner-Only Secret Isolation**: Access to `smartai_internal.system_secrets` is revoked from `PUBLIC`, `smartai_app_user`, and `smartai_platform_admin`, making direct table access exclusive to table owner (`postgres`).
> - **Pinned search_path & RFC 2104 Compliance**: `_smartai_compute_deprovision_ticket` uses `SET search_path = pg_catalog, public, smartai_internal` and computes `encode(public.hmac((p_inst_id::text || ':' || p_txid::text)::bytea, v_secret, 'sha256'::text), 'hex')`.
> - **Cross-Transaction Ticket Invalidation**: The ticket incorporates `txid_current()`, rendering any ticket generated in Transaction 1 completely invalid in Transaction 2.
> - **Ordinary Application User Rejection**: The ordinary application role (`smartai_app_user`) is strictly barred from authorizing or bypassing deprovisioning.
> - **Audit Ledger Preservation**: The trigger permits exactly one narrow transition: linking `attendance_record_id` from `NULL` to a valid record without altering any other column; re-linking or unlinking is rejected.

#### Implemented Dynamic QR Replay Protection Model (`qr_challenges`)
A rotating QR display alone does not constitute complete replay defense because any student capturing a screenshot can share it with peers within the active rotation window. Implemented in migration `20261116120000_harden_slice_4_security_and_integrity`, the `qr_challenges` model guarantees atomic, one-time consumption:

```sql
CREATE TYPE qr_challenge_status AS ENUM ('ACTIVE', 'CONSUMED', 'EXPIRED', 'REVOKED');

CREATE TABLE qr_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    attendance_session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    nonce_hash VARCHAR(64) NOT NULL, -- SHA-256 digest of cryptographically random 256-bit nonce
    issued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL, -- Short-lived TTL (e.g. 15-30 seconds)
    consumed_at TIMESTAMPTZ NULL,
    status qr_challenge_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_qr_challenge_nonce_hash UNIQUE (nonce_hash)
);

CREATE INDEX idx_qr_challenges_session_status ON qr_challenges(attendance_session_id, status);
CREATE INDEX idx_qr_challenges_expires_at ON qr_challenges(expires_at);
```

**Atomic Consumption Pattern**:
```sql
UPDATE qr_challenges
SET status = 'CONSUMED', consumed_at = CURRENT_TIMESTAMP
WHERE nonce_hash = $1
  AND attendance_session_id = $2
  AND status = 'ACTIVE'
  AND expires_at > CURRENT_TIMESTAMP;
-- If rows_affected == 0 -> Rejection: Challenge is expired, reused, or forged.
```

---

### 4.6 Biometric Privacy & Security Domain (Slice 4)

#### `biometric_consents`
Records immutable proof of informed consent under the Indian DPDP Act 2023 and GDPR Article 9 before camera access or template storage is permitted.
```sql
CREATE TYPE consent_status AS ENUM ('GRANTED', 'WITHDRAWN', 'REVOKED', 'EXPIRED');

CREATE TABLE biometric_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    consent_version VARCHAR(32) NOT NULL,
    purpose VARCHAR(255) NOT NULL,
    status consent_status NOT NULL DEFAULT 'GRANTED',
    consented_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    withdrawn_at TIMESTAMPTZ NULL,
    recorded_by_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_active_student_biometric_consent 
ON biometric_consents(student_membership_id) 
WHERE (status = 'GRANTED');
```

#### `biometric_profiles`
Stores AES-256-GCM encrypted mathematical template vectors and AI model lineage. **No raw face images or credentials are ever saved**.
```sql
CREATE TYPE biometric_profile_status AS ENUM ('ACTIVE', 'INACTIVE', 'REVOKED', 'DELETED');

CREATE TABLE biometric_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    biometric_consent_id UUID NOT NULL REFERENCES biometric_consents(id) ON DELETE RESTRICT,
    template_ciphertext TEXT NOT NULL,
    encryption_nonce VARCHAR(64) NOT NULL,
    authentication_tag VARCHAR(64) NOT NULL,
    encryption_algorithm VARCHAR(32) NOT NULL DEFAULT 'AES-256-GCM',
    encryption_key_version VARCHAR(32) NOT NULL DEFAULT 'v1',
    model_name VARCHAR(64) NOT NULL DEFAULT 'FaceNet-128',
    model_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    template_version INT NOT NULL DEFAULT 1,
    status biometric_profile_status NOT NULL DEFAULT 'ACTIVE',
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_verified_at TIMESTAMPTZ NULL,
    deleted_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_active_student_biometric_profile 
ON biometric_profiles(student_membership_id) 
WHERE (status = 'ACTIVE');
```

> [!NOTE]
> **Implemented — Consent Invalidation Cascade**:  
> Trigger `trg_check_biometric_profile_integrity` guarantees that no `ACTIVE` profile can be created or updated if the linked consent is not `GRANTED`. Furthermore, trigger `trg_cascade_consent_withdrawal_to_profiles` (implemented in migration `20261116120000_harden_slice_4_security_and_integrity`) automatically transitions active profiles to `REVOKED` when consent status transitions to `WITHDRAWN`, `REVOKED`, or `EXPIRED`. Reactivation without new valid consent is strictly rejected.

---

### 4.7 Governance, Notifications & Auditing Domain (Slice 5)

#### `attendance_correction_requests`
Formal student grievance/correction workflow for disputing absences (medical excuse, biometric re-check, manual errors).
```sql
CREATE TYPE correction_request_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE attendance_correction_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    attendance_record_id UUID NOT NULL REFERENCES attendance_records(id) ON DELETE RESTRICT,
    student_enrollment_id UUID NOT NULL REFERENCES student_enrollments(id) ON DELETE RESTRICT,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    requested_status attendance_status NOT NULL DEFAULT 'PRESENT',
    reason TEXT NOT NULL,
    status correction_request_status NOT NULL DEFAULT 'PENDING',
    reviewed_by_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    reviewer_remarks TEXT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_correction_requests_institution_id ON attendance_correction_requests(institution_id);
CREATE INDEX idx_correction_requests_record_id ON attendance_correction_requests(attendance_record_id);
CREATE INDEX idx_correction_requests_enrollment_id ON attendance_correction_requests(student_enrollment_id);
CREATE INDEX idx_correction_requests_student_membership_id ON attendance_correction_requests(student_membership_id);
CREATE INDEX idx_correction_requests_reviewer_id ON attendance_correction_requests(reviewed_by_membership_id);
CREATE INDEX idx_correction_requests_status ON attendance_correction_requests(status);
CREATE INDEX idx_correction_requests_requested_at ON attendance_correction_requests(requested_at);

-- Partial unique index: Exactly one pending correction request per attendance record
CREATE UNIQUE INDEX uq_pending_correction_per_record 
ON attendance_correction_requests(attendance_record_id) 
WHERE (status = 'PENDING');
```

> [!NOTE]
> **AttendanceCorrectionRequest Integrity Trigger (`trg_check_attendance_correction_request_integrity`)**:
> - Enforces tenant matching across request, attendance record, and student enrollment.
> - Verifies that `student_membership_id` owns the `student_enrollment_id` referenced by `attendance_record_id`.
> - **Self-Approval Prevention**: Students are strictly blocked from reviewing or approving their own requests.
> - **Reviewer Role Enforcement**: Reviewer cannot hold the `STUDENT` role and must belong to the same institution.
> - **Immutability of Final Review**: Once a request reaches `APPROVED`, `REJECTED`, or `CANCELLED`, its status, requested status, and reviewer cannot be modified.

#### `notifications`
In-app and multi-channel notification ledger for attendance alerts, defaulter warnings, correction updates, and administrative broadcasts.
```sql
CREATE TYPE notification_type AS ENUM ('ATTENDANCE', 'ATTENDANCE_CORRECTION', 'ACADEMIC', 'SYSTEM', 'SECURITY', 'ANNOUNCEMENT');
CREATE TYPE notification_delivery_status AS ENUM ('PENDING', 'SENT', 'FAILED', 'READ');
CREATE TYPE notification_channel AS ENUM ('IN_APP', 'EMAIL');

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    recipient_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type notification_type NOT NULL,
    delivery_status notification_delivery_status NOT NULL DEFAULT 'SENT',
    channel notification_channel NOT NULL DEFAULT 'IN_APP',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    metadata JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_notification_expiry CHECK (expires_at IS NULL OR expires_at > created_at),
    CONSTRAINT chk_notification_read_consistency CHECK ((is_read = FALSE AND read_at IS NULL) OR (is_read = TRUE AND read_at IS NOT NULL))
);

CREATE INDEX idx_notifications_institution_id ON notifications(institution_id);
CREATE INDEX idx_notifications_recipient_read ON notifications(recipient_membership_id, is_read);
CREATE INDEX idx_notifications_recipient_created ON notifications(recipient_membership_id, created_at);
CREATE INDEX idx_notifications_delivery_status ON notifications(delivery_status);
CREATE INDEX idx_notifications_expires_at ON notifications(expires_at);
```

> [!NOTE]
> **Notification Integrity Trigger (`trg_check_notification_integrity`)**:
> - Enforces recipient membership tenant matching with notification institution.
> - **Sensitive Metadata Protection**: Prohibits storing passwords, tokens, raw biometric vectors, or cryptographic keys in `metadata`.
> - **Core Immutability**: Prohibits mutating original title, message body, recipient, channel, type, or creation time upon update (permitting only read/delivery status updates).

#### `audit_logs`
Immutable compliance and governance log recording security-critical events, manual overrides, biometric consent lifecycle, and identity actions.
```sql
CREATE TYPE audit_action AS ENUM (
    'CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT',
    'ATTENDANCE_MARKED', 'ATTENDANCE_CORRECTED',
    'CONSENT_GRANTED', 'CONSENT_WITHDRAWN',
    'ROLE_CHANGED', 'INSTITUTION_SETTINGS_CHANGED',
    'SECURITY_EVENT'
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NULL REFERENCES institutions(id) ON DELETE CASCADE,
    actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    actor_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    action audit_action NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(128) NULL,
    previous_state JSONB NULL,
    new_state JSONB NULL,
    request_id VARCHAR(128) NULL,
    ip_address VARCHAR(64) NULL,
    user_agent TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_institution_id ON audit_logs(institution_id);
CREATE INDEX idx_audit_logs_actor_user_id ON audit_logs(actor_user_id);
CREATE INDEX idx_audit_logs_actor_membership_id ON audit_logs(actor_membership_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);
```

> [!IMPORTANT]
> **AuditLog Immutability & Deprovisioning Enforcement (`trg_prevent_audit_log_modification`)**:
> - **Strictly Append-Only**: All `UPDATE` operations are unconditionally blocked (`ImmutableAuditLogViolation`).
> - **Permanent Platform Logs**: Platform-level audit logs (`institution_id IS NULL`) can NEVER be deleted.
> - **Controlled Tenant Deprovisioning**: Direct `DELETE` on tenant audit logs is blocked; deletion is permitted strictly during authorized institution deprovisioning via cryptographic HMAC transaction ticket.
> - **Sensitive Data Shielding (`trg_check_audit_log_integrity`)**: Rejects storing sensitive fields (`password_hash`, `token`, `secret_bytes`, `template_ciphertext`, `encryption_nonce`) in `previous_state` or `new_state`.
> - **Actor Preservation**: Foreign key `ON DELETE RESTRICT` on `actor_user_id` ensures historical user accountability cannot be erased.

---

## 5. Deletion & Retention Policies

| Entity | Deletion Strategy | Cascade Behavior | Policy Justification |
|---|---|---|---|
| `institutions` | Soft Delete (`deleted_at`) | Children maintained; access revoked | Regulatory compliance; historical audit trail preservation. |
| `users` | Soft Delete (`deleted_at`) | Memberships suspended | Protects authentication history and foreign key referential integrity. |
| `institution_memberships` | Status change (`ARCHIVED`) | Cannot be cascade deleted if records exist | Attendance and grade transcripts must remain permanently immutable. |
| `biometric_profiles` | **Hard Purge** (Zero-residue) | Immediate deletion on consent revoke | Biometric privacy laws (GDPR/FERPA/BIPA): explicit right to erasure. |
| `biometric_consents` | Immutable Record | `revoked_at` timestamp marked; never deleted | Legal evidence that consent was previously held. |
| `attendance_sessions` | Status change (`CANCELLED`) | Cannot be deleted if attendance records exist | Prevents fraudulent destruction of official academic attendance rolls. |
| `attendance_records` | Immutable Record | Updates recorded via `audit_logs` | No hard deletes permitted. Correction requests modify `status` with audit trace. |
| `attendance_correction_requests` | Immutable History | `ON DELETE RESTRICT` on records & enrollments | Grievance resolution history must remain intact. |
| `notifications` | Expiry / Cleanup | Cascades on institution/membership removal | Ephemeral messaging ledger; expired messages purged via background TTL. |
| `audit_logs` | Append-Only Permanent | Direct delete blocked; deprovision cascades | Permanent platform accountability; tenant logs purged only on formal deprovision. |

---

## 6. Transaction Boundaries & Concurrency

1. **Session Check-In Transaction**:
   - Step 1: Query `attendance_sessions` with `FOR SHARE` lock to verify session is active and window valid.
   - Step 2: Insert into `verification_attempts` recording biometric/QR signals.
   - Step 3: Insert into `attendance_records` enforcing `uq_student_attendance_per_session`.
   - Step 4: Atomic increment of `attendance_sessions.total_present` counter.
2. **Biometric Registration Transaction**:
   - Step 1: Verify valid active `biometric_consents` record exists.
   - Step 2: Mark previous `biometric_profiles` records for user as `SUPERSEDED`.
   - Step 3: Insert new `biometric_profiles` record with `ACTIVE` status.
   - Step 4: Write immutable entry to `audit_logs`.
3. **Session Auto-Closure Transaction**:
   - Step 1: Find active sessions where `end_time <= NOW()`.
   - Step 2: For all students in `student_enrollments` lacking an `attendance_records` entry, batch insert `status = 'ABSENT'`.
   - Step 3: Update session status to `COMPLETED` and update `total_absent` counter.
