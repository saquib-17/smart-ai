import time
import numpy as np
from typing import List, Optional

from app.core.config import settings
from app.core.exceptions import InvalidEmbeddingError
from app.models.schemas import FaceCompareResponse


class FaceComparator:
    """
    Biometric face comparison service.
    Computes cosine similarity and distance between two 128-dimensional embeddings.
    """

    def compare_embeddings(
        self,
        embedding1: List[float],
        embedding2: List[float],
        custom_threshold: Optional[float] = None,
    ) -> FaceCompareResponse:
        start_time = time.perf_counter()

        # 1. Dimension validation
        if len(embedding1) != settings.EMBEDDING_DIMENSION or len(embedding2) != settings.EMBEDDING_DIMENSION:
            raise InvalidEmbeddingError(
                f"Embedding dimensions ({len(embedding1)}, {len(embedding2)}) do not match expected {settings.EMBEDDING_DIMENSION}"
            )

        # 2. Convert to numpy arrays & check for NaN/Inf
        v1 = np.array(embedding1, dtype=np.float32)
        v2 = np.array(embedding2, dtype=np.float32)

        if np.isnan(v1).any() or np.isinf(v1).any() or np.isnan(v2).any() or np.isinf(v2).any():
            raise InvalidEmbeddingError("One or both input embeddings contain non-finite numbers (NaN or Inf)")

        # 3. Ensure L2 unit norm for consistent cosine metric
        norm1 = np.linalg.norm(v1)
        norm2 = np.linalg.norm(v2)

        if norm1 < 1e-6 or norm2 < 1e-6:
            raise InvalidEmbeddingError("Embedding vector norm is zero or degenerate")

        u1 = v1 / norm1
        u2 = v2 / norm2

        # 4. Compute Cosine Similarity [-1.0, 1.0] and Cosine Distance [0.0, 2.0]
        # Since u1 and u2 are unit vectors, cosine similarity is simply the inner product
        cosine_similarity = float(np.dot(u1, u2))
        # Clamp to [-1.0, 1.0] for numerical safety
        cosine_similarity = max(-1.0, min(1.0, cosine_similarity))
        cosine_distance = 1.0 - cosine_similarity

        # 5. Determine match decision based on threshold
        threshold = custom_threshold if custom_threshold is not None else settings.FACE_MATCH_THRESHOLD
        is_match = cosine_similarity >= threshold

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0

        return FaceCompareResponse(
            success=True,
            is_match=is_match,
            similarity_score=round(cosine_similarity, 4),
            distance=round(cosine_distance, 4),
            threshold_used=round(threshold, 4),
            metric="cosine",
            is_provisional_threshold=settings.FACE_MATCH_PROVISIONAL,
            processing_time_ms=round(elapsed_ms, 2),
        )


face_comparator = FaceComparator()
