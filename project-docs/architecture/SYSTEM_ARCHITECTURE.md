# SmartAI 2.0 — System Architecture & Modular Monolith Specification

**Document Version:** 2.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Architecture Style:** Multi-Tenant Modular Monolith with Decoupled AI Microservice  
**Infrastructure Cost:** $0.00 (Self-contained Local / Open-Source Execution)  

---

## 1. High-Level Architecture Topology

SmartAI 2.0 is designed as a **Modular Monolith** for business logic, persistence, and real-time state, paired with a specialized **Python Computer Vision Microservice** for biometric inference.

```
                          ┌───────────────────────────────────────────────┐
                          │          Client Applications (SPA)            │
                          │   React 18 + TypeScript + Vite + Tailwind     │
                          │  Webcam API + HTML5 Geolocation + QR Scanner  │
                          └──────────────────────┬────────────────────────┘
                                                 │
                               HTTPS REST (Zod)  │ WSS (Socket.IO)
                                                 ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                              Node.js Express Modular Monolith API                               │
│                                  (TypeScript, Port 5000/5001)                                   │
├─────────────────────────────────────────────────────────────────────────────────────────────────┤
│  [HTTP & Security Ingress Layer]                                                                │
│   - Helmet, Strict CORS, Request Logging (Duration & Status Code)                               │
│   - Rate Limiting (Check-in endpoint throttles)                                                 │
│   - JWT Authentication & RBAC Authorization Middleware                                          │
│   - Multi-Tenant Context Interceptor (`x-institution-id` validation)                            │
├─────────────────────────────────────────────────────────────────────────────────────────────────┤
│  [Modular Monolith Domain Modules]                                                              │
│  ┌──────────────────────┬──────────────────────┬──────────────────────┬──────────────────────┐  │
│  │ 1. Identity & IAM    │ 2. Tenant Management │ 3. Academic Engine   │ 4. Biometric Hub     │  │
│  │ - Universal Users    │ - Institutions       │ - Depts & Programs   │ - Consent Lifecycle  │  │
│  │ - Multi-Memberships  │ - Custom Roles       │ - Semesters & Batches│ - AES-256 Vector Bus │  │
│  │ - Role-Permissions   │ - Tenant Configs     │ - Course Offerings   │ - Erasure Purge      │  │
│  ├──────────────────────┼──────────────────────┼──────────────────────┼──────────────────────┤  │
│  │ 5. Session Engine    │ 6. Attendance Engine │ 7. Real-Time Gateway │ 8. Analytics & Audit │  │
│  │ - Geofence Anchor    │ - Multi-Mode Check-in│ - Socket.IO Rooms    │ - Defaulter Engine   │  │
│  │ - Dynamic QR TOTP    │ - GPS Validation     │ - Teacher Live Roster│ - Immutable Audit Log│  │
│  │ - Auto-Expiry Worker │ - Duplicate Guards   │ - Broadcast Alerts   │ - PDF Export Service │  │
│  └──────────────────────┴──────────────────────┴──────────────────────┴──────────────────────┘  │
├─────────────────────────────────────────────────────────────────────────────────────────────────┤
│  [Data Access & Integrity Layer]                                                                │
│   - Prisma ORM with Multi-Tenant Extensions (Automatic `institutionId` filter injection)        │
│   - Compound Foreign Keys enforcing relational integrity across tenants                         │
└────────────────────────────────┬───────────────────────────────┬────────────────────────────────┘
                                 │ SQL Pool                      │ Internal Loopback / mTLS
                                 ▼                               ▼
                 ┌───────────────────────────────┐ ┌───────────────────────────────┐
                 │    PostgreSQL 16+ Database    │ │   Python FastAPI AI Service   │
                 │   - Multi-Tenant Schema       │ │         (Port 8000)           │
                 │   - 18 Normalized Tables      │ │ - Face Presence Verification  │
                 │   - Composite & Covering B-Trees│ - 2-Tier Anti-Spoof Liveness  │
                 │   - Encrypted Vector Profiles │ │ - FaceNet Biometric Inference │
                 │   - Immutable Audit Logs      │ │ - Cosine Similarity Metric    │
                 └───────────────────────────────┘ └───────────────────────────────┘
```

---

## 2. Multi-Tenant Role-Based Access Control (4-Tier RBAC)

SmartAI 2.0 enforces role authorization on the backend at the route, controller, and query layer:

```mermaid
flowchart TD
    SA["Super Admin (Platform Level)"]
    IA["Institution Admin (Tenant Level)"]
    T["Teacher (Course Level)"]
    S["Student (Class Level)"]

    SA -->|Manages| Institutions["All Institutions & System Health"]
    IA -->|Configures| Depts["Departments, Programs, Faculty & Students"]
    T -->|Conducts| Sessions["Class Sessions, Dynamic QR & Live Rosters"]
    S -->|Performs| CheckIn["Biometric Consent, GPS Check-in & History"]
```

### Authorization Matrix

| Domain Capability | Super Admin | Institution Admin | Teacher | Student |
|---|---|---|---|---|
| **Onboard New Institution** | ✅ Full | ❌ None | ❌ None | ❌ None |
| **Manage Departments & Programs**| ❌ None | ✅ Full | ❌ Read Only | ❌ Read Only |
| **Manage Faculty & Students** | ❌ None | ✅ Full | ❌ Read Only | ❌ None |
| **Start Attendance Session** | ❌ None | ❌ None | ✅ Assigned Courses | ❌ None |
| **Manual Roster Override** | ❌ None | ✅ Override | ✅ Assigned Courses | ❌ None |
| **Live Attendance Monitoring** | ❌ None | ✅ Observability | ✅ Real-time | ❌ Personal Only |
| **Biometric Enrollment / Purge** | ❌ None | ✅ Admin Reset | ❌ None | ✅ Self-Service |
| **Mark Attendance (GPS + Face)** | ❌ None | ❌ None | ❌ None | ✅ Self (Enrolled) |
| **File Correction Request** | ❌ None | ❌ None | ❌ None | ✅ Self |
| **Inspect System Audit Logs** | ✅ Global | ✅ Tenant-scoped | ❌ None | ❌ None |

