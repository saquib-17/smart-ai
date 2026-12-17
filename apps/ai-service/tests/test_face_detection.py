import pytest
import numpy as np

from app.services.face_detector import face_detector
from app.services.image_processor import image_processor
from app.core.exceptions import FaceNotFoundError, MultipleFacesError
from app.models.schemas import DetectedFace


def test_single_face_detection_service(synthetic_face_bytes):
    """Test face_detector service successfully detects the synthetic face with 5 landmarks."""
    img, _ = image_processor.validate_and_decode(synthetic_face_bytes)
    faces, raw = face_detector.detect_faces(img)

    assert len(faces) == 1
    face = faces[0]
    assert isinstance(face, DetectedFace)
    assert face.confidence >= 0.7
    assert face.box.width > 50
    assert face.box.height > 50
    assert len(face.landmarks) == 5

    landmark_names = [lm.name for lm in face.landmarks]
    assert "right_eye" in landmark_names
    assert "left_eye" in landmark_names
    assert "nose_tip" in landmark_names
    assert "right_mouth" in landmark_names
    assert "left_mouth" in landmark_names

    # Test single-face constraint enforcement
    single_face, single_raw = face_detector.detect_single_face(img)
    assert single_face.face_index == 0
    assert single_raw.shape == (15,)


def test_zero_faces_detection_service(non_face_sharp_bytes):
    """Test face_detector returns 0 faces and raises FaceNotFoundError on sharp non-face images."""
    img, metrics = image_processor.validate_and_decode(non_face_sharp_bytes)
    assert metrics.is_acceptable_quality is True

    faces, raw = face_detector.detect_faces(img)
    assert len(faces) == 0
    assert raw is None

    with pytest.raises(FaceNotFoundError) as exc_info:
        face_detector.detect_single_face(img)
    assert "No face detected" in str(exc_info.value)


def test_multiple_faces_rejection_service(multi_face_bytes):
    """Test detect_single_face raises MultipleFacesError when multiple faces are detected."""
    img, _ = image_processor.validate_and_decode(multi_face_bytes)
    faces, raw = face_detector.detect_faces(img)

    if len(faces) >= 2:
        with pytest.raises(MultipleFacesError) as exc_info:
            face_detector.detect_single_face(img)
        assert exc_info.value.code == "MULTIPLE_FACES_DETECTED"
    else:
        # Simulate multiple face detection
        fake_raw = np.array([
            [50, 50, 100, 100, 75, 75, 125, 75, 100, 100, 80, 130, 120, 130, 0.95],
            [250, 50, 100, 100, 275, 75, 325, 75, 300, 100, 280, 130, 320, 130, 0.95],
        ], dtype=np.float32)
        orig_detect = face_detector.detect_faces
        try:
            face_detector.detect_faces = lambda im: ([
                DetectedFace(face_index=0, confidence=0.95, box={"x": 50, "y": 50, "width": 100, "height": 100}, landmarks=[]),
                DetectedFace(face_index=1, confidence=0.95, box={"x": 250, "y": 50, "width": 100, "height": 100}, landmarks=[]),
            ], fake_raw)
            with pytest.raises(MultipleFacesError) as exc_info:
                face_detector.detect_single_face(img)
            assert exc_info.value.code == "MULTIPLE_FACES_DETECTED"
        finally:
            face_detector.detect_faces = orig_detect


def test_api_detect_endpoint_valid_image(client, auth_headers, synthetic_face_bytes):
    """Test POST /internal/v1/faces/detect with a valid synthetic face."""
    files = {"file": ("face.jpg", synthetic_face_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/detect", headers=auth_headers, files=files)

    assert response.status_code == 200
    data = response.json()
    assert data["face_count"] == 1
    assert len(data["faces"]) == 1
    assert data["faces"][0]["confidence"] >= 0.7
    assert data["image_quality"]["is_acceptable_quality"] is True


def test_api_detect_endpoint_non_face_image(client, auth_headers, non_face_sharp_bytes):
    """Test POST /internal/v1/faces/detect with a non-face image returns face_count 0 without error."""
    files = {"file": ("checkerboard.jpg", non_face_sharp_bytes, "image/jpeg")}
    response = client.post("/internal/v1/faces/detect", headers=auth_headers, files=files)

    assert response.status_code == 200
    data = response.json()
    assert data["face_count"] == 0
    assert len(data["faces"]) == 0
    assert data["image_quality"]["is_acceptable_quality"] is True
