import time
from fastapi import APIRouter, Depends, File, UploadFile, status

from app.api.deps import get_authenticated_service
from app.core.config import settings
from app.models.schemas import (
    FaceDetectResponse,
    FaceEmbeddingResponse,
    FaceCompareRequest,
    FaceCompareResponse,
)
from app.services.image_processor import image_processor
from app.services.face_detector import face_detector
from app.services.face_embedder import face_embedder
from app.services.face_comparator import face_comparator

router = APIRouter(prefix="/faces", tags=["Biometric Faces"])


@router.post(
    "/detect",
    response_model=FaceDetectResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[get_authenticated_service],
    summary="Detect faces in an uploaded image",
)
async def detect_faces_endpoint(
    file: UploadFile = File(..., description="Image file (JPEG, PNG, or WebP)"),
) -> FaceDetectResponse:
    """
    Decodes the submitted image buffer in-memory, evaluates image quality metrics
    (brightness and sharpness), and detects all present faces with bounding boxes and landmarks.
    """
    start_time = time.perf_counter()
    image_bytes = await file.read()

    # Process and decode image in-memory
    image, quality = image_processor.validate_and_decode(image_bytes, mime_type=file.content_type or "")

    # Run YuNet face detection
    faces, _ = face_detector.detect_faces(image)

    elapsed_ms = (time.perf_counter() - start_time) * 1000.0

    return FaceDetectResponse(
        success=True,
        face_count=len(faces),
        faces=faces,
        image_quality=quality,
        processing_time_ms=round(elapsed_ms, 2),
    )


@router.post(
    "/embeddings",
    response_model=FaceEmbeddingResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[get_authenticated_service],
    summary="Extract face embedding vector from a single-face image",
)
async def generate_embedding_endpoint(
    file: UploadFile = File(..., description="Single-face image file (JPEG, PNG, or WebP)"),
) -> FaceEmbeddingResponse:
    """
    Validates that the input image contains exactly ONE detectable face,
    performs landmark-based affine alignment, and generates an L2-normalized 128-d embedding.
    Throws an error if 0 faces or multiple faces are detected.
    """
    start_time = time.perf_counter()
    image_bytes = await file.read()

    # Decode and validate image in-memory
    image, _ = image_processor.validate_and_decode(image_bytes, mime_type=file.content_type or "")

    # Strictly enforce exactly one face
    detected_face, raw_face = face_detector.detect_single_face(image)

    # Extract 128-d SFace embedding
    embedding = face_embedder.extract_embedding(image, raw_face)

    elapsed_ms = (time.perf_counter() - start_time) * 1000.0

    return FaceEmbeddingResponse(
        success=True,
        embedding=embedding,
        dimension=settings.EMBEDDING_DIMENSION,
        model_name=settings.MODEL_NAME,
        model_version=settings.MODEL_VERSION,
        normalized=True,
        confidence=detected_face.confidence,
        bounding_box=detected_face.box,
        processing_time_ms=round(elapsed_ms, 2),
    )


@router.post(
    "/compare",
    response_model=FaceCompareResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[get_authenticated_service],
    summary="Compare two 128-d face embedding vectors",
)
async def compare_faces_endpoint(
    payload: FaceCompareRequest,
) -> FaceCompareResponse:
    """
    Computes cosine similarity and cosine distance between two 128-d embeddings
    and evaluates against the decision threshold.
    """
    return face_comparator.compare_embeddings(
        embedding1=payload.embedding1,
        embedding2=payload.embedding2,
        custom_threshold=payload.custom_threshold,
    )
