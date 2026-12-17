# SmartAI 2.0 — User Management API Specification

## 1. Overview & Architecture

The User Management module provides administrative capabilities for searching, inspecting, and maintaining user profiles within institutional boundaries in SmartAI 2.0.

### Key Architectural Tenets:
1. **Safe Serialization**: User responses strictly utilize `SAFE_USER_SELECT` at the database query projection layer. Sensitive fields such as `passwordHash`, `refreshToken`, and reset tokens are **never** queried from the database or included in serialization payloads.
2. **Tenant Scoping & Isolation**: An institutional administrator can only query, view, and modify users who hold a membership within their authorized institution context (`x-institution-id`). Super Administrators retain global visibility.
3. **Restricted Profile Field Updates**: Only operational identity fields (`firstName`, `lastName`, `phone`, `avatarUrl`) are modifiable via administrative profile updates. Email, system IDs, timestamps, and credential states are protected from direct administrative tampering.
4. **Auditability**: Administrative modifications to user profiles generate structured audit log entries (`AuditAction.UPDATE`) capturing tenant context, actor ID, and changed field sets.

---

## 2. API Endpoints

### 2.1 List Institution Users
**`GET /api/v1/users`**

Retrieves a paginated list of users belonging to the active institution context.

- **Required Permission**: `USERS_VIEW` (or `SUPER_ADMIN`)
- **Required Header**: `x-institution-id` (unless calling as global `SUPER_ADMIN`)

#### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Page number |
| `limit` | Integer | No | `20` | Results per page (max 100) |
| `search` | String | No | - | Case-insensitive substring search matching `firstName`, `lastName`, or `email` |
| `roleId` | UUID | No | - | Filter users assigned to a specific role |
| `status` | String | No | - | Filter by membership status: `PENDING`, `ACTIVE`, `SUSPENDED`, `ARCHIVED` |

#### Request Example
```http
GET /api/v1/users?search=alex&status=ACTIVE&page=1&limit=10 HTTP/1.1
Host: api.smartai.local
Authorization: Bearer <ADMIN_JWT_TOKEN>
x-institution-id: c3e986d7-62a2-4a0b-9366-26e7a46f9011
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "e81d830f-b0f2-4911-a894-3a5647565eb6",
      "email": "alex.rivera@apex.edu",
      "firstName": "Alex",
      "lastName": "Rivera",
      "phone": "+1-555-0199",
      "avatarUrl": "https://cdn.apex.edu/avatars/alex.png",
      "isActive": true,
      "createdAt": "2026-11-19T10:00:00.000Z",
      "memberships": [
        {
          "id": "31b262a0-c3d3-43ce-b371-5079a4faee21",
          "institutionId": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
          "status": "ACTIVE",
          "role": {
            "id": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
            "code": "STUDENT",
            "name": "Student"
          }
        }
      ]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "pages": 1
  }
}
```

---

### 2.2 Get User Details
**`GET /api/v1/users/:id`**

Fetches detailed information for a specific user. Institutional administrators may only inspect users affiliated with their institution.

- **Required Permission**: `USERS_VIEW` (or `SUPER_ADMIN`)
- **Required Header**: `x-institution-id` (unless calling as global `SUPER_ADMIN`)

#### URL Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | UUID | Yes | Target user identifier |

#### Request Example
```http
GET /api/v1/users/e81d830f-b0f2-4911-a894-3a5647565eb6 HTTP/1.1
Host: api.smartai.local
Authorization: Bearer <ADMIN_JWT_TOKEN>
x-institution-id: c3e986d7-62a2-4a0b-9366-26e7a46f9011
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "e81d830f-b0f2-4911-a894-3a5647565eb6",
    "email": "alex.rivera@apex.edu",
    "firstName": "Alex",
    "lastName": "Rivera",
    "phone": "+1-555-0199",
    "avatarUrl": "https://cdn.apex.edu/avatars/alex.png",
    "isActive": true,
    "createdAt": "2026-11-19T10:00:00.000Z",
    "updatedAt": "2026-11-19T12:00:00.000Z",
    "memberships": [
      {
        "id": "31b262a0-c3d3-43ce-b371-5079a4faee21",
        "institutionId": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
        "status": "ACTIVE",
        "role": {
          "id": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
          "code": "STUDENT",
          "name": "Student"
        },
        "institution": {
          "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
          "name": "Apex Institute of Technology",
          "code": "AIT"
        }
      }
    ]
  }
}
```

