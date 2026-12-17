# SmartAI 2.0 — Backend Readiness Report (Phase 3, Slice 10)

**Status:** Approved & Ready for Frontend Integration  
**Date:** 2026-11-19  
**Scope:** Production Readiness, Operating Instructions, Environment Configuration & Handover Specification  

---

## 1. Executive Summary

With the successful completion of Phase 3 Slices 1 through 10, the SmartAI 2.0 backend application layer is **fully implemented, hardened, and verified**. The platform comprises a high-performance Express/TypeScript modular backend, an isolated Python 3.12 FastAPI computer vision service, and a PostgreSQL 16 database enforced by row-level locking, partial unique indexes, and 15 immutability and integrity triggers.

All backend features required to operate a multi-tenant university attendance management platform—from identity and role-based access control to multi-modal verification (QR, GPS, and Face Biometrics) and dispute governance—are operational and covered by **460 automated tests (100% pass rate)**.

---

## 2. Architecture & Service Inventory

```
+---------------------------------------------------------------------------------------------------+
|                                          SmartAI 2.0 System                                       |
+---------------------------------------------------------------------------------------------------+
                                                  |
           +--------------------------------------+--------------------------------------+
           |                                                                             |
           v                                                                             v
+-------------------------------+                                             +--------------------+
|  Node.js / Express API Server | <---- Internal mTLS / API Key Header -----> | Python AI Service  |
|  (@smartai/backend)           |                                             | (FastAPI / SFace)  |
|  - Port 5000 (configurable)   |                                             | - Port 8000        |
|  - TypeScript / Prisma ORM    |                                             | - OpenCV DNN / ONNX|
+-------------------------------+                                             +--------------------+
           |
           v
+-------------------------------+
|  PostgreSQL 16 Database       |
|  - 15 Migrations              |
|  - Row-level pessimistic locks|
|  - Engine immutability triggers|
+-------------------------------+
```

### Module Directory Breakdown (`smartai/apps/backend/src/modules/`):
1. `health`: Healthcheck, database readiness, and system uptime probes.
2. `auth`: Argon2id password hashing, JWT access tokens, rotating refresh tokens, session revocation.
3. `users`: Scoped user directory, safe projection (`SAFE_USER_SELECT`), profile updates.
4. `institutions`: Multi-tenant boundary, provisioning, operational settings, platform suspension.
5. `memberships`: Multi-tenant user affiliation, role binding, last-admin lockout defense.
6. `roles`: Granular permission catalog, system vs custom institution roles.
7. `academic`: Departments, degree programs, academic years, semesters, class sections, subjects, classrooms.
8. `academic-relationships`: Subject offerings, faculty assignments, student class enrollments.
9. `attendance`: Sessions, check-in records, dynamic QR nonces, geofencing, attempts, and analytics.
10. `biometrics`: DPDP/GDPR consent records, AES-256-GCM encrypted face profiles, face verification client.
11. `attendance-corrections`: Dispute submission, ownership defense, atomic faculty approval workflow.
12. `notifications`: In-app event notifications, unread tracking, atomic bulk read transitions.
13. `audit`: Immutable regulatory audit log querying, sensitive credential redaction.

---

## 3. Test Totals & Verification Summary

| Service Component | Test Runner | Total Tests | Passed | Failed | Success Rate |
|---|---|---|---|---|---|
| **Node.js Backend** | `tsx` / Custom Test Harness | 425 | 425 | 0 | **100%** |
| **Python AI Service** | `pytest` / TestClient | 35 | 35 | 0 | **100%** |
| **Grand Total System Tests** | Full Test Battery | **460** | **460** | **0** | **100%** |

### Build & Schema Health Checks:
- `npx prisma validate`: **Valid** (0 errors)
- `npx prisma migrate status`: **15 migrations verified, schema up to date**
- `npm run typecheck`: **0 compiler errors**
- `npm run build`: **Compiled cleanly to `dist/server.js`**

---

## 4. Environment Configuration & Secrets

### 4.1 Principle of Least Privilege & Database Role Architecture

SmartAI 2.0 enforces a two-tier database connection model to prevent privilege escalation:

1. **Privileged Migration & Provisioning Connection (`DATABASE_URL`):**
   - Configured with an administrative or owner role (e.g., `postgres` or database owner).
   - Used **exclusively** for executing Prisma schema migrations (`npx prisma migrate dev` / `npx prisma migrate deploy`), administrative inspections, and the automated runtime-role provisioning utility.
   - **Never used directly by the application runtime in production.**

