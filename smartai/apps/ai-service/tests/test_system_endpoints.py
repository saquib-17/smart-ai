import pytest


def test_root_endpoint(client):
    """Test GET / returns service status and docs URL."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "online"
    assert "version" in data
    assert "service" in data


def test_health_endpoint(client):
    """Test GET /health liveness probe."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "SmartAI 2.0 Biometric Microservice"
    assert "python_version" in data
    assert "timestamp" in data


def test_ready_endpoint(client):
    """Test GET /ready readiness probe verifies models are loaded into memory."""
    response = client.get("/ready")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready"
    assert data["models_loaded"] is True
    assert "yunet" in data["detector_model"].lower()
    assert "sface" in data["recognizer_model"].lower()
    assert data["embedding_dimension"] == 128
    assert data["memory_usage_mb"] > 10.0
    assert "timestamp" in data
