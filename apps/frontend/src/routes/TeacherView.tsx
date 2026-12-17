import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  MapPin,
  Camera,
  Play,
  Square,
  Sparkles,
  Clock,
  CheckCircle2,
  Sliders,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Badge,
  Avatar,
  LoadingState,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { useTeacherData } from '@/hooks/useTeacherData';
import {
  teacherAttendanceService,
  AttendanceRecordItem,
} from '@/services/teacherAttendance.service';
import { DynamicQrPanel } from '@/components/teacher/DynamicQrPanel';
import { LaunchSessionDialog } from '@/components/teacher/LaunchSessionDialog';

export const TeacherView: React.FC = () => {
  const navigate = useNavigate();
  const {
    sessions,
    activeSession,
    assignedOfferings,
    classrooms,
    isLoading,
    error,
    reload,
  } = useTeacherData();

  const [records, setRecords] = useState<AttendanceRecordItem[]>([]);
  const [isRecordsLoading, setIsRecordsLoading] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isLaunchOpen, setIsLaunchOpen] = useState(false);

  const loadRecords = useCallback(async (sessionId: string) => {
    setIsRecordsLoading(true);
    try {
      const data = await teacherAttendanceService.getRecordsBySession(sessionId);
      setRecords(data);
    } catch {
      // Keep previous records on transient error
    } finally {
      setIsRecordsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeSession) {
      setRecords([]);
      return;
    }
    loadRecords(activeSession.id);
    const interval = setInterval(() => loadRecords(activeSession.id), 15000);
    return () => clearInterval(interval);
  }, [activeSession, loadRecords]);

  const handleCloseActiveSession = async () => {
    if (!activeSession) return;
    setIsClosing(true);
    try {
      await teacherAttendanceService.closeSession(activeSession.id);
      await reload();
    } finally {
      setIsClosing(false);
    }
  };

  const handleStartScheduledSession = async (id: string) => {
    await teacherAttendanceService.startSession(id);
    await reload();
  };

  const verifiedCount = records.filter(
    (r) => r.status === 'PRESENT' || r.status === 'LATE'
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Classroom Productivity Cockpit"
        description="Launch multi-factor attendance sessions, broadcast dynamic QR challenges, and monitor live student check-ins."
        breadcrumbs={[
          { label: 'Faculty Space', href: '/teacher' },
          { label: 'Classroom Cockpit', active: true },
        ]}
        badge={
          <Badge variant={activeSession ? 'success' : 'default'} size="md" dot>
            {activeSession
              ? `Live: ${activeSession.title}`
              : 'Standby / No Active Session'}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={reload}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
            {activeSession ? (
              <Button
                variant="destructive"
                size="sm"
                isLoading={isClosing}
                onClick={handleCloseActiveSession}
                leftIcon={<Square className="w-3.5 h-3.5 fill-current" />}
              >
                Conclude Session
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                disabled={assignedOfferings.length === 0}
                onClick={() => setIsLaunchOpen(true)}
                leftIcon={<Play className="w-3.5 h-3.5 fill-current" />}
              >
                Launch Session
              </Button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading teaching cockpit and active sessions..." />
      ) : error ? (
        <ErrorState title="Cockpit unavailable" message={error} onRetry={reload} />
      ) : (
        <>
          {/* Hero Live Session HUD */}
          {activeSession ? (
            <div className="p-5 rounded-xl bg-surface border-2 border-primary/20 shadow-card flex flex-col lg:flex-row items-center justify-between gap-6 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1.5 h-full bg-primary" />

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary-subtle px-2 py-0.5 rounded border border-primary-muted/40">
                    Live Attendance Broadcast
                  </span>
                  {activeSession.classroom && (
                    <span className="text-xs text-text-secondary">
                      Room: {activeSession.classroom.name} ({activeSession.classroom.code})
                    </span>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-bold text-text-primary truncate">
                  {activeSession.title}
                </h2>
                <p className="text-xs text-text-secondary mt-1">
                  {activeSession.subjectOffering?.subject?.name || 'Subject Offering'} •{' '}
                  {activeSession.subjectOffering?.classSection?.name || 'Class Section'}
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-subtle border border-border text-xs">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    <span className="font-semibold text-text-primary">
                      {activeSession.gpsVerificationEnabled
                        ? `${activeSession.geofenceRadius ?? 35}m Geofence`
                        : 'GPS Optional'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-subtle border border-border text-xs">
                    <Camera className="w-3.5 h-3.5 text-semantic-success" />
                    <span className="font-semibold text-text-primary">
                      {activeSession.faceVerificationEnabled
                        ? 'SFace AI Mandatory'
                        : 'Face Optional'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-surface-subtle border border-border text-center min-w-[160px]">
                <span className="text-xs font-semibold text-text-secondary">
                  Recorded Check-Ins
                </span>
                <div className="text-3xl font-black text-text-primary mt-1 tabular-nums">
                  {verifiedCount}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-semantic-success-text font-bold mt-1">
                  <CheckCircle2 className="w-3 h-3" /> {records.length} total records
                </div>
              </div>

              <DynamicQrPanel
                sessionId={activeSession.id}
                qrEnabled={activeSession.qrEnabled}
              />
            </div>
          ) : (
            <EmptyState
              icon={Play}
              title="No active attendance session right now"
              description={
                assignedOfferings.length > 0
                  ? 'Launch a new live session to broadcast a rotating QR challenge and start collecting verified check-ins.'
                  : 'No assigned subject offerings or past sessions were found for your faculty membership yet.'
              }
              actionLabel={
                assignedOfferings.length > 0 ? 'Launch Session' : 'Open Sessions Page'
              }
              onAction={() =>
                assignedOfferings.length > 0
                  ? setIsLaunchOpen(true)
                  : navigate('/teacher/sessions')
              }
            />
          )}

          {/* Main Two-Column Cockpit Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left Column (2/3): Real-Time Check-In Stream */}
            <div className="lg:col-span-2 flex flex-col gap-4">
              <div className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-bold text-text-primary">
                      Live Check-In Stream
                    </h3>
                    <Badge variant="primary" size="sm">
                      {records.length} Records
                    </Badge>
                  </div>
                  {activeSession && (
                    <Button
                      variant="ghost"
                      size="xs"
                      isLoading={isRecordsLoading}
                      onClick={() => loadRecords(activeSession.id)}
                      leftIcon={<RefreshCw className="w-3 h-3" />}
                    >
                      Sync
                    </Button>
                  )}
                </div>

                {!activeSession ? (
                  <p className="text-xs text-text-secondary py-10 text-center">
                    Start a session to stream student check-ins in real time.
                  </p>
                ) : records.length === 0 ? (
                  <p className="text-xs text-text-secondary py-10 text-center">
                    Waiting for students to check in...
                  </p>
                ) : (
                  <div className="divide-y divide-border/70 overflow-y-auto max-h-[420px]">
                    {records.map((item) => {
                      const studentUser = item.studentEnrollment?.studentMembership?.user;
                      const fullName = studentUser
                        ? `${studentUser.firstName} ${studentUser.lastName}`
                        : item.studentEnrollment?.rollNumber || 'Student';

                      return (
                        <div
                          key={item.id}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              name={fullName}
                              size="sm"
                              status={
                                item.verificationStatus === 'VERIFIED' ||
                                item.verificationStatus === 'OVERRIDDEN'
                                  ? 'online'
                                  : 'away'
                              }
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-text-primary truncate">
                                  {fullName}
                                </span>
                                <span className="text-[11px] font-mono text-text-muted">
                                  {item.studentEnrollment?.rollNumber || ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-text-secondary mt-0.5 flex-wrap">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-text-muted" />{' '}
                                  {item.checkInAt
                                    ? new Date(item.checkInAt).toLocaleTimeString()
                                    : '—'}
                                </span>
                                <span>•</span>
                                <span className="font-mono text-primary">
                                  {item.attendanceMethod}
                                </span>
                                {item.faceConfidenceScore !== null &&
                                  item.faceConfidenceScore !== undefined && (
                                    <>
                                      <span>•</span>
                                      <span className="flex items-center gap-1 text-semantic-success-text font-medium">
                                        <Sparkles className="w-3 h-3" />{' '}
                                        {(item.faceConfidenceScore * 100).toFixed(0)}%
                                      </span>
                                    </>
                                  )}
                                {item.distanceFromClassroom !== null &&
                                  item.distanceFromClassroom !== undefined && (
                                    <>
                                      <span>•</span>
                                      <span className="font-mono text-text-muted">
                                        {Math.round(item.distanceFromClassroom)}m
                                      </span>
                                    </>
                                  )}
                              </div>
                            </div>
                          </div>

                          <Badge
                            variant={
                              item.status === 'PRESENT' || item.status === 'EXCUSED'
                                ? 'success'
                                : item.status === 'LATE'
                                ? 'warning'
                                : 'danger'
                            }
                            size="sm"
                            dot
                          >
                            {item.status}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-3 border-t border-border mt-3 flex items-center justify-between text-xs text-text-secondary">
                  <span>Manual overrides & correction approvals</span>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => navigate('/teacher/roster')}
                  >
                    Manual Roster Entry
                  </Button>
                </div>
              </div>
            </div>

            {/* Right Column (1/3): Teacher Sessions & Enforcement Rules */}
            <div className="flex flex-col gap-4">
              <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-bold text-text-primary">
                      My Sessions
                    </h3>
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => navigate('/teacher/sessions')}
                  >
                    All ({sessions.length})
                  </Button>
                </div>

                {sessions.length === 0 ? (
                  <p className="text-xs text-text-secondary py-4 text-center">
                    No sessions recorded yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {sessions.slice(0, 4).map((cls) => (
                      <div
                        key={cls.id}
                        className={`p-3 rounded-lg border transition-all ${
                          cls.status === 'ACTIVE'
                            ? 'bg-primary-subtle/30 border-primary-muted/50'
                            : 'bg-surface-subtle border-border'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-text-primary truncate">
                            {cls.title}
                          </span>
                          <Badge
                            variant={
                              cls.status === 'ACTIVE'
                                ? 'success'
                                : cls.status === 'SCHEDULED'
                                ? 'info'
                                : 'default'
                            }
                            size="sm"
                          >
                            {cls.status}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-text-secondary mt-2 pt-2 border-t border-border/60">
                          <span>{new Date(cls.scheduledStart).toLocaleString()}</span>
                          {cls.status === 'SCHEDULED' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => handleStartScheduledSession(cls.id)}
                            >
                              Start
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {activeSession && (
                <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-2.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-text-primary">
                    <Sliders className="w-3.5 h-3.5 text-primary" />
                    <span>Active Session Rules</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-subtle border border-border flex items-center justify-between">
                    <span>Geofence Radius</span>
                    <span className="font-bold font-mono text-text-primary">
                      {activeSession.geofenceRadius ?? 35}m
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-subtle border border-border flex items-center justify-between">
                    <span>Face Verification</span>
                    <span className="font-bold text-text-primary">
                      {activeSession.faceVerificationEnabled ? 'Mandatory' : 'Optional'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-subtle border border-border flex items-center justify-between">
                    <span>Dynamic QR</span>
                    <span className="font-bold text-text-primary">
                      {activeSession.qrEnabled ? 'Enabled (60s)' : 'Disabled'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <LaunchSessionDialog
        isOpen={isLaunchOpen}
        onClose={() => setIsLaunchOpen(false)}
        offerings={assignedOfferings}
        classrooms={classrooms}
        onSuccess={reload}
      />
    </div>
  );
};
