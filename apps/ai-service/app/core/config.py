from pydantic_settings import BaseSettings
from pydantic import Field
from typing import List
from pathlib import Path


class Settings(BaseSettings):
    PROJECT_NAME: str = "SmartAI 2.0 Biometric Microservice"
    VERSION: str = "2.0.0"
    ENVIRONMENT: str = "development"
    API_V1_STR: str = "/internal/v1"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:5000",
    ]

    # Service-to-service internal authentication secret
    INTERNAL_API_SECRET: str = "smartai_internal_secret_change_in_production"

    # Model file paths (relative to app directory or absolute)
    BASE_DIR: Path = Path(__file__).resolve().parent.parent
    YUNET_MODEL_PATH: str = "models/weights/face_detection_yunet_2023mar.onnx"
    SFACE_MODEL_PATH: str = "models/weights/face_recognition_sface_2021dec.onnx"

    # Face Detection Thresholds (YuNet)
    DETECTION_CONFIDENCE_THRESHOLD: float = 0.60
    DETECTION_NMS_THRESHOLD: float = 0.30

    # Face Recognition & Matching (SFace)
    MODEL_NAME: str = "SFace"
    MODEL_VERSION: str = "2021dec"
    EMBEDDING_DIMENSION: int = 128
    FACE_MATCH_METRIC: str = "cosine"
    # SFace official cosine similarity threshold is 0.363 (LFW benchmark)
    FACE_MATCH_THRESHOLD: float = 0.363
    FACE_MATCH_PROVISIONAL: bool = True

    # Image Preprocessing Constraints
    MAX_IMAGE_SIZE_BYTES: int = 5 * 1024 * 1024  # 5 MB
    MIN_IMAGE_DIMENSION: int = 100
    MAX_IMAGE_DIMENSION: int = 4096
    ALLOWED_IMAGE_TYPES: List[str] = ["image/jpeg", "image/png", "image/webp"]

    # Image Quality Thresholds
    MIN_BRIGHTNESS_THRESHOLD: float = 25.0
    MAX_BRIGHTNESS_THRESHOLD: float = 245.0
    MIN_LAPLACIAN_BLUR_THRESHOLD: float = 50.0

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "ignore"


settings = Settings()
