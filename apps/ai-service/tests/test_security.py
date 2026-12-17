import logging
import pytest
from app.core.security import verify_internal_api_key
from app.core.logging import PrivacyMaskingFilter
from app.core.exceptions import UnauthorizedInternalRequestError


def test_public_health_and_ready_no_auth_required(client):
    """Verify /health and /ready can be accessed without auth headers."""
    res_health = client.get("/health")
    assert res_health.status_code == 200

    res_ready = client.get("/ready")
    assert res_ready.status_code == 200


def test_protected_route_missing_credentials(client, synthetic_face_bytes):
    """Verify 401 rejection when no auth header is supplied."""
    files = {"file": ("face.jpg", synthetic_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/detect", files=files)

    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "UNAUTHORIZED_SERVICE_REQUEST"


def test_protected_route_invalid_key(client, invalid_auth_headers, synthetic_face_bytes):
    """Verify 401 rejection when invalid key is supplied."""
    files = {"file": ("face.jpg", synthetic_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/detect", headers=invalid_auth_headers, files=files)

    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "UNAUTHORIZED_SERVICE_REQUEST"


def test_protected_route_valid_header_key(client, auth_headers, synthetic_face_bytes):
    """Verify 200 OK when valid X-Internal-API-Key header is supplied."""
    files = {"file": ("face.jpg", synthetic_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/detect", headers=auth_headers, files=files)

    assert response.status_code == 200


def test_protected_route_valid_bearer_token(client, bearer_auth_headers, synthetic_face_bytes):
    """Verify 200 OK when valid Authorization: Bearer token is supplied."""
    files = {"file": ("face.jpg", synthetic_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/detect", headers=bearer_auth_headers, files=files)

    assert response.status_code == 200


def test_privacy_masking_filter_redaction():
    """Verify PrivacyMaskingFilter redacts long base64 image strings from log records."""
    mask_filter = PrivacyMaskingFilter()
    
    # Create mock LogRecord with a long base64 string
    fake_base64 = "data:image/jpeg;base64," + ("A" * 1500)
    record = logging.LogRecord(
        name="smartai.test",
        level=logging.INFO,
        pathname="test.py",
        lineno=10,
        msg=fake_base64,
        args=(),
        exc_info=None,
    )
    
    mask_filter.filter(record)
    assert record.msg == "[REDACTED_IMAGE_DATA_PAYLOAD]"
    assert "data:image" not in record.msg
