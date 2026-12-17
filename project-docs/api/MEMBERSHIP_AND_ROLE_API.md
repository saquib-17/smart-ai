# SmartAI 2.0 — Membership & Role Management API Specification

## 1. Overview & Architecture

The Membership and Role Management modules govern identity affiliation, role assignment, permissions introspection, and concurrency-protected lifecycle operations within SmartAI 2.0.

### Key Architectural Tenets:
1. **Pessimistic Locking & Last-Active-Admin Protection**:
   Demoting, suspending, or archiving the last remaining active administrator within an institution is permanently forbidden. The backend executes a pessimistic row lock (`SELECT ... FOR UPDATE OF m`) within a serialized database transaction over all active administrator rows before completing any state change. Concurrent attempts race safely, deterministically yielding one surviving admin (`409 Conflict`).
2. **Self-Role Modification Defense**:
   Administrators cannot alter their own assigned role (`CANNOT_MODIFY_OWN_ROLE`). Role reassignments must be executed by another authorized administrator.
3. **Privilege Escalation Prevention**:
   An administrator cannot assign roles carrying permissions they do not possess (`PRIVILEGE_ESCALATION_FORBIDDEN`), nor assign platform-level `SUPER_ADMIN` credentials.
4. **Tenant Isolation & Cross-Tenant Role Rejection**:
   Roles scoped to Institution A cannot be bound to memberships in Institution B. This boundary is enforced by both service layer validations and the PostgreSQL trigger `trg_check_membership_role_tenant`.

---

## 2. Membership API Endpoints

Base path: `/api/v1/memberships`

### 2.1 Add User to Institution
**`POST /api/v1/memberships`**

Provisions a membership for an existing user within the institution.

- **Required Permission**: `MEMBERSHIPS_MANAGE`
- **Required Header**: `x-institution-id`

#### Request Body
```json
{
  "userId": "e81d830f-b0f2-4911-a894-3a5647565eb6",
  "roleId": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
  "status": "ACTIVE"
}
```

#### Response (`201 Created`)
```json
{
  "success": true,
  "message": "User membership created successfully",
  "data": {
    "id": "31b262a0-c3d3-43ce-b371-5079a4faee21",
    "userId": "e81d830f-b0f2-4911-a894-3a5647565eb6",
    "institutionId": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
    "roleId": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
    "status": "ACTIVE",
    "joinedAt": "2026-11-19T14:30:00.000Z",
    "createdAt": "2026-11-19T14:30:00.000Z",
    "user": {
      "id": "e81d830f-b0f2-4911-a894-3a5647565eb6",
      "email": "alex.rivera@apex.edu",
      "firstName": "Alex",
      "lastName": "Rivera"
    },
    "role": {
      "id": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
      "code": "STUDENT",
      "name": "Student"
    }
  }
}
```

#### Error Responses
- `409 Conflict`: `MEMBERSHIP_ALREADY_EXISTS` — The user is already affiliated with this institution.
- `400 Bad Request`: `INVALID_ROLE_FOR_INSTITUTION` — Role does not exist or belongs to another institution.
- `404 Not Found`: `USER_NOT_FOUND` — The target user does not exist in the system.

---

### 2.2 List Memberships
**`GET /api/v1/memberships`**

Lists memberships within the active institution.

- **Required Permission**: `MEMBERSHIPS_VIEW`
- **Required Header**: `x-institution-id`

