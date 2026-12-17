# SmartAI 2.0 — API Specification (Phase 3 Slices 1–3)

**Version:** 2.0.0  
**Base URL:** `/api/v1`  
**Protocol:** HTTP/1.1, JSON  
**Auth Scheme:** Bearer JWT (`Authorization: Bearer <token>`)  
**Multi-Tenant Header:** `x-institution-id: <UUID>`

---

## 1. Authentication Endpoints (`/api/v1/auth`)

### 1.1 Register User
- **Method:** `POST`
- **Path:** `/api/v1/auth/register`
- **Auth:** Public
- **Request Body:**
  ```json
  {
    "email": "user@university.edu",
    "password": "StrongPassword#2026",
    "firstName": "Jane",
    "lastName": "Doe",
    "phone": "+919876543210"
  }
  ```
- **Validation Rules:**
  - `email`: Valid email format, case-insensitive uniqueness check.
  - `password`: 8–128 characters, min 1 uppercase, 1 lowercase, 1 number. Hashed with Argon2id.
  - `firstName`, `lastName`: 1–100 characters.
- **Success Response (201 Created):**
  ```json
  {
    "success": true,
    "message": "User registered successfully. You may now log in.",
    "data": {
      "id": "c1f76b92-4113-4a18-8f83-d34346927d6b",
      "email": "user@university.edu",
      "firstName": "Jane",
      "lastName": "Doe",
      "status": "ACTIVE",
      "isSuperAdmin": false,
      "createdAt": "2026-11-16T18:00:00.000Z"
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: Validation failure (weak password, invalid email).
  - `409 Conflict`: User with email already exists.

---

### 1.2 User Login
- **Method:** `POST`
- **Path:** `/api/v1/auth/login`
- **Auth:** Public
- **Request Body:**
  ```json
  {
    "email": "user@university.edu",
    "password": "StrongPassword#2026",
    "institutionId": "84dccb42-6925-4144-bb20-d24c5791be75"
  }
  ```
- **Behavior:**
  - Performs constant-time Argon2id password verification.
  - If `institutionId` supplied, binds active membership context and resolves role permissions.
  - Returns short-lived JWT access token (15m) and cryptographically random opaque refresh token (7d).
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "tokens": {
        "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
        "refreshToken": "a3b89f8102d...",
        "tokenType": "Bearer",
        "expiresIn": "15m"
      },
      "user": {
        "id": "c1f76b92-4113-4a18-8f83-d34346927d6b",
        "email": "user@university.edu",
        "firstName": "Jane",
        "lastName": "Doe",
        "status": "ACTIVE",
        "isSuperAdmin": false
      },
      "activeMembership": {
        "id": "a7461628-a389-4343-9766-9e7367f40576",
        "institutionId": "84dccb42-6925-4144-bb20-d24c5791be75",
        "institutionName": "Apex Institute of Technology",
        "institutionCode": "AIT",
        "memberNumber": "FAC-AIT-101",
        "roleId": "e51d623b-cc8a-47bd-a915-99fb1f1c45e5",
        "roleCode": "TEACHER",
        "roleName": "Teacher",
        "status": "ACTIVE",
        "permissions": ["ATTENDANCE_RECORD_VERIFY", "ATTENDANCE_SESSION_CREATE"]
      },
      "memberships": [...]
    }
  }
  ```
- **Error Responses:**
  - `401 Unauthorized`: "Invalid email or password" (generic error prevents enumeration).
  - `403 Forbidden`: Account is suspended or inactive.

---

### 1.3 Refresh Session Token (Token Rotation)
- **Method:** `POST`
- **Path:** `/api/v1/auth/refresh`
- **Auth:** Public (requires valid opaque refresh token)
- **Request Body:**
  ```json
  {
    "refreshToken": "a3b89f8102d..."
  }
  ```
- **Behavior:**
  - Hashes incoming raw token with SHA-256 and checks database.
  - If token was already revoked: **Replay Attack Detected** -> revokes all tokens in family.
  - Issues new short-lived access token and new rotated refresh token in the same family.
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Token refreshed successfully",
    "data": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
      "refreshToken": "7c12eb4a10f...",
      "expiresIn": "15m"
    }
  }
  ```
- **Error Responses:**
  - `401 Unauthorized`: "Invalid or compromised refresh token" or "Refresh token has expired".

---

### 1.4 Logout
- **Method:** `POST`
- **Path:** `/api/v1/auth/logout`
- **Auth:** Public / Bearer
- **Request Body:**
  ```json
  {
    "refreshToken": "7c12eb4a10f..."
  }
  ```
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Logged out successfully"
  }
  ```

---

## 2. User & Tenant Context Endpoints (`/api/v1/users`)

### 2.1 Get Current User Profile
- **Method:** `GET`
- **Path:** `/api/v1/users/me`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "c1f76b92-4113-4a18-8f83-d34346927d6b",
        "email": "user@university.edu",
        "firstName": "Jane",
        "lastName": "Doe",
        "status": "ACTIVE",
        "isSuperAdmin": false
      },
      "memberships": [...]
    }
  }
  ```

---

### 2.2 Get Validated Tenant Context
- **Method:** `GET`
- **Path:** `/api/v1/users/me/tenant-context`
- **Headers:**
  - `Authorization: Bearer <accessToken>`
  - `x-institution-id: <institution UUID>`
- **Behavior:**
  - Validates active membership for the requested institution.
  - Returns resolved role, permissions, and platform authorization flags.
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "institutionId": "84dccb42-6925-4144-bb20-d24c5791be75",
      "membershipId": "a7461628-a389-4343-9766-9e7367f40576",
      "roleCode": "TEACHER",
      "permissions": ["ATTENDANCE_RECORD_VERIFY", "ATTENDANCE_SESSION_CREATE"],
      "isSuperAdmin": false
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: `x-institution-id` header missing.
  - `403 Forbidden`: User is not a member of the specified institution, or membership is suspended.

---

## 3. System Health Endpoints (`/api/v1/health`)

- **Method:** `GET`
- **Paths:** `/api/v1/health`, `/health`, `/api/health`
- **Auth:** Public
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "status": "healthy",
      "service": "SmartAI 2.0 Backend Modular Monolith",
      "version": "2.0.0",
      "environment": "development",
      "timestamp": "2026-11-16T18:00:00.000Z",
      "uptimeSeconds": 120,
      "memoryUsage": {
        "rssMb": 85,
        "heapUsedMb": 42
      }
    }
  }
  ```


