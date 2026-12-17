# SmartAI 2.0 — Architecture Rebuild Strategy & Technical Blueprint

**Document Version:** 1.0.0  
**Date:** November 2026  
**Status:** Strategic Architecture Specification  
**Scope:** Greenfield Rebuild of Legacy SmartAI into a Multi-Tenant SaaS Platform  

---

## 1. Executive Summary & Project Mandate

SmartAI 2.0 is an enterprise-grade, multi-tenant, AI-powered attendance and classroom intelligence platform designed for universities, colleges, and higher educational institutions. It replaces the legacy prototype with a production-ready, SaaS-style modular monolith architecture.

### Core Objectives
1. **Academic Excellence & Coursework Rigor**: Compliant with MCA/B.Tech final-year software engineering requirements (clean architecture, full testability, formal requirements traceability).
2. **Placement & Portfolio Caliber**: Architected with modern industry standards (TypeScript strict mode, Prisma ORM, PostgreSQL, React 18+, Vite, shadcn/ui, Socket.IO, Docker).
3. **Zero-Budget Constraint**: All tools, runtimes, database systems, AI models, and infrastructure must run locally or on open-source, free-tier platforms without requiring paid APIs or third-party paid subscriptions.
4. **Security & Biometric Ethics**: Full adherence to biometric privacy principles (explicit consent, zero raw image persistence, encrypted template vectors, anti-spoofing liveness verification, and the right to biometric erasure).

---

## 2. Target Architecture

The platform follows a **Modular Monolith** pattern for business logic and real-time state, paired with a specialized **Microservice for AI Biometric Inference**.

```
                           ┌───────────────────────────────┐
                           │    Client Application (SPA)   │
                           │  React 18 + Vite + TypeScript │
                           │  Tailwind CSS + shadcn/ui     │
                           │  Webcam / HTML5 Geolocation   │
                           └───────────────┬───────────────┘
                                           │
                        HTTPS / REST (Zod) │ WSS / Socket.IO
                                           ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           Node.js Express Modular Monolith                       │
│                           (TypeScript Strict, Port 5000)                        │
├──────────────────────────────────────────────────────────────────────────────────┤
│  [API Gateway & Security Layer]                                                  │
│   - Helmet, CORS, Rate Limiting, Request Logging (Winston)                       │
│   - JWT Auth & RBAC Authorization Middleware (4-Tier)                            │
│   - Tenant Context Extraction (`x-institution-id` / JWT claim)                   │
├──────────────────────────────────────────────────────────────────────────────────┤
│  [Domain Modules]                                                                │
│   - Identity & Auth Module (Auth, Consent, Audit Logs)                           │
│   - Tenant & Academic Module (Institutions, Depts, Years, Semesters, Subjects)   │
│   - Session Engine (Geofencing, Dynamic QR Code Generator, Expirations)         │
│   - Attendance Module (Multi-method check-in: AI Face, Dynamic QR, Manual)       │
│   - Real-Time Monitoring Module (Socket.IO Room Orchestration)                   │
│   - Analytics & Reporting Module (Attendance Trends, Defaulter Alerts, PDF)      │
├──────────────────────────────────────────────────────────────────────────────────┤
│  [Data Access Layer]                                                             │
│   - Prisma ORM (Type-Safe Client with Multi-Tenant Query Extensions)             │
└───────────────────────┬──────────────────────────────────┬───────────────────────┘
                        │ SQL                              │ Internal HTTP / mTLS
                        ▼                                  ▼
           ┌────────────────────────┐         ┌────────────────────────┐
           │ PostgreSQL 16 Database │         │ Python AI Service      │
           │ (Multi-Tenant Schema)  │         │ (FastAPI, Port 8000)   │
           │ - Users & Roles        │         │ - Strict Face Detection│
           │ - Academic Structure   │         │ - Anti-Spoof Liveness  │
           │ - Attendance & Sessions│         │ - FaceNet Embedding    │
           │ - Vector Templates     │         │ - Cosine Distance Match│
           └────────────────────────┘         └────────────────────────┘
```

---

## 3. Multi-Tenancy & RBAC Domain Modeling

