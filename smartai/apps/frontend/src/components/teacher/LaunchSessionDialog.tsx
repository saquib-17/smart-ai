import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { Dialog, Input, Select, Button } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { teacherAttendanceService } from '@/services/teacherAttendance.service';
import { DerivedOfferingOption } from '@/hooks/useTeacherData';
import { ClassroomItem } from '@/services/academic.service';

export interface LaunchSessionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  offerings: DerivedOfferingOption[];
  classrooms: ClassroomItem[];
  onSuccess: () => void;
}

export const LaunchSessionDialog: React.FC<LaunchSessionDialogProps> = ({
  isOpen,
  onClose,
  offerings,
  classrooms,
  onSuccess,
}) => {
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [geofenceRadius, setGeofenceRadius] = useState('40');
  const [qrEnabled, setQrEnabled] = useState(true);
  const [gpsEnabled, setGpsEnabled] = useState(true);
  const [faceEnabled, setFaceEnabled] = useState(false);
  const [startImmediately, setStartImmediately] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const first = offerings[0];
      const firstRoom = classrooms[0];
      setSelectedOfferingId(first?.subjectOfferingId || '');
      setClassroomId(firstRoom?.id || '');
      setTitle(first ? `${first.subjectCode}: ${first.subjectName}` : 'Class Attendance Session');
      setDurationMinutes('45');
      setGeofenceRadius(firstRoom?.geofenceRadius ? String(firstRoom.geofenceRadius) : '40');
      setQrEnabled(true);
      setGpsEnabled(true);
      setFaceEnabled(false);
      setStartImmediately(true);
      setError(null);
    }
  }, [isOpen, offerings, classrooms]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const offering = offerings.find((o) => o.subjectOfferingId === selectedOfferingId);
    if (!offering) {
      setError('Please select an assigned subject offering.');
      return;
    }

    const mins = Math.max(5, Number(durationMinutes) || 45);
    const now = new Date();
    const end = new Date(now.getTime() + mins * 60 * 1000);

    setError(null);
    setIsSubmitting(true);
    try {
      const created = await teacherAttendanceService.createSession({
        subjectOfferingId: offering.subjectOfferingId,
        teacherAssignmentId: offering.teacherAssignmentId,
        ...(classroomId ? { classroomId } : {}),
        title: title.trim() || `${offering.subjectCode} Session`,
        sessionDate: now.toISOString(),
        scheduledStart: now.toISOString(),
        scheduledEnd: end.toISOString(),
        qrEnabled,
        gpsVerificationEnabled: gpsEnabled,
        faceVerificationEnabled: faceEnabled,
        manualAttendanceEnabled: true,
        ...(geofenceRadius ? { geofenceRadius: Number(geofenceRadius) } : {}),
      });

      if (startImmediately) {
        await teacherAttendanceService.startSession(created.id);
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to create session.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Launch Attendance Session"
      description="Configure verification factors and start a live classroom session."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="launch-session-form"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
          >
            {startImmediately ? 'Create & Start Session' : 'Schedule Session'}
          </Button>
        </>
      }
    >
      <form id="launch-session-form" onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {error && (
          <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
            <span>{error}</span>
          </div>
        )}

        <Select
          label="Assigned Subject Offering *"
          options={offerings.map((o) => ({
            value: o.subjectOfferingId,
            label: `${o.subjectCode}: ${o.subjectName} (${o.classSectionName})`,
          }))}
          value={selectedOfferingId}
          onChange={(e) => {
            setSelectedOfferingId(e.target.value);
            const match = offerings.find((o) => o.subjectOfferingId === e.target.value);
            if (match) setTitle(`${match.subjectCode}: ${match.subjectName}`);
          }}
        />

        <Input
          label="Session Title *"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        {classrooms.length > 0 && (
          <Select
            label="Classroom (Optional)"
            options={[
              { value: '', label: 'No specific classroom' },
              ...classrooms.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` })),
            ]}
            value={classroomId}
            onChange={(e) => {
              setClassroomId(e.target.value);
              const room = classrooms.find((c) => c.id === e.target.value);
              if (room?.geofenceRadius) {
                setGeofenceRadius(String(room.geofenceRadius));
              }
            }}
          />
        )}

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Duration (minutes)"
            type="number"
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
          />
          <Input
            label="Geofence Radius (m)"
            type="number"
            value={geofenceRadius}
            onChange={(e) => setGeofenceRadius(e.target.value)}
          />
        </div>

        <div className="p-3 rounded-lg bg-surface-subtle border border-border flex flex-col gap-2 text-xs">
          <span className="font-semibold text-text-primary">Verification Modalities</span>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={qrEnabled} onChange={(e) => setQrEnabled(e.target.checked)} className="accent-primary" />
            <span>Dynamic Rotating QR Challenge</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={gpsEnabled} onChange={(e) => setGpsEnabled(e.target.checked)} className="accent-primary" />
            <span>GPS Geofence Verification</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={faceEnabled} onChange={(e) => setFaceEnabled(e.target.checked)} className="accent-primary" />
            <span>Mandatory AI Face Verification</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-border/70 font-medium text-primary">
            <input type="checkbox" checked={startImmediately} onChange={(e) => setStartImmediately(e.target.checked)} className="accent-primary" />
            <span>Start session immediately after creation</span>
          </label>
        </div>
      </form>
    </Dialog>
  );
};