---

# Academic Management Endpoints (Phase 3 Slice 2)

All academic management endpoints require:
1. Bearer JWT authentication (`Authorization: Bearer <token>`)
2. Multi-tenant context (`x-institution-id: <UUID>` header or token claims)
3. Corresponding granular permission:
   - Departments: `DEPARTMENT_MANAGE`
   - Programs: `PROGRAM_MANAGE`
   - Academic Years, Semesters, Class Sections: `SEMESTER_MANAGE`
   - Subjects: `SUBJECT_MANAGE`
   - Classrooms: `CLASSROOM_MANAGE`

---

## 4. Department Management Endpoints (`/api/v1/departments`)

### 4.1 Create Department
- **Method:** `POST`
- **Path:** `/api/v1/departments`
- **Permission:** `DEPARTMENT_MANAGE`
- **Request Body:**
  ```json
  {
    "name": "Computer Science and Engineering",
    "code": "CSE",
    "description": "Department of Computer Science and Engineering"
  }
  ```
- **Validation Rules:**
  - `name`: String, 2–100 chars, required.
  - `code`: String, 2–32 alphanumeric/dash/underscore chars, auto-uppercased, unique per institution.
  - `description`: String, optional, max 500 chars.
- **Success Response (201 Created):**
  ```json
  {
    "success": true,
    "message": "Department created successfully",
    "data": {
      "id": "84d033b8-24b9-44a0-af2c-3f362bbeab47",
      "institutionId": "c923b147-a1ad-4d51-8d2a-8fbfb847c759",
      "name": "Computer Science and Engineering",
      "code": "CSE",
      "description": "Department of Computer Science and Engineering",
      "isActive": true,
      "createdAt": "2026-11-17T12:00:00.000Z",
      "updatedAt": "2026-11-17T12:00:00.000Z"
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: Validation failure.
  - `409 Conflict`: Department code already exists in this institution.

### 4.2 List Departments
- **Method:** `GET`
- **Path:** `/api/v1/departments`
- **Permission:** `DEPARTMENT_MANAGE`
- **Query Parameters:**
  - `page`: Integer >= 1 (default: 1)
  - `limit`: Integer 1–100 (default: 20)
  - `search`: Case-insensitive name/code substring search
  - `isActive`: Boolean (`true` / `false`)
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "84d033b8-24b9-44a0-af2c-3f362bbeab47",
        "institutionId": "c923b147-a1ad-4d51-8d2a-8fbfb847c759",
        "name": "Computer Science and Engineering",
        "code": "CSE",
        "description": "Department of Computer Science",
        "isActive": true,
        "_count": {
          "programs": 2,
          "subjects": 15
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1,
      "totalPages": 1
    }
  }
  ```

### 4.3 Get Department by ID
- **Method:** `GET`
- **Path:** `/api/v1/departments/:id`
- **Permission:** `DEPARTMENT_MANAGE`
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "id": "84d033b8-24b9-44a0-af2c-3f362bbeab47",
      "name": "Computer Science and Engineering",
      "code": "CSE",
      "isActive": true,
      "programs": [],
      "subjects": []
    }
  }
  ```
- **Error Responses:**
  - `404 Not Found`: Department not found or belongs to another institution.

### 4.4 Update Department
- **Method:** `PATCH`
- **Path:** `/api/v1/departments/:id`
- **Permission:** `DEPARTMENT_MANAGE`
- **Request Body:** Partial object (`name`, `code`, `description`, `isActive`)
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Department updated successfully",
    "data": { ... }
  }
  ```

