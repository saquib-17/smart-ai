# SmartAI 2.0 — Entity Relationships & ER Diagram Specification

**Document Version:** 1.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Diagram Notation:** Mermaid ER Syntax  

---

## 1. Relational Topology Overview

The SmartAI 2.0 relational architecture is structured around four tightly connected sub-graphs:
1. **Identity & Tenant Governance**: Universal users linked to institutions via scoped memberships with role-permission bindings.
2. **Academic Structure & Offerings**: The institutional hierarchy linking departments, programs, academic years, semesters, subjects, classrooms, and student cohorts.
3. **Attendance Verification Engine**: Time-bounded sessions generating atomic, duplicate-free attendance records backed by raw verification attempts.
4. **Biometric Privacy & Compliance**: Cryptographic consent tracking, isolated vector profiles, correction appeals, and immutable audit logs.

---

## 2. Cardinality & Relationship Breakdown

### 2.1 One-to-One (1:1) Relationships
- `biometric_profiles` ⟷ `biometric_consents`: Each active biometric profile strictly traces back to one specific legally executed biometric consent agreement.
- `attendance_correction_requests` ⟷ `attendance_records`: A single attendance dispute targets exactly one specific session attendance record.

### 2.2 One-to-Many (1:N) Relationships
- `institutions` ──< `departments`, `programs`, `academic_years`, `subjects`, `classrooms`, `institution_memberships`, `attendance_sessions` (Tenant Isolation Root).
- `departments` ──< `programs`, `subjects` (Departmental academic ownership).
- `programs` ──< `semesters` (Program progression structure).
- `academic_years` ──< `semesters` (Yearly cohort grouping).
- `semesters` ──< `class_sections` (Class section divisions e.g. Section A, Section B).
- `class_sections` ──< `student_enrollments`, `subject_offerings`.
- `subjects` ──< `subject_offerings`.
- `subject_offerings` ──< `teacher_assignments`, `attendance_sessions`.
- `attendance_sessions` ──< `attendance_records`, `verification_attempts`.
- `users` ──< `institution_memberships`, `biometric_consents`, `biometric_profiles`, `audit_logs`, `notifications`.

### 2.3 Many-to-Many (N:M) Relationships
- `roles` ⟷ `permissions`: Implemented via the `role_permissions` associative entity table.
- `subjects` ⟷ `class_sections`: Implemented via the `subject_offerings` domain entity table.
- `subject_offerings` ⟷ `institution_memberships` (Teachers): Implemented via the `teacher_assignments` table (supports co-teaching and lab assistants).
- `class_sections` ⟷ `institution_memberships` (Students): Implemented via `student_enrollments`.

---

## 3. Critical Integrity Constraints & Duplicate Prevention

### 3.1 Duplicate Attendance Prevention
In the legacy system, race conditions allowed students to double-submit attendance frames. In SmartAI 2.0, duplicate attendance is strictly rendered impossible at the database engine level via:
```sql
CONSTRAINT uq_student_attendance_per_session UNIQUE (session_id, student_membership_id)
```
Any subsequent insert attempt for the same student in the same session immediately triggers a PostgreSQL unique constraint violation (`23505`), guaranteeing idempotency.

### 3.2 Duplicate Student Enrollment & Progression Prevention
A student can only be enrolled in one section per semester, with a unique roll number inside that cohort:
```sql
CONSTRAINT uq_student_section_enrollment UNIQUE (class_section_id, student_membership_id);
CONSTRAINT uq_roll_number_per_section UNIQUE (class_section_id, roll_number);
```
Furthermore, duplicate ACTIVE enrollments in the same semester are prevented via a partial unique index:
```sql
CREATE UNIQUE INDEX uq_active_student_semester_enrollment 
ON student_enrollments(student_membership_id, semester_id) 
WHERE (status = 'ACTIVE');
```
This enables semester progression without overwriting historical records: prior semester enrollments are transitioned to `COMPLETED` or `PROMOTED`, preserving student transcripts while activating the subsequent semester. Co-teaching is natively supported on `teacher_assignments` by allowing multiple teacher memberships to link to the same `subject_offering_id` with `is_primary` flags.

### 3.3 Multi-Tenant Scope Uniqueness
Codes must be unique within an institution, but identical codes can exist across distinct universities:
- `departments`: `UNIQUE (institution_id, code)`
- `programs`: `UNIQUE (institution_id, code)`
- `subjects`: `UNIQUE (institution_id, code)`
- `classrooms`: `UNIQUE (institution_id, name)`
- `roles`: `UNIQUE (institution_id, code)`

