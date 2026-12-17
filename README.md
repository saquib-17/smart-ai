# SmartAI 2.0 — Multi-Tenant AI Attendance Platform

SmartAI 2.0 is a multi-tenant academic attendance and classroom intelligence platform built for colleges and universities. It combines **dynamic rotating QR codes**, **GPS geofencing**, and **on-premise facial recognition** into a single workflow—without relying on paid cloud APIs.

---

## System Architecture

```mermaid
flowchart LR
    Client["React + Vite Frontend\n(Port 5173)"] -->|REST + JWT + x-institution-id| Backend["Node.js + Express + Prisma\nModular Monolith (Port 5000)"]
    Backend -->|Prisma ORM + RLS| DB[("PostgreSQL\n(Port 5432)")]
    Backend -->|Internal Secret + Base64 Frame| AI["Python FastAPI AI Service\nYuNet + SFace ONNX (Port 8000)"]
```

- **Frontend (`apps/frontend`)**: React 18, TypeScript, Vite, Tailwind CSS, Lucide icons, and `qrcode.react`.
- **Backend (`apps/backend`)**: Node.js, Express, strict TypeScript, Prisma ORM, PostgreSQL, Zod validation, and JWT refresh-token rotation.
- **AI Microservice (`apps/ai-service`)**: Python 3.12, FastAPI, OpenCV YuNet (face detection), and SFace (face embedding & cosine comparison).
- **Database (`docker/`)**: PostgreSQL 16+ with database triggers, audit immutability, and a dedicated non-superuser runtime role (`smartai_app_runtime`).

---

## Multi-Factor Attendance Check-In Flow

When a teacher starts a live session, students verify their presence through the factors enabled on that session:

```mermaid
flowchart TD
    A["Teacher Launches Session\n(Selects Offering, Classroom, QR / GPS / Face)"] --> B["Backend Issues Dynamic QR Nonce\n(Short TTL + Auto-Rotate)"]
    B --> C["Student Opens Check-In Modal"]
    C --> D{"Session Factors"}
    D -->|QR Enabled| E["Verify Unexpired QR Nonce"]
    D -->|GPS Enabled| F["Haversine Distance Check\n(Within Classroom Geofence Radius)"]
    D -->|Face Enabled| G["Verify Active Consent + Decrypt Template\n& Compare via Python AI Service"]
    E --> H{"All Required Factors Pass?"}
    F --> H
    G --> H
    H -->|Yes| I["Record Attendance + VerificationAttempt\n& Send In-App Notification"]
    H -->|No| J["Reject Check-In & Log Failed Attempt\n(No Attendance Record Created)"]
```

---

## User Roles & Portals

SmartAI 2.0 separates workflows into four distinct portals backed by institution-scoped RBAC:

| Portal | Route | Primary Responsibilities |
| :--- | :--- | :--- |
| **Super Admin** | `/super-admin` | Provision and suspend institutions, inspect tenant health telemetry, browse global audit logs, and check system diagnostics. |
| **Institution Admin** | `/institution` | Manage departments, programs, academic years, semesters, class sections, geofenced classrooms, subjects, faculty assignments, student enrollments, and analytics reports. |
| **Teacher** | `/teacher` | Launch attendance sessions, broadcast auto-rotating QR codes, monitor live check-ins, mark/override rosters manually, and approve or reject correction requests. |
| **Student** | `/student` | Track cumulative & subject-wise attendance (with 75% threshold alerts), manage biometric consent & face enrollment, check into active sessions, and file correction requests. |

---

## Project Structure

```text
.
├── apps/
│   ├── frontend/          # React 18 + Vite + TypeScript web application
│   ├── backend/           # Node.js + Express + Prisma modular monolith API
│   └── ai-service/        # FastAPI + OpenCV YuNet/SFace biometric service
├── docker/                # Docker Compose configuration for local PostgreSQL
├── project-docs/          # Architecture, API specs, database & security docs
├── .env.example           # Root environment reference
├── package.json           # Monorepo workspace scripts
├── LICENSE
├── SECURITY.md
└── README.md
```

---

## How to Run Everything (Step by Step)

### Prerequisites
- **Node.js** (v20+ recommended) and **npm**
- **Python 3.12** (with `venv` support)
- **PostgreSQL 16+** running locally on port `5432` (or Docker Desktop via `npm run docker:up`)

---

### Environment Setup

Copy the example environment files before running the services (never commit `.env` files):

```powershell
Copy-Item apps/backend/.env.example apps/backend/.env
Copy-Item apps/ai-service/.env.example apps/ai-service/.env
Copy-Item apps/frontend/.env.example apps/frontend/.env
```