### 4.5 Delete Department
- **Method:** `DELETE`
- **Path:** `/api/v1/departments/:id`
- **Permission:** `DEPARTMENT_MANAGE`
- **Success Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Department deleted successfully"
  }
  ```
- **Error Responses:**
  - `409 Conflict`: Deletion blocked due to active dependent programs or subjects.

---

## 5. Program Management Endpoints (`/api/v1/programs`)

### 5.1 Create Program
- **Method:** `POST`
- **Path:** `/api/v1/programs`
- **Permission:** `PROGRAM_MANAGE`
- **Request Body:**
  ```json
  {
    "departmentId": "84d033b8-24b9-44a0-af2c-3f362bbeab47",
    "name": "Bachelor of Technology in CSE",
    "code": "BTECH_CSE",
    "degreeType": "UNDERGRADUATE",
    "durationYears": 4,
    "totalSemesters": 8,
    "description": "4-year undergraduate degree in computer science"
  }
  ```
- **Validation Rules:**
  - `departmentId`: UUID, must belong to current institution.
  - `degreeType`: Enum (`UNDERGRADUATE`, `POSTGRADUATE`, `DIPLOMA`, `DOCTORATE`, `CERTIFICATE`).
  - `durationYears`: 1–10.
  - `totalSemesters`: 1–20.
- **Success Response (201 Created)**

### 5.2 List Programs
- **Method:** `GET`
- **Path:** `/api/v1/programs`
- **Permission:** `PROGRAM_MANAGE`
- **Query Parameters:** `page`, `limit`, `search`, `departmentId`, `degreeType`, `isActive`

### 5.3 Get Program by ID
- **Method:** `GET`
- **Path:** `/api/v1/programs/:id`
- **Permission:** `PROGRAM_MANAGE`

### 5.4 Update Program
- **Method:** `PATCH`
- **Path:** `/api/v1/programs/:id`
- **Permission:** `PROGRAM_MANAGE`

### 5.5 Delete Program
- **Method:** `DELETE`
- **Path:** `/api/v1/programs/:id`
- **Permission:** `PROGRAM_MANAGE`
- **Safety Guard:** Blocked with `409 Conflict` if dependent semesters, class sections, or student enrollments exist.

---

## 6. Academic Year Management Endpoints (`/api/v1/academic-years`)

### 6.1 Create Academic Year
- **Method:** `POST`
- **Path:** `/api/v1/academic-years`
- **Permission:** `SEMESTER_MANAGE`
- **Request Body:**
  ```json
  {
    "name": "2026-2027",
    "startDate": "2026-08-01T00:00:00.000Z",
    "endDate": "2027-05-31T23:59:59.000Z",
    "isCurrent": true
  }
  ```
- **Validation Rules:**
  - `startDate < endDate`: Enforced at both Zod validation and PostgreSQL CHECK constraint levels.
  - `isCurrent`: If true, executed within a transactional block that sets existing current years to `false`.

### 6.2 Set Current Academic Year
- **Method:** `PATCH`
- **Path:** `/api/v1/academic-years/:id/set-current`
- **Permission:** `SEMESTER_MANAGE`
- **Behavior:** Atomically demotes previous current year and promotes targeted year to `isCurrent: true`.

### 6.3 List, Get, Update, Delete Academic Years
- Standard REST endpoints under `/api/v1/academic-years`. Deletion guarded against dependent semesters/sections.

---

## 7. Semester Management Endpoints (`/api/v1/semesters`)

### 7.1 Create Semester
- **Method:** `POST`
- **Path:** `/api/v1/semesters`
- **Permission:** `SEMESTER_MANAGE`
- **Request Body:**
  ```json
  {
    "programId": "c8411b33-e0d0-424b-bb9b-78ea0ba67978",
    "academicYearId": "180fe4c1-31b5-486f-8b30-69a32197cd90",
    "name": "Semester 1 - Fall 2026",
    "semesterNumber": 1,
    "term": "ODD",
    "startDate": "2026-08-01T00:00:00.000Z",
    "endDate": "2026-12-20T23:59:59.000Z"
  }
  ```
- **Validation Rules:**
  - `programId` & `academicYearId`: Foreign keys verified for tenant ownership before persistence.
  - `term`: Enum `ODD`, `EVEN`, `SUMMER`.
  - Unique composite: `(programId, academicYearId, semesterNumber)`.

### 7.2 List, Get, Update, Delete Semesters
- Standard REST endpoints under `/api/v1/semesters`. Deletion blocked with `409 Conflict` if dependent class sections or student enrollments exist.

---

## 8. Class Section Management Endpoints (`/api/v1/class-sections`)

### 8.1 Create Class Section
- **Method:** `POST`
- **Path:** `/api/v1/class-sections`
- **Permission:** `SEMESTER_MANAGE`
- **Request Body:**
  ```json
  {
    "semesterId": "87c4d516-7788-4670-aa6e-bc351ca09302",
    "name": "Section A",
    "capacity": 60
  }
  ```
- **Behavior:**
  - Resolves `programId` and `academicYearId` automatically from parent semester.
  - Enforces capacity 1–1000.
  - Enforces uniqueness of section name within the semester.

### 8.2 List, Get, Update, Delete Class Sections
- Standard REST endpoints under `/api/v1/class-sections`. Deletion blocked with `409 Conflict` if dependent student enrollments or subject offerings exist.

---

## 9. Subject Management Endpoints (`/api/v1/subjects`)

### 9.1 Create Subject
- **Method:** `POST`
- **Path:** `/api/v1/subjects`
- **Permission:** `SUBJECT_MANAGE`
- **Request Body:**
  ```json
  {
    "departmentId": "84d033b8-24b9-44a0-af2c-3f362bbeab47",
    "code": "CS101",
    "name": "Data Structures and Algorithms",
    "type": "THEORY",
    "credits": 4,
    "description": "Core algorithms course"
  }
  ```
- **Validation Rules:**
  - `type`: Enum `THEORY`, `PRACTICAL`, `LAB`, `PROJECT`, `ELECTIVE`.
  - `credits`: Integer 1–10.
  - `code`: Unique per institution.

### 9.2 List, Get, Update, Delete Subjects
- Standard REST endpoints under `/api/v1/subjects`. Deletion blocked with `409 Conflict` if subject offerings exist.

---

## 10. Classroom Management Endpoints (`/api/v1/classrooms`)

### 10.1 Create Classroom
- **Method:** `POST`
- **Path:** `/api/v1/classrooms`
- **Permission:** `CLASSROOM_MANAGE`
- **Request Body:**
  ```json
  {
    "code": "LH-101",
    "name": "Lecture Hall 101",
    "building": "Science Block",
    "floor": 1,
    "capacity": 80,
    "type": "LECTURE_HALL",
    "latitude": 12.971598,
    "longitude": 77.594566,
    "geofenceRadius": 25.0
  }
  ```
- **Validation Rules:**
  - `latitude`: -90.0 to +90.0.
  - `longitude`: -180.0 to +180.0.
  - `geofenceRadius`: 5.0m to 500.0m.
  - `type`: Enum `LECTURE_HALL`, `LAB`, `SEMINAR_HALL`, `AUDITORIUM`, `TUTORIAL_ROOM`.
  - `code`: Unique per institution.

### 10.2 List, Get, Update, Delete Classrooms
- Standard REST endpoints under `/api/v1/classrooms`. Deletion blocked with `409 Conflict` if attendance sessions exist.


---

## 11. Student Enrollment Endpoints (`/api/v1/student-enrollments`)

### 11.1 Create Student Enrollment
- **Method:** `POST`
- **Path:** `/api/v1/student-enrollments`
- **Permission:** `ENROLLMENT_MANAGE`
- **Request Headers:**
  - `Authorization: Bearer <token>`
  - `x-institution-id: <UUID>`
- **Request Body:**
  ```json
  {
    "studentMembershipId": "UUID",
    "classSectionId": "UUID",
    "programId": "UUID (optional, auto-derived from section)",
    "academicYearId": "UUID (optional, auto-derived from section)",
    "semesterId": "UUID (optional, auto-derived from section)",
    "rollNumber": "CS26001",
    "status": "ACTIVE",
    "enrolledAt": "2026-08-01T09:00:00.000Z (optional)"
  }
  ```
- **Validation Rules:**
  - `studentMembershipId`: Must reference an active membership in the current institution with role code `STUDENT`.
  - `classSectionId`: Must reference a valid class section within the same institution.
  - Hierarchy consistency: If provided, `programId`, `academicYearId`, and `semesterId` must match the class section hierarchy.
  - Single active semester enrollment: A student cannot have multiple ACTIVE enrollments in the same semester.
  - Section uniqueness: A student cannot be enrolled multiple times in the same class section.
  - Roll number uniqueness: `rollNumber` must be unique within the class section.
- **Success Response (201 Created):**
  ```json
  {
    "success": true,
    "message": "Student enrollment created successfully",
    "data": {
      "id": "UUID",
      "institutionId": "UUID",
      "studentMembershipId": "UUID",
      "programId": "UUID",
      "academicYearId": "UUID",
      "semesterId": "UUID",
      "classSectionId": "UUID",
      "rollNumber": "CS26001",
      "status": "ACTIVE",
      "enrolledAt": "2026-08-01T09:00:00.000Z",
      "completedAt": null
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: Invalid role (not STUDENT), inactive membership, or hierarchy mismatch.
  - `404 Not Found`: Student membership or class section not found in this institution.
  - `409 Conflict`: Duplicate active enrollment in semester, duplicate enrollment in section, or duplicate roll number.

### 11.2 List Student Enrollments
- **Method:** `GET`
- **Path:** `/api/v1/student-enrollments`
- **Permission:** `ENROLLMENT_MANAGE`
- **Query Parameters:** `page`, `limit`, `search`, `studentMembershipId`, `programId`, `academicYearId`, `semesterId`, `classSectionId`, `status`.
- **Success Response (200 OK):** Paginated enrollments with linked membership, student user info, and academic hierarchy.

### 11.3 Get Student Enrollment by ID
- **Method:** `GET`
- **Path:** `/api/v1/student-enrollments/:id`
- **Permission:** `ENROLLMENT_MANAGE`

### 11.4 Get Student Enrollment History
- **Method:** `GET`
- **Path:** `/api/v1/student-enrollments/student/:studentId`
- **Permission:** `ENROLLMENT_MANAGE`
- **Success Response (200 OK):** Chronological array of all past and present enrollments for the student.

### 11.5 Update Student Enrollment Details
- **Method:** `PATCH`
- **Path:** `/api/v1/student-enrollments/:id`
- **Permission:** `ENROLLMENT_MANAGE`
- **Request Body:** `{ "rollNumber": "string", "classSectionId": "UUID" }`
- **Validation Rules:** Validates target section and enforces roll number uniqueness.

### 11.6 Update Student Enrollment Status
- **Method:** `PATCH`
- **Path:** `/api/v1/student-enrollments/:id/status`
- **Permission:** `ENROLLMENT_MANAGE`
- **Request Body:** `{ "status": "ACTIVE" | "COMPLETED" | "WITHDRAWN" | "SUSPENDED" | "PROMOTED" | "DETAINED", "completedAt": "date (optional)" }`
- **Lifecycle Logic:** Transitioning to `COMPLETED`, `WITHDRAWN`, `PROMOTED`, or `DETAINED` automatically records `completedAt`. Reactivation clears `completedAt` and re-verifies single active semester enrollment.

### 11.7 Delete Student Enrollment
- **Method:** `DELETE`
- **Path:** `/api/v1/student-enrollments/:id`
- **Permission:** `ENROLLMENT_MANAGE`
- **Dependency Guard:** Rejects deletion with `409 Conflict` (`ENROLLMENT_HAS_DEPENDENTS`) if attendance records, verification attempts, or correction requests exist.

---

## 12. Subject Offering Endpoints (`/api/v1/subject-offerings`)

### 12.1 Create Subject Offering
- **Method:** `POST`
- **Path:** `/api/v1/subject-offerings`
- **Permission:** `ENROLLMENT_MANAGE` or `SUBJECT_MANAGE`
- **Request Body:**
  ```json
  {
    "subjectId": "UUID",
    "classSectionId": "UUID",
    "code": "OFF-CS201-SECA (optional)",
    "status": "ACTIVE"
  }
  ```
- **Validation Rules:**
  - `subjectId` and `classSectionId` must exist and belong to current institution.
  - Offering uniqueness: `(subjectId, classSectionId)` must be unique within the institution.
- **Success Response (201 Created):** Returns created offering with subject and class section details.
- **Error Responses:**
  - `404 Not Found`: Referenced subject or class section not found.
  - `409 Conflict`: Subject offering already exists for this subject and class section.

### 12.2 List Subject Offerings
- **Method:** `GET`
- **Path:** `/api/v1/subject-offerings`
- **Query Parameters:** `page`, `limit`, `search`, `subjectId`, `classSectionId`, `status`.

### 12.3 Get Offerings by Section
- **Method:** `GET`
- **Path:** `/api/v1/subject-offerings/section/:classSectionId`

### 12.4 Get Offerings by Subject
- **Method:** `GET`
- **Path:** `/api/v1/subject-offerings/subject/:subjectId`

### 12.5 Get Subject Offering by ID
- **Method:** `GET`
- **Path:** `/api/v1/subject-offerings/:id`

### 12.6 Update Subject Offering Details
- **Method:** `PATCH`
- **Path:** `/api/v1/subject-offerings/:id`
- **Request Body:** `{ "code": "string", "status": "ACTIVE" | "COMPLETED" | "CANCELLED" }`

### 12.7 Update Subject Offering Status
- **Method:** `PATCH`
- **Path:** `/api/v1/subject-offerings/:id/status`
- **Request Body:** `{ "status": "ACTIVE" | "COMPLETED" | "CANCELLED" }`

### 12.8 Delete Subject Offering
- **Method:** `DELETE`
- **Path:** `/api/v1/subject-offerings/:id`
- **Dependency Guard:** Rejects deletion with `409 Conflict` (`OFFERING_HAS_DEPENDENTS`) if teacher assignments or attendance sessions exist.

---

## 13. Teacher Assignment Endpoints (`/api/v1/teacher-assignments`)

### 13.1 Assign Teacher to Subject Offering
- **Method:** `POST`
- **Path:** `/api/v1/teacher-assignments`
- **Permission:** `ENROLLMENT_MANAGE` or `SUBJECT_MANAGE`
- **Request Body:**
  ```json
  {
    "subjectOfferingId": "UUID",
    "teacherMembershipId": "UUID",
    "isPrimary": true,
    "status": "ACTIVE",
    "assignedAt": "2026-08-01T09:00:00.000Z (optional)",
    "endDate": "2026-12-31T18:00:00.000Z (optional)"
  }
  ```
- **Validation Rules:**
  - `subjectOfferingId`: Must exist and belong to current institution.
  - `teacherMembershipId`: Must reference an active membership in the current institution.
  - Teaching role whitelist: Must have an instructional role (`TEACHER`, `PROFESSOR`, `ASSOCIATE_PROFESSOR`, `ASSISTANT_PROFESSOR`, `ADJUNCT_FACULTY`, `LAB_INSTRUCTOR`, `TEACHING_ASSISTANT`). Rejects `STUDENT` and `INSTITUTION_ADMIN` with 400.
  - Assignment uniqueness: A teacher cannot be assigned multiple times to the same subject offering.
  - Primary teacher atomic demotion: If `isPrimary: true`, any other existing primary teacher assignment for the offering is atomically updated to `isPrimary: false` within a database transaction.
- **Success Response (201 Created):** Returns created teacher assignment.
- **Error Responses:**
  - `400 Bad Request`: Unauthorized role, inactive membership.
  - `404 Not Found`: Subject offering or teacher membership not found.
  - `409 Conflict`: Teacher already assigned to this offering.

### 13.2 List Teacher Assignments
- **Method:** `GET`
- **Path:** `/api/v1/teacher-assignments`
- **Query Parameters:** `page`, `limit`, `search`, `teacherMembershipId`, `subjectOfferingId`, `isPrimary`, `status`.

### 13.3 Get Assignments by Teacher
- **Method:** `GET`
- **Path:** `/api/v1/teacher-assignments/teacher/:teacherId`

### 13.4 Get Teachers Assigned to Offering
- **Method:** `GET`
- **Path:** `/api/v1/teacher-assignments/offering/:subjectOfferingId`

### 13.5 Get Teacher Assignment by ID
- **Method:** `GET`
- **Path:** `/api/v1/teacher-assignments/:id`

### 13.6 Update Teacher Assignment
- **Method:** `PATCH`
- **Path:** `/api/v1/teacher-assignments/:id`
- **Request Body:** `{ "isPrimary": boolean, "status": "ACTIVE" | "COMPLETED" | "TRANSFERRED", "endDate": "date" }`
- **Atomic Promotion:** Setting `isPrimary: true` demotes previous primary teacher in transaction.

### 13.7 Update Teacher Assignment Status
- **Method:** `PATCH`
- **Path:** `/api/v1/teacher-assignments/:id/status`
- **Request Body:** `{ "status": "ACTIVE" | "COMPLETED" | "TRANSFERRED", "endDate": "date (optional)" }`
- **Lifecycle Logic:** Status transition to `COMPLETED` or `TRANSFERRED` records `endDate`.

### 13.8 Delete Teacher Assignment
- **Method:** `DELETE`
- **Path:** `/api/v1/teacher-assignments/:id`
- **Dependency Guard:** Rejects deletion with `409 Conflict` (`ASSIGNMENT_HAS_DEPENDENTS`) if attendance sessions exist.


---

## 14. Attendance Session Endpoints (`/api/v1/attendance-sessions`)

### 14.1 Create Attendance Session
- **Method:** `POST`
- **Path:** `/api/v1/attendance-sessions`
- **Permissions:** `ATTENDANCE_SESSION_CREATE`
- **Request Headers:**
  - `Authorization: Bearer <jwt_access_token>`
  - `x-institution-id: <uuid>`
- **Request Body:**
  ```json
  {
    "subjectOfferingId": "uuid",
    "teacherAssignmentId": "uuid",
    "classroomId": "uuid (optional)",
    "title": "string (1-255 chars)",
    "description": "string (optional)",
    "sessionDate": "ISO-8601 DateTime",
    "scheduledStart": "ISO-8601 DateTime",
    "scheduledEnd": "ISO-8601 DateTime",
    "status": "SCHEDULED (default)",
    "allowedAttendanceMethods": ["FACE_GPS", "DYNAMIC_QR", "MANUAL"],
    "geofenceLatitude": "number (optional if classroom specified)",
    "geofenceLongitude": "number (optional if classroom specified)",
    "geofenceRadius": "number (default 35.0, inherited from classroom if omitted)",
    "qrEnabled": true,
    "faceVerificationEnabled": true,
    "gpsVerificationEnabled": true,
    "manualAttendanceEnabled": true
  }
  ```
- **Validation & Business Rules:**
  - Scheduled end time must be strictly after scheduled start time (`chk_session_scheduled_times`).
  - Subject offering and teacher assignment must exist within tenant.
  - Teacher assignment must be active and assigned to the specified offering.
  - Classroom geofence inheritance: if classroomId is provided, coordinates and radius default from classroom.
  - Audit log recorded with `action: CREATE`.
- **Response (201 Created):** Returns session with relational details.

### 14.2 List Attendance Sessions
- **Method:** `GET`
- **Path:** `/api/v1/attendance-sessions`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_READ_OWN`
- **Query Parameters:** `page`, `limit`, `search`, `subjectOfferingId`, `teacherAssignmentId`, `teacherMembershipId`, `classSectionId`, `classroomId`, `status`, `startDate`, `endDate`.
- **Response (200 OK):** Paginated session list.

### 14.3 Get Attendance Session by ID
- **Method:** `GET`
- **Path:** `/api/v1/attendance-sessions/:id`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_READ_OWN`
- **Response (200 OK):** Session object with offering, teacher, and classroom relations.

### 14.4 Get Sessions by Subject Offering
- **Method:** `GET`
- **Path:** `/api/v1/attendance-sessions/offering/:subjectOfferingId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_READ_OWN`
- **Response (200 OK):** List of sessions ordered by `sessionDate DESC`.

### 14.5 Get Sessions by Teacher
- **Method:** `GET`
- **Path:** `/api/v1/attendance-sessions/teacher/:teacherId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_READ_OWN`
- **Response (200 OK):** List of sessions conducted by the specified teacher membership.

### 14.6 Update Permitted Session Details
- **Method:** `PATCH`
- **Path:** `/api/v1/attendance-sessions/:id`
- **Permissions:** `ATTENDANCE_SESSION_CREATE`
- **Request Body:** Permitted fields: `title`, `description`, `classroomId`, `sessionDate`, `scheduledStart`, `scheduledEnd`, `geofenceLatitude`, `geofenceLongitude`, `geofenceRadius`, `allowedAttendanceMethods`, flags.
- **Restrictions:** Rejects updates if session is `COMPLETED` or `CANCELLED`.
- **Audit:** Emits `AuditAction.UPDATE` with `previousState` and `newState`.
- **Response (200 OK):** Updated session.

### 14.7 Start Attendance Session
- **Method:** `POST`
- **Path:** `/api/v1/attendance-sessions/:id/start`
- **Permissions:** `ATTENDANCE_SESSION_CREATE`
- **Lifecycle Logic:** Transitions status `SCHEDULED` -> `ACTIVE`. Sets `actualStart = now()`.
- **Restrictions:** Rejects if already `ACTIVE`, `COMPLETED`, or `CANCELLED` (`400 Bad Request`).
- **Response (200 OK):** Active session with `actualStart`.

### 14.8 Close Attendance Session
- **Method:** `POST`
- **Path:** `/api/v1/attendance-sessions/:id/close`
- **Permissions:** `ATTENDANCE_SESSION_CREATE`
- **Lifecycle Logic:** Transitions status `ACTIVE` -> `COMPLETED`. Sets `actualEnd = now()`.
- **Restrictions:** Rejects if session is not currently `ACTIVE` (`400 Bad Request`).
- **Response (200 OK):** Completed session with `actualEnd`.

### 14.9 Cancel Attendance Session
- **Method:** `POST`
- **Path:** `/api/v1/attendance-sessions/:id/cancel`
- **Permissions:** `ATTENDANCE_SESSION_CREATE`
- **Lifecycle Logic:** Transitions status to `CANCELLED`.
- **Restrictions:** Rejects if session is already `COMPLETED` or `CANCELLED` (`400 Bad Request`).
- **Response (200 OK):** Cancelled session.

### 14.10 Delete Attendance Session
- **Method:** `DELETE`
- **Path:** `/api/v1/attendance-sessions/:id`
- **Permissions:** `ATTENDANCE_SESSION_CREATE`
- **Dependency Guard:** Rejects deletion with `409 Conflict` (`SESSION_HAS_DEPENDENTS`) if attendance records or verification attempts exist. Advises cancellation instead.
- **Response (200 OK):** Success message.

---

## 15. Attendance Record Endpoints (`/api/v1/attendance-records`)

### 15.1 Mark Self / Automated Attendance
- **Method:** `POST`
- **Path:** `/api/v1/attendance-records/mark`
- **Permissions:** `ATTENDANCE_RECORD_SUBMIT` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Request Body:**
  ```json
  {
    "attendanceSessionId": "uuid",
    "studentEnrollmentId": "uuid",
    "status": "PRESENT (default)",
    "attendanceMethod": "QR_CODE | GPS | FACE_GPS (default)",
    "checkInAt": "ISO-8601 DateTime (optional)",
    "qrNonce": "64-character hex string (required if session requires QR)",
    "coordinates": {
      "latitude": 12.9716,
      "longitude": 77.5946
    }
  }
  ```
- **Validation & Business Rules:**
  - Session must exist in tenant and have status `ACTIVE` (`400 SESSION_NOT_ACTIVE`).
  - Student enrollment must exist in tenant and have status `ACTIVE` (`400 ENROLLMENT_NOT_ACTIVE`).
  - Section alignment: Student enrollment `classSectionId` must match session subject offering `classSectionId` (`400 SECTION_MISMATCH`).
  - Student identity verification: The requesting user membership must own the `studentEnrollmentId` unless the caller possesses `ATTENDANCE_MANUAL_OVERRIDE` (`403 ACCESS_DENIED`).
  - Manual method prohibition: Submissions specifying `attendanceMethod: "MANUAL"` to `/mark` are strictly rejected with `400 MANUAL_METHOD_NOT_PERMITTED`. Manual attendance must proceed through the dedicated permission-controlled `/manual` override endpoint.
  - QR verification orchestration: If session has `qrEnabled: true`, `qrNonce` is cryptographically validated and consumed in an atomic database update. If missing, expired, or previously consumed, records a failed verification attempt and rejects with `400 QR_NONCE_REQUIRED` / `400 QR_CHALLENGE_INVALID`.
  - GPS geofence orchestration: If `coordinates` are supplied, distance to authoritative session coordinates is evaluated via Haversine calculation against session `geofenceRadius`. Outside radius returns `400 OUTSIDE_GEOFENCE` and logs a failed attempt.
  - Verification attempt preservation: On any verification failure, a `VerificationAttempt` is recorded with `result: FAILED` and failure reason; NO `AttendanceRecord` is created.
  - Verification attempt linking: On verification success, an `AttendanceRecord` is created and transactionally linked to the `VerificationAttempt` (`attempt.attendanceRecordId = record.id`) in compliance with database trigger `prevent_verification_attempt_modification`.
  - Duplicate prevention: Composite uniqueness on `[attendanceSessionId, studentEnrollmentId]` (`409 ATTENDANCE_ALREADY_RECORDED`).
- **Response (201 Created):** Created attendance record (`isManuallyMarked: false`) with verification attempt reference.

### 15.2 Mark Manual Attendance / Override
- **Method:** `POST`
- **Path:** `/api/v1/attendance-records/manual`
- **Permissions:** `ATTENDANCE_MANUAL_OVERRIDE`
- **Request Body:**
  ```json
  {
    "attendanceSessionId": "uuid",
    "studentEnrollmentId": "uuid",
    "status": "PRESENT" | "ABSENT" | "LATE" | "EXCUSED",
    "reason": "string (optional/required on correction)",
    "checkInAt": "ISO-8601 DateTime (optional)"
  }
  ```
- **Lifecycle & Audit Rules:**
  - Permitted on `ACTIVE` or `COMPLETED` sessions (supports real-time manual marking and retroactive adjustments).
  - If record does not exist: Creates record with `isManuallyMarked: true`, `attendanceMethod: MANUAL`, and emits `AuditAction.ATTENDANCE_MARKED` (Returns `201 Created`).
  - If record already exists: Updates record status, sets `markedByMembershipId`, records `correctionReason`, and emits `AuditAction.ATTENDANCE_CORRECTED` with previous and new states (Returns `200 OK`).

### 15.3 List Attendance Records
- **Method:** `GET`
- **Path:** `/api/v1/attendance-records`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Query Parameters:** `page`, `limit`, `attendanceSessionId`, `studentEnrollmentId`, `studentMembershipId`, `subjectOfferingId`, `classSectionId`, `status`, `attendanceMethod`, `verificationStatus`, `startDate`, `endDate`.
- **Response (200 OK):** Paginated records with student profile and session details.

### 15.4 Get Attendance Record by ID
- **Method:** `GET`
- **Path:** `/api/v1/attendance-records/:id`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_READ_OWN` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Response (200 OK):** Record details.

### 15.5 Get Records by Session
- **Method:** `GET`
- **Path:** `/api/v1/attendance-records/session/:sessionId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Response (200 OK):** All records for the specified session.

### 15.6 Get Student Attendance History
- **Method:** `GET`
- **Path:** `/api/v1/attendance-records/student/:studentId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_READ_OWN`
- **Response (200 OK):** Student's institutional attendance timeline.

### 15.7 Get Records by Subject Offering
- **Method:** `GET`
- **Path:** `/api/v1/attendance-records/offering/:subjectOfferingId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE`
- **Response (200 OK):** Records for the offering.

### 15.8 Get Records by Class Section
- **Method:** `GET`
- **Path:** `/api/v1/attendance-records/section/:classSectionId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE`
- **Response (200 OK):** Class-wise records.

---

## 16. Attendance Analytics & Summary Endpoints (`/api/v1/attendance-analytics`)

### 16.1 Student Overall Attendance Percentage & Summary
- **Method:** `GET`
- **Path:** `/api/v1/attendance-analytics/student/:studentId/overall`
- **Permissions:** `REPORT_VIEW_ANALYTICS` | `ATTENDANCE_READ_ALL` | `ATTENDANCE_READ_OWN`
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "studentMembershipId": "uuid",
      "studentName": "Sam Student",
      "memberNumber": "STU-001",
      "totalSessions": 20,
      "attendedSessions": 18,
      "presentCount": 16,
      "lateCount": 2,
      "absentCount": 1,
      "excusedCount": 1,
      "overallPercentage": 90.0
    }
  }
  ```

### 16.2 Student Subject-Wise Breakdown
- **Method:** `GET`
- **Path:** `/api/v1/attendance-analytics/student/:studentId/subjects`
- **Permissions:** `REPORT_VIEW_ANALYTICS` | `ATTENDANCE_READ_ALL` | `ATTENDANCE_READ_OWN`
- **Response (200 OK):** Array of subject summaries with attended sessions and percentage.

### 16.3 Class-Wise Attendance Summary
- **Method:** `GET`
- **Path:** `/api/v1/attendance-analytics/class/:classSectionId`
- **Permissions:** `REPORT_VIEW_ANALYTICS` | `REPORT_GENERATE` | `ATTENDANCE_READ_ALL`
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "classSectionId": "uuid",
      "classSectionName": "Section A",
      "totalStudents": 55,
      "totalSessions": 40,
      "totalRecords": 2200,
      "presentCount": 1980,
      "lateCount": 110,
      "absentCount": 90,
      "excusedCount": 20,
      "overallPercentage": 95.0
    }
  }
  ```

