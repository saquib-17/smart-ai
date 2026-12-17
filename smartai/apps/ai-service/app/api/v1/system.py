import sys
from datetime import datetime, timezone
from fastapi import APIRouter, status

from app.core.config import settings
from app.models.manager import model_manager
from app.models.schemas import HealthResponse, ReadyResponse

router = APIRouter(tags=["System"])


@router.get("/health", response_model=HealthResponse, status_code=status.HTTP_200_OK)
def health_check() -> HealthResponse:
    """Liveness probe for load balancers and orchestrators."""
    return HealthResponse(
        status="healthy",
        service=settings.PROJECT_NAME,
        version=settings.VERSION,
        environment=settings.ENVIRONMENT,
        python_version=sys.version,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@router.get("/ready", response_model=ReadyResponse, status_code=status.HTTP_200_OK)
def readiness_check() -> ReadyResponse:
    """Readiness probe indicating whether inference models are loaded and available."""
    is_ready = model_manager.is_ready
    status_str = "ready" if is_ready else "not_ready"

    return ReadyResponse(
        status=status_str,
        models_loaded=is_ready,
        detector_model=Path(settings.YUNET_MODEL_PATH).name if hasattr(settings, "YUNET_MODEL_PATH") else "YuNet",
        recognizer_model=Path(settings.SFACE_MODEL_PATH).name if hasattr(settings, "SFACE_MODEL_PATH") else "SFace",
        embedding_dimension=settings.EMBEDDING_DIMENSION,
        memory_usage_mb=round(model_manager.get_memory_usage_mb(), 2),
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


from pathlib import Path