2. **Automated Runtime-Role Provisioning (`smartai_app_runtime`):**
   - Execute the provisioning utility from `smartai/apps/backend`:
     ```bash
     npm run db:provision-runtime
     ```
   - The provisioning script (`scripts/provision-runtime-role.ts`) connects via `DATABASE_URL`, generates a cryptographically secure 256-bit password, and creates or alters the dedicated PostgreSQL role `smartai_app_runtime`:
     - Grants membership in `smartai_app_user`.
     - Explicitly revokes `smartai_platform_admin`.
     - Grants `USAGE` on schema `public` and `USAGE, SELECT` on all sequences.
     - Revokes all permissions on `smartai_internal`.
   - The utility automatically writes the derived `APP_DATABASE_URL` into the local Git-ignored `.env` file.

3. **Restricted Application Runtime Connection (`APP_DATABASE_URL`):**
   - The application database client (`src/config/database.ts`) evaluates `env.APP_DATABASE_URL || env.DATABASE_URL`, preferring `APP_DATABASE_URL` at runtime.
   - The Node.js application process runs under this non-superuser role, ensuring that even under severe application-layer vulnerabilities, DDL statements, trigger manipulation, and internal audit tampering are physically prohibited by the PostgreSQL engine.

4. **Credential Security Guarantee:**
   - **Never commit actual database credentials or secrets to version control.**
   - All `.env` files are excluded by `.gitignore`.
   - Only `.env.example` templates containing placeholders (`<DB_USER>`, `<DB_PASSWORD>`, `<RUNTIME_PASSWORD>`) are committed.

### 4.2 Node.js Backend Configuration (`smartai/apps/backend/.env`)

| Variable | Type | Description | Example / Required Format |
|---|---|---|---|
| `PORT` | Integer | HTTP service port (default `5000`, configurable). Avoid port 5000 if in use by another local application. | `5000` (or `5001` if 5000 conflicts) |
| `NODE_ENV` | String | Operating mode | `production` / `development` / `test` |
| `DATABASE_URL` | String | Privileged PostgreSQL URI (migrations & role provisioning only) | `postgresql://<DB_USER>:<DB_PASSWORD>@localhost:5432/smartai_db?schema=public` |
| `APP_DATABASE_URL` | String | Restricted runtime connection URI (populated by provisioning) | `postgresql://smartai_app_runtime:<RUNTIME_PASSWORD>@localhost:5432/smartai_db?schema=public` |
| `JWT_SECRET` | String | Access token signing secret (minimum 32 characters in production) | 64+ char random hexadecimal or Base64 string |
| `JWT_EXPIRES_IN` | String | Access token TTL | `15m` |
| `JWT_REFRESH_SECRET` | String | Refresh token signing secret (minimum 32 characters in production) | 64+ char random hexadecimal or Base64 string |
| `JWT_REFRESH_EXPIRES_IN` | String | Refresh token TTL | `7d` |
| `JWT_ISSUER` | String | Issuer claim | `smartai-api` |
| `JWT_AUDIENCE` | String | Audience claim | `smartai-client` |
| `BIOMETRIC_ENCRYPTION_KEY` | String | 256-bit AES master key for biometric template encryption | Exactly 32 bytes: 64 hex characters or 44 Base64 characters |
| `BIOMETRIC_MATCH_THRESHOLD` | Float | Cosine distance threshold for biometric verification | `0.363` (provisional SFace threshold) |
| `AI_SERVICE_URL` | String | Base URL of internal Python AI service | `http://localhost:8000` |
| `AI_SERVICE_SECRET` | String | Pre-shared internal secret sent in `X-Internal-API-Key` header | 32+ char secure shared key (matches `INTERNAL_API_SECRET`) |
| `CORS_ORIGIN` | String | Allowed client origins | `http://localhost:5173` |

### 4.3 Python AI Service Configuration (`smartai/apps/ai-service/.env`)

