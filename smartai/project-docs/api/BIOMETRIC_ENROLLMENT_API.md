# SmartAI 2.0 — Biometric Enrollment API Specification

## 1. Overview & Architecture

The SmartAI 2.0 Biometric Enrollment subsystem provides institutional student biometric registration with privacy-by-design guarantees, explicit self-service student consent, AES-256-GCM envelope encryption, and zero raw facial image retention.

### Key Architectural Tenets:
1. **Explicit Self-Service Consent**: Students must explicitly grant consent before any facial biometrics may be enrolled. Administrators and faculty cannot grant consent on behalf of students.
2. **Zero Raw Image Persistence**: Live enrollment images are sent to the local Python AI service solely for in-memory 128-dimensional float32 embedding extraction. Raw images are never saved to disk, object storage, or databases.
3. **Envelope Encryption**: Embeddings are unit-normalized ($L_2 = 1.0$) and encrypted in application memory using AES-256-GCM with tenant-isolated keys derived via HKDF-SHA256 from `BIOMETRIC_ENCRYPTION_KEY` and the `institutionId`.
4. **Data Minimization & Safe Serialization**: API endpoints never return plaintext embeddings, ciphertext, encryption nonces, or authentication tags. Only non-sensitive metadata (status, version, model, enrollment timestamps) is exposed.
5. **GDPR / DPDP Right to Erasure**: Deleting an enrolled profile immediately cryptographically shreds stored ciphertexts with `[SCRUBBED_GDPR_COMPLIANCE]` and marks the profile status as `DELETED`.

---

## 2. Biometric Consent Endpoints

### 2.1 Explicit Grant Consent
**`POST /api/v1/biometrics/consent`**

Requires: `student` role or self-service membership token with `ATTENDANCE_RECORD_SUBMIT`.
*Note*: Strict ownership checks enforce that the caller can only grant consent for their own student membership. Any attempt by administrators to grant consent on behalf of a student is rejected with `403 Forbidden` (`CONSENT_STUDENT_ONLY`).

#### Headers
```http
Authorization: Bearer <jwt-access-token>
x-institution-id: <institution-uuid>
Content-Type: application/json
```

#### Request Body
```json
{
  "consentVersion": "v1.0",
  "purpose": "Facial biometric recognition for automated institutional attendance verification"
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "message": "Biometric consent granted successfully",
  "data": {
    "id": "e4277742-f254-47d3-9bc0-d6365bbca114",
    "institutionId": "3717c866-043f-4e5b-9b7b-a6bd6c6d2f42",
    "studentMembershipId": "d6b8e686-484c-41c0-872a-ff1178f51ad4",
    "consentVersion": "v1.0",
    "purpose": "Facial biometric recognition for automated institutional attendance verification",
    "status": "GRANTED",
    "consentedAt": "2026-11-18T14:15:26.107Z",
    "withdrawnAt": null,
    "createdAt": "2026-11-18T14:15:26.107Z",
    "updatedAt": "2026-11-18T14:15:26.107Z"
  }
}
```

---

### 2.2 Withdraw Consent
**`POST /api/v1/biometrics/consent/withdraw`**

Withdraws active biometric consent.
*Database Cascade*: PostgreSQL trigger `trg_cascade_consent_withdrawal_to_profiles` automatically cascades to transition any active biometric profiles belonging to the student to `REVOKED`.

#### Request Body
```json
{
  "reason": "Student request for biometric opt-out"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Biometric consent withdrawn successfully. Associated biometric profiles have been revoked.",
  "data": {
    "id": "e4277742-f254-47d3-9bc0-d6365bbca114",
    "status": "WITHDRAWN",
    "withdrawnAt": "2026-11-18T14:15:26.940Z",
    "updatedAt": "2026-11-18T14:15:26.940Z"
  }
}
```

---

### 2.3 Get Current Active Consent
**`GET /api/v1/biometrics/consent`**