---

## 4. Mermaid Entity Relationship Diagrams

### 4.1 Domain 1: Identity & IAM Architecture

```mermaid
erDiagram
    institutions ||--o{ institution_memberships : "has members"
    institutions ||--o{ roles : "defines custom roles"
    users ||--o{ institution_memberships : "holds membership in"
    roles ||--o{ institution_memberships : "grants permissions to"
    roles ||--o{ role_permissions : "contains"
    permissions ||--o{ role_permissions : "assigned to"

    institutions {
        uuid id PK
        string slug UK
        string code UK
        string name
        string timezone
        jsonb settings
        boolean is_active
        timestamp created_at
    }

    users {
        uuid id PK
        string email UK
        string password_hash
        string first_name
        string last_name
        string phone
        boolean is_super_admin
        boolean is_active
    }

    roles {
        uuid id PK
        uuid institution_id FK "nullable for system roles"
        string code "composite UK"
        string name
        string scope
        boolean is_system
    }

    permissions {
        uuid id PK
        string code UK
        string module
        string description
    }

    role_permissions {
        uuid role_id PK,FK
        uuid permission_id PK,FK
    }

    institution_memberships {
        uuid id PK
        uuid institution_id FK
        uuid user_id FK
        uuid role_id FK
        string member_number "Roll/Staff ID"
        string status
        timestamp joined_at
    }
```

---

### 4.2 Domain 2: Academic Hierarchy & Offerings

```mermaid
erDiagram
    institutions ||--o{ departments : "operates"
    departments ||--o{ programs : "offers"
    departments ||--o{ subjects : "owns"
    institutions ||--o{ academic_years : "schedules"
    institutions ||--o{ classrooms : "maintains"
    programs ||--o{ semesters : "contains"
    academic_years ||--o{ semesters : "belongs to"
    semesters ||--o{ class_sections : "divided into"
    class_sections ||--o{ student_enrollments : "enrolls"
    institution_memberships ||--o{ student_enrollments : "student enrolled in"
    
    subjects ||--o{ subject_offerings : "taught as"
    class_sections ||--o{ subject_offerings : "attends"
    subject_offerings ||--o{ teacher_assignments : "instructed by"
    institution_memberships ||--o{ teacher_assignments : "teacher assigned to"

    departments {
        uuid id PK
        uuid institution_id FK
        string code "composite UK"
        string name
        uuid head_of_department_id FK
    }

    programs {
        uuid id PK
        uuid institution_id FK
        uuid department_id FK
        string code "composite UK"
        string name
        string degree_level
        int total_semesters
    }

    academic_years {
        uuid id PK
        uuid institution_id FK
        string name "composite UK"
        date start_date
        date end_date
        boolean is_current
    }

    semesters {
        uuid id PK
        uuid institution_id FK
        uuid program_id FK
        uuid academic_year_id FK
        int semester_number
        string term
    }

    class_sections {
        uuid id PK
        uuid institution_id FK
        uuid semester_id FK
        string name "composite UK"
        int capacity
    }

    subjects {
        uuid id PK
        uuid institution_id FK
        uuid department_id FK
        string code "composite UK"
        string name
        int credits
        string type
    }

    classrooms {
        uuid id PK
        uuid institution_id FK
        string name "composite UK"
        float latitude
        float longitude
        float default_radius
        int capacity
    }

    student_enrollments {
        uuid id PK
        uuid institution_id FK
        uuid student_membership_id FK
        uuid class_section_id FK
        string roll_number "composite UK"
        string status
    }

    subject_offerings {
        uuid id PK
        uuid institution_id FK
        uuid subject_id FK
        uuid class_section_id FK
    }

    teacher_assignments {
        uuid id PK
        uuid institution_id FK
        uuid subject_offering_id FK
        uuid teacher_membership_id FK
        boolean is_primary
    }
```

---

### 4.3 Domain 3: Attendance Verification & Verification Attempts (Slice 4)

