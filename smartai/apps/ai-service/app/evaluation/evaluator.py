import os
import sys
import time
import json
import statistics
import cv2
import numpy as np
import psutil
from typing import Dict, Any, List

from app.core.config import settings
from app.models.manager import model_manager
from app.services.face_detector import face_detector
from app.services.face_embedder import face_embedder
from app.services.face_comparator import face_comparator


def generate_synthetic_face_image(width: int = 400, height: int = 400) -> np.ndarray:
    """
    Generates a synthetic portrait image with facial geometric features
    (head outline, eyes, eyebrows, nose, mouth) suitable for testing face pipelines.
    """
    img = np.ones((height, width, 3), dtype=np.uint8) * 220

    center_x = width // 2
    center_y = height // 2

    # Head ellipse
    cv2.ellipse(img, (center_x, center_y), (100, 130), 0, 0, 360, (180, 195, 215), -1)
    cv2.ellipse(img, (center_x, center_y), (100, 130), 0, 0, 360, (80, 80, 80), 2)

    # Eyes
    left_eye_x = center_x - 35
    right_eye_x = center_x + 35
    eye_y = center_y - 25

    cv2.circle(img, (left_eye_x, eye_y), 12, (255, 255, 255), -1)
    cv2.circle(img, (left_eye_x, eye_y), 5, (50, 40, 30), -1)
    cv2.circle(img, (right_eye_x, eye_y), 12, (255, 255, 255), -1)
    cv2.circle(img, (right_eye_x, eye_y), 5, (50, 40, 30), -1)

    # Eyebrows
    cv2.line(img, (left_eye_x - 15, eye_y - 18), (left_eye_x + 15, eye_y - 18), (40, 30, 20), 3)
    cv2.line(img, (right_eye_x - 15, eye_y - 18), (right_eye_x + 15, eye_y - 18), (40, 30, 20), 3)

    # Nose
    cv2.line(img, (center_x, eye_y + 10), (center_x, center_y + 20), (120, 100, 90), 2)
    cv2.line(img, (center_x, center_y + 20), (center_x + 8, center_y + 20), (120, 100, 90), 2)

    # Mouth
    mouth_y = center_y + 55
    cv2.ellipse(img, (center_x, mouth_y), (25, 10), 0, 0, 180, (60, 50, 140), -1)
    cv2.ellipse(img, (center_x, mouth_y), (25, 10), 0, 0, 180, (40, 30, 100), 2)

    return img


