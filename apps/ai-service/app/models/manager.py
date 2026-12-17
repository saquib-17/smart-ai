import cv2
import os
import threading
from pathlib import Path
from typing import Optional, Tuple
import psutil

from app.core.config import settings
from app.core.exceptions import ModelNotReadyError
from app.core.logging import logger


class ModelManager:
    """
    Thread-safe singleton manager for OpenCV YuNet (Face Detection)
    and SFace (Face Recognition) models.
    """

    _instance: Optional["ModelManager"] = None
    _lock = threading.Lock()

    def __init__(self):
        self._detector: Optional[cv2.FaceDetectorYN] = None
        self._recognizer: Optional[cv2.FaceRecognizerSF] = None
        self._is_loaded: bool = False
        self._load_lock = threading.Lock()
        self._init_duration_ms: float = 0.0

    @classmethod
    def get_instance(cls) -> "ModelManager":
        with cls._lock:
            if cls._instance is None:
                cls._instance = cls()
            return cls._instance

    def _resolve_model_path(self, relative_or_absolute_path: str) -> Path:
        p = Path(relative_or_absolute_path)
        if p.is_absolute() and p.exists():
            return p

        # Check relative to app directory
        app_relative = settings.BASE_DIR / relative_or_absolute_path
        if app_relative.exists():
            return app_relative

        # Check relative to cwd
        cwd_relative = Path.cwd() / relative_or_absolute_path
        if cwd_relative.exists():
            return cwd_relative

        # Check inside app/models/weights
        weights_relative = settings.BASE_DIR / "models" / "weights" / Path(relative_or_absolute_path).name
        if weights_relative.exists():
            return weights_relative

        raise FileNotFoundError(f"Model file not found at: {relative_or_absolute_path}")

    def load_models(self) -> None:
        """Loads both ONNX models into memory."""
        import time

        with self._load_lock:
            if self._is_loaded and self._detector is not None and self._recognizer is not None:
                return

            start_time = time.perf_counter()
            logger.info("Initializing YuNet and SFace biometric models on CPU...")

            yunet_path = self._resolve_model_path(settings.YUNET_MODEL_PATH)
            sface_path = self._resolve_model_path(settings.SFACE_MODEL_PATH)

            logger.info(f"Loading YuNet face detector from: {yunet_path}")
            # Initialize with default 320x320 input size (resized dynamically per image)
            self._detector = cv2.FaceDetectorYN.create(
                model=str(yunet_path),
                config="",
                input_size=(320, 320),
                score_threshold=settings.DETECTION_CONFIDENCE_THRESHOLD,
                nms_threshold=settings.DETECTION_NMS_THRESHOLD,
                top_k=5000,
                backend_id=cv2.dnn.DNN_BACKEND_OPENCV,
                target_id=cv2.dnn.DNN_TARGET_CPU,
            )

            logger.info(f"Loading SFace face recognizer from: {sface_path}")
            self._recognizer = cv2.FaceRecognizerSF.create(
                model=str(sface_path),
                config="",
                backend_id=cv2.dnn.DNN_BACKEND_OPENCV,
                target_id=cv2.dnn.DNN_TARGET_CPU,
            )

            self._init_duration_ms = (time.perf_counter() - start_time) * 1000.0
            self._is_loaded = True
            logger.info(f"Biometric models initialized successfully in {self._init_duration_ms:.2f}ms")

    @property
    def is_ready(self) -> bool:
        return self._is_loaded and self._detector is not None and self._recognizer is not None

    @property
    def detector(self) -> cv2.FaceDetectorYN:
        if not self.is_ready or self._detector is None:
            raise ModelNotReadyError("YuNet face detector is not initialized")
        return self._detector

    @property
    def recognizer(self) -> cv2.FaceRecognizerSF:
        if not self.is_ready or self._recognizer is None:
            raise ModelNotReadyError("SFace face recognizer is not initialized")
        return self._recognizer

    def get_memory_usage_mb(self) -> float:
        try:
            process = psutil.Process(os.getpid())
            return process.memory_info().rss / (1024 * 1024)
        except Exception:
            return 0.0

    def get_init_duration_ms(self) -> float:
        return self._init_duration_ms


model_manager = ModelManager.get_instance()
