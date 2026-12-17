# SmartAI 2.0 — Institution Management API Specification

## 1. Overview & Architecture

The Institution Management module provides administrative capabilities for provisioning, configuring, suspending, and monitoring higher education institutions within SmartAI 2.0's multi-tenant architecture.

### Key Architectural Tenets:
1. **Multi-Tenant Segregation**: Institutions serve as the top-level isolation boundary for all academic programs, curricula, classrooms, attendance sessions, and student data.
2. **Super Administrator Exclusivity**: Platform-level lifecycle actions (creating institutions, listing all institutions across the platform, activating, or suspending institutions) are strictly restricted to Super Administrators.
3. **Institutional Self-Management**: Institution Administrators possess delegated authority to view their own institution details, update profiles (address, contact, timezone), customize operational settings (geofence radius, default session durations, attendance thresholds, allowed verification methods), and view aggregate statistics.
4. **Suspension Access Enforcement**: Suspending an institution (`isActive = false`) immediately denies non-super-admin institutional members access to any tenant-scoped APIs with `403 Forbidden` (`INSTITUTION_SUSPENDED`).
5. **Automatic Role Seeding**: Creating an institution automatically provisions standard roles (`INSTITUTION_ADMIN`, `TEACHER`, `STUDENT`) pre-configured with their respective system permissions.

---

## 2. API Endpoints

### 2.1 Create Institution
**`POST /api/v1/institutions`**

Requires: Global `SUPER_ADMIN` privileges.

#### Request Body
```json
{
  "name": "Apex Institute of Technology",
  "code": "AIT",
  "slug": "apex-tech",
  "emailDomain": "apex.edu",
  "logoUrl": "https://cdn.apex.edu/assets/logo.png",
  "address": "Electronic City Phase 1",
  "city": "Bangalore",
  "state": "Karnataka",
  "country": "India",
  "timezone": "Asia/Kolkata",
  "settings": {
    "default_geofence_radius": 35.0,
    "default_session_duration_minutes": 45,
    "attendance_threshold_percentage": 75.0,
    "allowed_methods": ["BIOMETRIC_GPS", "DYNAMIC_QR", "MANUAL"]
  }
}
```

#### Response (`201 Created`)
```json
{
  "success": true,
  "message": "Institution created successfully",
  "data": {
    "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
    "name": "Apex Institute of Technology",
    "code": "AIT",
    "slug": "apex-tech",
    "emailDomain": "apex.edu",
    "logoUrl": "https://cdn.apex.edu/assets/logo.png",
    "address": "Electronic City Phase 1",
    "city": "Bangalore",
    "state": "Karnataka",
    "country": "India",
    "timezone": "Asia/Kolkata",
    "isActive": true,
    "settings": {
      "default_geofence_radius": 35.0,
      "default_session_duration_minutes": 45,
      "attendance_threshold_percentage": 75.0,
      "allowed_methods": ["BIOMETRIC_GPS", "DYNAMIC_QR", "MANUAL"]
    },
    "createdAt": "2026-11-19T13:45:00.000Z",
    "updatedAt": "2026-11-19T13:45:00.000Z"
  }
}
```

---

### 2.2 List Platform Institutions
**`GET /api/v1/institutions`**

Requires: Global `SUPER_ADMIN` privileges.

#### Query Parameters
| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `page` | Integer | No | `1` | Page number |
| `limit` | Integer | No | `20` | Results per page |
| `search` | String | No | - | Filter by name, code, or slug |
| `isActive` | Boolean | No | - | Filter by active/suspended status |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
      "name": "Apex Institute of Technology",
      "code": "AIT",
      "slug": "apex-tech",
      "city": "Bangalore",
      "isActive": true,
      "_count": {
        "memberships": 1420
      }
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

### 2.3 View Institution Details
**`GET /api/v1/institutions/:id`**

Requires: Global `SUPER_ADMIN` or member of the requested institution.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
    "name": "Apex Institute of Technology",
    "code": "AIT",
    "slug": "apex-tech",
    "emailDomain": "apex.edu",
    "city": "Bangalore",
    "state": "Karnataka",
    "country": "India",
    "timezone": "Asia/Kolkata",
    "isActive": true,
    "settings": {
      "default_geofence_radius": 35.0,
      "default_session_duration_minutes": 45,
      "attendance_threshold_percentage": 75.0,
      "allowed_methods": ["BIOMETRIC_GPS", "DYNAMIC_QR", "MANUAL"]
    },
    "_count": {
      "memberships": 1420,
      "departments": 8,
      "programs": 14,
      "classSections": 42,
      "classrooms": 28,
      "subjectOfferings": 86,
      "attendanceSessions": 1250
    }
  }
}
```

---

### 2.4 Update Institution Profile & Settings
**`PATCH /api/v1/institutions/:id`**

Requires: Global `SUPER_ADMIN` or Institution Admin of the target institution.

#### Request Body
```json
{
  "city": "Bengaluru Tech City",
  "settings": {
    "default_geofence_radius": 40.0,
    "default_session_duration_minutes": 50
  }
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Institution updated successfully",
  "data": {
    "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
    "city": "Bengaluru Tech City"
  }
}
```

---

### 2.5 Activate or Suspend Institution
**`PATCH /api/v1/institutions/:id/status`**

Requires: Global `SUPER_ADMIN` privileges.

#### Request Body
```json
{
  "isActive": false,
  "reason": "Administrative suspension pending compliance audit"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Institution suspended successfully",
  "data": {
    "id": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
    "isActive": false
  }
}
```

---

### 2.6 View Institution Statistics
**`GET /api/v1/institutions/:id/stats`**

Requires: Global `SUPER_ADMIN` or Institution Admin of the target institution.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "institutionId": "c3e986d7-62a2-4a0b-9366-26e7a46f9011",
    "memberships": {
      "total": 1420,
      "active": 1380,
      "pending": 25,
      "suspended": 10,
      "archived": 5
    },
    "academic": {
      "departments": 8,
      "programs": 14,
      "classSections": 42,
      "classrooms": 28,
      "subjectOfferings": 86
    },
    "attendance": {
      "sessions": 1250,
      "records": 48200
    }
  }
}
```