```mermaid
erDiagram
    subject_offerings ||--o{ attendance_sessions : "has sessions"
    teacher_assignments ||--o{ attendance_sessions : "conducted by teacher"
    classrooms ||--o{ attendance_sessions : "conducted in"
    attendance_sessions ||--o{ attendance_records : "generates records"
    student_enrollments ||--o{ attendance_records : "attendance for student"
    institution_memberships ||--o{ attendance_records : "manually marked by"
    attendance_sessions ||--o{ verification_attempts : "audit log of attempts"
    student_enrollments ||--o{ verification_attempts : "attempted by student"
    attendance_records ||--o{ verification_attempts : "confirmed by attempt"

    attendance_sessions {
        uuid id PK
        uuid institution_id FK
        uuid subject_offering_id FK
        uuid teacher_assignment_id FK
        uuid classroom_id FK
        string title
        date session_date
        timestamp scheduled_start
        timestamp scheduled_end
        timestamp actual_start
        timestamp actual_end
        string status
        string_array allowed_attendance_methods
        float geofence_latitude
        float geofence_longitude
        float geofence_radius
        boolean qr_enabled
        boolean face_verification_enabled
        boolean gps_verification_enabled
        boolean manual_attendance_enabled
    }

    attendance_records {
        uuid id PK
        uuid institution_id FK
        uuid attendance_session_id FK
        uuid student_enrollment_id FK
        string status
        string attendance_method
        timestamp check_in_at
        timestamp check_out_at
        string verification_status
        boolean is_manually_marked
        uuid marked_by_membership_id FK
        string correction_reason
    }

    verification_attempts {
        uuid id PK
        uuid institution_id FK
        uuid attendance_session_id FK
        uuid student_enrollment_id FK
        uuid attendance_record_id FK
        string verification_method
        string result
        string failure_reason
        timestamp attempted_at
        string request_id
        jsonb metadata
    }
```

---

### 4.4 Domain 4: Biometrics, Governance & Auditing (Slice 4 & 5)

```mermaid
erDiagram
    institutions ||--o{ biometric_consents : "scoped to"
    institutions ||--o{ biometric_profiles : "scoped to"
    institutions ||--o{ attendance_correction_requests : "scoped to"
    institutions ||--o{ notifications : "scoped to"
    institutions ||--o{ audit_logs : "scoped to"
    institution_memberships ||--o{ biometric_consents : "student provides consent"
    institution_memberships ||--o{ biometric_consents : "staff records consent"
    institution_memberships ||--o{ biometric_profiles : "student template"
    biometric_consents ||--o{ biometric_profiles : "authorizes template"
    attendance_records ||--o{ attendance_correction_requests : "record corrected"
    student_enrollments ||--o{ attendance_correction_requests : "enrollment context"
    institution_memberships ||--o{ attendance_correction_requests : "submitted by student"
    institution_memberships ||--o{ attendance_correction_requests : "reviewed by staff"
    institution_memberships ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "actor in"
    institution_memberships ||--o{ audit_logs : "actor membership in"

    biometric_consents {
        uuid id PK
        uuid institution_id FK
        uuid student_membership_id FK
        string consent_version
        string purpose
        string status
        timestamp consented_at
        timestamp withdrawn_at
        uuid recorded_by_membership_id FK
    }

    biometric_profiles {
        uuid id PK
        uuid institution_id FK
        uuid student_membership_id FK
        uuid biometric_consent_id FK
        string template_ciphertext
        string encryption_nonce
        string authentication_tag
        string encryption_algorithm
        string encryption_key_version
        string model_name
        string model_version
        int template_version
        string status
        timestamp enrolled_at
        timestamp last_verified_at
        timestamp deleted_at
    }

    attendance_correction_requests {
        uuid id PK
        uuid institution_id FK
        uuid attendance_record_id FK
        uuid student_enrollment_id FK
        uuid student_membership_id FK
        string requested_status
        text reason
        string status
        uuid reviewed_by_membership_id FK
        text reviewer_remarks
        timestamp requested_at
        timestamp reviewed_at
    }

    notifications {
        uuid id PK
        uuid institution_id FK
        uuid recipient_membership_id FK
        string title
        text message
        string type
        string delivery_status
        string channel
        boolean is_read
        timestamp read_at
        timestamp expires_at
        jsonb metadata
        timestamp created_at
    }

    audit_logs {
        uuid id PK
        uuid institution_id FK
        uuid actor_user_id FK
        uuid actor_membership_id FK
        string action
        string entity_type
        string entity_id
        jsonb previous_state
        jsonb new_state
        string request_id
        string ip_address
        string user_agent
        timestamp created_at
    }
```