### 16.4 Subject Offering Attendance Summary
- **Method:** `GET`
- **Path:** `/api/v1/attendance-analytics/offering/:subjectOfferingId`
- **Permissions:** `REPORT_VIEW_ANALYTICS` | `REPORT_GENERATE` | `ATTENDANCE_READ_ALL`
- **Response (200 OK):** Subject offering session count, enrollment count, and average attendance percentage.

### 16.5 Date-Range Attendance Report
- **Method:** `GET`
- **Path:** `/api/v1/attendance-analytics/date-range`
- **Permissions:** `REPORT_VIEW_ANALYTICS` | `REPORT_GENERATE` | `ATTENDANCE_READ_ALL`
- **Query Parameters:**
  - `startDate`: string (YYYY-MM-DD, required)
  - `endDate`: string (YYYY-MM-DD, required)
  - `classSectionId`: uuid (optional)
  - `subjectOfferingId`: uuid (optional)
- **Response (200 OK):** Daily grouped aggregation containing session count, record count, present, absent, late counts, and attendance percentage.

---

## 17. QR Challenge Management Endpoints (`/api/v1/qr-challenges`)

Dynamic time-based QR code challenge management for anti-proxy replay protection.

### 17.1 Generate QR Challenge
- **Method:** `POST`
- **Path:** `/api/v1/qr-challenges/generate`
- **Permissions:** `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Rate Limit:** 30 requests per minute per membership
- **Request Body:**
  ```json
  {
    "attendanceSessionId": "uuid",
    "validitySeconds": 30
  }
  ```
  *(Default `validitySeconds`: 30, min: 10, max: 300)*
- **Security & Cryptography:**
  - Generates 256-bit cryptographically secure random nonce (`crypto.randomBytes(32).toString('hex')`).
  - Computes SHA-256 hash (`crypto.createHash('sha256').update(nonce).digest('hex')`).
  - Only the SHA-256 hash (`VARCHAR(64)`) is stored in the database (`nonce_hash`). Plaintext nonce is NEVER persisted.
  - Returns plaintext nonce ONCE to the authorized teacher/session manager for display.
- **Validation Rules:**
  - Session must be `ACTIVE` (`400 SESSION_NOT_ACTIVE`).
  - Session must have `qrEnabled: true` (`400 QR_NOT_ENABLED`).
- **Response (201 Created):**
  ```json
  {
    "success": true,
    "data": {
      "id": "uuid",
      "attendanceSessionId": "uuid",
      "nonce": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "expiresAt": "2026-11-17T22:30:30.000Z",
      "validitySeconds": 30
    }
  }
  ```

### 17.2 Validate QR Challenge
- **Method:** `POST`
- **Path:** `/api/v1/qr-challenges/validate`
- **Permissions:** `ATTENDANCE_RECORD_SUBMIT` | `ATTENDANCE_SESSION_CREATE`
- **Request Body:**
  ```json
  {
    "attendanceSessionId": "uuid",
    "nonce": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  }
  ```
- **Behavior:** Hashes incoming plaintext nonce with SHA-256 and validates challenge status without consuming it.
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "isValid": true,
      "challengeId": "uuid",
      "attendanceSessionId": "uuid",
      "expiresAt": "2026-11-17T22:30:30.000Z"
    }
  }
  ```

