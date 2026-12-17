from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Dict, Any
from datetime import datetime


class BoundingBox(BaseModel):
    """Face bounding box coordinates [x, y, width, height]."""
    x: int = Field(..., description="Top-left X coordinate")
    y: int = Field(..., description="Top-left Y coordinate")
    width: int = Field(..., gt=0, description="Bounding box width")
    height: int = Field(..., gt=0, description="Bounding box height")


class FacialLandmark(BaseModel):
    """Key 2D facial landmark coordinate."""
    name: str = Field(..., description="Landmark name (e.g. right_eye, left_eye, nose_tip)")
    x: float = Field(..., description="X coordinate")
    y: float = Field(..., description="Y coordinate")


class ImageQualityMetrics(BaseModel):
    """Quality and liveness hygiene assessments of the input image."""
    brightness: float = Field(..., description="Mean pixel intensity (0-255)")
    sharpness_variance: float = Field(..., description="Laplacian variance sharpness metric")
    is_acceptable_quality: bool = Field(..., description="Whether image meets minimum thresholds")


class DetectedFace(BaseModel):
    """Individual face detection metadata."""
    face_index: int = Field(default=0)
    confidence: float = Field(..., ge=0.0, le=1.0, description="Detection confidence score")
    box: BoundingBox
    landmarks: List[FacialLandmark] = Field(default_factory=list)


class FaceDetectResponse(BaseModel):
    """Response returned by POST /internal/v1/faces/detect."""
    success: bool = True
    face_count: int = Field(..., description="Number of detected faces")
    faces: List[DetectedFace] = Field(default_factory=list)
    image_quality: ImageQualityMetrics
    processing_time_ms: float = Field(..., description="Elapsed processing time in milliseconds")


class FaceEmbeddingResponse(BaseModel):
    """Response returned by POST /internal/v1/faces/embeddings."""
    success: bool = True
    embedding: List[float] = Field(..., description="128-dimensional L2-normalized embedding vector")
    dimension: int = Field(default=128)
    model_name: str = Field(default="SFace")
    model_version: str = Field(default="2021dec")
    normalized: bool = Field(default=True)
    confidence: float = Field(..., description="Face detection confidence score")
    bounding_box: BoundingBox
    processing_time_ms: float = Field(..., description="Elapsed processing time in milliseconds")


class FaceCompareRequest(BaseModel):
    """Request payload for POST /internal/v1/faces/compare."""
    embedding1: List[float] = Field(..., min_length=128, max_length=128, description="First 128-d embedding")
    embedding2: List[float] = Field(..., min_length=128, max_length=128, description="Second 128-d embedding")
    custom_threshold: Optional[float] = Field(
        None, ge=0.0, le=1.0, description="Optional custom threshold to override default"
    )

    @field_validator("embedding1", "embedding2")
    @classmethod
    def validate_finite_floats(cls, v: List[float]) -> List[float]:
        import math
        for idx, val in enumerate(v):
            if math.isnan(val) or math.isinf(val):
                raise ValueError(f"Embedding value at index {idx} is NaN or Inf")
        return v


class FaceCompareResponse(BaseModel):
    """Response returned by POST /internal/v1/faces/compare."""
    success: bool = True
    is_match: bool = Field(..., description="Whether the embeddings match within threshold")
    similarity_score: float = Field(..., description="Cosine similarity score [-1.0, 1.0]")
    distance: float = Field(..., description="Cosine distance metric [0.0, 2.0]")
    threshold_used: float = Field(..., description="Applied decision threshold")
    metric: str = Field(default="cosine")
    is_provisional_threshold: bool = Field(
        default=True,
        description="Flag denoting threshold is provisional pending empirical institutional validation",
    )
    processing_time_ms: float = Field(..., description="Comparison elapsed time in milliseconds")


class HealthResponse(BaseModel):
    """Liveness probe response."""
    status: str = "healthy"
    service: str
    version: str
    environment: str
    python_version: str
    timestamp: str


class ReadyResponse(BaseModel):
    """Readiness probe response indicating model loading status."""
    status: str = "ready"
    models_loaded: bool
    detector_model: str
    recognizer_model: str
    embedding_dimension: int
    memory_usage_mb: Optional[float] = None
    timestamp: str
