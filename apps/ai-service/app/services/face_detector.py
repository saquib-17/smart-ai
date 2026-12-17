import cv2
import numpy as np
from typing import List, Tuple, Optional

from app.core.config import settings
from app.core.exceptions import FaceNotFoundError, MultipleFacesError
from app.models.manager import model_manager
from app.models.schemas import DetectedFace, BoundingBox, FacialLandmark


class FaceDetector:
    """
    Face detection service wrapping OpenCV YuNet.
    Detects faces, computes confidence scores, and extracts 5 facial landmarks.
    Enforces single-face constraints for enrollment and verification.
    """

    def __init__(self):
        self.manager = model_manager

    def detect_faces(self, image: np.ndarray) -> Tuple[List[DetectedFace], Optional[np.ndarray]]:
        """
        Runs YuNet face detection on the input BGR image.
        Returns a tuple of (list of DetectedFace models, raw detection numpy array).
        """
        detector = self.manager.detector
        height, width = image.shape[:2]

        # Set dynamic input size to current image dimensions
        detector.setInputSize((width, height))

        _, raw_faces = detector.detect(image)

        if raw_faces is None or len(raw_faces) == 0:
            return [], None

        detected_faces: List[DetectedFace] = []

        for idx, row in enumerate(raw_faces):
            box = BoundingBox(
                x=max(0, int(row[0])),
                y=max(0, int(row[1])),
                width=max(1, int(row[2])),
                height=max(1, int(row[3])),
            )

            landmarks = [
                FacialLandmark(name="right_eye", x=float(row[4]), y=float(row[5])),
                FacialLandmark(name="left_eye", x=float(row[6]), y=float(row[7])),
                FacialLandmark(name="nose_tip", x=float(row[8]), y=float(row[9])),
                FacialLandmark(name="right_mouth", x=float(row[10]), y=float(row[11])),
                FacialLandmark(name="left_mouth", x=float(row[12]), y=float(row[13])),
            ]

            confidence = float(row[14])

            detected_faces.append(
                DetectedFace(
                    face_index=idx,
                    confidence=round(confidence, 4),
                    box=box,
                    landmarks=landmarks,
                )
            )

        return detected_faces, raw_faces

    def detect_single_face(self, image: np.ndarray) -> Tuple[DetectedFace, np.ndarray]:
        """
        Enforces that the input image contains EXACTLY ONE face.
        Throws FaceNotFoundError if 0 faces found.
        Throws MultipleFacesError if > 1 faces found.
        Returns the single DetectedFace and its raw 15-element numpy vector.
        """
        faces, raw_faces = self.detect_faces(image)

        if len(faces) == 0 or raw_faces is None:
            raise FaceNotFoundError("No face detected in the submitted image")

        if len(faces) > 1:
            raise MultipleFacesError(count=len(faces))

        return faces[0], raw_faces[0]


face_detector = FaceDetector()
