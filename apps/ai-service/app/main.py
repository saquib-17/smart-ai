import sys
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from app.core.config import settings
from app.core.logging import logger
from app.core.exceptions import (
    BiometricServiceException,
    biometric_exception_handler,
    global_exception_handler,
)
from app.models.manager import model_manager
from app.api.v1.system import router as system_router
from app.api.v1.faces import router as faces_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifespan context manager to initialize models on startup."""
    logger.info("Starting up SmartAI 2.0 Biometric Microservice...")
    try:
        model_manager.load_models()
        logger.info("All biometric models loaded and verified on CPU.")
    except Exception as e:
        logger.error(f"Failed to load biometric models during startup: {e}")
        # Allow service to start so /health and /ready can report status

    yield

    logger.info("Shutting down SmartAI 2.0 Biometric Microservice...")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url=f"{settings.API_V1_STR}/docs",
    lifespan=lifespan,
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Centralized Exception Handlers
app.add_exception_handler(BiometricServiceException, biometric_exception_handler)
# Fallback global handler (disabled during testing if test runner needs raw tracebacks, but active in production)
if settings.ENVIRONMENT != "test":
    app.add_exception_handler(Exception, global_exception_handler)

# Include Routers
app.include_router(system_router)
app.include_router(faces_router, prefix=settings.API_V1_STR)


@app.get("/", tags=["System"])
def root():
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "status": "online",
        "docs": f"{settings.API_V1_STR}/docs",
    }


if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=True if settings.ENVIRONMENT == "development" else False,
    )
