# SmartAI 2.0 — Attendance Correction API Specification

## 1. Overview & Architecture

The Attendance Correction workflow allows students to dispute incorrect attendance records (e.g. biometric timeouts, false absentees) and enables authorized course faculty and administrators to review, approve, or reject these requests with atomic consistency and full auditability.

### Key Architectural Tenets:
1. **Self-Service Student Submission**: Students can only submit correction requests for attendance records linked to their own enrollment.
2. **Pending Request Uniqueness**: A student cannot have multiple concurrent pending requests for the same attendance record (enforced by partial unique index `uq_pending_correction_per_record`).
3. **Strict Reviewer Authorization & Anti-Self-Approval**: 
   - Reviewers must hold either `ATTENDANCE_RECORD_VERIFY` or `ATTENDANCE_MANUAL_OVERRIDE` permissions.
   - Database trigger `trg_check_attendance_correction_request_integrity` strictly rejects any attempt by a student to approve or reject their own correction request (`reviewed_by_membership_id = student_membership_id`).
   - Members with role `STUDENT` are barred from reviewing any requests.
4. **Concurrency & Atomicity**:
   - Reviews and cancellations acquire row-level locks via `SELECT ... FOR UPDATE`.
   - Concurrent reviews or races between approval and cancellation resolve with exactly one winning decision and deterministic `409 Conflict` (`REQUEST_ALREADY_REVIEWED` or `CANNOT_CANCEL_REVIEWED_REQUEST`).
   - Approval atomically mutates the underlying `AttendanceRecord` (`status = requestedStatus`, `attendanceMethod = MANUAL_OVERRIDE`, `isManuallyMarked = true`), creates an immutable `AuditLog` entry, and dispatches a notification upon transaction commit.
5. **Post-Finalization Immutability**: Once marked `APPROVED`, `REJECTED`, or `CANCELLED`, requests cannot be modified.

---

## 2. Student Endpoints

### 2.1 Submit Correction Request
**`POST /api/v1/attendance-corrections`**

Requires: Active student membership token.

#### Headers
```http
Authorization: Bearer <jwt-access-token>
x-institution-id: <institution-uuid>
Content-Type: application/json
```

#### Request Body
```json
{
  "attendanceRecordId": "6c403332-9017-4861-ba1b-2ce3278832a8",
  "requestedStatus": "PRESENT",
  "reason": "I was present in Hall 101, but the biometric scanner timed out."
}
```

#### Response (`201 Created`)
```json
{
  "success": true,
  "message": "Attendance correction request submitted successfully",
  "data": {
    "id": "2f4e3c90-67c4-406b-b286-90e8822066fa",
    "institutionId": "adc98509-26c7-405c-b07e-062c37e6b94c",
    "attendanceRecordId": "6c403332-9017-4861-ba1b-2ce3278832a8",
    "studentEnrollmentId": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
    "studentMembershipId": "d6b8e686-484c-41c0-872a-ff1178f51ad4",
    "requestedStatus": "PRESENT",
    "reason": "I was present in Hall 101, but the biometric scanner timed out.",
    "status": "PENDING",
    "reviewedByMembershipId": null,
    "reviewedAt": null,
    "reviewRemarks": null,
    "createdAt": "2026-11-19T12:00:00.000Z",
    "updatedAt": "2026-11-19T12:00:00.000Z"
  }
}
```

---

### 2.2 List My Correction Requests
**`GET /api/v1/attendance-corrections/my-requests`**

Retrieves paginated correction requests submitted by the calling student.

#### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Page number |
| `limit` | Integer | No | `20` | Results per page ($1 \le \text{limit} \le 100$) |
| `status` | Enum | No | - | Filter by `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` |
| `startDate` | ISO Date | No | - | Submissions on or after date |
| `endDate` | ISO Date | No | - | Submissions on or before date |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "2f4e3c90-67c4-406b-b286-90e8822066fa",
      "attendanceRecordId": "6c403332-9017-4861-ba1b-2ce3278832a8",
      "requestedStatus": "PRESENT",
      "status": "PENDING",
      "reason": "Biometric scanner timed out.",
      "createdAt": "2026-11-19T12:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

---

### 2.3 Cancel My Pending Request
**`POST /api/v1/attendance-corrections/:id/cancel`**

Allows a student to cancel their own pending correction request.

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Correction request cancelled successfully",
  "data": {
    "id": "2f4e3c90-67c4-406b-b286-90e8822066fa",
    "status": "CANCELLED",
    "updatedAt": "2026-11-19T12:02:00.000Z"
  }
}
```

---

## 3. Reviewer (Faculty / Admin) Endpoints

### 3.1 List Institutional Correction Requests
**`GET /api/v1/attendance-corrections`**

Requires: `ATTENDANCE_RECORD_VERIFY` or `ATTENDANCE_MANUAL_OVERRIDE` permission.

#### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Page number |
| `limit` | Integer | No | `20` | Results per page |
| `status` | Enum | No | - | Filter by request status |
| `studentMembershipId` | UUID | No | - | Filter requests by student |
| `startDate` | ISO Date | No | - | Start of date range |
| `endDate` | ISO Date | No | - | End of date range |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "2f4e3c90-67c4-406b-b286-90e8822066fa",
      "institutionId": "adc98509-26c7-405c-b07e-062c37e6b94c",
      "requestedStatus": "PRESENT",
      "reason": "Biometric scanner timed out.",
      "status": "PENDING",
      "student": {
        "id": "d6b8e686-484c-41c0-872a-ff1178f51ad4",
        "memberNumber": "STU-001",
        "user": {
          "firstName": "Sam",
          "lastName": "Student",
          "email": "sam@university.edu"
        }
      },
      "attendanceRecord": {
        "id": "6c403332-9017-4861-ba1b-2ce3278832a8",
        "status": "ABSENT",
        "attendanceSession": {
          "title": "Distributed Systems Lecture"
        }
      },
      "createdAt": "2026-11-19T12:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

---

### 3.2 Approve Correction Request
**`POST /api/v1/attendance-corrections/:id/approve`**

Requires: `ATTENDANCE_RECORD_VERIFY` or `ATTENDANCE_MANUAL_OVERRIDE`.

#### Request Body
```json
{
  "remarks": "Verified physical attendance in lecture hall 101."
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Correction request approved and attendance record updated",
  "data": {
    "id": "2f4e3c90-67c4-406b-b286-90e8822066fa",
    "status": "APPROVED",
    "reviewedByMembershipId": "t4e5d6c7-8b9a-0b1c-2d3e-4f5a6b7c8d9e",
    "reviewedAt": "2026-11-19T12:05:00.000Z",
    "reviewRemarks": "Verified physical attendance in lecture hall 101."
  }
}
```

---

### 3.3 Reject Correction Request
**`POST /api/v1/attendance-corrections/:id/reject`**

Requires: `ATTENDANCE_RECORD_VERIFY` or `ATTENDANCE_MANUAL_OVERRIDE`.

#### Request Body
```json
{
  "remarks": "Absence confirmed via classroom footage."
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Correction request rejected",
  "data": {
    "id": "2f4e3c90-67c4-406b-b286-90e8822066fa",
    "status": "REJECTED",
    "reviewedByMembershipId": "t4e5d6c7-8b9a-0b1c-2d3e-4f5a6b7c8d9e",
    "reviewedAt": "2026-11-19T12:05:00.000Z",
    "reviewRemarks": "Absence confirmed via classroom footage."
  }
}
```