### 3.1 Multi-Tenancy Strategy
SmartAI 2.0 implements **Row-Level Discriminator Multi-Tenancy**:
- Every institution-owned entity carries an indexed `institutionId` foreign key.
- A Prisma Client extension automatically enforces `institutionId` filtering across all queries based on the authenticated request context, preventing cross-tenant data leaks.
- Global Super Admins can query cross-tenant metrics for platform administration.

### 3.2 4-Tier Role-Based Access Control (RBAC)

| Role | Scope | Key Permissions & Responsibilities |
|---|---|---|
| **Super Admin** | Platform-wide | Onboard new institutions, manage institution admins, inspect global audit logs, monitor system health. |
| **Institution Admin** | Tenant-wide | Configure institution branding, departments, academic years, semesters, subjects, classes/sections, teachers, students, and global institution policies (e.g. geofence defaults). |
| **Teacher** | Assigned Courses | Create and manage attendance sessions (GPS, Face, QR), view real-time live attendance rosters, execute manual overrides, export grade/attendance reports. |
| **Student** | Enrolled Classes | Review enrolled subjects, provide biometric consent, enroll face vectors, check-in to active sessions (GPS + Liveness + Face or Dynamic QR), view attendance records and defaulter warnings. |

### 3.3 Relational Domain Schema (Prisma / PostgreSQL)

```
[Institution] (Tenant Root)
  │
  ├── [Department]
  │     └── [Subject] (Course)
  │
  ├── [AcademicYear]
  │     └── [Semester]
  │           └── [Section/Batch] ── [StudentEnrollment] ── [User (Student)]
  │
  ├── [User] (SuperAdmin, InstitutionAdmin, Teacher, Student)
  │     ├── [BiometricConsent]
  │     ├── [BiometricTemplate] (Encrypted 128-d Embedding)
  │     └── [AuditLog]
  │
  └── [AttendanceSession] (Created by Teacher)
        ├── Geofence Settings (Lat, Lng, Radius)
        ├── Dynamic QR Secret (Rotating TOTP)
        ├── Allowed Methods (Face, QR, Both)
        └── [AttendanceRecord] (Student Attendance Event)
```

---

## 4. Biometric Security & Anti-Spoofing Architecture

To meet zero-cost academic requirements while enforcing production-level privacy:

### 4.1 Ethical & Privacy Guardrails
1. **Informed Consent**: A student cannot access the facial enrollment screen without actively reviewing and signing a digital biometric consent agreement (`BiometricConsent` model with timestamp, IP, and policy version).
2. **Zero Raw Image Retention**: Images captured via the browser webcam are buffered strictly in memory (RAM). Neither the Node.js API nor the Python microservice writes raw images to disk or object storage. Once the 128-d embedding vector is calculated, the buffer is immediately garbage collected.
3. **Right to Erasure**: Students and Institution Admins have a one-click endpoint to purge `BiometricTemplate` records. Once deleted, facial check-in is deactivated until a fresh consent and registration workflow occurs.
4. **Secure Vector Storage**: Biometric vectors are serialized as floating-point arrays and encrypted at rest with an institution-specific key or application master key.

### 4.2 Two-Stage Anti-Spoofing & Liveness Pipeline
The legacy vulnerability where photos on phone screens could trick the attendance engine is mitigated via a multi-signal liveness pipeline:

```
[Webcam Capture Frame]
         │
         ▼
[Stage 1: Face Detection & Sanity Validation]
 - OpenCV / MediaPipe / Haar / RetinaFace (Open-Source)
 - Enforce strict face detection (enforce_detection=True)
 - Reject if: No face, multiple faces, face too small (<120px), or extreme pose angle (>30 deg)
         │ Face Detected & Aligned
         ▼
[Stage 2: Open-Source Liveness Detection (Passive + Active)]
 - Passive Liveness: Texture analysis / Fourier frequency analysis (detects screen moiré patterns & paper edges).
 - Active Liveness (Optional Challenge): Browser prompts random micro-action (e.g. "Blink twice" or "Turn head left") verified by facial landmark tracking.
 - Liveness Score: Returns float [0.0 - 1.0]. If < 0.75, rejection: "Liveness Check Failed".
         │ Liveness Confirmed
         ▼
[Stage 3: FaceNet Biometric Extraction & Cosine Distance Matching]
 - Compute 128-d embedding vector.
 - Calculate Cosine Distance against stored template.
 - Distance <= 0.40 -> Authenticated & Present.
```

