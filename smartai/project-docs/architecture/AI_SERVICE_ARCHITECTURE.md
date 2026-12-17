# SmartAI 2.0 — AI Service Architecture Specification

**Status:** APPROVED & IMPLEMENTED  
**Version:** 2.0.0  
**Phase:** 3, Slice 6  
**Service:** Biometric Face Recognition Engine (`smartai/apps/ai-service`)

---

## 1. Executive Summary & Microservice Boundary

SmartAI 2.0 utilizes a modular monolith architecture for enterprise academic and attendance orchestration (`smartai/apps/backend`), paired with an isolated, high-performance Python microservice (`smartai/apps/ai-service`) dedicated strictly to stateless biometric inference.

### Architectural Principles
1. **Separation of Concerns:** The Node.js Express backend handles business logic, tenant isolation, authentication/RBAC, database persistence, biometric consent, and AES-256-GCM encryption of biometric profiles. The Python AI service is completely stateless, having zero direct access to PostgreSQL, user tables, or persistence layers.
2. **Strict Ephemeral In-Memory Processing:** Raw facial image buffers are received over authenticated HTTP streams, processed entirely within RAM via OpenCV, converted into normalized embeddings, and instantly released. No images or unencrypted embeddings are ever written to disk or logged.
3. **CPU-First Inference & Zero Cloud Reliance:** The entire biometric pipeline runs deterministically on standard multicore host CPUs using optimized ONNX runtimes inside OpenCV DNN, eliminating third-party cloud API costs, external latency, and vendor lock-in.

---

## 2. Component Architecture

```mermaid
flowchart TD
    subgraph ClientLayer["Client & Edge Layer"]
        MobileApp["Mobile App (Student/Teacher)"]
        WebAdmin["Web Admin Portal"]
    end

    subgraph BackendMonolith["Node.js Express Backend (:5000)"]
        AuthMiddleware["Tenant & Auth Middleware"]
        ConsentService["Biometric Consent Manager"]
        CryptoService["AES-256-GCM Biometric Vault"]
        AttendanceController["Attendance Verification Orchestrator"]
        PostgresDB[(PostgreSQL 16 DB)]
    end

    subgraph PythonMicroservice["Python AI Microservice (:8000)"]
        ServiceAuth["Internal API Key / Bearer Auth"]
        ImageSanitizer["Image Preprocessor & Sanitizer\n(Magic Bytes, Dim Bounds, Brightness/Blur)"]
        YuNetEngine["Face Detection Engine\n(OpenCV YuNet - ONNX)"]
        LandmarkAligner["Landmark 5-Point Affine Aligner\n(112x112 Crop)"]
        SFaceEngine["Embedding Feature Generator\n(OpenCV SFace - ONNX)"]
        L2NormValidator["L2 Normalization & Safety Validator\n(||v|| = 1.0, 128-d)"]
        CosineComparator["Cosine Metric Matcher\n(Inner Product & Provisional Threshold)"]
    end

    MobileApp -->|Submit Verification Selfie| BackendMonolith
    AttendanceController -->|Check Active Consent| ConsentService
    ConsentService -->|Query Consent Status| PostgresDB
    AttendanceController -->|Retrieve Encrypted Profile| CryptoService
    CryptoService -->|Decrypt AES-256-GCM Embedding| AttendanceController
    AttendanceController -->|POST /internal/v1/faces/embeddings| ServiceAuth
    ServiceAuth --> ImageSanitizer
    ImageSanitizer --> YuNetEngine
    YuNetEngine -->|Bounding Box + 5 Landmarks| LandmarkAligner
    LandmarkAligner --> SFaceEngine
    SFaceEngine --> L2NormValidator
    L2NormValidator -->|Return 128-d Vector| AttendanceController
    AttendanceController -->|POST /internal/v1/faces/compare| CosineComparator
    CosineComparator -->|Cosine Match Result| AttendanceController
```

---

## 3. Core Modules & Responsibilities

| Module Path | Primary Responsibility |
|---|---|
| `app.core.config` | Pydantic Settings model loading environment variables, model paths, image boundaries, and algorithm thresholds. |
| `app.core.exceptions` | Comprehensive hierarchical domain exceptions mapped to uniform JSON error bodies with HTTP status codes. |
| `app.core.security` | Constant-time (`hmac.compare_digest`) verification of `X-Internal-API-Key` or `Authorization: Bearer` headers. |
| `app.core.logging` | Structured Python logging featuring `PrivacyMaskingFilter` to permanently scrub base64 image strings and embeddings. |
| `app.models.manager` | Thread-safe singleton model registry managing initialization, input sizing, and memory lifecycle of YuNet and SFace. |
| `app.services.image_processor` | In-memory image decoding (`cv2.imdecode`), magic bytes validation, dimension clamping, and Laplacian variance blur assessment. |
| `app.services.face_detector` | YuNet inference, 5-point facial landmark extraction (eyes, nose, mouth corners), and single-face constraint enforcement. |
| `app.services.face_embedder` | 112x112 affine alignment (`alignCrop`), SFace feature extraction, finite number validation, and L2 unit-norm scaling. |
| `app.services.face_comparator` | Cosine similarity $[-1.0, 1.0]$ and distance $[0.0, 2.0]$ computation with configurable threshold evaluation. |
| `app.api.v1.faces` | High-throughput REST API controllers for `/detect`, `/embeddings`, and `/compare`. |
| `app.api.v1.system` | Container orchestration probes (`/health`, `/ready`) exposing operational metrics and model readiness. |

---

## 4. Privacy & Biometric Data Handling Guarantees

1. **No Disk Spooling:** Images uploaded via `multipart/form-data` are decoded directly from memory streams (`UploadFile.read()`) into NumPy NDArrays. No temporary cache files are created in `/tmp` or anywhere on the filesystem.
2. **Redaction in Application Logs:** The custom logging filter `PrivacyMaskingFilter` intercepts log events and replaces any string matching image patterns or base64 streams with `[REDACTED_IMAGE_DATA_PAYLOAD]`.
3. **No Direct Database Connectivity:** The Python microservice has no database drivers or credentials configured. It operates strictly as an isolated compute kernel invoked solely by the trusted Node.js backend.
4. **Encryption Key Isolation:** Master biometric encryption keys (`BIOMETRIC_ENCRYPTION_KEY`) remain exclusively within the Node.js backend environment. The Python service only receives raw embeddings during comparison or extraction.

---

## 5. Security & Service-to-Service Authentication

Communication between the Node.js backend and the Python AI service occurs over internal container networks (`smartai_network` in Docker Compose or Kubernetes cluster networking):
- **Authentication Scheme:** Shared secret verified via `X-Internal-API-Key` header or `Authorization: Bearer <secret>`.
- **Side-Channel Mitigation:** Constant-time byte-level string comparison prevents timing attacks on key discovery.
- **Payload Restrictions:** 
  - Max image file size: 5 MB (`ImageSizeExceededError`, HTTP 413).
  - Min dimension: 100x100 px (`ImageDimensionError`, HTTP 400).
  - Max dimension: 4096x4096 px (`ImageDimensionError`, HTTP 400).
  - Authorized MIME types: `image/jpeg`, `image/png`, `image/webp`.
