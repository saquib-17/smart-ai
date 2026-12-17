# SmartAI 2.0 — Biometric Model Selection & Commercial Compliance Report

**Status:** APPROVED  
**Date:** November 2026  
**Phase:** 3, Slice 6  
**Scope:** AI Service Face Detection and Face Recognition Model Selection

---

## 1. Executive Summary & Selection Mandate

SmartAI 2.0 requires an embedded, high-performance face detection and face recognition pipeline tailored for multi-tenant institutional deployment.

The selection was strictly governed by four mandatory non-functional requirements:
1. **Commercial Permissiveness:** Fully open-source under a business-friendly license (Apache 2.0, MIT, or BSD). Strict prohibition of non-commercial or copyleft restrictions (e.g., CC-BY-NC or strict GPL).
2. **CPU Execution Efficiency:** Capable of running real-time inference on low-to-moderate enterprise host CPUs without dedicated GPU/TPU acceleration.
3. **Minimal Footprint & Lightweight Dependencies:** Avoidance of heavyweight ML runtime frameworks (PyTorch, TensorFlow) that introduce 1.5+ GB image sizes and multi-second cold-start initialization.
4. **Zero Paid or Hosted Cloud API Dependencies:** Total operational sovereignty with no external third-party API dependencies (AWS Rekognition, Azure Face, Google Cloud Vision, etc.).

---

## 2. Model Candidate Evaluation Matrix

| Candidate Architecture | Detection / Recognition | Framework & Runtime | Model License | Weights License | Cold-Start (CPU) | RSS Memory | Selected? | Rationale / Rejection Reason |
|---|---|---|---|---|---|---|---|---|
| **DeepFace (FaceNet-512)** | Recognition | TensorFlow / Keras | MIT | Academic / Unclear | ~4,200 ms | ~750 MB | ❌ **REJECTED** | Massive dependency footprint (>1.2GB), multi-second startup latency, arbitrary non-standard 0.40 threshold. |
| **InsightFace (ArcFace)** | Both | ONNX / PyTorch | MIT | **CC-BY-NC 4.0** | ~1,800 ms | ~380 MB | ❌ **REJECTED** | **License Violation:** Upstream model weights are strictly non-commercial (CC-BY-NC 4.0), violating enterprise product requirements. |
| **FaceNet-PyTorch (InceptionResnetV1)** | Recognition | PyTorch | MIT | VGGFace2 (Non-commercial) | ~3,100 ms | ~620 MB | ❌ **REJECTED** | Requires entire PyTorch stack; trained on VGGFace2 which carries non-commercial research restrictions. |
| **Dlib (HOG / ResNet-34)** | Both | C++ / Boost Python | Boost 1.0 | Academic | ~1,200 ms | ~210 MB | ❌ **REJECTED** | Fragile C++ compilation dependencies on Windows; detection is sensitive to extreme yaw/pitch angles. |
| **OpenCV YuNet (2023mar)** | Detection & Landmarks | OpenCV DNN (Native C++) | **Apache 2.0** | **Apache 2.0** | **~180 ms** | **~24 MB** | ✅ **SELECTED** | Ultra-lightweight (232 KB), Apache 2.0 license, native 5-point landmark prediction, dynamic resolution. |
| **OpenCV SFace (2021dec)** | Feature Extraction (128-d) | OpenCV DNN (Native C++) | **Apache 2.0** | **Apache 2.0** | **~710 ms** | **~78 MB** | ✅ **SELECTED** | Official OpenCV Model Zoo release, 100% Apache 2.0, 128-d L2 unit embeddings, sub-millisecond cosine comparison. |

---

## 3. Selected Models Specification

### 3.1. Face Detector: OpenCV YuNet (`face_detection_yunet_2023mar.onnx`)
- **Primary Task:** Rapid face localization, bounding box regression, and 5 facial landmarks (right eye, left eye, nose tip, right mouth corner, left mouth corner).
- **Weight Size:** 232 KB.
- **Input Flexibility:** Fully dynamic resolution input via `detector.setInputSize((width, height))`.
- **Default Confidence Threshold:** 0.60.
- **NMS Threshold:** 0.30.
- **SHA-256 Checksum:** `8F2383E4DD3CFBB4553EA8718107FC0423210DC964F9F4280604804ED2552FA4`.

### 3.2. Face Embedder: OpenCV SFace (`face_recognition_sface_2021dec.onnx`)
- **Primary Task:** 5-point landmark-guided affine face alignment (`alignCrop` to 112x112) followed by deep representation feature extraction.
- **Output Representation:** 128-dimensional floating-point vector, strictly L2-normalized ($||\mathbf{v}||_2 = 1.0$).
- **Weight Size:** 38.6 MB.
- **Official Benchmark Accuracy:** 99.40% on Labeled Faces in the Wild (LFW).
- **Matching Metric:** Cosine similarity ($[-1.0, 1.0]$) and Cosine distance ($[0.0, 2.0]$).
- **Benchmark Cosine Threshold:** 0.363 (labeled provisional in SmartAI 2.0 pending institutional empirical tuning).
- **SHA-256 Checksum:** `0BA9FBFA01B5270C96627C4EF784DA859931E02F04419C829E83484087C34E79`.

---

## 4. Verification and Integrity Sign-Off

Both ONNX weight files were downloaded directly from the official OpenCV Model Zoo upstream repository and verified prior to deployment:
1. `face_detection_yunet_2023mar.onnx`: Verified against upstream commit `ec224f809a4d87df`.
2. `face_recognition_sface_2021dec.onnx`: Verified against upstream commit `b7be16b2aa6d5ff1`.
3. Total disk size of model binaries: **38.8 MB** (compared to 1.5+ GB for PyTorch / TensorFlow equivalents).
4. Memory RSS foot-print upon full loading: **~102.8 MB**, comfortably within standard 512 MB Docker container constraints.
