# SmartAI 2.0 — Privacy-Conscious Biometric Architecture & Data Model

**Document Version:** 1.0.0  
**Phase:** Phase 1 — Database Architecture & Multi-Tenant System Design  
**Compliance Standard:** ISO/IEC 19794 (Biometric Data Interchange), GDPR Article 9 (Special Category Data), FERPA & Indian DPDP Act 2023 Principles  

---

## 1. Ethical & Legal Engineering Mandate

Biometric facial recognition involves sensitive biometric data. In the legacy SmartAI prototype, raw 128-dimensional floating-point vectors were stored in plaintext inside the standard `User.faceData` column without consent tracking, model versioning, or lifecycle safeguards.

SmartAI 2.0 establishes a **Privacy-by-Design Biometric Architecture** built upon four non-negotiable principles:
1. **Explicit, Granular Consent**: No camera frame can be captured or processed without a cryptographically timestamped consent agreement.
2. **Zero Raw Image Retention**: Raw webcam images exist only in volatile server memory (RAM) during vector transformation. Neither the Express backend nor the FastAPI microservice ever writes image buffers to disk, cloud buckets, or database fields.
3. **Template Segregation & Encryption at Rest**: Biometric vectors are decoupled from user profile records and stored encrypted with AES-256-GCM.
4. **Right to Biometric Erasure**: Students can revoke consent and permanently purge their biometric vectors at any time without forfeiting their right to attend classes (via Dynamic QR or Manual attendance fallbacks).

---

## 2. Biometric Data Flow Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CLIENT BROWSER (STUDENT)                        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ 1. Explicit Consent Signed
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   NODE.JS BACKEND (EXPRESS MONOLITH)                   │
│  - Records `biometric_consents` entry with IP and timestamp            │
│  - Unlocks camera capture on frontend                                  │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ 2. Ephemeral Frame Buffer (In-Memory)
                                    │    Internal mTLS / Shared Secret Header
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                PYTHON AI MICROSERVICE (FASTAPI / OPENCV)               │
│  - Validates Face Presence (enforce_detection=True)                    │
│  - Validates Two-Tier Liveness (Passive texture + Active challenge)    │
│  - Extracts 128-d / 512-d mathematical embedding vector                │
│  - Immediately drops / garbage-collects image buffer from RAM          │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ 3. Returns vector embedding array
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   NODE.JS BACKEND (ENCRYPTION LAYER)                   │
│  - Encrypts vector using AES-256-GCM with Institution Master Key       │
│  - Calculates SHA-256 integrity hash of vector                         │
│  - Saves to isolated `biometric_profiles` table                        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ 4. Persists ciphertext
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   POSTGRESQL (ENCRYPTED STORAGE)                       │
│  - `biometric_profiles` (Ciphertext, IV, Tag, Hash, Model Metadata)   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Data Schema & Table Specifications

### 3.1 `biometric_consents` (Audit Trail of Consent)

Every enrollment action must link to a valid consent record. Consent withdrawal immediately invalidates active profiles and blocks subsequent biometric verification.

```sql
CREATE TYPE consent_status AS ENUM ('GRANTED', 'WITHDRAWN', 'REVOKED', 'EXPIRED');

CREATE TABLE biometric_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    consent_version VARCHAR(32) NOT NULL,
    purpose VARCHAR(255) NOT NULL,
    status consent_status NOT NULL DEFAULT 'GRANTED',
    consented_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    withdrawn_at TIMESTAMPTZ NULL,
    recorded_by_membership_id UUID NULL REFERENCES institution_memberships(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_active_student_biometric_consent 
ON biometric_consents(student_membership_id) 
WHERE (status = 'GRANTED');
```

### 3.2 `biometric_profiles` (Isolated Biometric Template)

The mathematical vector is isolated from the `users` and `institution_memberships` tables. Ordinary user profile queries (`SELECT id, name, email FROM users`) never touch or load biometric vectors into memory.

