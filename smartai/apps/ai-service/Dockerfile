# ==============================================================================
# SmartAI 2.0 — Biometric Face Recognition AI Microservice
# Python 3.12 Slim Container with CPU-Optimized OpenCV ONNX Inference
# ==============================================================================

FROM python:3.12-slim AS base

# Environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=8000 \
    HOST=0.0.0.0

# Install runtime system dependencies for OpenCV headless & networking
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgomp1 \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Create unprivileged application user
RUN groupadd -r appgroup && useradd -r -g appgroup -d /app -s /sbin/nologin appuser

# Set working directory
WORKDIR /app

# Copy dependency specification and install Python packages
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source code and pre-downloaded ONNX model weights
COPY app/ ./app/

# Ensure appropriate ownership
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose internal service port
EXPOSE 8000

# Container healthcheck using the native /ready endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:8000/ready || exit 1

# Production entrypoint
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--no-access-log"]
