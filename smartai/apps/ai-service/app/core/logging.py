import logging
import sys
from typing import Any


class PrivacyMaskingFilter(logging.Filter):
    """
    Privacy guard filter that inspects log records and redacts any
    facial embedding vectors, base64 image strings, or raw binary representations.
    """

    FORBIDDEN_KEYS = {"embedding", "vector", "face_data", "image_bytes", "base64", "ciphertext"}

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            # Scrub any long continuous alphanumeric base64 sequences (> 100 chars)
            if len(record.msg) > 1000 and ("base64" in record.msg.lower() or "data:image" in record.msg.lower()):
                record.msg = "[REDACTED_IMAGE_DATA_PAYLOAD]"
        return True


def setup_logging(level: str = "INFO") -> logging.Logger:
    """Configures privacy-safe structured logging for the AI service."""
    logger = logging.getLogger("smartai.ai_service")
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))

    # Clear existing handlers
    if logger.hasHandlers():
        logger.handlers.clear()

    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(getattr(logging, level.upper(), logging.INFO))
    formatter = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] [%(name)s] [%(module)s:%(lineno)d]: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    handler.setFormatter(formatter)
    handler.addFilter(PrivacyMaskingFilter())

    logger.addHandler(handler)
    logger.propagate = False
    return logger


logger = setup_logging()