```sql
CREATE TYPE biometric_profile_status AS ENUM ('ACTIVE', 'INACTIVE', 'REVOKED', 'DELETED');

CREATE TABLE biometric_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_membership_id UUID NOT NULL REFERENCES institution_memberships(id) ON DELETE RESTRICT,
    biometric_consent_id UUID NOT NULL REFERENCES biometric_consents(id) ON DELETE RESTRICT,
    template_ciphertext TEXT NOT NULL,
    encryption_nonce VARCHAR(64) NOT NULL,
    authentication_tag VARCHAR(64) NOT NULL,
    encryption_algorithm VARCHAR(32) NOT NULL DEFAULT 'AES-256-GCM',
    encryption_key_version VARCHAR(32) NOT NULL DEFAULT 'v1',
    model_name VARCHAR(64) NOT NULL DEFAULT 'FaceNet-128',
    model_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    template_version INT NOT NULL DEFAULT 1,
    status biometric_profile_status NOT NULL DEFAULT 'ACTIVE',
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_verified_at TIMESTAMPTZ NULL,
    deleted_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_active_student_biometric_profile 
ON biometric_profiles(student_membership_id) 
WHERE (status = 'ACTIVE');
```

---

## 4. Encryption at Rest & Secure Communication

### 4.1 Cryptographic Storage Format & Two-Tier Key Management (KEK / DEK)

- **Key Separation Mandate**: Biometric encryption keys are **strictly forbidden from being stored in the database**.
- **Two-Tier Key Hierarchy**:
  1. **Key Encryption Key (KEK)**: An institution-level master key derived at application runtime from a high-entropy environment secret (`BIOMETRIC_MASTER_KEY` / KMS) combined with the institution's UUID via HKDF (RFC 5869) or managed via dedicated KMS (AWS KMS, GCP Cloud KMS, HashiCorp Vault).
  2. **Data Encryption Key (DEK)**: An ephemeral or per-profile symmetric 256-bit key used to encrypt the 512-dimensional vector. The DEK can be envelope-wrapped by the KEK and stored in KMS or external key ring.
- **Key Rotation Strategy**:
  - The `encryption_key_version` column tracks the active KEK version (e.g. `'v1'`, `'v2'`).
  - Rotating the KEK requires re-wrapping profile DEKs without re-encrypting underlying vector embeddings.
  - To rotate a DEK, the vector is decrypted using DEK_old and re-encrypted using DEK_new.

#### 4.1.1 Zero-Cost Local Development ($0 Budget) vs Production Enterprise KMS Path
- **Local Development Environment ($0 Budget)**:
  - Standard Node.js `crypto` module (`crypto.randomBytes(32)` for per-profile DEKs, `crypto.createCipheriv('aes-256-gcm', dek, iv)` for encryption).
  - The master KEK is loaded from a local `.env.local` secret (`BIOMETRIC_MASTER_KEY_SECRET`) and combined with the tenant UUID via HKDF-SHA256 (`crypto.hkdfSync`).
  - Zero external cloud services, API bills, or enterprise KMS licenses required.
- **Production Enterprise KMS Path (Future Scaled Deployment)**:
  - Integration with AWS KMS / GCP Cloud KMS / HashiCorp Vault transit secrets engine.
  - Centralized HSM key protection, audited access logs, hardware root of trust, and automated annual KEK key rotation.
  - **No external KMS/Vault integration has been falsely claimed as built** in this database implementation phase; the database schema and crypto columns (`encryption_key_version`, `encryption_nonce`, `authentication_tag`, `template_ciphertext`) provide the exact storage envelope required for both local and cloud KMS providers.

The floating-point array (e.g. 512 floats) is serialized to binary, encrypted via **AES-256-GCM**, and stored with distinct cryptographic components:
- `encryption_nonce`: 12-byte (96-bit) initialization vector (Hex-encoded).
- `template_ciphertext`: Encrypted binary vector payload (Base64-encoded).
- `authentication_tag`: 16-byte (128-bit) authentication tag ensuring ciphertext integrity (Hex-encoded).

