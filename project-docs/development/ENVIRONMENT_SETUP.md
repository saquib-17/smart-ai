# SmartAI 2.0 — Zero-Cost Local Development Environment Guide

**Target Audience:** MCA Students, Software Engineering Faculty, Placement Evaluators  
**Budget Required:** $0.00 (Zero-Cost Local Stack)  

---

## 1. Prerequisites & Prerequisites Installation

Ensure the following runtimes are installed on your workstation:
- **Node.js**: v18.0.0 or higher (Tested on v22.14.0) — [nodejs.org](https://nodejs.org/)
- **npm**: v9.0.0 or higher (Tested on v11.6.2)
- **Python**: v3.10 to v3.15 — [python.org](https://python.org/)
- **Database Options**:
  - **Option A (Containerized)**: Docker Desktop / Podman — [docker.com](https://www.docker.com/)
  - **Option B (Direct)**: PostgreSQL 16+ running locally on port 5432 — [postgresql.org](https://www.postgresql.org/)

---

## 2. Monorepo Installation & Setup

Navigate into the `smartai/` monorepo root:
```bash
cd smartai
```

### 2.1 Backend Dependencies
```bash
cd apps/backend
npm install
npm run build
```

### 2.2 Frontend Dependencies
```bash
cd ../frontend
npm install
npm run build
```

### 2.3 Python AI Service Dependencies
```bash
cd ../ai-service
python -m venv .venv

# On Windows (PowerShell):
.venv\Scripts\Activate.ps1
# On macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
```

---

## 3. Environment Configuration

### 3.1 Backend (`apps/backend/.env`)
Copy `.env.example` to `.env`:
```bash
cd apps/backend
cp .env.example .env
```
Key configuration values:
- `PORT=5000` *(Note: If port 5000 is occupied by another local service on your machine, set `PORT=5001`)*
- `NODE_ENV=development`
- `DATABASE_URL="postgresql://<DB_USER>:<DB_PASSWORD>@localhost:5432/smartai_db?schema=public"` *(Admin / Migration URL with DDL permissions)*
- `APP_DATABASE_URL="postgresql://smartai_app_runtime:<SECURE_RUNTIME_PASSWORD>@localhost:5432/smartai_db?schema=public"` *(Restricted Non-Superuser Runtime Role — provisioned out-of-band via `npm run db:provision-runtime`)*
- `JWT_ACCESS_SECRET="<YOUR_MINIMUM_32_CHAR_ACCESS_SECRET>"`
- `JWT_REFRESH_SECRET="<YOUR_MINIMUM_32_CHAR_REFRESH_SECRET>"`
- `JWT_EXPIRES_IN="15m"`
- `JWT_REFRESH_EXPIRES_IN="7d"`
- `JWT_ISSUER="smartai-auth-service"`
- `JWT_AUDIENCE="smartai-client-application"`
- `AI_SERVICE_URL="http://localhost:8000"`
- `CORS_ORIGIN="http://localhost:5173"`

### 3.2 Frontend (`apps/frontend/.env`)
```bash
cd apps/frontend
cp .env.example .env
```
Key values:
- `VITE_API_URL="http://localhost:5000/api"`
- `VITE_AI_SERVICE_URL="http://localhost:8000"`

### 3.3 AI Service (`apps/ai-service/.env`)
```bash
cd apps/ai-service
cp .env.example .env
```

---

## 4. Fresh Installation & Service Startup Sequence

When setting up a new workstation, testing environment, or production node, execute the services in this exact order:

### 4.1 Step 1: Configure Administrative Database Connection
Ensure PostgreSQL is running locally (port 5432) or via Docker (`npm run docker:up`).
In `apps/backend/.env`, configure `DATABASE_URL` with an administrative database user possessing `CREATEROLE` or `SUPERUSER` privileges (e.g., `postgres`).

### 4.2 Step 2: Apply Database Migrations
Run all migrations from `apps/backend/`:
```bash
cd apps/backend
npx prisma migrate deploy
```
*Note on Security:* Migration 14 establishes the `smartai_app_runtime` role and domain permissions. Migration 15 immediately disables login (`ALTER ROLE ... NOLOGIN`), ensuring that the historical credential cannot be used to authenticate in any fresh installation.

### 4.3 Step 3: Provision Runtime Role & Credential
Generate an environment-specific, high-entropy credential and activate the runtime role:
```bash
npm run db:provision-runtime
```
This utility:
- Generates 256 bits of cryptographic entropy (`crypto.randomBytes(32)`).
- Re-enables login and applies the password in PostgreSQL via `ALTER ROLE smartai_app_runtime WITH LOGIN PASSWORD ...`.
- Automatically populates `APP_DATABASE_URL` in your local `.env` file.
- Verifies authentication and asserts that access to `smartai_internal` is strictly denied.

### 4.4 Step 4: Launch Backend API
Start the backend using the provisioned `smartai_app_runtime` non-superuser credential:
```bash
npm run dev
```
- Server URL: `http://localhost:5000`
- Canonical Health Endpoint: `http://localhost:5000/api/v1/health`

### 4.5 Launch Python AI Service
```bash
cd apps/ai-service
.venv\Scripts\activate
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Service URL: `http://localhost:8000`
- Interactive OpenAPI Docs: `http://localhost:8000/api/v1/docs`
- Health Endpoint: `http://localhost:8000/health`

### 4.6 Launch Frontend Web Application
```bash
cd apps/frontend
npm run dev
```
- Web Application: `http://localhost:5173`

---

## 5. Development Quality & Testing Commands

### Monorepo Validation
Run from `smartai/` root:
- `npm run typecheck`: Validates full TypeScript strict typing across frontend and backend.
- `npm run lint:frontend`: Runs ESLint over React code.
- `npm run build`: Compiles both frontend and backend bundles for production deployment.

### Backend Automated Test & Provisioning Suites
Run from `apps/backend/`:
- `npm run db:provision-runtime`: Securely provisions or rotates the non-superuser PostgreSQL `smartai_app_runtime` credential with 256-bit entropy and updates `.env` out-of-band.
- `npm run test:phase3:slice1`: Executes the Phase 3 Slice 1 Backend Foundation & Authentication test suite (32 tests).
- `npm run test:slice1`: Phase 2 Slice 1 Identity & IAM regression tests (12 tests).
- `npm run test:slice2`: Phase 2 Slice 2 Academic Hierarchy regression tests (16 tests).
- `npm run test:slice3`: Phase 2 Slice 3 Academic Relationships regression tests (22 tests).
- `npm run test:slice4`: Phase 2 Slice 4 Attendance & Biometrics regression tests (48 tests).
- `npm run test:slice5`: Phase 2 Slice 5 Governance & Auditing regression tests (39 tests).
- `npm test`: Runs all cumulative regression and Phase 3 suites (169 total tests).