### 17.3 Revoke QR Challenge
- **Method:** `POST`
- **Path:** `/api/v1/qr-challenges/:id/revoke`
- **Permissions:** `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Request Body:**
  ```json
  {
    "reason": "Teacher rotated QR code manually"
  }
  ```
- **Response (200 OK):** Updated challenge with `status: "REVOKED"`.

### 17.4 Get QR Challenge by ID
- **Method:** `GET`
- **Path:** `/api/v1/qr-challenges/:id`
- **Permissions:** `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Response (200 OK):** Challenge metadata (`id`, `attendanceSessionId`, `status`, `issuedAt`, `expiresAt`, `consumedAt`). The internal `nonce_hash` and transient plaintext nonce are strictly excluded and never exposed to clients.

### 17.5 Get Active Challenge for Session
- **Method:** `GET`
- **Path:** `/api/v1/qr-challenges/session/:sessionId`
- **Permissions:** `ATTENDANCE_SESSION_CREATE` | `ATTENDANCE_MANUAL_OVERRIDE`
- **Response (200 OK):** Returns current active challenge metadata if unexpired and unconsumed (`nonce_hash` strictly omitted).

---

## 18. GPS Geofence Verification Endpoints (`/api/v1/verification`)

Server-side GPS distance calculation and verification.

