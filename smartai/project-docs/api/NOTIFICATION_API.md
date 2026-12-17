# SmartAI 2.0 — Notification Management API Specification

## 1. Overview & Architecture

The SmartAI 2.0 Notification subsystem provides secure, institutional-scoped in-app notifications and domain event dispatching for students, teachers, and administrators.

### Key Architectural Tenets:
1. **User Ownership & Institutional Scoping**: Notifications are strictly addressed to specific `institution_memberships`. Users can only list, read, and delete notifications belonging to their active institutional identity.
2. **Data Minimization & Sensitive Key Redaction**: Database triggers (`trg_check_notification_integrity`) and application sanitization layers reject or redact sensitive keys (such as `password`, `token`, `secret`, `hash`, `embedding`, `nonce`, `key`, `apiKey`) from notification metadata.
3. **Core Content Immutability**: Notification content (`title`, `message`, `type`, `channel`, `institution_id`, `recipient_membership_id`) cannot be updated once created. Only read state (`is_read`, `read_at`) and delivery status may transition.
4. **Read State Consistency**: Database check constraints (`chk_notification_read_consistency`, `chk_notification_delivery_read_state`, `chk_notification_expiry`) ensure mathematical consistency between read flags, timestamps, and delivery states.
5. **Event Deduplication**: Internal service dispatchers apply deduplication windows (5 minutes) for identical events (e.g., repeated attendance marking or correction requests) to prevent notification flooding.

---

## 2. API Endpoints

### 2.1 List My Notifications
**`GET /api/v1/notifications`**

Retrieves paginated notifications for the calling user's institutional membership.

#### Headers
```http
Authorization: Bearer <jwt-access-token>
x-institution-id: <institution-uuid>
```

#### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Page number ($\ge 1$) |
| `limit` | Integer | No | `20` | Results per page ($1 \le \text{limit} \le 100$) |
| `isRead` | Boolean | No | - | Filter by read state (`true` or `false`) |
| `type` | Enum | No | - | Filter by `ATTENDANCE_CORRECTION`, `ATTENDANCE_ALERT`, `SECURITY_ALERT`, `SYSTEM`, `ANNOUNCEMENT` |
| `channel` | Enum | No | - | Filter by `IN_APP`, `EMAIL`, `SMS`, `PUSH` |
| `includeExpired`| Boolean | No | `false` | When `false`, excludes expired notifications (`expires_at < NOW()`) |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "e7b0a88b-1e24-4f81-a9f8-bca7637841bc",
      "institutionId": "adc98509-26c7-405c-b07e-062c37e6b94c",
      "recipientMembershipId": "d6b8e686-484c-41c0-872a-ff1178f51ad4",
      "title": "Attendance Recorded",
      "message": "Your attendance for 'Distributed Systems' has been recorded as PRESENT.",
      "type": "ATTENDANCE_ALERT",
      "deliveryStatus": "DELIVERED",
      "channel": "IN_APP",
      "isRead": false,
      "readAt": null,
      "expiresAt": "2026-11-26T12:00:00.000Z",
      "metadata": {
        "attendanceRecordId": "6c403332-9017-4861-ba1b-2ce3278832a8",
        "status": "PRESENT"
      },
      "createdAt": "2026-11-19T12:00:00.000Z",
      "updatedAt": "2026-11-19T12:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  },
  "unreadCount": 1
}
```

---

### 2.2 Get Unread Notification Count
**`GET /api/v1/notifications/unread-count`**

Fast endpoint returning the count of unread, non-expired notifications for the calling user.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "unreadCount": 3
  }
}
```

---

### 2.3 Get Notification By ID
**`GET /api/v1/notifications/:id`**

Retrieves a single notification. Strict ownership enforcement ensures users cannot inspect other members' notifications (`403 Forbidden` / `404 Not Found`).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "e7b0a88b-1e24-4f81-a9f8-bca7637841bc",
    "institutionId": "adc98509-26c7-405c-b07e-062c37e6b94c",
    "recipientMembershipId": "d6b8e686-484c-41c0-872a-ff1178f51ad4",
    "title": "Attendance Correction Approved",
    "message": "Your attendance correction request has been APPROVED.",
    "type": "ATTENDANCE_CORRECTION",
    "deliveryStatus": "DELIVERED",
    "channel": "IN_APP",
    "isRead": false,
    "readAt": null,
    "expiresAt": null,
    "metadata": {
      "requestId": "2f4e3c90-67c4-406b-b286-90e8822066fa",
      "decision": "APPROVED"
    },
    "createdAt": "2026-11-19T12:05:00.000Z",
    "updatedAt": "2026-11-19T12:05:00.000Z"
  }
}
```

---

### 2.4 Mark Notification As Read
**`PATCH /api/v1/notifications/:id/read`**

Marks a single notification as read. Idempotent: calling this on an already read notification leaves the original `readAt` unchanged.

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Notification marked as read",
  "data": {
    "id": "e7b0a88b-1e24-4f81-a9f8-bca7637841bc",
    "isRead": true,
    "readAt": "2026-11-19T12:06:12.345Z"
  }
}
```

---

### 2.5 Mark All Notifications As Read
**`POST /api/v1/notifications/read-all`**

Marks all unread, non-expired notifications for the calling member as read in a single atomic database operation.

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "All notifications marked as read",
  "data": {
    "count": 5
  }
}
```

---

### 2.6 Delete Notification
**`DELETE /api/v1/notifications/:id`**

Deletes a notification belonging to the calling member.

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Notification deleted successfully"
}
```

---

## 3. Internal Domain Event Notifications

The `NotificationService` provides type-safe internal domain methods for system modules:

| Method | Trigger Event | Target Recipient | Channel |
|---|---|---|---|
| `notifyAttendanceMarked` | Successful attendance marking | Student Membership | `IN_APP` |
| `notifyCorrectionRequested` | Student submits correction | Course Teachers / Reviewers | `IN_APP` |
| `notifyCorrectionDecision` | Teacher approves/rejects correction | Student Membership | `IN_APP` |
| `notifySecurityEvent` | Security anomalies (e.g. multi-device logins, biometric tampering) | User / Admins | `IN_APP` |
| `notifyAcademicAnnouncement` | Institutional academic broadcasts | All Class/Section Members | `IN_APP` |
