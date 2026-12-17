# SmartAI 2.0 — Face Verification API Specification

## 1. Overview & Verification Lifecycle

Face Verification in SmartAI 2.0 verifies a live facial probe against the student's encrypted reference biometric template.

Verification can occur via:
1. **Standalone Face Verification API (`POST /api/v1/biometrics/verify-face`)**: Used for pre-verification, proctoring checks, or verification without immediately marking attendance.
2. **Attendance Check-in Orchestration (`POST /api/v1/attendance-records/mark`)**: Used for end-to-end multi-factor attendance verification (Face + QR + GPS).

### Verification Pipeline:
```
Client Live Image (Base64 JPEG)
       │
       ▼
1. Active Consent & Profile Validation (DB Query)
       │
       ▼
2. In-Memory Key Derivation (HKDF-SHA256) & AES-256-GCM Template Decryption
       │
       ▼
3. AI Service Probe Inference (/internal/v1/faces/embeddings)
       │ (128-d unit vector, L2 normalized)
       ▼
4. Cosine Similarity Matching: cos_sim(u, v) >= 0.363
       │
       ├── Match Failed (< 0.363) ──> Record FAILED VerificationAttempt ──> Reject with 400
       │
       └── Match Succeeded (>= 0.363)
              │
              ▼
       5. Multi-Factor Check:
              ├── Session QR Enabled? ──> Validate & Consume QR Nonce
              └── Session GPS Enabled? ──> Validate Geofence Radius
              │
              ▼
       6. Record SUCCESS VerificationAttempt & Issue AttendanceRecord (Status: PRESENT)
```

---

## 2. Standalone Face Verification Endpoint

### `POST /api/v1/biometrics/verify-face`

Validates a live probe image against the student's enrolled biometric profile for an attendance session.

#### Headers
```http
Authorization: Bearer <jwt-access-token>
x-institution-id: <institution-uuid>
Content-Type: application/json
```

#### Request Body
```json
{
  "attendanceSessionId": "24847e9d-6d09-42c6-b1e6-853cb84c8812",
  "studentEnrollmentId": "e41e8aaa-259e-4c7f-b3f6-dae4f4e63d84",
  "faceImageBase64": "<base64-encoded-jpeg>"
}
```

#### Successful Response (200 OK)
```json
{
  "success": true,
  "message": "Face verification succeeded",
  "data": {
    "isMatch": true,
    "similarityScore": 0.8842,
    "thresholdUsed": 0.363,
    "verificationAttemptId": "7c12f021-3965-4f45-9856-74944ec73160",
    "verifiedAt": "2026-11-18T14:15:28.120Z"
  }
}
```

#### Mismatched Face Response (400 Bad Request)
```json
{
  "success": false,
  "message": "Face biometric verification failed (similarity 0.142 < 0.363)",
  "code": "FACE_VERIFICATION_FAILED",
  "requestId": "4c4f5c04-713b-40f0-aa70-2c08a6ca2820"
}
```
*Database Record*: An immutable `VerificationAttempt` is recorded in PostgreSQL with:
- `verification_method`: `FACE`
- `result`: `FAILED`
- `failure_reason`: `FACE_MATCH_FAILED`
- `metadata`: `{"similarityScore": 0.142, "thresholdUsed": 0.363, "confidence": 0.992}`

---

## 3. Integrated Multi-Factor Attendance Check-in

### `POST /api/v1/attendance-records/mark`

Performs multi-factor verification (Face + QR + GPS) and creates an attendance record when all required verification factors pass.

#### Headers
```http
Authorization: Bearer <jwt-student-token>
x-institution-id: <institution-uuid>
Content-Type: application/json
```

#### Request Body
```json
{
  "attendanceSessionId": "24847e9d-6d09-42c6-b1e6-853cb84c8812",
  "studentEnrollmentId": "e41e8aaa-259e-4c7f-b3f6-dae4f4e63d84",
  "attendanceMethod": "FACE_GPS",
  "qrNonce": "a7b8c9d0e1f24356",
  "coordinates": {
    "latitude": 12.9716,
    "longitude": 77.5946
  },
  "faceImageBase64": "<base64-encoded-jpeg>"
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "message": "Attendance recorded and verified successfully",
  "data": {
    "id": "b184f932-a9e0-4786-905a-526bfd8955cf",
    "attendanceSessionId": "24847e9d-6d09-42c6-b1e6-853cb84c8812",
    "studentEnrollmentId": "e41e8aaa-259e-4c7f-b3f6-dae4f4e63d84",
    "status": "PRESENT",
    "attendanceMethod": "FACE_GPS",
    "verificationStatus": "VERIFIED",
    "checkInAt": "2026-11-18T14:15:28.125Z",
    "isManuallyMarked": false
  }
}
```

---

## 4. Anti-Bypass & Security Invariants

| Attack / Abuse Vector | Mitigation Mechanism | Enforced Error |
| :--- | :--- | :--- |
| **Missing QR on QR-enabled session** | Server validates `session.qrEnabled`. If set, QR challenge cannot be skipped even if face matches. | `400 QR_NONCE_REQUIRED` |
| **GPS spoofing / Geofence breach** | Server calculates Great Circle distance from classroom center. | `400 GEOFENCE_EXCEEDED` |
| **Tampered Ciphertext / Vector** | AES-256-GCM 128-bit authentication tag verification fails on tamper. | `500 CRYPTO_INTEGRITY_FAILURE` |
| **Revoked / Withdrawn Consent** | Application checks `findActiveConsent()`. Triggers revoke active profile. | `400 CONSENT_REQUIRED` |
| **Rapid Brute Force Matching** | In-memory failed verification tracker throttles enrollments after 5 rapid failures. | `429 RATE_LIMIT_EXCEEDED` |
| **Plaintext Leakage** | All controllers explicitly sanitize DTOs; audit logs and responses omit embeddings. | Zero biometric leakage |
