import pytest
import numpy as np

from app.services.image_processor import image_processor
from app.core.exceptions import (
    InvalidImageError,
    ImageSizeExceededError,
    ImageDimensionError,
    ImageQualityError,
)


def test_valid_image_preprocessing(synthetic_face_bytes):
    """Verify that a valid synthetic JPEG image decodes properly and passes quality metrics."""
    img, metrics = image_processor.validate_and_decode(synthetic_face_bytes)
    assert isinstance(img, np.ndarray)
    assert img.ndim == 3
    assert img.shape[2] == 3
    assert img.shape[0] == 400
    assert img.shape[1] == 400
    assert 25.0 <= metrics.brightness <= 245.0
    assert metrics.sharpness_variance >= 50.0
    assert metrics.is_acceptable_quality is True


def test_empty_payload_rejection():
    """Verify rejection when payload is empty bytes."""
    with pytest.raises(InvalidImageError) as exc_info:
        image_processor.validate_and_decode(b"")
    assert "Image payload is empty" in str(exc_info.value)


def test_oversized_payload_rejection():
    """Verify rejection when image exceeds MAX_IMAGE_SIZE_BYTES (5MB)."""
    oversized_data = b"0" * (5 * 1024 * 1024 + 1024)
    with pytest.raises(ImageSizeExceededError) as exc_info:
        image_processor.validate_and_decode(oversized_data)
    assert "exceeds maximum limit" in str(exc_info.value)


def test_invalid_magic_bytes_rejection(invalid_magic_bytes):
    """Verify rejection when bytes do not start with JPEG/PNG/WebP magic bytes."""
    with pytest.raises(InvalidImageError) as exc_info:
        image_processor.validate_and_decode(invalid_magic_bytes)
    assert "Image magic bytes do not correspond" in str(exc_info.value)


def test_low_res_dimension_rejection(low_res_image_bytes):
    """Verify rejection when image dimension is below MIN_IMAGE_DIMENSION (100px)."""
    with pytest.raises(ImageDimensionError) as exc_info:
        image_processor.validate_and_decode(low_res_image_bytes)
    assert "below minimum required" in str(exc_info.value)


def test_high_res_dimension_rejection(high_res_image_bytes):
    """Verify rejection when image dimension exceeds MAX_IMAGE_DIMENSION (4096px)."""
    with pytest.raises(ImageDimensionError) as exc_info:
        image_processor.validate_and_decode(high_res_image_bytes)
    assert "exceed maximum allowed" in str(exc_info.value)


def test_dark_image_quality_rejection(dark_image_bytes):
    """Verify rejection of underexposed image."""
    with pytest.raises(ImageQualityError) as exc_info:
        image_processor.validate_and_decode(dark_image_bytes)
    assert "underexposed" in str(exc_info.value)


def test_bright_image_quality_rejection(bright_image_bytes):
    """Verify rejection of overexposed image."""
    with pytest.raises(ImageQualityError) as exc_info:
        image_processor.validate_and_decode(bright_image_bytes)
    assert "overexposed" in str(exc_info.value)


def test_blurry_image_quality_rejection(blurry_image_bytes):
    """Verify rejection of blurry image failing Laplacian variance check."""
    with pytest.raises(ImageQualityError) as exc_info:
        image_processor.validate_and_decode(blurry_image_bytes)
    assert "too blurry" in str(exc_info.value)
