import pytest
import numpy as np

from app.services.face_comparator import face_comparator
from app.core.exceptions import InvalidEmbeddingError
from app.core.config import settings


def test_identical_embedding_comparison(valid_128d_embedding):
    """Test comparing an embedding to itself returns similarity 1.0 and is_match True."""
    result = face_comparator.compare_embeddings(valid_128d_embedding, valid_128d_embedding)

    assert result.success is True
    assert result.is_match is True
    assert pytest.approx(result.similarity_score, 0.0001) == 1.0
    assert pytest.approx(result.distance, 0.0001) == 0.0
    assert result.threshold_used == settings.FACE_MATCH_THRESHOLD
    assert result.metric == "cosine"
    assert result.is_provisional_threshold is True


def test_different_person_comparison(valid_128d_embedding):
    """Test comparing two distinct random embeddings returns is_match False."""
    np.random.seed(99)
    diff_vec = np.random.randn(128).astype(np.float32)
    diff_vec /= np.linalg.norm(diff_vec)
    diff_list = diff_vec.tolist()

    result = face_comparator.compare_embeddings(valid_128d_embedding, diff_list)

    assert result.success is True
    assert result.is_match is False
    assert result.similarity_score < settings.FACE_MATCH_THRESHOLD
    assert result.distance > (1.0 - settings.FACE_MATCH_THRESHOLD)


def test_dimension_mismatch_rejection(valid_128d_embedding):
    """Test rejection when vector dimension is not 128."""
    short_vec = [0.1] * 64
    with pytest.raises(InvalidEmbeddingError) as exc_info:
        face_comparator.compare_embeddings(valid_128d_embedding, short_vec)
    assert "dimensions" in str(exc_info.value)


def test_non_finite_values_rejection(valid_128d_embedding):
    """Test rejection when vector contains NaN or Inf."""
    nan_vec = list(valid_128d_embedding)
    nan_vec[0] = float("nan")

    with pytest.raises(InvalidEmbeddingError) as exc_info:
        face_comparator.compare_embeddings(valid_128d_embedding, nan_vec)
    assert "non-finite" in str(exc_info.value)


def test_custom_threshold_override(valid_128d_embedding):
    """Test overriding default threshold with a custom threshold."""
    # Create vector with similarity ~0.50 to valid_128d_embedding
    np.random.seed(123)
    u = np.array(valid_128d_embedding, dtype=np.float32)
    noise = np.random.randn(128).astype(np.float32)
    noise = noise - np.dot(noise, u) * u
    noise /= np.linalg.norm(noise)

    # v = 0.5 * u + sqrt(1 - 0.25) * noise -> dot(u, v) == 0.50
    v = (0.50 * u + np.sqrt(0.75) * noise).tolist()

    # With high threshold (0.60), should not match
    res_high = face_comparator.compare_embeddings(valid_128d_embedding, v, custom_threshold=0.60)
    assert res_high.is_match is False
    assert res_high.threshold_used == 0.60

    # With low threshold (0.40), should match
    res_low = face_comparator.compare_embeddings(valid_128d_embedding, v, custom_threshold=0.40)
    assert res_low.is_match is True
    assert res_low.threshold_used == 0.40


def test_api_compare_endpoint_identical(client, auth_headers, valid_128d_embedding):
    """Test POST /internal/v1/faces/compare with identical embeddings."""
    payload = {
        "embedding1": valid_128d_embedding,
        "embedding2": valid_128d_embedding,
    }
    response = client.post("/internal/v1/faces/compare", headers=auth_headers, json=payload)

    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["is_match"] is True
    assert pytest.approx(data["similarity_score"], 0.001) == 1.0
    assert pytest.approx(data["distance"], 0.001) == 0.0
    assert data["is_provisional_threshold"] is True


def test_api_compare_endpoint_invalid_dimension(client, auth_headers, valid_128d_embedding):
    """Test POST /internal/v1/faces/compare returns 422 on invalid dimension."""
    payload = {
        "embedding1": valid_128d_embedding[:64],
        "embedding2": valid_128d_embedding,
    }
    response = client.post("/internal/v1/faces/compare", headers=auth_headers, json=payload)
    assert response.status_code == 422
