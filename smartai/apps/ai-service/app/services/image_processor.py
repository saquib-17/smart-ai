import cv2
import numpy as np
from typing import Tuple

from app.core.config import settings
from app.core.exceptions import (
    InvalidImageError,
    ImageSizeExceededError,
    ImageDimensionError,
    ImageQualityError,
)
from app.models.schemas import ImageQualityMetrics


class ImageProcessor:
    """
    Validates, sanitizes, decodes, and assesses quality of input face images.
    Operates strictly in memory without writing temporary files to disk.
    """

    @staticmethod
    def validate_and_decode(raw_bytes: bytes, mime_type: str = "image/jpeg") -> Tuple[np.ndarray, ImageQualityMetrics]:
        # 1. Payload size check
        if not raw_bytes or len(raw_bytes) == 0:
            raise InvalidImageError("Image payload is empty")

        if len(raw_bytes) > settings.MAX_IMAGE_SIZE_BYTES:
            raise ImageSizeExceededError(
                f"Image size ({len(raw_bytes)} bytes) exceeds maximum limit of {settings.MAX_IMAGE_SIZE_BYTES} bytes"
            )

        # 2. Magic bytes / header validation
        if not ImageProcessor._has_valid_magic_bytes(raw_bytes):
            raise InvalidImageError("Image magic bytes do not correspond to an authorized JPEG, PNG, or WebP format")

        # 3. In-memory decode via OpenCV
        np_arr = np.frombuffer(raw_bytes, dtype=np.uint8)
        image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)

        if image is None or image.size == 0:
            raise InvalidImageError("Failed to decode image. File data may be corrupted or truncated")

        height, width = image.shape[:2]

        # 4. Dimension validation
        if width < settings.MIN_IMAGE_DIMENSION or height < settings.MIN_IMAGE_DIMENSION:
            raise ImageDimensionError(
                f"Image dimensions ({width}x{height}) below minimum required resolution ({settings.MIN_IMAGE_DIMENSION}x{settings.MIN_IMAGE_DIMENSION})"
            )

        if width > settings.MAX_IMAGE_DIMENSION or height > settings.MAX_IMAGE_DIMENSION:
            raise ImageDimensionError(
                f"Image dimensions ({width}x{height}) exceed maximum allowed resolution ({settings.MAX_IMAGE_DIMENSION}x{settings.MAX_IMAGE_DIMENSION})"
            )

        # 5. Image quality checks (Brightness and Sharpness)
        quality = ImageProcessor.assess_quality(image)

        return image, quality

    @staticmethod
    def _has_valid_magic_bytes(data: bytes) -> bool:
        if len(data) < 12:
            return False
        # JPEG (SOI marker 0xFFD8)
        if data[:2] == b"\xff\xd8":
            return True
        # PNG (0x89504E470D0A1A0A)
        if data[:8] == b"\x89PNG\r\n\x1a\n":
            return True
        # WebP (RIFF....WEBP)
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return True
        return False

    @staticmethod
    def assess_quality(image: np.ndarray, enforce_thresholds: bool = True) -> ImageQualityMetrics:
        """
        Assesses image brightness and sharpness (Laplacian variance).
        Rejects extreme underexposure (black frames), overexposure (washed out),
        and severely blurred images.
        """
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        # 1. Brightness: mean pixel intensity
        brightness = float(np.mean(gray))

        # 2. Sharpness: variance of the Laplacian
        sharpness_variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        is_acceptable = True
        rejection_reason = None

        if brightness < settings.MIN_BRIGHTNESS_THRESHOLD:
            is_acceptable = False
            rejection_reason = f"Image is severely underexposed (brightness: {brightness:.1f} < {settings.MIN_BRIGHTNESS_THRESHOLD})"
        elif brightness > settings.MAX_BRIGHTNESS_THRESHOLD:
            is_acceptable = False
            rejection_reason = f"Image is severely overexposed/washed out (brightness: {brightness:.1f} > {settings.MAX_BRIGHTNESS_THRESHOLD})"
        elif sharpness_variance < settings.MIN_LAPLACIAN_BLUR_THRESHOLD:
            is_acceptable = False
            rejection_reason = f"Image is too blurry for reliable face recognition (sharpness: {sharpness_variance:.1f} < {settings.MIN_LAPLACIAN_BLUR_THRESHOLD})"

        if enforce_thresholds and not is_acceptable:
            raise ImageQualityError(
                rejection_reason or "Image failed quality assessment",
                details={
                    "brightness": brightness,
                    "sharpness_variance": sharpness_variance,
                    "min_brightness": settings.MIN_BRIGHTNESS_THRESHOLD,
                    "max_brightness": settings.MAX_BRIGHTNESS_THRESHOLD,
                    "min_sharpness": settings.MIN_LAPLACIAN_BLUR_THRESHOLD,
                },
            )

        return ImageQualityMetrics(
            brightness=round(brightness, 2),
            sharpness_variance=round(sharpness_variance, 2),
            is_acceptable_quality=is_acceptable,
        )


image_processor = ImageProcessor()
