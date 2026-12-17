# SmartAI 2.0 — Python Environment & Development Setup Guide

**Phase:** 3, Slice 6  
**Target Service:** Biometric Face Recognition AI Service (`smartai/apps/ai-service`)  
**Recommended Python Version:** Python 3.12 (specifically tested on 3.12.13)

---

## 1. Important Python Runtime Constraints

> [!CAUTION]
> **DO NOT USE PYTHON 3.15 (Host Version).**  
> Modern C-extension libraries (including OpenCV, NumPy, and PyTorch) lack pre-compiled binary wheels for Python 3.15. Attempting to build or run this service under Python 3.15 will result in compilation and runtime failures.

Always run this microservice inside a dedicated virtual environment powered by **Python 3.12** or **Python 3.11**.

---

## 2. Setting Up the Virtual Environment

### 2.1. Using `uv` (Recommended Fast Workflow)
If `uv` is installed on your workstation:
```bash
# 1. Install Python 3.12 if not already present
uv python install 3.12

# 2. Navigate to the AI service directory
cd smartai/apps/ai-service

# 3. Create the virtual environment using Python 3.12
uv venv .venv --python 3.12

# 4. Install dependencies
uv pip install -r requirements.txt
```

### 2.2. Using Native `python -m venv`
If using a pre-installed Python 3.12 binary directly:
```bash
cd smartai/apps/ai-service
py -3.12 -m venv .venv

# Activate virtual environment (Windows PowerShell)
.venv\Scripts\Activate.ps1

# Activate virtual environment (Linux / macOS)
source .venv/bin/activate

# Install dependencies
pip install --upgrade pip
pip install -r requirements.txt
```

---

## 3. Dependency Manifest (`requirements.txt`)

```text
fastapi>=0.111.0,<0.165.0
uvicorn[standard]>=0.30.0,<0.55.0
pydantic>=2.7.0,<2.15.0
pydantic-settings>=2.3.0,<2.17.0
python-multipart>=0.0.9,<0.1.0
opencv-python-headless>=4.9.0,<5.2.0
numpy>=1.26.0,<2.6.0
pillow>=10.3.0,<14.0.0
httpx>=0.27.0,<0.29.0
pytest>=8.2.0,<10.0.0
psutil>=5.9.0,<8.0.0
```

---

## 4. Acquiring ONNX Model Weights

Model weights must be placed in `smartai/apps/ai-service/app/models/weights/`.

1. **YuNet Face Detector (`face_detection_yunet_2023mar.onnx`):**
   - Source: Official OpenCV Model Zoo (Apache 2.0).
   - Expected SHA-256: `8F2383E4DD3CFBB4553EA8718107FC0423210DC964F9F4280604804ED2552FA4`.
2. **SFace Face Recognizer (`face_recognition_sface_2021dec.onnx`):**
   - Source: Official OpenCV Model Zoo (Apache 2.0).
   - Expected SHA-256: `0BA9FBFA01B5270C96627C4EF784DA859931E02F04419C829E83484087C34E79`.

---

## 5. Environment Configuration

Copy the example configuration to `.env`:
```bash
cp .env.example .env
```

Key environment settings:
```ini
PROJECT_NAME="SmartAI 2.0 Biometric Microservice"
VERSION="2.0.0"
ENVIRONMENT="development"
HOST="0.0.0.0"
PORT=8000
INTERNAL_API_SECRET="smartai_internal_secret_change_in_production"
FACE_MATCH_THRESHOLD=0.363
MAX_IMAGE_SIZE_BYTES=5242880
MIN_IMAGE_DIMENSION=100
MAX_IMAGE_DIMENSION=4096
MIN_BRIGHTNESS_THRESHOLD=25.0
MAX_BRIGHTNESS_THRESHOLD=245.0
MIN_LAPLACIAN_BLUR_THRESHOLD=50.0
```

---

## 6. Running Tests & Benchmarks

### 6.1. Running Automated Pytest Suite
```bash
cd smartai/apps/ai-service
.venv\Scripts\pytest.exe -v tests/
```
All 35 unit, integration, and security tests should pass.

### 6.2. Running Evaluation Benchmark Utility
```bash
cd smartai/apps/ai-service
.venv\Scripts\python.exe -m app.evaluation.evaluator
```
Reports cold-start latency, memory delta, detection throughput, and embedding extraction times.

### 6.3. Starting the Local Development Server
```bash
cd smartai/apps/ai-service
.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --reload
```
Navigate to `http://localhost:8000/internal/v1/docs` to view the interactive OpenAPI documentation.

---

## 7. Running with Docker Compose

From the `smartai/docker` directory:
```bash
docker compose up -d ai-service
```
Verify the container status:
```bash
docker compose ps ai-service
curl http://localhost:8000/ready
```