### 18.1 Verify GPS Geofence Coordinates
- **Method:** `POST`
- **Path:** `/api/v1/verification/verify-gps`
- **Permissions:** `ATTENDANCE_RECORD_SUBMIT` | `ATTENDANCE_SESSION_CREATE`
- **Request Body:**
  ```json
  {
    "attendanceSessionId": "uuid",
    "latitude": 12.9716,
    "longitude": 77.5946
  }
  ```
- **Validation Rules:**
  - Latitude: `[-90, 90]`, Longitude: `[-180, 180]`.
  - Session must exist in tenant and have authoritative geofence coordinates (`geofenceLatitude`, `geofenceLongitude`, `geofenceRadius`).
- **Calculation Formula:**
  - Standard spherical law of cosines / Haversine formula ($R = 6,371,000\text{ m}$):
    $$a = \sin^2(\Delta\phi/2) + \cos(\phi_1)\cos(\phi_2)\sin^2(\Delta\lambda/2)$$
    $$d = 2 R \cdot \operatorname{atan2}(\sqrt{a}, \sqrt{1-a})$$
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "isWithinGeofence": true,
      "distanceMeters": 18.4,
      "allowedRadiusMeters": 50.0,
      "sessionCoordinates": {
        "latitude": 12.9715,
        "longitude": 77.5945
      }
    }
  }
  ```

---

## 19. Verification Attempt History Endpoints (`/api/v1/verification-attempts`)

Read-only inspection of immutable verification attempt records.

### 19.1 List Verification Attempts
- **Method:** `GET`
- **Path:** `/api/v1/verification-attempts`
- **Permissions:** `ATTENDANCE_READ_ALL`
- **Query Parameters:** `page`, `limit`, `attendanceSessionId`, `studentEnrollmentId`, `studentMembershipId`, `verificationMethod`, `result`, `startDate`, `endDate`.
- **Response (200 OK):** Paginated verification attempt audit trails.

### 19.2 Get Verification Attempt by ID
- **Method:** `GET`
- **Path:** `/api/v1/verification-attempts/:id`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_READ_OWN`
- **Access Control:** Students may only inspect attempts associated with their own memberships.
- **Response (200 OK):** Detailed attempt record.

