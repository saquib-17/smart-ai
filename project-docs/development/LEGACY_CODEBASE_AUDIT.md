# SmartAI 1.0 — Legacy Codebase Audit & Architectural Assessment

**Document Version:** 1.0.0  
**Date:** November 2026  
**Status:** Approved for Initial Planning  
**Target Project:** SmartAI 2.0 Rebuild  

---

## 1. Executive Summary

SmartAI 1.0 was conceived as a proof-of-concept bachelor's project combining GPS-based geofencing with facial recognition to automate university classroom attendance. The current implementation consists of:
- A **Node.js/Express (CommonJS)** backend utilizing **MongoDB/Mongoose** for data persistence.
- A **Python FastAPI** microservice executing face feature extraction and matching via **DeepFace (FaceNet)**.
- A multi-page **Vanilla HTML/JavaScript** frontend styled with compiled **Tailwind CSS**, utilizing CDN-based **Chart.js** and **html2pdf.js**.

While the project successfully demonstrated the feasibility of dual-factor attendance verification (GPS + FaceNet 128-d cosine distance), its technical foundation possesses significant architectural debt, security vulnerabilities, scalability bottlenecks, and data modeling limitations that prevent it from functioning as an enterprise-grade or multi-tenant SaaS application.

This document provides an exhaustive technical audit of all existing subsystems to establish what can be salvaged, what must be refactored, and what must be deprecated during the SmartAI 2.0 rebuild.

---

## 2. Architectural Analysis of Legacy Subsystems

### 2.1 Backend Architecture (`/backend`)

#### High-Level Pattern
The backend is organized as a monolithic Express REST API structured in standard MVC style (`controllers/`, `models/`, `routes/`, `middleware/`, `utils/`). It is written in legacy CommonJS (`require` / `module.exports`) without type safety.

#### Key Architectural Findings & Deficiencies
1. **Single-Tenant Architecture**:
   - The entire database schema assumes a single, implicit educational institution. There is no concept of `tenantId`, `organizationId`, or institutional boundaries.
   - Department codes and subject codes are indexed as globally unique (`unique: true`), making multi-tenancy impossible without an architectural overhaul.
2. **Dual Identity Inconsistency (`User` vs `Admin`)**:
   - The application maintains two separate Mongoose models and database collections for users: `User.js` (for students and teachers) and `Admin.js` (for administrators).
   - Consequently, two separate authentication middlewares exist: `middleware/auth.js` (`protect`) and `middleware/adminAuth.js` (`protectAdmin`).
   - This duplication leads to divergent auth logic, separate login pages (`login.html` vs `admin-login.html`), and fragmented token verification paths.
3. **Controller & Route Duplication**:
   - Massive code duplication exists between `controllers/attendance.js` and `controllers/student.js`. Both implement identical logic for `validateLocation` and `markAttendance`.
   - The route `/api/attendance/mark` and `/api/student/mark-attendance` duplicate the exact same Haversine formula calculation and Python service dispatch.
4. **Poor Separation of Concerns**:
   - `middleware/auth.js` exports an API controller function `enrollFace` alongside middleware handlers (`protect`, `authorize`), violating standard layering principles.
5. **Storage of Sensitive Configuration in DB**:
   - `models/SystemSettings.js` persists administrative SMTP credentials (`emailUsername`, `emailPassword`) directly in MongoDB documents in plaintext.
6. **Synchronous Coupling with AI Service**:
   - During `markAttendance`, the Express handler synchronously awaits an HTTP POST request to `http://localhost:8000/verify` while transmitting a multi-megabyte base64 string.
   - If the Python microservice is unready or crashes, the Node.js event loop thread suffers latency spikes and timeouts under concurrent student check-ins.

---

### 2.2 AI Microservice (`/backend/python_service`)

#### Current Stack
- **Framework**: FastAPI (Uvicorn)
- **Engine**: DeepFace (FaceNet model producing 128-d embeddings, OpenCV detector backend)
- **Deployment**: Local standalone process running on port 8000 forced to CPU (`CUDA_VISIBLE_DEVICES = "-1"`)

#### Key Deficiencies & Vulnerabilities
1. **Disabled Face Detection Guard (`enforce_detection=False`)**:
   - In both `/register` and `/verify`, `DeepFace.represent` is invoked with `enforce_detection=False`.
   - *Impact*: If a student submits a dark image, a blurry frame, or an image without a human face, the system does not reject the submission. Instead, it extracts an arbitrary representation from background noise, creating corrupt template vectors or false matches.