```typescript
// Explicit database columns in biometric_profiles:
// template_ciphertext: string (Base64)
// encryption_nonce: string (Hex)
// authentication_tag: string (Hex)
// encryption_algorithm: 'AES-256-GCM'
// encryption_key_version: 'v1'
```

### 4.2 Cryptographic Erasure & Database Backup Implications

In standard relational architectures, executing an `UPDATE` or `DELETE` on a row removes the data from active pages, but the data persists in PostgreSQL Write-Ahead Logs (WAL), point-in-time recovery archives, and historical cold backups (e.g. daily pg_dump or AWS EBS snapshots).

To satisfy the GDPR Article 17 and Indian DPDP Act 2023 **Right to Erasure** across all disaster recovery backups without needing to re-write historical backups:
1. **Cryptographic Shredding (Erasure)**:
   - Each student's biometric profile is encrypted with their dedicated Per-Profile DEK.
   - When a student exercises their Right to Erasure or withdraws consent, their DEK is permanently destroyed from the Key Management Store / KMS key ring.
   - Without the unique DEK, the `template_ciphertext` remaining in database snapshots, WAL archives, and cold storage backups becomes mathematically unrecoverable noise (indistinguishable from random data).
2. **Dual-Layer Database Sanitization**:
   - In the active database, the profile status transitions to `DELETED`.
   - `deleted_at` timestamp is recorded.
   - `template_ciphertext`, `encryption_nonce`, and `authentication_tag` are overwritten with sanitized sentinel values (`[SCRUBBED_GDPR_COMPLIANCE]`).
   - The metadata shell is preserved for compliance auditing without retaining any residual biometric data.

### 4.3 Backend-to-AI Microservice Secure Bus
To prevent exposing biometric templates or face images to unauthorized network actors:
1. **Network Boundary Isolation**: The Python FastAPI microservice runs inside an internal Docker network or is bound strictly to `127.0.0.1`. It is never exposed to the public Internet or client browsers.
2. **Pre-Shared Internal Secret**: Every HTTP dispatch between Node.js and FastAPI includes a cryptographically secure header:
   ```
   X-Internal-Secret: <SHA-256 Token configured in .env>
   ```
   Requests lacking this header are immediately rejected with HTTP 403 Forbidden.
3. **Decryption-on-the-Fly**: During verification, the Node.js backend decrypts the stored vector into an ephemeral memory buffer and passes `{ live_image: base64, stored_vector: [float...] }` over the local loopback connection directly to FastAPI. The decrypted vector is garbage collected immediately after the HTTP transaction completes.

---

## 5. Right to Erasure & Deletion Lifecycle

When a student exercises their legal right to delete their biometric profile, or when an Institution Admin resets a student's biometric identity:

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant API as Node.js Backend API
    participant KMS as Key Management Store
    participant DB as PostgreSQL Database
    participant Audit as Audit Logging Service

    Student->>API: POST /api/biometrics/withdraw-consent {membershipId}
    API->>DB: UPDATE biometric_consents SET status = 'WITHDRAWN', withdrawn_at = NOW()
    API->>KMS: Permanently Destroy Student Profile DEK (Cryptographic Erasure)
    API->>DB: UPDATE biometric_profiles SET status = 'DELETED', template_ciphertext = '[SCRUBBED]', deleted_at = NOW()
    API->>Audit: Write AUDIT_LOG: "BIOMETRIC_PROFILE_PURGED", Actor: StudentId
    API-->>Student: 200 OK: Biometric template permanently erased.
```

- **Zero Residual Footprint**: The `template_ciphertext` is overwritten in the live database, and the DEK is purged from KMS to ensure total cryptographic erasure across backups.
- **Alternative Attendance Unaffected**: The student automatically transitions to **Dynamic Rotating QR** or **Manual Teacher Check-in** with zero academic penalty.
