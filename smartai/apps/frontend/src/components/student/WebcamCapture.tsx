import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Camera, RotateCcw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui';

export interface WebcamCaptureProps {
  capturedImage: string | null;
  onCapture: (base64Image: string | null) => void;
  label?: string;
}

export const WebcamCapture: React.FC<WebcamCaptureProps> = ({
  capturedImage,
  onCapture,
  label = 'Center your face clearly in good lighting',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraReady, setIsCameraReady] = useState<boolean>(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API is not supported in this browser or context (requires HTTPS or localhost).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsCameraReady(true);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera access was denied. Allow camera permissions and retry.';
      setCameraError(msg);
    }
  }, [stopStream]);

  useEffect(() => {
    if (!capturedImage) {
      startCamera();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [capturedImage, startCamera, stopStream]);

  const handleSnapshot = () => {
    const video = videoRef.current;
    if (!video || !isCameraReady) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    onCapture(dataUrl);
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="relative w-full max-w-xs aspect-[4/3] rounded-xl bg-surface-subtle border border-border overflow-hidden flex items-center justify-center shadow-inner">
        {capturedImage ? (
          <img
            src={capturedImage}
            alt="Captured face snapshot"
            className="w-full h-full object-cover"
          />
        ) : cameraError ? (
          <div className="p-4 text-center flex flex-col items-center gap-2">
            <AlertCircle className="w-6 h-6 text-semantic-danger" />
            <p className="text-xs text-semantic-danger-text leading-snug">{cameraError}</p>
            <Button variant="outline" size="xs" onClick={startCamera} leftIcon={<RotateCcw className="w-3 h-3" />}>
              Retry Camera
            </Button>
          </div>
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
        )}
      </div>

      <span className="text-[11px] text-text-secondary text-center">{label}</span>

      <div className="flex items-center gap-2">
        {capturedImage ? (
          <>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-semantic-success-text">
              <CheckCircle2 className="w-3.5 h-3.5" /> Snapshot Ready
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onCapture(null)}
              leftIcon={<RotateCcw className="w-3 h-3" />}
            >
              Retake
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!isCameraReady}
            onClick={handleSnapshot}
            leftIcon={<Camera className="w-3.5 h-3.5" />}
          >
            Capture Face Snapshot
          </Button>
        )}
      </div>
    </div>
  );
};
