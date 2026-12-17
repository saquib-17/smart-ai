# 🚀 SmartAI 2.0 — Multi-Tenant AI Attendance & Classroom Intelligence

SmartAI 2.0 is an enterprise-grade, zero-budget, multi-tenant academic attendance management platform built with modern full-stack web technologies and biometric computer vision.

---

## 🏗️ Architecture Overview

The system is organized as a clean modular monorepo:

- **Frontend (`apps/frontend`)**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React, and shadcn/ui.
- **Backend (`apps/backend`)**: Node.js, Express, TypeScript (Strict Mode), Prisma ORM, PostgreSQL, Zod validation, and centralized error handling.
- **AI Microservice (`apps/ai-service`)**: Python 3.10+, FastAPI, Uvicorn, and Pydantic.
- **Infrastructure (`docker/`)**: Docker Compose orchestration for local PostgreSQL persistence.
- **Documentation (`project-docs/`)**: Complete software engineering specification suite.

---

## ⚡ Quickstart

### 1. Database (PostgreSQL)
Run PostgreSQL via Docker Compose:
```bash
npm run docker:up
```
*(Or use a local PostgreSQL 16+ instance running on port 5432).*

### 2. Backend API
```bash
cd apps/backend
npm install
npm run build
npm run dev
```
Health Check: [http://localhost:5000/api/health](http://localhost:5000/api/health)

### 3. AI Biometric Microservice
```bash
cd apps/ai-service
python -m venv .venv
# On Windows:
.venv\Scripts\activate
# On Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000 --reload
```
Health Check: [http://localhost:8000/health](http://localhost:8000/health)

### 4. Frontend Web App
```bash
cd apps/frontend
npm install
npm run dev
```
Web App: [http://localhost:5173](http://localhost:5173)

---

## 📜 Monorepo Workspace Commands

From the `smartai/` root:
- `npm run dev:frontend`: Launch Vite development server
- `npm run dev:backend`: Launch Express backend with hot reloading (`tsx`)
- `npm run build`: Compile both backend and frontend for production
- `npm run lint:frontend`: Run ESLint on frontend code
- `npm run typecheck`: Run full TypeScript checks across all apps

---

## 📚 Project Documentation
All formal design documents are maintained in `project-docs/`:
- `project-docs/development/LEGACY_CODEBASE_AUDIT.md`: Complete audit of legacy system
- `project-docs/development/REBUILD_STRATEGY.md`: Target architecture and implementation roadmap
- `project-docs/development/PHASE_00_SETUP.md`: Infrastructure & monorepo setup guide
- `project-docs/development/ENVIRONMENT_SETUP.md`: Zero-cost local development guide
- `project-docs/development/PHASE_00_COMPLETION_REPORT.md`: Verification report for Phase 0