Key environment variables to set in `apps/backend/.env`:
- **`DATABASE_URL`**: Privileged PostgreSQL connection string used **only** for Prisma migrations and role provisioning.
- **`APP_DATABASE_URL`**: Restricted non-superuser runtime connection string (`smartai_app_runtime`) used by the running backend.
- **`JWT_SECRET` & `JWT_REFRESH_SECRET`**: Strong 32+ character random secrets.
- **`AI_SERVICE_SECRET`**: Must match `INTERNAL_API_SECRET` in `apps/ai-service/.env`.
- **`BIOMETRIC_ENCRYPTION_KEY`**: 256-bit key encoded as 64 hex characters or 44 Base64 characters (e.g. `openssl rand -hex 32`).

---

### Step 1: Database Setup (Migrations, Runtime Role & Demo Seed)

From `apps/backend`:

```powershell
cd apps/backend
npm install
npx prisma migrate deploy
npm run db:provision-runtime
npm run prisma:seed
```

- `npm run db:provision-runtime` configures the restricted `smartai_app_runtime` PostgreSQL role and updates `APP_DATABASE_URL` in your local `apps/backend/.env`.
- `npm run prisma:seed` populates two demo institutions, academic hierarchies, subjects, active sessions, and the 4 demo accounts below.

---

### Step 2: Start the Python AI Service (Port `8000`)

Open a terminal in `apps/ai-service`:

```powershell
cd apps/ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Verify it is healthy: `http://127.0.0.1:8000/health`

---

### Step 3: Start the Node.js Backend API (Port `5000`)

Open a second terminal in `apps/backend`:

```powershell
cd apps/backend
npm run dev
```

Verify it is healthy: `http://localhost:5000/api/v1/health`

---

### Step 4: Start the React Frontend (Port `5173`)

Open a third terminal in `apps/frontend`:

```powershell
cd apps/frontend
npm install
npm run dev
```

Open **`http://localhost:5173/login`** in your browser.

---

## Demo Accounts

All seeded demo accounts use the password **`SmartAI@2026!`**:

| Portal | Email | Password | Scope |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin@smartai.internal` | `SmartAI@2026!` | Platform-wide |
| **Institution Admin** | `admin.apex@smartai.internal` | `SmartAI@2026!` | Apex Institute of Technology |
| **Teacher** | `dr.sharma@smartai.internal` | `SmartAI@2026!` | Apex Tech & Metro State |
| **Student** | `aryan.verma@smartai.internal` | `SmartAI@2026!` | Apex Institute of Technology |

---

## Key Features

- **Strict Multi-Tenant Isolation:** Every institutional query is scoped by `institutionId` (`x-institution-id` header + membership validation) and backed by database constraints.
- **Role-Based Access Control (RBAC):** Fine-grained permission checks on both backend routes and frontend navigation/actions.
- **Dynamic QR Challenges:** Short-lived, auto-rotating QR nonces bound to a specific active session with replay protection.
- **GPS Geofencing:** Haversine distance verification against each classroom's configured coordinates and radius.
- **Encrypted Biometric Templates:** Raw face images are never saved; 128-D SFace embeddings are encrypted with tenant-isolated HKDF-SHA256 + AES-256-GCM before storage, with explicit consent grant/withdrawal tracking.
- **Immutable Audit & Verification History:** Append-only `AuditLog` and `VerificationAttempt` records enforced by PostgreSQL triggers.

---

## Current Limitations

- **Provisional Face Match Threshold:** `BIOMETRIC_MATCH_THRESHOLD=0.363` (SFace cosine similarity) is provisional and should be calibrated against your target camera hardware and lighting conditions before production rollout.
- **No Active Liveness / Anti-Spoofing:** The current AI pipeline validates image quality (dimensions, brightness, blur) and matches facial embeddings, but does not yet include blink/depth/3D liveness detection against printed photos or screen replays.
- **In-Memory Rate Limiting:** Auth and verification rate limiters run in-memory per Node process and reset on server restart (a shared store such as Redis would be needed for multi-instance horizontal scaling).

---

## Monorepo Scripts

From the repository root:

- `npm run dev:frontend` — Start Vite dev server
- `npm run dev:backend` — Start Express backend with `tsx watch`
- `npm run build` — Build backend and frontend for production
- `npm run lint:frontend` — Run ESLint on `apps/frontend`
- `npm run typecheck` — Run TypeScript checks across backend and frontend
- `npm run docker:up` / `npm run docker:down` — Start/stop local Docker PostgreSQL
