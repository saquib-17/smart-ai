# SmartAI 2.0 — Database Indexing Strategy & Query Optimization

**Document Version:** 1.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Target RDBMS:** PostgreSQL 16+  
**Index Method:** B-Tree (Default), Partial Indexes, and Covering Indexes  

---

## 1. Indexing Principles for High-Frequency Attendance Workflows

SmartAI 2.0 experiences distinct database access patterns:
1. **Low Frequency, High Criticality**: User login, institution setup, department onboarding.
2. **Moderate Frequency, Complex Joins**: Student enrollment lookup, semester schedule resolution, teacher subject assignments.
3. **High Burst Concurrency (Check-in Spike)**: At the beginning of a class lecture (e.g. 09:00 AM), 60–120 students in a classroom simultaneously submit biometric frames and GPS coordinates within a 3-minute window.
4. **Analytical Aggregations**: Dean and Faculty dashboards computing monthly attendance percentages, subject averages, and defaulter lists (<75% attendance).

Without properly tailored composite and covering indexes, check-in spikes degrade into sequential table scans, lock contention, and connection pool starvation.

---

## 2. Comprehensive Index Matrix by Workload

### 2.1 Institution & Global IAM Lookups

| Table | Index Definition | Index Type | Query Pattern / Purpose |
|---|---|---|---|
| `institutions` | `idx_institutions_slug` ON `(slug)` | B-Tree Unique | Subdomain / vanity URL tenant resolution. |
| `institutions` | `idx_institutions_code` ON `(code)` | B-Tree Unique | Shortcode lookups during institutional onboarding. |
| `users` | `idx_users_email` ON `(LOWER(email))` | Functional B-Tree | Case-insensitive user login authentication lookup. |
| `institution_memberships` | `idx_memberships_tenant_user` ON `(institution_id, user_id)` | Composite B-Tree | Resolves all memberships held by a user within a tenant upon login. |
| `institution_memberships` | `idx_memberships_tenant_role` ON `(institution_id, role_id)` | Composite B-Tree | Admin roster queries: "List all teachers in Institution X". |
| `institution_memberships` | `idx_memberships_member_no` ON `(institution_id, member_number)` | Composite B-Tree | Student search by Roll Number; Staff search by Employee ID. |

---

### 2.2 Academic Hierarchy & Student Enrollment

| Table | Index Definition | Index Type | Query Pattern / Purpose |
|---|---|---|---|
| `programs` | `idx_programs_dept` ON `(institution_id, department_id)` | Composite B-Tree | Filtering degree programs under an academic department. |
| `semesters` | `idx_semesters_active` ON `(program_id, academic_year_id)` WHERE `is_active = TRUE` | Partial B-Tree | Instant lookup for the current ongoing semester in a department. |
| `class_sections` | `idx_sections_semester` ON `(semester_id)` | B-Tree | Loading all batches/sections for a semester roster. |
| `student_enrollments` | `idx_enrollments_section` ON `(class_section_id, status)` | Composite B-Tree | Fetching the active student roster for attendance generation. |
| `student_enrollments` | `idx_enrollments_student` ON `(student_membership_id)` | B-Tree | Student portal profile: "Which section am I enrolled in this semester?". |
| `subject_offerings` | `idx_offerings_section` ON `(class_section_id)` | B-Tree | Finding all courses taught to a particular class section. |
| `teacher_assignments` | `idx_assignments_teacher` ON `(teacher_membership_id)` | B-Tree | Teacher dashboard load: "Show my assigned courses and classes". |

---

### 2.3 Attendance Session Lookups & Concurrency Optimization

During active class sessions, the API constantly checks session status, time windows, and geofence boundaries.

| Table | Index Definition | Index Type | Query Pattern / Purpose |
|---|---|---|---|
| `attendance_sessions` | `idx_sessions_tenant_active` ON `(institution_id, status)` WHERE `status = 'ACTIVE'` | Partial B-Tree | **High Criticality**: Quick retrieval of live active sessions without scanning thousands of archived historical sessions. |
| `attendance_sessions` | `idx_sessions_offering_date` ON `(subject_offering_id, session_date DESC)` | Composite B-Tree | Course timetable timeline and historical lecture listing. |
| `attendance_sessions` | `idx_sessions_teacher` ON `(teacher_membership_id, status)` | Composite B-Tree | Teacher live monitor: "Show my currently active session". |
| `attendance_sessions` | `idx_sessions_time_window` ON `(start_time, end_time)` WHERE `status = 'ACTIVE'` | Partial B-Tree | Background auto-expiry worker closing expired attendance windows. |

---

### 2.4 High-Volume Attendance Records & Analytics

The `attendance_records` table is the highest-volume table in the database (millions of rows over several semesters). Indexing must support both rapid check-in inserts and aggregated reporting.

