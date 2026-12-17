from datetime import datetime, timezone
from fastapi import Request, status
from fastapi.responses import JSONResponse
from typing import Any, Optional


class BiometricServiceException(Exception):
    """Base exception for all biometric microservice domain errors."""

    def __init__(
        self,
        message: str,
        code: str = "BIOMETRIC_ERROR",
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: Optional[Any] = None,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details


class InvalidImageError(BiometricServiceException):
    """Raised when an uploaded image buffer is empty, corrupted, or unsupported."""

    def __init__(self, message: str, details: Optional[Any] = None):
        super().__init__(
            message=message,
            code="INVALID_IMAGE",
            status_code=status.HTTP_400_BAD_REQUEST,
            details=details,
        )


class ImageSizeExceededError(BiometricServiceException):
    """Raised when an uploaded image exceeds maximum allowed payload size."""

    def __init__(self, message: str = "Image file exceeds maximum permitted size"):
        super().__init__(
            message=message,
            code="IMAGE_SIZE_EXCEEDED",
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
        )


class ImageDimensionError(BiometricServiceException):
    """Raised when image resolution is below minimum or above maximum limits."""

    def __init__(self, message: str):
        super().__init__(
            message=message,
            code="INVALID_IMAGE_DIMENSION",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


class ImageQualityError(BiometricServiceException):
    """Raised when an image fails blur or brightness quality thresholds."""

    def __init__(self, message: str, details: Optional[Any] = None):
        super().__init__(
            message=message,
            code="IMAGE_QUALITY_INSUFFICIENT",
            status_code=status.HTTP_400_BAD_REQUEST,
            details=details,
        )


class FaceNotFoundError(BiometricServiceException):
    """Raised when no face is detected in the input image."""

    def __init__(self, message: str = "No face detected in the submitted image"):
        super().__init__(
            message=message,
            code="FACE_NOT_FOUND",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


class MultipleFacesError(BiometricServiceException):
    """Raised when more than one face is detected in an enrollment or verification image."""

    def __init__(self, count: int):
        super().__init__(
            message=f"Multiple faces ({count}) detected in the image. Exactly one face is required.",
            code="MULTIPLE_FACES_DETECTED",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"detected_count": count},
        )


class InvalidEmbeddingError(BiometricServiceException):
    """Raised when an embedding vector is malformed, has invalid dimensions, or contains NaN/Inf."""

    def __init__(self, message: str):
        super().__init__(
            message=message,
            code="INVALID_EMBEDDING",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


class ModelNotReadyError(BiometricServiceException):
    """Raised when inference is attempted before models are initialized."""

    def __init__(self, message: str = "Biometric inference models are not yet loaded"):
        super().__init__(
            message=message,
            code="MODEL_NOT_READY",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class UnauthorizedInternalRequestError(BiometricServiceException):
    """Raised when an internal API request lacks valid service authentication."""

    def __init__(self, message: str = "Unauthorized: Invalid or missing internal service credentials"):
        super().__init__(
            message=message,
            code="UNAUTHORIZED_SERVICE_REQUEST",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )


async def biometric_exception_handler(_request: Request, exc: BiometricServiceException) -> JSONResponse:
    """Centralized exception handler returning uniform structured JSON responses."""
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            },
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
    )


async def global_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    """Fallback handler to prevent leaking raw internal exceptions or stack traces to clients."""
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred during biometric processing",
                "details": None,
            },
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
    )