Retrieves the caller's active consent record (or an administrator inspecting a student's consent with `ATTENDANCE_READ_ALL`).

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "hasActiveConsent": true,
    "consent": {
      "id": "e4277742-f254-47d3-9bc0-d6365bbca114",
      "consentVersion": "v1.0",
      "purpose": "Facial biometric recognition for automated institutional attendance verification",
      "status": "GRANTED",
      "consentedAt": "2026-11-18T14:15:26.107Z"
    }
  }
}
```

---

### 2.4 Get Consent History
**`GET /api/v1/biometrics/consent/history`**

Lists chronological history of consent decisions for audit purposes.

#### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "id": "e4277742-f254-47d3-9bc0-d6365bbca114",
      "consentVersion": "v1.0",
      "purpose": "Facial biometric recognition for automated institutional attendance verification",
      "status": "GRANTED",
      "consentedAt": "2026-11-18T14:15:26.107Z",
      "withdrawnAt": null
    }
  ]
}
```

---

## 3. Biometric Profile Enrollment Endpoints

### 3.1 Enroll Facial Biometric Profile
**`POST /api/v1/biometrics/enroll`**

Enrolls a student's facial template.
- Checks that the student possesses an active `GRANTED` consent.
- Submits base64 JPEG image to Python AI service `/internal/v1/faces/embeddings`.
- Verifies 128-dimensional unit vector.
- Encrypts vector using AES-256-GCM.
- Persists encrypted envelope in `BiometricProfile`.
- Returns sanitized metadata shell (never ciphertext or vectors).

#### Request Body
```json
{
  "faceImageBase64": "<base64-encoded-jpeg>",
  "replaceExisting": false
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "message": "Biometric profile enrolled successfully",
  "data": {
    "id": "f8623724-5264-469b-81f1-ec5a9163152a",
    "institutionId": "3717c866-043f-4e5b-9b7b-a6bd6c6d2f42",
    "studentMembershipId": "d6b8e686-484c-41c0-872a-ff1178f51ad4",
    "biometricConsentId": "e4277742-f254-47d3-9bc0-d6365bbca114",
    "modelName": "facenet512",
    "modelVersion": "1.0.0",
    "templateVersion": 1,
    "status": "ACTIVE",
    "enrolledAt": "2026-11-18T14:15:27.253Z",
    "lastVerifiedAt": null,
    "createdAt": "2026-11-18T14:15:27.253Z",
    "updatedAt": "2026-11-18T14:15:27.253Z"
  }
}
```

#### Error Responses
- `400 CONSENT_REQUIRED`: No active biometric consent found for student.
- `400 FACE_NOT_FOUND`: No human face detected in provided image.
- `400 MULTIPLE_FACES_DETECTED`: Image contains more than one face.
- `400 IMAGE_QUALITY_INSUFFICIENT`: Image is blurry, occluded, or too dark.
- `409 PROFILE_ALREADY_EXISTS`: Student already has an active profile. Set `replaceExisting: true` to update.
- `503 AI_SERVICE_UNAVAILABLE`: Python AI service is unreachable or offline.

---

### 3.2 Get Active Biometric Profile Metadata
**`GET /api/v1/biometrics/profile`**

Returns sanitized metadata for the student's active biometric profile.

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "hasActiveProfile": true,
    "profile": {
      "id": "f8623724-5264-469b-81f1-ec5a9163152a",
      "modelName": "facenet512",
      "modelVersion": "1.0.0",
      "templateVersion": 1,
      "status": "ACTIVE",
      "enrolledAt": "2026-11-18T14:15:27.253Z",
      "lastVerifiedAt": "2026-11-18T14:15:28.120Z"
    }
  }
}
```

---

### 3.3 Right to Erasure / GDPR Profile Shredding
**`DELETE /api/v1/biometrics/profile`**

Permanently cryptographically shreds the student's biometric templates.

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Biometric profile deleted and cryptographically shredded successfully",
  "data": {
    "id": "f8623724-5264-469b-81f1-ec5a9163152a",
    "status": "DELETED",
    "deletedAt": "2026-11-18T14:15:29.412Z"
  }
}
```

Database state after deletion:
- `template_ciphertext`: `[SCRUBBED_GDPR_COMPLIANCE]`
- `encryption_nonce`: `[SCRUBBED_NONCE]`
- `authentication_tag`: `[SCRUBBED_TAG]`
- `status`: `DELETED`
