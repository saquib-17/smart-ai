import cv2
import numpy as np
from typing import List

from app.core.config import settings
from app.core.exceptions import InvalidEmbeddingError
from app.models.manager import model_manager


class FaceEmbedder:
    """
    Face embedding extraction service wrapping OpenCV SFace.
    Extracts, L2-normalizes, and validates 128-dimensional facial representation vectors.
    """

    def __init__(self):
        self.manager = model_manager

    def extract_embedding(self, image: np.ndarray, raw_face: np.ndarray) -> List[float]:
        """
        Aligns the detected face using its 5 landmarks and extracts
        an L2-normalized 128-dimensional embedding vector.
        """
        recognizer = self.manager.recognizer

        # 1. Align and crop face to standard 112x112 input
        aligned_face = recognizer.alignCrop(image, raw_face)
        if aligned_face is None or aligned_face.size == 0:
            raise InvalidEmbeddingError("Failed to align face crop for feature extraction")

        # 2. Extract raw feature vector (shape: 1x128)
        raw_feature = recognizer.feature(aligned_face)

        if raw_feature is None or raw_feature.size == 0:
            raise InvalidEmbeddingError("Failed to extract feature vector from aligned face")

        vector = raw_feature.flatten().astype(np.float32)

        # 3. Dimension validation
        if vector.shape[0] != settings.EMBEDDING_DIMENSION:
            raise InvalidEmbeddingError(
                f"Extracted embedding dimension ({vector.shape[0]}) does not match expected {settings.EMBEDDING_DIMENSION}"
            )

        # 4. Numerical validation (check for NaN / Inf)
        if np.isnan(vector).any() or np.isinf(vector).any():
            raise InvalidEmbeddingError("Embedding vector contains non-finite numerical values (NaN or Inf)")

        # 5. L2 Normalization: ensure unit vector ||v||_2 = 1.0
        norm = np.linalg.norm(vector)
        if norm > 1e-6:
            vector = vector / norm
        else:
            raise InvalidEmbeddingError("Embedding vector norm is zero or near-zero")

        return [round(float(val), 6) for val in vector]


face_embedder = FaceEmbedder()