---

## 5. Multi-Method Attendance Modes

To ensure universal accessibility (e.g. for students with damaged cameras or religious exemptions):
1. **Mode 1: Dual-Factor Biometric (GPS + Liveness Face Scan)**: Primary anti-proxy method for high-security classrooms.
2. **Mode 2: Dynamic Rotating QR Code**:
   - The teacher's dashboard displays a dynamic QR code that refreshes every 15 seconds (using a time-based cryptographic HMAC token).
   - Students scan the QR code using their phone camera within the geofence radius.
   - Screenshots shared via WhatsApp expire before peers can scan them.
3. **Mode 3: Teacher Manual Roster Override**:
   - Teachers retain the ability to manually mark a student Present/Absent/Excused with mandatory audit logging.

---

## 6. Recommended Folder Structure

The project will be organized as a clean, single-repository monorepo with distinct separation between backend, frontend, and AI microservice:

```
AI-ATTENDANCE SYSTEM PROJECT/
├── apps/
│   ├── backend/                        # Node.js + Express + TypeScript Modular Monolith
│   │   ├── prisma/
│   │   │   ├── schema.prisma           # Multi-tenant PostgreSQL relational schema
│   │   │   └── migrations/             # Versioned database migrations
│   │   ├── src/
│   │   │   ├── config/                 # Typed environment & configuration
│   │   │   ├── constants/              # System constants and enums
│   │   │   ├── middleware/             # Auth, RBAC, Tenant guard, Error handler, Rate limit
│   │   │   ├── modules/                # Domain-driven feature modules
│   │   │   │   ├── auth/               # User registration, login, refresh, password reset
│   │   │   │   ├── institution/        # Tenant onboard & institution admin settings
│   │   │   │   ├── academic/           # Depts, academic years, semesters, subjects, classes
│   │   │   │   ├── biometric/          # Consent, template lifecycle, Python AI client
│   │   │   │   ├── session/            # Classroom session lifecycle, geofence, dynamic QR
│   │   │   │   ├── attendance/         # Check-in validation, marking, manual override
│   │   │   │   ├── real-time/          # Socket.IO gateway, session rooms, live events
│   │   │   │   ├── analytics/          # Trend computation, subject metrics, defaulter logs
│   │   │   │   └── audit/              # Immutable audit logging
│   │   │   ├── utils/                  # Haversine formula, crypto helpers, logger (Winston)
│   │   │   ├── app.ts                  # Express application setup
│   │   │   └── server.ts               # HTTP & Socket.IO server bootstrap
│   │   ├── tests/                      # Jest/Supertest automated tests
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   ├── frontend/                       # React 18 + Vite + TypeScript SPA
│   │   ├── public/                     # Static assets, branding, favicon
│   │   ├── src/
│   │   │   ├── assets/                 # Icons, illustration SVGs
│   │   │   ├── components/
│   │   │   │   ├── ui/                 # Reusable shadcn/ui primitives (Button, Modal, Card, Table...)
│   │   │   │   ├── layout/             # Shell, Sidebar, Header, RoleBasedNav
│   │   │   │   ├── camera/             # Webcam stream handler, face guide overlay, canvas capture
│   │   │   │   └── qr/                 # QR reader & dynamic QR display
│   │   │   ├── contexts/               # AuthContext, TenantContext, SocketContext
│   │   │   ├── hooks/                  # useGeolocation, useCamera, useSocket, useAttendance
│   │   │   ├── pages/                  # Route views categorized by domain
│   │   │   │   ├── auth/               # Login, Forgot Password, Reset Password
│   │   │   │   ├── super-admin/        # Institution management, Global metrics
│   │   │   │   ├── institution-admin/  # Depts, Courses, Users, Policies, System Logs
│   │   │   │   ├── teacher/            # Session launch, Live monitor, Manual mark, Reports
│   │   │   │   └── student/            # Consent modal, Face enrollment, Check-in, Analytics
│   │   │   ├── services/               # Typed Axios API client, query hooks
│   │   │   ├── types/                  # Shared TypeScript interfaces & Zod types
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── tailwind.config.js
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   └── package.json
│   │
│   └── ai-service/                     # Python 3.10+ FastAPI Biometric Microservice
│       ├── app/
│       │   ├── core/                   # Config, logging, security (internal token verification)
│       │   ├── services/
│       │   │   ├── detector.py         # Face detection & alignment (OpenCV / MediaPipe)
│       │   │   ├── liveness.py         # Texture & landmark-based anti-spoofing engine
│       │   │   └── embedder.py         # FaceNet 128-d vector extractor & cosine matching
│       │   ├── schemas/                # Pydantic request/response validation models
│       │   ├── api/                    # FastAPI routes (/detect, /liveness, /register, /verify)
│       │   └── main.py                 # FastAPI application bootstrap
│       ├── tests/                      # Pytest unit tests for cosine distance & liveness
│       ├── requirements.txt
│       └── Dockerfile
│
├── docker/                             # Zero-Cost Local Orchestration
│   ├── docker-compose.yml              # Local PostgreSQL 16 + Node backend + Python service
│   └── postgres/
│       └── init.sql                    # Initial database configuration
│
└── project-docs/                       # Formal Engineering Documentation
    ├── product/                        # PRD, Role specs, User journeys
    ├── architecture/                   # System diagrams, Network topologies, Data flows
    ├── database/                       # Entity Relationship Diagrams (ERD), Data dictionaries
    ├── api/                            # OpenAPI 3.0 / Swagger specs, Postman collections
    ├── security/                       # Threat models, Biometric privacy policies, OWASP checklists
    └── development/                    # Audit logs, Rebuild roadmaps, Runbooks
```

