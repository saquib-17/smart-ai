import base64
import numpy as np
import cv2
from deepface import DeepFace
from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import io
import os
from PIL import Image

# Disable GPU if needed (optional, for lower memory usage)
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"

app = FastAPI(title="SmartAI Face Recognition Service (DeepFace Engine)")

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

def decode_image(base64_string):
    try:
        if "," in base64_string:
            base64_string = base64_string.split(",")[1]
        
        img_data = base64.b64decode(base64_string)
        # Convert to RGB (DeepFace/OpenCV expectation)
        img = Image.open(io.BytesIO(img_data)).convert("RGB")
        return np.array(img)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")

@app.get("/")
def read_root():
    return {"status": "online", "service": "DeepFace Recognition Engine", "model": "Facenet"}

@app.post("/register")
async def register_face(payload: dict = Body(...)):
    """
    Extracts face encoding (128-d vector) using Facenet model.
    """
    image_base64 = payload.get("image")
    if not image_base64:
        raise HTTPException(status_code=400, detail="No image provided")

    image_np = decode_image(image_base64)
    
    try:
        # DeepFace.represent returns a list of dictionaries (one for each face detected)
        results = DeepFace.represent(
            img_path=image_np,
            model_name="Facenet",
            enforce_detection=False,
            detector_backend="retinaface"
        )
        
        if not results:
            raise HTTPException(status_code=400, detail="No face detected in the image")
        
        # Return 128-d encoding as list
        return {
            "success": True,
            "encoding": results[0]["embedding"]
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"AI Processing failed: {str(e)}")

@app.post("/verify")
async def verify_face(payload: dict = Body(...)):
    """
    Compares a live Base64 image against a stored 128-d encoding.
    """
    image_base64 = payload.get("image")
    stored_encoding = payload.get("stored_encoding")

    if not image_base64 or not stored_encoding:
        raise HTTPException(status_code=400, detail="Missing image or stored encoding")

    image_np = decode_image(image_base64)
    
    try:
        # Get live encoding
        results = DeepFace.represent(
            img_path=image_np,
            model_name="Facenet",
            enforce_detection=False,
            detector_backend="retinaface"
        )
        
        if not results:
            raise HTTPException(status_code=400, detail="No face detected in the live image")

        live_encoding = results[0]["embedding"]
        
        # Manual Cosine Similarity check
        # DeepFace uses a default threshold for Facenet + Cosine of 0.40
        # Formula: 1 - CosineSimilarity
        def cosine_distance(v1, v2):
            v1 = np.array(v1)
            v2 = np.array(v2)
            return 1 - (np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2)))

        distance = cosine_distance(live_encoding, stored_encoding)
        threshold = 0.40 # DeepFace standard for Facenet + Cosine
        
        match = bool(distance <= threshold)

        return {
            "success": True,
            "match": match,
            "distance": float(distance),
            "confidence": float(1 - distance) if match else 0.0
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Verification Processing failed: {str(e)}")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