2. **Complete Absence of Anti-Spoofing / Liveness Detection**:
   - The microservice performs a pure 1-to-1 static embedding comparison.
   - *Security Risk*: A student can hold up an iPad, a smartphone screen displaying a friend's photograph, or a printed color portrait to mark proxy attendance. The system cannot distinguish between a live human being and a static digital display.
3. **Hardcoded Match Threshold**:
   - The cosine distance threshold is hardcoded in Python to `0.40` (`threshold = 0.40`), conflicting with `models/SystemSettings.js` which defaults `faceMatchThreshold` to `0.6`. The database configuration is completely ignored by the AI service.
4. **Unvalidated Untyped Payloads**:
   - Endpoints accept untyped `payload: dict = Body(...)` rather than strictly validated Pydantic schemas. Invalid or truncated base64 payloads trigger generic internal exceptions.
5. **No Service-to-Service Authentication**:
   - The microservice has wildcard CORS enabled (`allow_origins=["*"]`) and requires no API key, shared secret, or mutual TLS. Any client on the local network can query port 8000 directly.

---

### 2.3 Frontend Architecture (`/frontend`)

#### Current Stack
- Multi-Page Application (MPA) consisting of ~18 `.html` files:
  - Public/Auth: `index.html`, `login.html`, `admin-login.html`, `forgot-password.html`, `verify-otp.html`, `reset-password.html`
  - Student: `student/dashboard.html`
  - Teacher: `teacher/dashboard.html`
  - Admin: 14 HTML pages (`admin/dashboard.html`, `students.html`, `teachers.html`, `attendance.html`, `departments.html`, `subjects.html`, etc.)
- Vanilla JavaScript script files (`frontend/student/js/dashboard.js` ~1,100 lines; `frontend/teacher/js/dashboard.js` ~900 lines; 14 admin script files).
- Tailwind CSS compiled via CLI to `frontend/css/style.css` (over 3,400 lines checked directly into git).
- Vendor libraries loaded via CDN or checked directly into source control (e.g. `frontend/student/js/lucide.js` at ~400 KB).

#### Key Deficiencies
1. **Unmaintainable DOM-Heavy Code**:
   - Dynamic UI rendering relies on massive string interpolation (`innerHTML = ...`) and imperative DOM querying (`document.getElementById`).
   - High risk of Cross-Site Scripting (XSS) when displaying student names or session details that have not been sanitized.
2. **Duplicated Layouts & Navigation**:
   - The admin interface duplicates the entire sidebar navigation, header, and script initialization across 14 independent HTML files. Any change to the navigation requires updating 14 files manually.
3. **State Desynchronization & Polling**:
   - Teacher dashboards poll the server via repeated `setInterval` AJAX requests to inspect who has marked attendance. There is no real-time push mechanism (WebSocket/Socket.IO).
4. **No Type Safety or Build Tooling**:
   - No module bundler (Vite/Webpack), no TypeScript, and no shared validation schemas between frontend and backend.

---

## 3. Component Inventory & Disposition Matrix

| Legacy Artifact | Path | Primary Purpose | Deficiencies Identified | Disposition for SmartAI 2.0 |
|---|---|---|---|---|
| **Server Entry** | `backend/server.js` | Express startup, middleware, mongo connection | CommonJS, no TS, hardcoded static routes | **Replace** (Modular TS Express entry) |
| **User Model** | `backend/models/User.js` | Stores students and teachers | Single-tenant, embedding stored in raw document | **Replace** (Prisma User + Role + Tenant schema) |
| **Admin Model** | `backend/models/Admin.js` | Stores admin accounts | Split identity table from User | **Deprecate** (Unified User with RBAC) |
| **Attendance Model** | `backend/models/Attendance.js` | Attendance log records | Denormalized student name/ID, no tenant isolation | **Replace** (Prisma AttendanceRecord model) |
| **Session Model** | `backend/models/AttendanceSession.js`| Active classroom session | No QR code token, no academic year/term | **Replace** (Prisma Session with dynamic QR & Geofence) |
| **Subject Model** | `backend/models/Subject.js` | Course/subject metadata | Global code uniqueness, no course credits | **Replace** (Prisma Subject model under Institution) |
| **Department Model**| `backend/models/Department.js` | Academic department | Single-tenant unique constraints | **Replace** (Prisma Department model under Institution) |
| **Settings Model** | `backend/models/SystemSettings.js` | Global configs | Plaintext SMTP passwords stored in DB | **Deprecate** (Strict `.env` configs + Tenant settings) |
| **AuditLog Model** | `backend/models/AuditLog.js` | Administrative action logs | Unstructured strings, no actor ID linkage | **Replace** (Prisma AuditLog with typed metadata) |
| **Otp Model** | `backend/models/Otp.js` | Password reset OTPs | In-memory or Redis-style short TTL preferred | **Replace** (Secure hashed token flow with expiry) |
| **Haversine Math** | `backend/controllers/attendance.js:10` | Calculates geographic distance in meters | Pure mathematical formula | **Reuse** (Migrate to typed utility module) |
| **Cosine Distance**| `backend/python_service/api.py:61` | Computes 1 - cosine similarity | Clean NumPy implementation | **Reuse** (Refactor with unit tests and type hints) |
| **FaceNet Runner** | `backend/python_service/api.py:101` | DeepFace embedding extraction | `enforce_detection=False`, no liveness | **Refactor** (Add strict detector + liveness verification) |
| **Auth Controller**| `backend/controllers/auth.js` | Register, login, OTP recovery | Split admin logic, callbacks, no Zod | **Replace** (TypeScript controller + Zod schemas) |
| **Admin Controller**| `backend/controllers/admin.js` | 35KB monolith for all admin ops | Excessive responsibilities, massive file | **Replace** (Decompose into domain services) |
| **Teacher Ctrl** | `backend/controllers/teacher.js` | Class session lifecycle & history | Manual polling, duplicated queries | **Replace** (Modular service + Socket.IO events) |
| **Student Ctrl** | `backend/controllers/student.js` | Check-in, location check, history | Duplicates attendance controller | **Replace** (Unified Attendance service) |
| **Legacy Frontend**| `frontend/*` (18 HTML, 17 JS) | Multi-page student/teacher/admin UI | Vanilla JS, unmaintainable, repeated code | **Replace** (Single React 18+ / Vite / shadcn/ui SPA) |

