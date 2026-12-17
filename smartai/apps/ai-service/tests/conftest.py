import io
import pytest
import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.models.manager import model_manager


@pytest.fixture(scope="session", autouse=True)
def init_models():
    """Ensure models are loaded once for the entire test session."""
    model_manager.load_models()


@pytest.fixture(scope="session")
def client():
    """Test client with application lifespan."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth_headers():
    """Valid internal API key header."""
    return {"X-Internal-API-Key": settings.INTERNAL_API_SECRET}


@pytest.fixture
def bearer_auth_headers():
    """Valid Bearer authorization header."""
    return {"Authorization": f"Bearer {settings.INTERNAL_API_SECRET}"}


@pytest.fixture
def invalid_auth_headers():
    """Invalid internal API key header."""
    return {"X-Internal-API-Key": "completely_invalid_internal_key_0000"}


def make_synthetic_face(width: int = 400, height: int = 400, center_x_offset: int = 0) -> np.ndarray:
    """Helper to draw geometric facial features on an image."""
    img = np.ones((height, width, 3), dtype=np.uint8) * 220
    center_x = width // 2 + center_x_offset
    center_y = height // 2

    # Head ellipse
    cv2.ellipse(img, (center_x, center_y), (90, 120), 0, 0, 360, (180, 195, 215), -1)
    cv2.ellipse(img, (center_x, center_y), (90, 120), 0, 0, 360, (80, 80, 80), 2)

    # Eyes
    left_eye_x = center_x - 30
    right_eye_x = center_x + 30
    eye_y = center_y - 20
    cv2.circle(img, (left_eye_x, eye_y), 10, (255, 255, 255), -1)
    cv2.circle(img, (left_eye_x, eye_y), 4, (50, 40, 30), -1)
    cv2.circle(img, (right_eye_x, eye_y), 10, (255, 255, 255), -1)
    cv2.circle(img, (right_eye_x, eye_y), 4, (50, 40, 30), -1)

    # Eyebrows
    cv2.line(img, (left_eye_x - 12, eye_y - 15), (left_eye_x + 12, eye_y - 15), (40, 30, 20), 3)
    cv2.line(img, (right_eye_x - 12, eye_y - 15), (right_eye_x + 12, eye_y - 15), (40, 30, 20), 3)

    # Nose
    cv2.line(img, (center_x, eye_y + 10), (center_x, center_y + 15), (120, 100, 90), 2)
    cv2.line(img, (center_x, center_y + 15), (center_x + 6, center_y + 15), (120, 100, 90), 2)

    # Mouth
    mouth_y = center_y + 45
    cv2.ellipse(img, (center_x, mouth_y), (20, 8), 0, 0, 180, (60, 50, 140), -1)
    cv2.ellipse(img, (center_x, mouth_y), (20, 8), 0, 0, 180, (40, 30, 100), 2)

    return img


@pytest.fixture
def synthetic_face_bytes() -> bytes:
    """JPEG bytes of a synthetic portrait image."""
    img = make_synthetic_face(400, 400)
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def multi_face_bytes() -> bytes:
    """JPEG bytes of an image containing two distinct synthetic faces."""
    img = np.ones((400, 700, 3), dtype=np.uint8) * 220
    f1 = make_synthetic_face(350, 400)
    f2 = make_synthetic_face(350, 400)
    img[:, :350] = f1
    img[:, 350:] = f2
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def non_face_sharp_bytes() -> bytes:
    """JPEG bytes of a sharp checkerboard pattern with high contrast but NO faces."""
    img = np.zeros((300, 300, 3), dtype=np.uint8)
    for i in range(0, 300, 30):
        for j in range(0, 300, 30):
            if (i // 30 + j // 30) % 2 == 0:
                img[i:i+30, j:j+30] = 200
            else:
                img[i:i+30, j:j+30] = 60
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def blank_image_bytes() -> bytes:
    """JPEG bytes of a featureless blank grey image."""
    img = np.ones((300, 300, 3), dtype=np.uint8) * 128
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def blurry_image_bytes() -> bytes:
    """JPEG bytes of a heavily blurred image that fails Laplacian blur threshold."""
    img = make_synthetic_face(400, 400)
    blurred = cv2.GaussianBlur(img, (51, 51), 30.0)
    _, buf = cv2.imencode(".jpg", blurred)
    return buf.tobytes()


@pytest.fixture
def dark_image_bytes() -> bytes:
    """JPEG bytes of an underexposed dark image (mean brightness < 25)."""
    img = np.ones((300, 300, 3), dtype=np.uint8) * 10
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def bright_image_bytes() -> bytes:
    """JPEG bytes of an overexposed image (mean brightness > 245)."""
    img = np.ones((300, 300, 3), dtype=np.uint8) * 250
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def low_res_image_bytes() -> bytes:
    """JPEG bytes smaller than MIN_IMAGE_DIMENSION (50x50 < 100)."""
    img = np.ones((50, 50, 3), dtype=np.uint8) * 128
    _, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()


@pytest.fixture
def high_res_image_bytes() -> bytes:
    """PNG bytes larger than MAX_IMAGE_DIMENSION (4100x100 > 4096)."""
    img = np.ones((100, 4100, 3), dtype=np.uint8) * 128
    _, buf = cv2.imencode(".png", img)
    return buf.tobytes()


@pytest.fixture
def invalid_magic_bytes() -> bytes:
    """Random binary bytes not matching JPEG/PNG/WebP magic headers."""
    return b"\x00\x01\x02\x03\x04\x05\x06\x07this is not a valid image format"


@pytest.fixture
def valid_128d_embedding():
    """Generates a valid 128-dimensional unit-norm float vector."""
    np.random.seed(42)
    vec = np.random.randn(128).astype(np.float32)
    vec /= np.linalg.norm(vec)
    return vec.tolist()