#### Query Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `page` | Integer | No | Page number (default: 1) |
| `limit` | Integer | No | Page limit (default: 20) |
| `status` | String | No | Filter by: `PENDING`, `ACTIVE`, `SUSPENDED`, `ARCHIVED` |
| `roleId` | UUID | No | Filter by role |
| `userId` | UUID | No | Filter by user |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "31b262a0-c3d3-43ce-b371-5079a4faee21",
      "userId": "e81d830f-b0f2-4911-a894-3a5647565eb6",
      "institutionId": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
      "roleId": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
      "status": "ACTIVE",
      "user": {
        "id": "e81d830f-b0f2-4911-a894-3a5647565eb6",
        "email": "alex.rivera@apex.edu",
        "firstName": "Alex",
        "lastName": "Rivera"
      },
      "role": {
        "id": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
        "code": "STUDENT",
        "name": "Student"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "pages": 1
  }
}
```

---

### 2.3 Change Membership Role
**`PATCH /api/v1/memberships/:id/role`**

Reassigns the role for an institutional membership.

- **Required Permission**: `ROLES_ASSIGN`
- **Required Header**: `x-institution-id`

#### Request Body
```json
{
  "roleId": "7f8b91a2-3456-4b89-a012-ce56789abcde"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Membership role updated successfully",
  "data": {
    "id": "31b262a0-c3d3-43ce-b371-5079a4faee21",
    "roleId": "7f8b91a2-3456-4b89-a012-ce56789abcde",
    "role": {
      "id": "7f8b91a2-3456-4b89-a012-ce56789abcde",
      "code": "TEACHER",
      "name": "Teacher"
    }
  }
}
```

#### Error Responses
- `400 Bad Request`: `CANNOT_MODIFY_OWN_ROLE` — An administrator attempted to change their own role.
- `403 Forbidden`: `PRIVILEGE_ESCALATION_FORBIDDEN` — Caller lacks the permissions granted by the target role.
- `409 Conflict`: `CANNOT_DEMOTE_LAST_ADMIN` — Attempting to demote the sole active administrator.

---

### 2.4 Update Membership Status
**`PATCH /api/v1/memberships/:id/status`**

Transitions membership state (`ACTIVE`, `SUSPENDED`, `ARCHIVED`).

- **Required Permission**: `MEMBERSHIPS_MANAGE`
- **Required Header**: `x-institution-id`

#### Request Body
```json
{
  "status": "SUSPENDED",
  "reason": "Administrative policy violation investigation"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Membership status updated to SUSPENDED",
  "data": {
    "id": "31b262a0-c3d3-43ce-b371-5079a4faee21",
    "status": "SUSPENDED",
    "updatedAt": "2026-11-19T14:40:00.000Z"
  }
}
```

#### Error Responses
- `409 Conflict`:
  - `CANNOT_SUSPEND_LAST_ADMIN`: Attempting to suspend the sole active administrator.
  - `CANNOT_ARCHIVE_LAST_ADMIN`: Attempting to archive the sole active administrator.
- `403 Forbidden`: `CANNOT_CHANGE_SUPER_ADMIN_STATUS` — Super administrator memberships cannot be modified via standard membership endpoints.

---

## 3. Role & Permission API Endpoints

Base path: `/api/v1/roles`

### 3.1 List Available Roles
**`GET /api/v1/roles`**

Retrieves system roles and institution-scoped custom roles available for assignment.

- **Required Permission**: `ROLES_VIEW`
- **Required Header**: `x-institution-id`

#### Query Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `scope` | String | No | Filter by: `SYSTEM` or `INSTITUTION` |
| `page` | Integer | No | Page number |
| `limit` | Integer | No | Page limit |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      "code": "INSTITUTION_ADMIN",
      "name": "Institution Administrator",
      "description": "Full administrative access within the institution",
      "scope": "SYSTEM",
      "institutionId": null,
      "isSystem": true,
      "permissionsCount": 24
    },
    {
      "id": "c2b3a4d5-e6f7-4b8c-9d0e-1f2a3b4c5d6e",
      "code": "TEACHER",
      "name": "Teacher",
      "description": "Faculty role for session management and attendance tracking",
      "scope": "SYSTEM",
      "institutionId": null,
      "isSystem": true,
      "permissionsCount": 12
    },
    {
      "id": "d3c4b5a6-e7f8-4c9d-0e1f-2a3b4c5d6e7f",
      "code": "STUDENT",
      "name": "Student",
      "description": "Student role for attendance verification",
      "scope": "SYSTEM",
      "institutionId": null,
      "isSystem": true,
      "permissionsCount": 4
    }
  ]
}
```