---

## 4. Reusable Core Logic & IP

Despite the need for an architectural rebuild, the following core domain algorithms and business workflows represent validated logic that will be migrated and refined in TypeScript/Python:

1. **Haversine Distance Calculation**:
   - The spherical trigonometric calculation of distance between student coordinates $(lat_1, lon_1)$ and classroom anchor coordinates $(lat_2, lon_2)$ using Earth radius $R = 6,371,000\text{ m}$.
   - Validated tolerance buffer mechanism (e.g., radius 35m + 5m GPS accuracy leeway).
2. **Vector Biometric Representation (128-d Embedding)**:
   - Storing facial biometrics strictly as normalized 128-dimensional floating-point vectors rather than retaining user face images.
   - Cosine distance matching formula:
     $$\text{Distance} = 1 - \frac{\mathbf{u} \cdot \mathbf{v}}{\|\mathbf{u}\| \|\mathbf{v}\|}$$
3. **Dual-Gate Verification Workflow**:
   - The operational sequence: GPS verification must succeed first before the camera/face scan modal is unlocked, preventing unnecessary AI compute on out-of-range clients.
4. **Attendance State Progression**:
   - Validation that a session is active, current time is within $[\text{startTime}, \text{endTime}]$, preventing duplicate submissions per session, and supporting manual teacher overrides.

---

## 5. Security & Privacy Gaps Requiring Remediation

| Vulnerability / Risk | Legacy Status | SmartAI 2.0 Remediation |
|---|---|---|
| **Biometric Consent** | No consent obtained prior to face registration. | Explicit consent modal required before camera access; consent timestamp recorded in DB. |
| **Right to Erasure** | Deleting a user does not cleanly purge vectors; no self-serve deletion. | Dedicated biometric purge endpoint conforming to privacy standards (GDPR/FERPA). |
| **Photo Replay Attacks** | Zero anti-spoofing; static photos pass verification. | Multi-factor liveness pipeline (passive texture analysis / active blink & motion challenge). |
| **Token Theft / CSRF** | Plain `localStorage` storage of JWTs. | HttpOnly secure cookies or standardized Bearer tokens with short expiry and refresh rotation. |
| **Direct Microservice Access** | FastAPI port 8000 exposed publicly with wildcard CORS. | FastAPI bound strictly to Docker internal network (`127.0.0.1` or internal Docker DNS) with shared API secret header. |
| **Credential Storage** | Plaintext SMTP passwords stored in `SystemSettings` document. | Environment-driven configuration strictly utilizing `.env` secrets. |
| **Input Validation** | Ad-hoc `if (!sessionId)` manual checks. | Type-safe declarative schema validation via **Zod** on all API boundaries. |

---

## 6. Conclusion

The legacy codebase provides an excellent functional blueprint for university attendance workflows. However, zero CommonJS backend code and zero Vanilla HTML/JS frontend code can be carried forward as-is. 

The rebuild will preserve the mathematical principles and core attendance rules while constructing a clean, modern, multi-tenant modular monolith with React, TypeScript, Prisma, PostgreSQL, and an enhanced Python AI service.