---

## 7. Zero-Cost Technology & Dependency Recommendations

All suggested dependencies are strictly open-source (MIT/Apache 2.0/BSD licensed) and free for development and deployment.

### 7.1 Backend Dependencies (`apps/backend`)
- **express** (^4.19 / ^5.0): Lightweight, proven HTTP routing framework.
- **typescript** (^5.4): Compile-time safety and self-documenting code.
- **@prisma/client** & **prisma** (^5.14): Industry-standard, type-safe ORM with automated migrations.
- **zod** (^3.23): Schema validation for runtime request parsing and type inference.
- **socket.io** (^4.7): Real-time bi-directional event transport for live teacher session tracking.
- **jsonwebtoken** (^9.0) & **bcryptjs** (^2.4): Secure stateless auth and password hashing.
- **helmet** & **cors**: Essential HTTP headers and cross-origin security.
- **winston** & **morgan**: Structured JSON logging and HTTP request tracing.
- **dotenv**: Environment variable isolation.

### 7.2 Frontend Dependencies (`apps/frontend`)
- **react** & **react-dom** (^18.3): Modern component rendering with concurrent features.
- **vite** (^5.2): Lightning-fast build tool and local dev server.
- **tailwindcss** (^3.4) & **tailwind-merge**: Utility-first responsive design.
- **shadcn/ui** (radix-ui primitives): Accessible, highly customizable UI components without vendor lock-in.
- **lucide-react**: Lightweight SVG iconography.
- **@tanstack/react-query** (^5.35): Declarative server-state caching, automatic refetching.
- **react-router-dom** (^6.23): Client-side routing with role-based layout guards.
- **axios** (^1.7): HTTP client with interceptors for auth tokens.
- **socket.io-client** (^4.7): Real-time push updates.
- **recharts** (^2.12): Modern, responsive SVG charting for attendance statistics.
- **html5-qrcode**: Free, client-side camera QR scanning for the dynamic QR attendance mode.

### 7.3 AI Microservice Dependencies (`apps/ai-service`)
- **fastapi** (^0.111): Asynchronous high-performance Python web framework.
- **uvicorn** (^0.30): Production-grade ASGI server.
- **pydantic** (^2.7): Strict type validation for biometric payloads.
- **opencv-python-headless** (^4.9): Computer vision library for image processing and landmark manipulation.
- **deepface** (^0.0.92) or **onnxruntime**: Zero-cost, local model execution for FaceNet 128-d vectors.
- **numpy** & **pillow**: Image transformations and cosine vector mathematics.

---

## 8. Migration Considerations & Technical Risks

