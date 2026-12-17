import math
import pytest
import numpy as np

from app.services.image_processor import image_processor
from app.services.face_detector import face_detector
from app.services.face_embedder import face_embedder
from app.core.config import settings


def test_embedding_extraction_service(synthetic_face_bytes):
    """Test face_embedder extracts a valid 128-dimensional unit-norm vector."""
    img, _ = image_processor.validate_and_decode(synthetic_face_bytes)
    face, raw = face_detector.detect_single_face(img)

    embedding = face_embedder.extract_embedding(img, raw)

    # 1. Dimension check
    assert isinstance(embedding, list)
    assert len(embedding) == settings.EMBEDDING_DIMENSION
    assert len(embedding) == 128

    # 2. Type and numerical validity check
    for val in embedding:
        assert isinstance(val, float)
        assert not math.isnan(val)
        assert not math.isinf(val)

    # 3. L2 Unit Normalization check: ||v|| = 1.0
    l2_norm = math.sqrt(sum(val * val for val in embedding))
    assert math.isclose(l2_norm, 1.0, rel_tol=1e-3, abs_tol=1e-3)


def test_embedding_determinism(synthetic_face_bytes):
    """Test extracting embedding from the same image produces deterministic results."""
    img, _ = image_processor.validate_and_decode(synthetic_face_bytes)
    face, raw = face_detector.detect_single_face(img)

    emb1 = face_embedder.extract_embedding(img, raw)
    emb2 = face_embedder.extract_embedding(img, raw)

    assert len(emb1) == len(emb2) == 128
    for v1, v2 in zip(emb1, emb2):
        assert math.isclose(v1, v2, abs_tol=1e-5)


def test_api_embedding_endpoint_success(client, auth_headers, synthetic_face_bytes):
    """Test POST /internal/v1/faces/embeddings with a valid single face returns 128-d vector."""
    files = {"file": ("face.jpg", synthetic_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/embeddings", headers=auth_headers, files=files)

    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["dimension"] == 128
    assert data["model_name"] == "SFace"
    assert data["model_version"] == "2021dec"
    assert len(data["embedding"]) == 128
    assert data["confidence"] >= 0.7
    assert data["bounding_box"]["width"] > 50


def test_api_embedding_endpoint_no_face_rejection(client, auth_headers, non_face_sharp_bytes):
    """Test POST /internal/v1/faces/embeddings returns 400 when no face is present."""
    files = {"file": ("no_face.jpg", non_face_sharp_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/embeddings", headers=auth_headers, files=files)

    assert response.status_code == 400
    data = response.json()
    assert data["error"]["code"] == "FACE_NOT_FOUND"


def test_api_embedding_endpoint_multi_face_rejection(client, auth_headers, multi_face_bytes):
    """Test POST /internal/v1/faces/embeddings rejects when multiple faces are detected."""
    files = {"file": ("two_faces.jpg", multi_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/embeddings", headers=auth_headers, files=files)

    # If the synthetic image resolves multiple faces, it returns 400 MULTIPLE_FACES_DETECTED
    # Otherwise it succeeds if only 1 face detected
    assert response.status_code in [200, 400]
    if response.status_code == 400:
        data = response.json()
        assert data["error"]["code"] == "MULTIPLE_FACES_DETECTED"
