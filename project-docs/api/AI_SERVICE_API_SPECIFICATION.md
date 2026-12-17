# SmartAI 2.0 — Biometric AI Service REST API Specification

**Service Name:** SmartAI 2.0 Biometric Microservice  
**Version:** 2.0.0  
**Base URL:** `http://localhost:8000` (Docker: `http://ai-service:8000`)  
**API Prefix:** `/internal/v1`  
**Authentication:** Internal Service API Key via `X-Internal-API-Key` or `Authorization: Bearer <token>`

---

## 1. Authentication & Security Headers

All endpoints under `/internal/v1/*` are restricted to authorized internal backend callers.

| Header Name | Type | Description |
|---|---|---|
| `X-Internal-API-Key` | String | Internal service pre-shared secret key. |
| `Authorization` | String | `Bearer <INTERNAL_API_SECRET>` format. |

Requests without valid credentials return `401 Unauthorized` with error code `UNAUTHORIZED_SERVICE_REQUEST`.

---

## 2. System Endpoints (Unauthenticated)

### 2.1. Liveness Probe
- **Endpoint:** `GET /health`
- **Purpose:** Used by container orchestrators to verify the process is alive.
- **Response:** `200 OK`
```json
{
  "status": "healthy",
  "service": "SmartAI 2.0 Biometric Microservice",
  "version": "2.0.0",
  "environment": "development",
  "python_version": "3.12.13",
  "timestamp": "2026-11-18T12:00:00.000000Z"
}
```

### 2.2. Readiness Probe
- **Endpoint:** `GET /ready`
- **Purpose:** Verifies that both YuNet and SFace ONNX models are loaded into memory and ready for inference.
- **Response:** `200 OK`
```json
{
  "status": "ready",
  "models_loaded": true,
  "detector_model": "face_detection_yunet_2023mar.onnx",
  "recognizer_model": "face_recognition_sface_2021dec.onnx",
  "embedding_dimension": 128,
  "memory_usage_mb": 102.84,
  "timestamp": "2026-11-18T12:00:00.000000Z"
}
```

---

## 3. Biometric Face Recognition Endpoints

### 3.1. Detect Faces
- **Endpoint:** `POST /internal/v1/faces/detect`
- **Content-Type:** `multipart/form-data`
- **Parameters:**
  - `file` (File, Required): Image file in JPEG, PNG, or WebP format (max 5 MB).
- **Status Codes:**
  - `200 OK`: Successful detection.
  - `400 Bad Request`: Invalid image, low resolution, or failed quality check.
  - `401 Unauthorized`: Missing or invalid internal secret.
  - `413 Payload Too Large`: Image file exceeds 5 MB.
- **Success Response (200 OK):**
```json
{
  "success": true,
  "face_count": 1,
  "faces": [
    {
      "face_index": 0,
      "confidence": 0.9842,
      "box": {
        "x": 120,
        "y": 85,
        "width": 160,
        "height": 210
      },
      "landmarks": [
        { "name": "right_eye", "x": 165.2, "y": 142.1 },
        { "name": "left_eye", "x": 235.4, "y": 141.8 },
        { "name": "nose_tip", "x": 201.0, "y": 185.3 },
        { "name": "right_mouth", "x": 172.5, "y": 231.0 },
        { "name": "left_mouth", "x": 228.7, "y": 230.8 }
      ]
    }
  ],
  "image_quality": {
    "brightness": 142.5,
    "sharpness_variance": 185.4,
    "is_acceptable_quality": true
  },
  "processing_time_ms": 78.4
}
```

---

### 3.2. Generate Face Embedding
- **Endpoint:** `POST /internal/v1/faces/embeddings`
- **Content-Type:** `multipart/form-data`
- **Parameters:**
  - `file` (File, Required): Image file containing exactly one human face.
- **Status Codes:**
  - `200 OK`: Successful 128-d embedding extraction.
  - `400 Bad Request`: `FACE_NOT_FOUND` (0 faces detected) or `MULTIPLE_FACES_DETECTED` (>1 faces).
  - `400 Bad Request`: `IMAGE_QUALITY_INSUFFICIENT` (blurry or underexposed).
  - `401 Unauthorized`: Invalid credentials.
- **Success Response (200 OK):**
```json
{
  "success": true,
  "embedding": [
    0.045218, -0.012481, 0.089124, 0.023412, "... (128 floats total)"
  ],
  "dimension": 128,
  "model_name": "SFace",
  "model_version": "2021dec",
  "normalized": true,
  "confidence": 0.9842,
  "bounding_box": {
    "x": 120,
    "y": 85,
    "width": 160,
    "height": 210
  },
  "image_quality": {
    "brightness": 142.5,
    "sharpness_variance": 185.4,
    "is_acceptable_quality": true
  },
  "processing_time_ms": 168.2
}
```

---

### 3.3. Compare Face Embeddings
- **Endpoint:** `POST /internal/v1/faces/compare`
- **Content-Type:** `application/json`
- **Request Body:**
```json
{
  "embedding1": [0.045218, -0.012481, "... (128 floats)"],
  "embedding2": [0.045218, -0.012481, "... (128 floats)"],
  "custom_threshold": 0.363
}
```
- **Status Codes:**
  - `200 OK`: Successful comparison.
  - `400 Bad Request`: Invalid embedding (non-finite float, NaN, Inf, zero norm).
  - `422 Unprocessable Entity`: Array length is not exactly 128.
- **Success Response (200 OK):**
```json
{
  "success": true,
  "is_match": true,
  "similarity_score": 0.9998,
  "distance": 0.0002,
  "threshold_used": 0.363,
  "metric": "cosine",
  "is_provisional_threshold": true,
  "processing_time_ms": 0.42
}
```

---

## 4. Standard Error Response Format

All error responses adhere to a consistent contract:
```json
{
  "success": false,
  "error": {
    "code": "IMAGE_QUALITY_INSUFFICIENT",
    "message": "Image is too blurry for reliable face recognition (sharpness: 18.2 < 50.0)",
    "details": {
      "brightness": 115.0,
      "sharpness_variance": 18.2,
      "min_sharpness": 50.0
    }
  },
  "timestamp": "2026-11-18T12:00:00.000000Z"
}
```