| Table | Index Definition | Index Type | Query Pattern / Purpose |
|---|---|---|---|
| `attendance_records` | `idx_records_session_student` ON `(session_id, student_membership_id)` | Composite Unique | **Primary Concurrency Guard**: Guarantees zero duplicate attendance records per session. |
| `attendance_records` | `idx_records_student_history` ON `(student_membership_id, verified_at DESC)` | Composite B-Tree | Student portal log: "Show my personal attendance history". |
| `attendance_records` | `idx_records_tenant_status` ON `(institution_id, status, verified_at)` | Composite B-Tree | Institutional overview charts: monthly Present vs Absent trends. |
| `attendance_records` | `idx_records_analytics_covering` ON `(session_id, status) INCLUDE (student_membership_id, verification_method)` | Covering Index (Index-Only Scan) | **Ultra-Fast Aggregation**: Calculates session attendance count (`COUNT(*) FILTER (WHERE status = 'PRESENT')`) directly from the index without touching table heap pages. |

---

### 2.5 Biometrics, Verification Attempts & Audit Logs

| Table | Index Definition | Index Type | Query Pattern / Purpose |
|---|---|---|---|
| `biometric_profiles` | `idx_bio_profile_user_active` ON `(user_id, institution_id)` WHERE `status = 'ACTIVE'` | Partial B-Tree | Fetches the active vector template for facial verification. |
| `biometric_consents` | `idx_bio_consent_user` ON `(user_id, status)` | Composite B-Tree | Confirms whether student has granted active biometric consent before camera load. |
| `verification_attempts` | `idx_attempts_session_student` ON `(session_id, student_membership_id, attempted_at DESC)` | Composite B-Tree | Audit inspection when student disputes an absence ("Did the student try to scan?"). |
| `verification_attempts` | `idx_attempts_failure_rate` ON `(institution_id, failure_reason) WHERE is_success = FALSE` | Partial B-Tree | Security anomaly detection (e.g. repeated "FACE_MISMATCH" or "OUT_OF_GEOFENCE" alerts). |
| `audit_logs` | `idx_audit_logs_tenant_date` ON `(institution_id, created_at DESC)` | Composite B-Tree | Institutional compliance log audits. |
| `audit_logs` | `idx_audit_logs_actor` ON `(actor_user_id, created_at DESC)` | Composite B-Tree | User activity tracing. |

---

## 3. SQL Index Creation Script (PostgreSQL DDL)

```sql
-- 1. IAM & Membership
CREATE INDEX idx_users_email_lower ON users (LOWER(email));
CREATE INDEX idx_memberships_tenant_user ON institution_memberships (institution_id, user_id);
CREATE INDEX idx_memberships_tenant_role ON institution_memberships (institution_id, role_id);
CREATE INDEX idx_memberships_member_no ON institution_memberships (institution_id, member_number);

-- 2. Academic Lookups
CREATE INDEX idx_programs_dept ON programs (institution_id, department_id);
CREATE INDEX idx_semesters_active ON semesters (program_id, academic_year_id) WHERE is_active = TRUE;
CREATE INDEX idx_enrollments_section ON student_enrollments (class_section_id, status);
CREATE INDEX idx_enrollments_student ON student_enrollments (student_membership_id);
CREATE INDEX idx_teacher_assignments ON teacher_assignments (teacher_membership_id);

-- 3. Attendance Session High-Frequency Partial Indexes
CREATE INDEX idx_sessions_tenant_active ON attendance_sessions (institution_id, status) WHERE status = 'ACTIVE';
CREATE INDEX idx_sessions_offering_date ON attendance_sessions (subject_offering_id, session_date DESC);
CREATE INDEX idx_sessions_teacher_status ON attendance_sessions (teacher_membership_id, status);

-- 4. Attendance Records & Covering Indexes
CREATE INDEX idx_records_student_history ON attendance_records (student_membership_id, verified_at DESC);
CREATE INDEX idx_records_tenant_status_date ON attendance_records (institution_id, status, verified_at);
CREATE INDEX idx_records_analytics_covering ON attendance_records (session_id, status) 
    INCLUDE (student_membership_id, verification_method);

-- 5. Biometric & Audit
CREATE INDEX idx_bio_profile_user_active ON biometric_profiles (user_id, institution_id) WHERE status = 'ACTIVE';
CREATE INDEX idx_attempts_session_student ON verification_attempts (session_id, student_membership_id, attempted_at DESC);
CREATE INDEX idx_audit_logs_tenant_date ON audit_logs (institution_id, created_at DESC);
```

---

## 4. Query Performance Profiling Expectations

| Query | Expected Plan Without Indexes | Target Plan With Strategy | Target Execution Time |
|---|---|---|---|
| **Active Session Check** | Sequential scan on `attendance_sessions` | Bitmap Index Scan on `idx_sessions_tenant_active` | `< 2 ms` |
| **Check-in Duplicate Check** | Sequential scan on all session records | Index Scan on `uq_student_attendance_per_session` | `< 1 ms` |
| **Class Attendance % Aggregate** | Seq scan + Heap buffer fetch | **Index-Only Scan** on `idx_records_analytics_covering` | `< 5 ms` (on 500k rows) |
| **Student 30-Day History** | Full table filter on `attendance_records` | Index Scan on `idx_records_student_history` | `< 2 ms` |
