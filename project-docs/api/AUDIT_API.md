# SmartAI 2.0 — Audit Logging API Specification

## 1. Overview & Architecture

The Audit subsystem provides immutable, cryptographically disciplined logging of security-critical actions, state transitions, administrative modifications, and governance decisions across SmartAI 2.0 institutions.

### Key Architectural Tenets:
1. **Append-Only Immutability**:
   - The `audit_logs` table is strictly append-only.
   - Database trigger `trg_prevent_audit_log_modification` blocks all direct SQL `UPDATE` and `DELETE` operations at the engine level with `ImmutableAuditLogViolation`.
   - The public HTTP API exposes exclusively read-only endpoints (`GET`). There are zero create, update, or delete routes exposed over HTTP.
2. **Data Minimization & Sensitive Key Redaction**:
   - Both the application layer (`AuditService.sanitizeAuditPayload`) and database engine trigger `trg_check_audit_log_integrity` (invoking `fn_find_sensitive_json_key`) strictly forbid sensitive data (such as `password`, `hash`, `token`, `secret`, `nonce`, `embedding`, `apiKey`) from being persisted in `previous_state` or `new_state` JSON payloads.
3. **Institutional Scoping & RBAC**:
   - All audit logs are scoped by `institution_id`.
   - Access to audit logs requires the `AUDIT_LOG_READ` permission (typically reserved for institution compliance officers and system administrators).
   - Multi-tenant boundary checks prevent administrators of one institution from viewing audit trails of another institution.

---

## 2. API Endpoints

### 2.1 List Institutional Audit Logs
**`GET /api/v1/audit-logs`**

Requires: `AUDIT_LOG_READ` permission.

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
| `actorUserId` | UUID | No | - | Filter by the user ID of the actor |
| `actorMembershipId` | UUID | No | - | Filter by the membership ID of the actor |
| `action` | Enum | No | - | Filter by `CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `LOGOUT`, `STATUS_CHANGE`, `VERIFICATION` |
| `entityType` | String | No | - | Filter by entity (e.g. `attendance_records`, `attendance_correction_requests`, `biometric_consents`) |
| `entityId` | UUID | No | - | Filter by specific entity identifier |
| `requestId` | String | No | - | Trace all operations performed in a single HTTP request context |
| `startDate` | ISO Date | No | - | Filter entries created on or after date |
| `endDate` | ISO Date | No | - | Filter entries created on or before date |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "7b8e1a2f-3c4d-5e6f-7a8b-9c0d1e2f3a4b",
      "institutionId": "adc98509-26c7-405c-b07e-062c37e6b94c",
      "actorUserId": "u1a2b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
      "actorMembershipId": "t4e5d6c7-8b9a-0b1c-2d3e-4f5a6b7c8d9e",
      "action": "UPDATE",
      "entityType": "attendance_records",
      "entityId": "6c403332-9017-4861-ba1b-2ce3278832a8",
      "previousState": {
        "status": "ABSENT",
        "isManuallyMarked": false
      },
      "newState": {
        "status": "PRESENT",
        "isManuallyMarked": true,
        "correctionReason": "Verified physical attendance in lecture hall 101."
      },
      "requestId": "req_c91d8e27b",
      "ipAddress": "192.168.1.100",
      "userAgent": "Mozilla/5.0 ...",
      "actorUser": {
        "firstName": "Tom",
        "lastName": "Teacher",
        "email": "tom@university.edu"
      },
      "actorMembership": {
        "role": {
          "code": "TEACHER",
          "name": "Faculty Instructor"
        }
      },
      "createdAt": "2026-11-19T12:05:00.000Z"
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

### 2.2 Get Audit Log Entry By ID
**`GET /api/v1/audit-logs/:id`**

Requires: `AUDIT_LOG_READ` permission.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "7b8e1a2f-3c4d-5e6f-7a8b-9c0d1e2f3a4b",
    "institutionId": "adc98509-26c7-405c-b07e-062c37e6b94c",
    "actorUserId": "u1a2b3c4-5d6e-7f8a-9b0c-1d2e3f4a5b6c",
    "actorMembershipId": "t4e5d6c7-8b9a-0b1c-2d3e-4f5a6b7c8d9e",
    "action": "UPDATE",
    "entityType": "attendance_records",
    "entityId": "6c403332-9017-4861-ba1b-2ce3278832a8",
    "previousState": {
      "status": "ABSENT"
    },
    "newState": {
      "status": "PRESENT"
    },
    "requestId": "req_c91d8e27b",
    "ipAddress": "192.168.1.100",
    "userAgent": "Mozilla/5.0 ...",
    "actorUser": {
      "firstName": "Tom",
      "lastName": "Teacher",
      "email": "tom@university.edu"
    },
    "actorMembership": {
      "role": {
        "code": "TEACHER",
        "name": "Faculty Instructor"
      }
    },
    "createdAt": "2026-11-19T12:05:00.000Z"
  }
}
```

---

## 3. Internal Audit Service Methods

The `AuditService` is called internally across controllers and services via `auditService.log(entry, tx?)`:

```typescript
await auditService.log({
  institutionId: '...',
  actorUserId: '...',
  actorMembershipId: '...',
  action: AuditAction.UPDATE,
  entityType: 'attendance_records',
  entityId: '...',
  previousState: { status: 'ABSENT' },
  newState: { status: 'PRESENT' },
  requestId: req.context?.requestId,
  ipAddress: req.ip,
  userAgent: req.headers['user-agent'],
}, tx);
```

If a transaction (`tx`) is provided, the audit log entry is committed atomically alongside the primary entity mutation.