#### Error Responses
- `404 Not Found`: Target user does not exist or has no membership in the active institution context (`USER_NOT_FOUND`).
- `403 Forbidden`: Caller lacks `USERS_VIEW` permission or is attempting cross-tenant access.

---

### 2.3 Get User Memberships
**`GET /api/v1/users/:id/memberships`**

Retrieves all institutional memberships for a specified user. Institutional administrators are filtered to view memberships relevant to their tenant scope.

- **Required Permission**: `USERS_VIEW` (or `SUPER_ADMIN`)
- **Required Header**: `x-institution-id` (unless calling as global `SUPER_ADMIN`)

#### Request Example
```http
GET /api/v1/users/e81d830f-b0f2-4911-a894-3a5647565eb6/memberships HTTP/1.1
Host: api.smartai.local
Authorization: Bearer <ADMIN_JWT_TOKEN>
x-institution-id: c3e986d7-62a2-4a0b-9366-26e7a46f9011
```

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
      "joinedAt": "2026-11-19T10:00:00.000Z",
      "createdAt": "2026-11-19T10:00:00.000Z",
      "role": {
        "id": "4d7831f2-1132-4261-9cfa-bb949663d2e1",
        "name": "Student",
        "code": "STUDENT"
      },
      "institution": {
        "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
        "name": "Apex Institute of Technology",
        "code": "AIT"
      }
    }
  ]
}
```

---

### 2.4 Update Permitted User Profile
**`PATCH /api/v1/users/:id`**

Updates permitted profile attributes for a user within the institution.

- **Required Permission**: `USERS_MANAGE` (or `SUPER_ADMIN`)
- **Required Header**: `x-institution-id` (unless calling as global `SUPER_ADMIN`)

#### URL Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | UUID | Yes | Target user identifier |

#### Request Body
At least one field must be provided. Unspecified fields remain unchanged.
```json
{
  "firstName": "Alexander",
  "lastName": "Rivera-Smith",
  "phone": "+1-555-0922",
  "avatarUrl": "https://cdn.apex.edu/avatars/alex-v2.png"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "User profile updated successfully",
  "data": {
    "id": "e81d830f-b0f2-4911-a894-3a5647565eb6",
    "email": "alex.rivera@apex.edu",
    "firstName": "Alexander",
    "lastName": "Rivera-Smith",
    "phone": "+1-555-0922",
    "avatarUrl": "https://cdn.apex.edu/avatars/alex-v2.png",
    "isActive": true,
    "createdAt": "2026-11-19T10:00:00.000Z",
    "updatedAt": "2026-11-19T14:15:00.000Z"
  }
}
```

#### Error Responses
- `400 Bad Request`: Validation failure (e.g. invalid phone format, empty body, invalid URL).
- `403 Forbidden`:
  - `ACCESS_DENIED`: User does not belong to the administrator's institution.
  - Caller lacks `USERS_MANAGE` permission.
- `404 Not Found`: User does not exist (`USER_NOT_FOUND`).

---

## 3. Security & Multi-Tenancy Matrix

| Enforcement Point | Mechanism | Failure Mode |
|---|---|---|
| **Credential Exclusion** | Explicit Prisma select projection (`SAFE_USER_SELECT`) | Password hash is never loaded into memory |
| **Tenant Boundary** | Scoped `findUsersByInstitution` + Membership existence check in `UserService` | `403 Forbidden` (`ACCESS_DENIED`) on cross-tenant attempts |
| **Privilege Verification** | `requirePermission(USERS_VIEW)` and `requirePermission(USERS_MANAGE)` | `403 Forbidden` (`FORBIDDEN_INSUFFICIENT_PERMISSIONS`) |
| **Tamper Resistance** | Zod input schema whitelist | Modifying `email`, `role`, or `id` via `PATCH /users/:id` rejected with `400 Bad Request` |
