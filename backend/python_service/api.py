import base64
import numpy as np
from deepface import DeepFace
from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import io
import os
from PIL import Image

# Force CPU mode
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"

app = FastAPI(title="SmartAI Face Recognition Service")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# MODEL WARMUP
# =========================
print("Loading FaceNet model...")

try:
    DeepFace.build_model("Facenet")
    print("FaceNet loaded successfully")
except Exception as e:
    print("Model loading warning:", e)

# =========================
# IMAGE DECODER
# =========================
def decode_image(base64_string):
    try:
        if "," in base64_string:
            base64_string = base64_string.split(",")[1]

        img_data = base64.b64decode(base64_string)

        img = Image.open(io.BytesIO(img_data)).convert("RGB")

        # Resize large images
        img.thumbnail((640, 480))

        return np.array(img)

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid image data: {str(e)}"
        )

# =========================
# COSINE DISTANCE
# =========================
def cosine_distance(v1, v2):
    v1 = np.asarray(v1, dtype=np.float32)
    v2 = np.asarray(v2, dtype=np.float32)

    similarity = np.dot(v1, v2) / (
        np.linalg.norm(v1) * np.linalg.norm(v2)
    )

    return 1 - similarity

# =========================
# ROOT
# =========================
@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "SmartAI DeepFace Engine",
        "model": "Facenet",
        "detector": "OpenCV"
    }

# =========================
# REGISTER FACE
# =========================
@app.post("/register")
async def register_face(payload: dict = Body(...)):

    image_base64 = payload.get("image")

    if not image_base64:
        raise HTTPException(
            status_code=400,
            detail="No image provided"
        )

    image_np = decode_image(image_base64)

    try:

        results = DeepFace.represent(
            img_path=image_np,
            model_name="Facenet",
            detector_backend="opencv",
            enforce_detection=False
        )

        if not results:
            raise HTTPException(
                status_code=400,
                detail="No face detected"
            )

        return {
            "success": True,
            "encoding": results[0]["embedding"]
        }

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"AI Processing failed: {str(e)}"
        )

# =========================
# VERIFY FACE
# =========================
@app.post("/verify")
async def verify_face(payload: dict = Body(...)):

    image_base64 = payload.get("image")
    stored_encoding = payload.get("stored_encoding")

    if not image_base64:
        raise HTTPException(
            status_code=400,
            detail="Missing image"
        )

    if not stored_encoding:
        raise HTTPException(
            status_code=400,
            detail="Missing stored encoding"
        )

    image_np = decode_image(image_base64)

    try:

        results = DeepFace.represent(
            img_path=image_np,
            model_name="Facenet",
            detector_backend="opencv",
            enforce_detection=False
        )

        if not results:
            raise HTTPException(
                status_code=400,
                detail="No face detected"
            )

        live_encoding = results[0]["embedding"]

        distance = cosine_distance(
            live_encoding,
            stored_encoding
        )

        threshold = 0.40

        match = distance <= threshold

        return {
            "success": True,
            "match": bool(match),
            "distance": float(distance),
            "confidence": float(1 - distance)
        }

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Verification failed: {str(e)}"
        )

# =========================
# START SERVER
# =========================
if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000
    )