---

## 3. Communication Protocols & Security Layers

| Bus / Interface | Protocol | Encryption / Auth | Payload Type |
|---|---|---|---|
| **Browser $\to$ Backend** | HTTPS / REST | Bearer JWT + `x-institution-id` | JSON & Base64 ephemeral frame |
| **Browser $\leftrightarrow$ Backend** | WebSocket (Socket.IO) | JWT Handshake Auth | Bi-directional JSON events |
| **Backend $\leftrightarrow$ Database** | TCP / Native PostgreSQL wire | SCRAM-SHA-256 + SSL | Binary SQL protocol via Prisma |
| **Backend $\to$ AI Service** | Internal HTTP Loopback | `X-Internal-Secret` Header | JSON `{ image, stored_vector }` |

---

## 5. Phase 3 Backend Modular Monolith Implementation

Phase 3 establishes the core backend runtime structure within `apps/backend/src`:

```
apps/backend/src/
├── config/                  # Environment validation & database configuration
│   ├── env.ts               # Centralized Zod schema validation for process.env
│   └── database.ts          # PrismaClient singleton with dynamic connection routing
├── lib/                     # Cryptography, logging, and infrastructure utilities
│   ├── password.ts          # Argon2id hashing & timing-safe password verification
│   ├── jwt.ts               # HS256 access tokens & opaque 32-byte refresh token generator
│   ├── prisma.ts            # Prisma client instance re-export
│   └── logger.ts            # Structured console and application logger
├── middleware/              # Global and route-level defense-in-depth middleware
│   ├── authenticate.ts      # Bearer JWT verification and user identity extraction
│   ├── authorize.ts         # requireInstitutionMembership & requirePermission guards
│   ├── request-context.ts   # requestId generation & x-institution-id header binding
│   ├── validate.ts          # Zod schema request body, query, and params validator
│   └── error-handler.ts     # Global structured JSON exception formatter
├── modules/                 # Domain-driven modular monolith boundaries
│   ├── auth/                # Identity, session tokens, rotation, login/register/logout
│   │   ├── auth.types.ts
│   │   ├── auth.validation.ts
│   │   ├── auth.repository.ts
│   │   ├── auth.service.ts
│   │   ├── auth.controller.ts
│   │   └── auth.routes.ts
│   └── users/               # User profiles, tenant contexts, permission checks
│       └── users.routes.ts
├── types/                   # Express request & system type augmentations
│   └── express.d.ts         # Extended Request interface with user, context, institutionId
├── app.ts                   # Express application setup, security middlewares & route mounting
└── server.ts                # Server startup lifecycle, connection warmup & graceful shutdown
```

### 5.1 Backend Security & Runtime Characteristics
1. **Principle of Least Privilege Database Role:**
   - Production backend connects via `smartai_app_runtime` (a non-superuser `LOGIN` role).
   - Inherits CRUD operations on domain tables via `smartai_app_user`.
   - Denied access to platform administration group (`smartai_platform_admin`) and internal cryptographic storage (`smartai_internal.system_secrets`).
2. **Stateless Scalable Sessions:**
   - 15-minute JWT access tokens authenticated statelessly without database round-trips for standard reads.
   - 7-day opaque refresh tokens with atomic database rotation and cryptographic token family replay attack defense.
3. **Decoupled Multi-Tenant Identity:**
   - Global `User` table holds identity and Argon2id hash.
   - Tenant membership and authorization resolved via `InstitutionMembership` and `RolePermission` models.


The check-in engine executes four sequential cryptographic and geometric gates:

```
[Student Check-In Request] { sessionId, studentLat, studentLng, liveFrameBase64 }
         │
         ▼
[Gate 1: Session Window & Enrollment Gate]
 - Is session status == 'ACTIVE'?
 - Is start_time <= NOW() <= end_time?
 - Is student enrolled in this session's class_section?
 - Does student already have an attendance_records entry? (Instant reject if duplicate)
         │ Passed
         ▼
[Gate 2: Haversine Geofence Gate]
 - Calculate spherical geodesic distance between student (lat, lng) and classroom (lat, lng)
 - Distance <= (session.radius_meters + session.tolerance_meters)
 - If out-of-range: Log failed verification_attempt ("OUT_OF_GEOFENCE") and reject
         │ Passed
         ▼
[Gate 3: Liveness & Anti-Spoofing Gate]
 - Send liveFrameBase64 to Python AI Microservice
 - Run face detection (`enforce_detection=True`)
 - Execute texture / frequency analysis (detect screen glare, paper edges, replay attacks)
 - If liveness_score < 0.75: Log failed verification_attempt ("LIVENESS_FAILED") and reject
         │ Passed
         ▼
[Gate 4: Biometric Vector Cosine Distance Gate]
 - Decrypt student's active `biometric_profiles` vector from PostgreSQL (AES-256-GCM)
 - Python service computes 128-d live embedding and calculates Cosine Distance
 - If Cosine Distance <= 0.40: MATCH CONFIRMED
         │ Passed
         ▼
[Gate 5: Atomic Transaction Commit & Live Socket Broadcast]
 - Insert `attendance_records` (Status: PRESENT, Method: BIOMETRIC_GPS)
 - Insert `verification_attempts` (is_success: true)
 - Increment `attendance_sessions.total_present`
 - Emit Socket.IO event `attendance:marked` to Teacher's session room
```
