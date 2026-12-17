import React, { useState, useEffect, useCallback } from 'react';
import {
  QrCode,
  MapPin,
  Camera,
  CheckCircle2,
  AlertCircle,
  LocateFixed,
} from 'lucide-react';
import { Dialog, Input, Button, Badge } from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  TeacherSessionDetail,
  AttendanceRecordItem,
  AttendanceMethod,
} from '@/services/teacherAttendance.service';
import { studentAttendanceService } from '@/services/studentAttendance.service';
import { WebcamCapture } from './WebcamCapture';

export interface CheckInModalProps {
  session: TeacherSessionDetail | null;
  defaultEnrollmentId: string;
  onClose: () => void;
  onSuccess: (record: AttendanceRecordItem) => void;
}

export const CheckInModal: React.FC<CheckInModalProps> = ({
  session,
  defaultEnrollmentId,
  onClose,
  onSuccess,
}) => {
  const [enrollmentId, setEnrollmentId] = useState(defaultEnrollmentId);
  const [qrInput, setQrInput] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [faceImage, setFaceImage] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultRecord, setResultRecord] = useState<AttendanceRecordItem | null>(null);

  const captureGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }
    setIsLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setIsLocating(false);
      },
      (err) => {
        setGpsError(err.message || 'Location permission denied.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    if (session) {
      setEnrollmentId(defaultEnrollmentId);
      setQrInput('');
      setFaceImage(null);
      setError(null);
      setResultRecord(null);
      if (session.gpsVerificationEnabled) {
        captureGps();
      }
    }
  }, [session, defaultEnrollmentId, captureGps]);

  if (!session) return null;

  const parseQrNonce = (raw: string): string => {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as { nonce?: string };
        if (parsed.nonce) return parsed.nonce.trim();
      } catch {
        // Fall through to raw string
      }
    }
    return trimmed;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!enrollmentId.trim()) {
      setError('Student Enrollment ID (UUID) is required to mark attendance.');
      return;
    }

    const parsedNonce = parseQrNonce(qrInput);
    if (session.qrEnabled && parsedNonce.length < 16) {
      setError('Please enter or paste a valid QR challenge nonce (at least 16 characters).');
      return;
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (
      session.gpsVerificationEnabled &&
      (latitude === '' || longitude === '' || Number.isNaN(latNum) || Number.isNaN(lngNum))
    ) {
      setError('Valid GPS coordinates are required for this session.');
      return;
    }

    if (session.faceVerificationEnabled && !faceImage) {
      setError('Please capture a face snapshot to complete biometric verification.');
      return;
    }

    const attendanceMethod: AttendanceMethod = session.faceVerificationEnabled
      ? 'FACE_GPS'
      : session.qrEnabled
      ? 'DYNAMIC_QR'
      : 'FACE_GPS';

    setIsSubmitting(true);
    try {
      const record = await studentAttendanceService.markAttendance({
        attendanceSessionId: session.id,
        studentEnrollmentId: enrollmentId.trim(),
        attendanceMethod,
        ...(session.qrEnabled ? { qrNonce: parsedNonce } : {}),
        ...(session.gpsVerificationEnabled
          ? { coordinates: { latitude: latNum, longitude: lngNum } }
          : {}),
        ...(session.faceVerificationEnabled && faceImage
          ? { faceImageBase64: faceImage }
          : {}),
      });
      setResultRecord(record);
      onSuccess(record);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Attendance verification failed. Check all required factors and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={Boolean(session)}
      onClose={onClose}
      title={`Check In — ${session.title}`}
      description={`${session.subjectOffering?.subject?.name || ''} • ${session.subjectOffering?.classSection?.name || ''}`}
      maxWidth="md"
      footer={
        resultRecord ? (
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="student-checkin-form"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              Verify & Mark Attendance
            </Button>
          </>
        )
      }
    >
      {resultRecord ? (
        <div className="flex flex-col items-center text-center gap-3 py-4">
          <div className="w-12 h-12 rounded-full bg-semantic-success-subtle border border-semantic-success-border text-semantic-success flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-base font-bold text-text-primary">Attendance Recorded</h4>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <Badge variant="success" size="md" dot>{resultRecord.status}</Badge>
            <Badge variant="outline" size="md">{resultRecord.attendanceMethod}</Badge>
            <Badge variant="primary" size="md">{resultRecord.verificationStatus}</Badge>
          </div>
          <p className="text-xs text-text-secondary">
            Checked in at{' '}
            {resultRecord.checkInAt
              ? new Date(resultRecord.checkInAt).toLocaleTimeString()
              : 'just now'}
            {resultRecord.distanceFromClassroom !== null &&
            resultRecord.distanceFromClassroom !== undefined
              ? ` • ${Math.round(resultRecord.distanceFromClassroom)}m from classroom`
              : ''}
          </p>
        </div>
      ) : (
        <form id="student-checkin-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{error}</span>
            </div>
          )}

          {!defaultEnrollmentId && (
            <Input
              label="Student Enrollment ID (UUID) *"
              placeholder="Paste your active studentEnrollmentId UUID"
              helperText="Automatically populated once an attendance record exists for your enrollment."
              value={enrollmentId}
              onChange={(e) => setEnrollmentId(e.target.value)}
              required
            />
          )}

          {/* Step 1: QR Challenge */}
          {session.qrEnabled && (
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-border flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-primary" /> 1. Dynamic QR Challenge
                </span>
                <Badge variant="primary" size="sm">Required</Badge>
              </div>
              <Input
                placeholder="Paste QR nonce or scanned JSON payload..."
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                required
              />
            </div>
          )}

          {/* Step 2: GPS Geofence */}
          {session.gpsVerificationEnabled && (
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-border flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-primary" /> 2. GPS Geofence Coordinates
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  isLoading={isLocating}
                  onClick={captureGps}
                  leftIcon={<LocateFixed className="w-3 h-3" />}
                >
                  Detect GPS
                </Button>
              </div>

              {gpsError && (
                <p className="text-[11px] text-semantic-warning-text">{gpsError} — enter coordinates manually if testing on desktop.</p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <Input
                  label="Latitude"
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  required
                />
                <Input
                  label="Longitude"
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  required
                />
              </div>
              {gpsAccuracy !== null && (
                <span className="text-[11px] text-text-secondary">
                  Browser accuracy: ±{gpsAccuracy}m
                </span>
              )}
            </div>
          )}

          {/* Step 3: Face Recognition */}
          {session.faceVerificationEnabled && (
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-border flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-primary" /> 3. Live Face Snapshot
                </span>
                <Badge variant="primary" size="sm">Required</Badge>
              </div>
              <WebcamCapture capturedImage={faceImage} onCapture={setFaceImage} />
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
};