### 19.3 Get Verification Attempts by Session
- **Method:** `GET`
- **Path:** `/api/v1/verification-attempts/session/:sessionId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_SESSION_CREATE`
- **Response (200 OK):** Attempts for session.

### 19.4 Get Student Verification Attempts
- **Method:** `GET`
- **Path:** `/api/v1/verification-attempts/student/:studentId`
- **Permissions:** `ATTENDANCE_READ_ALL` | `ATTENDANCE_READ_OWN`
- **Access Control:** Student can only inspect own records.
- **Response (200 OK):** Attempt history for the student.

---

## 20. Anti-Abuse, Rate Limiting & Immutability Controls

### 20.1 In-Memory Sliding-Window Rate Limiters
1. **Verification Attempt Limiter:** 10 requests per minute per IP / membership against brute-force verification. Exceeding returns `429 RATE_LIMIT_EXCEEDED`.
2. **Challenge Generation Limiter:** 30 requests per minute per membership against challenge flooding. Exceeding returns `429 RATE_LIMIT_EXCEEDED`.
3. **Repeated Failure Tracker:** Sliding-window tracker triggers 429 when 5 consecutive failures occur within a 5-minute interval.

### 20.2 Database-Level Immutability & Concurrency Protections
1. **`prevent_verification_attempt_modification` Trigger:**
   - Unconditionally blocks `DELETE`.
   - Blocks `UPDATE` unless transitioning `attendance_record_id` from `NULL` to non-NULL with zero other field modifications.
2. **`check_qr_challenge_integrity` & `prevent_invalid_qr_challenge_consumption` Triggers:**
   - Rejects re-consumption of already consumed challenges (`QrChallengeAlreadyConsumedViolation`).
   - Rejects expired challenges (`QrChallengeExpiredViolation`).
   - Rejects consumption across mismatched sessions.
3. **Atomic Conditional Updates:**
   - QR consumption executes: `UPDATE qr_challenges SET status = 'CONSUMED', consumed_at = NOW() WHERE id = $1 AND status = 'ACTIVE' AND expires_at > NOW()`.
   - Guarantees exactly one successful consumer under high concurrency.