| Variable | Type | Description | Default |
|---|---|---|---|
| `HOST` | String | Interface to bind | `0.0.0.0` |
| `PORT` | Integer | Port for FastAPI service | `8000` |
| `INTERNAL_API_SECRET` | String | Authentication key (must match backend `AI_SERVICE_SECRET`) | Shared secret |
| `LOG_LEVEL` | String | Logging verbosity | `INFO` |
| `YUNET_MODEL_PATH` | String | Path to YuNet ONNX face detection model | `app/models/weights/face_detection_yunet_2023mar.onnx` |
| `SFACE_MODEL_PATH` | String | Path to SFace ONNX face recognition model | `app/models/weights/face_recognition_sface_2021dec.onnx` |
| `CORS_ORIGINS` | JSON Array | Permitted origin list for CORS | `["http://localhost:3000","http://localhost:5173","http://localhost:5000"]` |

---

## 5. Deployment & Startup Instructions

### 5.1 Service Port Verification & Alignment

Before startup, verify that the configured ports do not conflict with existing host services:
- **Python AI Service:** Default port `8000`.
- **Node.js Backend:** Default port `5000`. If port 5000 is occupied by local services (e.g. AirPlay, local web servers, or Docker containers), configure `PORT=5001` (or another free port) in `smartai/apps/backend/.env`. Ensure that the frontend client (`VITE_API_URL`) and Python AI service (`CORS_ORIGINS`) reflect the chosen backend port.

### 5.2 Starting the Python AI Service (Service Dependency)
```bash
cd smartai/apps/ai-service

# Activate Python 3.12 virtual environment
.\.venv\Scripts\Activate.ps1   # (Windows)
# source .venv/bin/activate    # (Linux/macOS)

# Start FastAPI server via Uvicorn
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
```
*Health Check:* `curl http://localhost:8000/health` $\rightarrow$ `{"status":"ok","model_loaded":true}`

### 5.3 Database Provisioning & Starting the Node.js Backend API

Follow the approved sequential database setup:

```bash
cd smartai/apps/backend

# Step 1: Ensure Prisma client is generated
npx prisma generate

# Step 2: Apply database migrations using privileged DATABASE_URL
npx prisma migrate deploy

# Step 3: Provision / rotate the restricted runtime role (creates smartai_app_runtime & updates APP_DATABASE_URL)
npm run db:provision-runtime

# Step 4: Build TypeScript bundle for production
npm run build

# Step 5: Start the application runtime (connects via restricted APP_DATABASE_URL)
npm start
```
*Health Check:* `curl http://localhost:5000/api/v1/health` (or your configured `PORT`) $\rightarrow$ `{"status":"ok","database":"healthy"}`

---

## 6. Known Limitations & Environment Caveats

1. **Host Environment Containerization**:
   - The Windows host development environment does not currently have Docker / Docker Compose in its system path. The system was validated natively via Node.js v22 and Python 3.12. In production deployment environments (e.g., Linux/Kubernetes), the existing Dockerfiles and compose files should be utilized.
2. **External Email / SMS Gateways**:
   - Out of scope for backend API slices. The notification subsystem dispatches in-app notifications with deduplication and unread tracking. Outbound SMTP or Twilio dispatch can be hooked to the domain events in `notification.dispatcher.ts` when desired.
3. **Face Model Weights Storage**:
   - In containerized deployments, ensure ONNX model files (`face_detection_yunet_2023mar.onnx` and `face_recognition_sface_2021dec.onnx`) are mounted in the model directory specified by `MODEL_PATH`.

---

## 7. Remaining Work Before Frontend Integration (Slice 11 / Phase 4)

When frontend client application development begins, the frontend engineering team should implement the following client-side capabilities to interface with the backend APIs:

1. **Client Authentication & Tenant State**:
   - Store access tokens in memory and refresh tokens in HttpOnly secure cookies.
   - Attach `x-institution-id` header to all institutional requests.
2. **Camera Stream & Face Capture**:
   - Use `navigator.mediaDevices.getUserMedia` to stream video, draw frames onto an HTML5 canvas, and serialize standard JPEG base64 payloads to send to `POST /api/v1/attendance-records/mark`.
3. **Geolocation Tracking**:
   - Implement `navigator.geolocation.getCurrentPosition` with `enableHighAccuracy: true` to supply `{ latitude, longitude }` during check-in.
4. **Dynamic QR Code Scanning & Display**:
   - Teacher View: Render QR codes refreshed every 30-60 seconds from `POST /api/v1/qr-challenges/generate`.
   - Student View: Integrate a mobile-friendly QR scanner library (e.g. `html5-qrcode` or `@zxing/library`) to capture nonces.