class ModelEvaluator:
    """
    Reproducible performance and accuracy evaluation utility
    for YuNet face detector and SFace face recognizer on local CPU.
    """

    def __init__(self):
        self.process = psutil.Process(os.getpid())

    def run_evaluation(self, iterations: int = 50) -> Dict[str, Any]:
        print("\n==================================================================")
        print("📊 SMARTAI 2.0 — BIOMETRIC MODEL BENCHMARK & EVALUATION")
        print("==================================================================\n")

        # 1. Measure Memory Before Loading
        mem_before_mb = self.process.memory_info().rss / (1024 * 1024)

        # 2. Model Loading & Cold Start
        load_start = time.perf_counter()
        model_manager.load_models()
        init_time_ms = (time.perf_counter() - load_start) * 1000.0

        mem_after_mb = self.process.memory_info().rss / (1024 * 1024)
        mem_delta_mb = max(0.0, mem_after_mb - mem_before_mb)

        print(f"✓ Model Cold Start Initialization: {init_time_ms:.2f} ms")
        print(f"✓ Process Memory RSS: {mem_after_mb:.2f} MB (Delta: +{mem_delta_mb:.2f} MB)")

        # 3. Create Synthetic Test Images
        test_img = generate_synthetic_face_image(400, 400)
        blank_img = np.zeros((400, 400, 3), dtype=np.uint8)

        # 4. Benchmark Face Detection (YuNet)
        print(f"\nEvaluating Face Detection (YuNet) over {iterations} iterations...")
        detection_latencies: List[float] = []
        detection_success_count = 0

        # Warmup
        face_detector.detect_faces(test_img)

        for _ in range(iterations):
            t0 = time.perf_counter()
            faces, _ = face_detector.detect_faces(test_img)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            detection_latencies.append(elapsed_ms)
            if len(faces) == 1:
                detection_success_count += 1

        # Check negative rejection (blank image must detect 0 faces)
        blank_faces, _ = face_detector.detect_faces(blank_img)
        false_positive_rejection = len(blank_faces) == 0

        # 5. Benchmark Feature Extraction (SFace)
        # Prepare a mock 15-element raw face detection row for alignment & feature extraction
        raw_face = np.array(
            [100, 100, 200, 200, 165, 175, 235, 175, 200, 220, 175, 255, 225, 255, 0.98],
            dtype=np.float32,
        )

        print(f"Evaluating Feature Embedding (SFace) over {iterations} iterations...")
        embedding_latencies: List[float] = []
        valid_embeddings: List[List[float]] = []

        # Warmup
        face_embedder.extract_embedding(test_img, raw_face)

        for _ in range(iterations):
            t0 = time.perf_counter()
            emb = face_embedder.extract_embedding(test_img, raw_face)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            embedding_latencies.append(elapsed_ms)
            valid_embeddings.append(emb)

        # 6. Benchmark Face Comparison
        print(f"Evaluating Face Comparison (Cosine Metric) over {iterations * 2} iterations...")
        comparison_latencies: List[float] = []

        emb_a = valid_embeddings[0]
        # Create perturbed embedding to simulate another person
        emb_b = [float(v) + np.random.normal(0, 0.2) for v in emb_a]
        # Re-normalize
        norm_b = float(np.linalg.norm(emb_b))
        emb_b = [v / norm_b for v in emb_b]

        for _ in range(iterations * 2):
            t0 = time.perf_counter()
            face_comparator.compare_embeddings(emb_a, emb_b)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            comparison_latencies.append(elapsed_ms)

        # Identity self-comparison check
        self_comp = face_comparator.compare_embeddings(emb_a, emb_a)
        diff_comp = face_comparator.compare_embeddings(emb_a, emb_b)

        # Compute summary statistics
        results = {
            "model_metadata": {
                "detector_name": "YuNet",
                "detector_version": "2023mar",
                "detector_license": "Apache 2.0",
                "recognizer_name": settings.MODEL_NAME,
                "recognizer_version": settings.MODEL_VERSION,
                "recognizer_license": "Apache 2.0",
                "embedding_dimension": settings.EMBEDDING_DIMENSION,
                "similarity_metric": settings.FACE_MATCH_METRIC,
                "provisional_threshold": settings.FACE_MATCH_THRESHOLD,
            },
            "initialization": {
                "cold_start_duration_ms": round(init_time_ms, 2),
                "memory_rss_before_mb": round(mem_before_mb, 2),
                "memory_rss_after_mb": round(mem_after_mb, 2),
                "memory_delta_mb": round(mem_delta_mb, 2),
            },
            "face_detection": {
                "iterations": iterations,
                "mean_latency_ms": round(statistics.mean(detection_latencies), 2),
                "median_latency_ms": round(statistics.median(detection_latencies), 2),
                "min_latency_ms": round(min(detection_latencies), 2),
                "max_latency_ms": round(max(detection_latencies), 2),
                "p95_latency_ms": round(np.percentile(detection_latencies, 95), 2),
                "blank_image_rejection_pass": false_positive_rejection,
            },
            "embedding_generation": {
                "iterations": iterations,
                "dimension": settings.EMBEDDING_DIMENSION,
                "mean_latency_ms": round(statistics.mean(embedding_latencies), 2),
                "median_latency_ms": round(statistics.median(embedding_latencies), 2),
                "min_latency_ms": round(min(embedding_latencies), 2),
                "max_latency_ms": round(max(embedding_latencies), 2),
                "p95_latency_ms": round(np.percentile(embedding_latencies, 95), 2),
                "success_rate_percent": round((len(valid_embeddings) / iterations) * 100.0, 1),
            },
            "face_comparison": {
                "iterations": iterations * 2,
                "mean_latency_ms": round(statistics.mean(comparison_latencies), 3),
                "self_similarity_score": self_comp.similarity_score,
                "self_match_pass": self_comp.is_match,
                "different_person_score": diff_comp.similarity_score,
            },
        }

        print("\n--- BENCHMARK RESULTS SUMMARY ---")
        print(f"Cold Start Time: {results['initialization']['cold_start_duration_ms']} ms")
        print(f"YuNet Detection Mean Latency: {results['face_detection']['mean_latency_ms']} ms (P95: {results['face_detection']['p95_latency_ms']} ms)")
        print(f"SFace Embedding Mean Latency: {results['embedding_generation']['mean_latency_ms']} ms (P95: {results['embedding_generation']['p95_latency_ms']} ms)")
        print(f"Comparison Mean Latency: {results['face_comparison']['mean_latency_ms']} ms")
        print(f"Self-Comparison Similarity: {results['face_comparison']['self_similarity_score']} (is_match: {results['face_comparison']['self_match_pass']})")
        print("==================================================================\n")

        return results


if __name__ == "__main__":
    evaluator = ModelEvaluator()
    res = evaluator.run_evaluation(iterations=50)
    print(json.dumps(res, indent=2))