| Risk Area | Risk Details | Planned Mitigation Strategy |
|---|---|---|
| **Legacy Database Migration** | Legacy MongoDB holds unstructured documents without tenant IDs or foreign keys. | Write an idempotent ETL migration script (`scripts/migrate-mongo-to-postgres.ts`) that maps legacy users into a default "Legacy Institution" with clean foreign-key references. |
| **Indoor GPS Inaccuracy** | Classroom walls and concrete buildings can degrade mobile GPS accuracy down to 15–30 meters. | Configurable geofence radius per session (e.g. 40m) + dynamic tolerance buffer (5–10m) + alternative Dynamic QR fallback if GPS cannot lock. |
| **Mobile Browser Camera Restrictions** | Safari/Chrome on mobile require explicit user action and HTTPS to enable `navigator.mediaDevices.getUserMedia`. | Implement responsive camera fallback with friendly permission guides; enforce HTTPS/localhost in development. |
| **Python AI CPU Latency** | Running DeepFace on lower-end development laptops without dedicated GPUs can take 800ms–1500ms per inference. | Downsample incoming frames to 480p on client canvas before upload; warm up models during container startup; use lightweight OpenCV Haar/SSD detectors for pre-filtering. |
| **Data Leakage in Multi-Tenancy** | An Institution Admin accessing records belonging to another university. | Centralize tenant filtering in Prisma middleware extensions so developers cannot accidentally omit `WHERE institution_id = ?`. |

---

## 9. Recommended Phased Implementation Sequence

```mermaid
flowchart TD
    P0["Phase 0: Monorepo & Tooling Setup"] --> P1["Phase 1: DB Schema, Prisma & Multi-Tenant RBAC"]
    P1 --> P2["Phase 2: Academic Hierarchy & User Management"]
    P2 --> P3["Phase 3: Python AI Biometric & Liveness Service"]
    P3 --> P4["Phase 4: Session Engine (GPS + Dynamic QR + Biometrics)"]
    P4 --> P5["Phase 5: Real-Time Monitoring (Socket.IO) & Dashboards"]
    P5 --> P6["Phase 6: Analytics, Reporting & Audit Logging"]
    P6 --> P7["Phase 7: End-to-End Testing & Placement Polish"]
```

### Phase Details
- **Phase 0: Monorepo & Tooling Setup**
  - Scaffold monorepo structure (`apps/backend`, `apps/frontend`, `apps/ai-service`, `docker`).
  - Configure `docker-compose.yml` for local PostgreSQL and dependencies.
  - Set up TypeScript configurations and linting.
- **Phase 1: Multi-Tenant Database Schema & Authentication**
  - Define `schema.prisma` with Institutions, Users, Roles, and Academic tables.
  - Implement JWT authentication with refresh tokens, password hashing, and role guards (`SuperAdmin`, `InstitutionAdmin`, `Teacher`, `Student`).
- **Phase 2: Academic Structure & Administration**
  - CRUD APIs for Departments, Academic Years, Semesters, Subjects, and User management.
  - Implement bulk student/teacher onboarding.
- **Phase 3: AI Service Re-architecture & Biometrics**
  - Build FastAPI endpoints with Pydantic validation: `/detect`, `/liveness`, `/register`, `/verify`.
  - Implement explicit biometric consent workflows and right-to-erasure endpoints.
- **Phase 4: Attendance Verification Engine**
  - Geofencing calculation module with Haversine formula.
  - Dynamic QR code generation with time-based rotating tokens.
  - Dual-gate check-in endpoint orchestrating GPS + AI/QR validation.
- **Phase 5: Real-Time Monitoring & Web Portals**
  - Implement Socket.IO rooms for active attendance sessions.
  - Build modern React frontend using Vite, Tailwind, and shadcn/ui.
  - Develop dedicated role dashboards for Student, Teacher, and Institution Admin.
- **Phase 6: Analytics, Reports & Audit Logging**
  - Attendance aggregation queries (trends, subject percentages, defaulter detection).
  - PDF report export engine.
  - Immutable audit trail for institution compliance.
- **Phase 7: End-to-End Verification & Placement Readiness**
  - Integration tests covering the entire attendance lifecycle.
  - Final documentation update and demo preparation.