---

### 3.2 List System Permissions Catalog
**`GET /api/v1/roles/permissions`**

Returns the exhaustive catalog of granular permissions grouped by module.

- **Required Permission**: `ROLES_VIEW`
- **Required Header**: `x-institution-id`

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "11111111-2222-3333-4444-555555555555",
      "key": "USERS_VIEW",
      "name": "View Users",
      "description": "Allows viewing institution users and user profiles",
      "module": "USERS"
    },
    {
      "id": "22222222-3333-4444-5555-666666666666",
      "key": "USERS_MANAGE",
      "name": "Manage Users",
      "description": "Allows updating institution user profiles",
      "module": "USERS"
    },
    {
      "id": "33333333-4444-5555-6666-777777777777",
      "key": "MEMBERSHIPS_VIEW",
      "name": "View Memberships",
      "description": "Allows listing and viewing institutional memberships",
      "module": "MEMBERSHIPS"
    },
    {
      "id": "44444444-5555-6666-7777-888888888888",
      "key": "MEMBERSHIPS_MANAGE",
      "name": "Manage Memberships",
      "description": "Allows creating, activating, suspending, and archiving memberships",
      "module": "MEMBERSHIPS"
    },
    {
      "id": "55555555-6666-7777-8888-999999999999",
      "key": "ROLES_VIEW",
      "name": "View Roles",
      "description": "Allows viewing available roles and permissions",
      "module": "ROLES"
    },
    {
      "id": "66666666-7777-8888-9999-000000000000",
      "key": "ROLES_ASSIGN",
      "name": "Assign Roles",
      "description": "Allows reassigning membership roles",
      "module": "ROLES"
    }
  ]
}
```

---

### 3.3 Get Role Details With Permissions
**`GET /api/v1/roles/:id`**

Fetches detailed role metadata along with its assigned permission set.

- **Required Permission**: `ROLES_VIEW`
- **Required Header**: `x-institution-id`

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "b1a2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    "code": "INSTITUTION_ADMIN",
    "name": "Institution Administrator",
    "description": "Full administrative access within the institution",
    "scope": "SYSTEM",
    "institutionId": null,
    "isSystem": true,
    "permissions": [
      {
        "id": "11111111-2222-3333-4444-555555555555",
        "key": "USERS_VIEW",
        "name": "View Users",
        "module": "USERS"
      },
      {
        "id": "22222222-3333-4444-5555-666666666666",
        "key": "USERS_MANAGE",
        "name": "Manage Users",
        "module": "USERS"
      },
      {
        "id": "66666666-7777-8888-9999-000000000000",
        "key": "ROLES_ASSIGN",
        "name": "Assign Roles",
        "module": "ROLES"
      }
    ]
  }
}
```

---

## 4. Concurrency & Integrity Assurance

| Threat / Race Condition | Defense Architecture | Enforcement Layer |
|---|---|---|
| **Simultaneous Last Admin Demotion** | `SELECT ... FOR UPDATE OF m` row lock on all active admins during demotion transaction | PostgreSQL Row-Level Lock + Transaction Rollback (`409 Conflict`) |
| **Simultaneous Last Admin Suspension** | `lockAndCountActiveAdmins` with lock acquisition before status write | Database Serialized Evaluation (`409 Conflict`) |
| **Rogue Admin Self-Elevation** | `CANNOT_MODIFY_OWN_ROLE` check in `MembershipService.changeMembershipRole` | Application Guard (`400 Bad Request`) |
| **Privilege Escalation** | Set intersection check between actor's permissions and target role permissions | Application Guard (`403 Forbidden`) |
| **Cross-Tenant Role Bleed** | Foreign key checks + PostgreSQL trigger `trg_check_membership_role_tenant` | Application Validation + Database Trigger (`400 / 500 Violation`) |
