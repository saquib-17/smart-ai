import React, { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  BookOpen,
  Users,
  Calendar,
  Plus,
  Play,
  Square,
  QrCode,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Download,
  AlertCircle,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Badge,
  DataTable,
  Column,
  Dialog,
  Input,
  Select,
  LoadingState,
  EmptyState,
  ErrorState,
  StatDisplay,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { downloadCsvFile, downloadJsonFile } from '@/lib/utils';
import { useTeacherData } from '@/hooks/useTeacherData';
import {
  teacherAttendanceService,
  TeacherSessionDetail,
  AttendanceRecordItem,
  AttendanceStatus,
} from '@/services/teacherAttendance.service';
import {
  correctionsService,
  CorrectionRequestItem,
  CorrectionRequestStatus,
} from '@/services/corrections.service';
import {
  academicRelationshipsService,
  StudentEnrollmentItem,
} from '@/services/academicRelationships.service';
import {
  analyticsService,
  SessionStatus,
  SubjectAttendanceSummary,
} from '@/services/analytics.service';
import { DynamicQrPanel } from '@/components/teacher/DynamicQrPanel';
import { LaunchSessionDialog } from '@/components/teacher/LaunchSessionDialog';

// ============================================================================
// 1. /teacher/sessions — Sessions & Live QR Monitor
// ============================================================================

export const TeacherSessionsPage: React.FC = () => {
  const {
    sessions,
    assignedOfferings,
    classrooms,
    isLoading,
    error,
    reload,
  } = useTeacherData();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [isLaunchOpen, setIsLaunchOpen] = useState(false);
  const [qrSession, setQrSession] = useState<TeacherSessionDetail | null>(null);

  const filteredSessions = statusFilter
    ? sessions.filter((s) => s.status === (statusFilter as SessionStatus))
    : sessions;

  const cols: Column<TeacherSessionDetail>[] = [
    {
      key: 'title',
      header: 'Session',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-xs text-text-primary">{r.title}</span>
          <span className="text-[11px] text-text-secondary">
            {r.subjectOffering?.subject?.name || '—'} • {r.subjectOffering?.classSection?.name || '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'window',
      header: 'Scheduled',
      render: (r) => (
        <span className="font-mono text-[11px] text-text-secondary">
          {new Date(r.scheduledStart).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'factors',
      header: 'Factors',
      render: (r) => (
        <div className="flex items-center gap-1">
          {r.qrEnabled && <Badge variant="outline" size="sm">QR</Badge>}
          {r.gpsVerificationEnabled && <Badge variant="outline" size="sm">GPS</Badge>}
          {r.faceVerificationEnabled && <Badge variant="primary" size="sm">Face</Badge>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={r.status === 'ACTIVE' ? 'success' : r.status === 'SCHEDULED' ? 'info' : 'default'}
          size="sm"
          dot
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Controls',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {r.status === 'SCHEDULED' && (
            <Button
              variant="outline"
              size="xs"
              leftIcon={<Play className="w-3 h-3 text-semantic-success" />}
              onClick={async () => {
                await teacherAttendanceService.startSession(r.id);
                reload();
              }}
            >
              Start
            </Button>
          )}
          {r.status === 'ACTIVE' && (
            <>
              <Button
                variant="outline"
                size="xs"
                leftIcon={<QrCode className="w-3 h-3 text-primary" />}
                onClick={() => setQrSession(r)}
              >
                Live QR
              </Button>
              <Button
                variant="outline"
                size="xs"
                leftIcon={<Square className="w-3 h-3 text-semantic-danger" />}
                onClick={async () => {
                  await teacherAttendanceService.closeSession(r.id);
                  reload();
                }}
              >
                Close
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Live Attendance Sessions"
        description="Launch sessions, broadcast dynamic QR codes, and manage active classroom windows."
        breadcrumbs={[
          { label: 'Faculty Space', href: '/teacher' },
          { label: 'Live Attendance', active: true },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={reload} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={assignedOfferings.length === 0}
              onClick={() => setIsLaunchOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Launch Session
            </Button>
          </div>
        }
      />

      <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex items-center justify-between gap-3">
        <div className="w-56">
          <Select
            label="Filter by Status"
            options={[
              { value: '', label: 'All Sessions' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'SCHEDULED', label: 'Scheduled' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'CANCELLED', label: 'Cancelled' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading sessions..." />
      ) : error ? (
        <ErrorState title="Unable to load sessions" message={error} onRetry={reload} />
      ) : filteredSessions.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No sessions found"
          description="No sessions match the selected filter."
          actionLabel={assignedOfferings.length > 0 ? 'Launch Session' : undefined}
          onAction={assignedOfferings.length > 0 ? () => setIsLaunchOpen(true) : undefined}
        />
      ) : (
        <DataTable columns={cols} data={filteredSessions} keyExtractor={(r) => r.id} density="compact" />
      )}

      <LaunchSessionDialog
        isOpen={isLaunchOpen}
        onClose={() => setIsLaunchOpen(false)}
        offerings={assignedOfferings}
        classrooms={classrooms}
        onSuccess={reload}
      />

      <Dialog
        isOpen={Boolean(qrSession)}
        onClose={() => setQrSession(null)}
        title={qrSession ? `Dynamic QR — ${qrSession.title}` : 'Live QR'}
        maxWidth="sm"
        footer={
          <Button variant="outline" size="sm" onClick={() => setQrSession(null)}>
            Close
          </Button>
        }
      >
        {qrSession && (
          <div className="flex justify-center py-2">
            <DynamicQrPanel sessionId={qrSession.id} qrEnabled={qrSession.qrEnabled} />
          </div>
        )}
      </Dialog>
    </div>
  );
};

// ============================================================================
// 2. /teacher/classes — Assigned Classes & Subject Analytics
// ============================================================================

export const TeacherClassesPage: React.FC = () => {
  const { assignedOfferings, classrooms, isLoading, error, reload } = useTeacherData();
  const [selectedSummary, setSelectedSummary] = useState<SubjectAttendanceSummary | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [isLaunchOpen, setIsLaunchOpen] = useState(false);

  const handleViewAnalytics = async (offeringId: string) => {
    setIsSummaryLoading(true);
    try {
      const sum = await analyticsService.getOfferingSummary(offeringId);
      setSelectedSummary(sum);
    } finally {
      setIsSummaryLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="My Classes & Courses"
        description="Assigned subject offerings and offering-level attendance analytics."
        breadcrumbs={[
          { label: 'Faculty Space', href: '/teacher' },
          { label: 'My Classes & Courses', active: true },
        ]}
        actions={
          <Button
            variant="primary"
            size="sm"
            disabled={assignedOfferings.length === 0}
            onClick={() => setIsLaunchOpen(true)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Launch Session
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading assigned offerings..." />
      ) : error ? (
        <ErrorState title="Unable to load classes" message={error} onRetry={reload} />
      ) : assignedOfferings.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No assigned classes found"
          description="Once an Institution Admin assigns you to a subject offering or schedules a session, your classes will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignedOfferings.map((o) => (
            <div
              key={o.subjectOfferingId}
              className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Badge variant="primary" size="sm">{o.subjectCode}</Badge>
                  <Badge variant={o.isPrimary ? 'success' : 'default'} size="sm">
                    {o.isPrimary ? 'Primary Instructor' : 'Co-Instructor'}
                  </Badge>
                </div>
                <h3 className="text-sm font-bold text-text-primary">{o.subjectName}</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Section: {o.classSectionName}
                </p>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => handleViewAnalytics(o.subjectOfferingId)}
                >
                  View Analytics
                </Button>
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => setIsLaunchOpen(true)}
                  leftIcon={<Play className="w-3 h-3" />}
                >
                  Start Session
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog
        isOpen={Boolean(selectedSummary) || isSummaryLoading}
        onClose={() => setSelectedSummary(null)}
        title={selectedSummary ? `${selectedSummary.subjectCode}: ${selectedSummary.subjectName}` : 'Loading Analytics'}
        description={selectedSummary ? `Section: ${selectedSummary.classSectionName}` : undefined}
        maxWidth="md"
        footer={
          <Button variant="outline" size="sm" onClick={() => setSelectedSummary(null)}>
            Close
          </Button>
        }
      >
        {isSummaryLoading ? (
          <LoadingState message="Calculating offering attendance summary..." />
        ) : selectedSummary ? (
          <div className="grid grid-cols-2 gap-3">
            <StatDisplay label="Average Attendance" value={`${selectedSummary.averageAttendancePercentage}%`} />
            <StatDisplay label="Enrolled Students" value={selectedSummary.totalStudentsEnrolled} />
            <StatDisplay label="Total Sessions" value={selectedSummary.totalSessions} />
            <StatDisplay label="Total Records" value={selectedSummary.totalAttendanceRecords} />
          </div>
        ) : null}
      </Dialog>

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

// ============================================================================
// 3. /teacher/roster — Manual Attendance Override & Correction Review Queue
// ============================================================================

export const TeacherRosterPage: React.FC = () => {
  const { sessions, isLoading: sessionsLoading, reload } = useTeacherData();
  const [tab, setTab] = useState<'manual' | 'corrections'>('manual');

  // Manual attendance state
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [records, setRecords] = useState<AttendanceRecordItem[]>([]);
  const [sectionRoster, setSectionRoster] = useState<StudentEnrollmentItem[]>([]);
  const [isRecordsLoading, setIsRecordsLoading] = useState(false);

  const [overrideTarget, setOverrideTarget] = useState<AttendanceRecordItem | null>(null);
  const [manualEnrollmentId, setManualEnrollmentId] = useState('');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('PRESENT');
  const [manualReason, setManualReason] = useState('');
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Correction queue state
  const [correctionStatusFilter, setCorrectionStatusFilter] = useState<string>('PENDING');
  const [corrections, setCorrections] = useState<CorrectionRequestItem[]>([]);
  const [isCorrLoading, setIsCorrLoading] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    item: CorrectionRequestItem;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');

  useEffect(() => {
    if (!selectedSessionId && sessions[0]) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const loadSessionRecords = useCallback(
    async (sessionId: string) => {
      if (!sessionId) return;
      setIsRecordsLoading(true);
      try {
        const res = await teacherAttendanceService.getRecordsBySession(sessionId);
        setRecords(res);

        const sess = sessions.find((s) => s.id === sessionId);
        const classSectionId = sess?.subjectOffering?.classSection?.id;
        if (classSectionId) {
          const rosterRes = await academicRelationshipsService
            .getSectionRoster(classSectionId)
            .catch(() => ({ items: [] as StudentEnrollmentItem[] }));
          setSectionRoster(rosterRes.items);
          if (!manualEnrollmentId && rosterRes.items[0]) {
            setManualEnrollmentId(rosterRes.items[0].id);
          }
        } else {
          setSectionRoster([]);
        }
      } finally {
        setIsRecordsLoading(false);
      }
    },
    [sessions, manualEnrollmentId]
  );

  useEffect(() => {
    if (selectedSessionId) {
      loadSessionRecords(selectedSessionId);
    }
  }, [selectedSessionId, loadSessionRecords]);

  const loadCorrections = useCallback(async () => {
    setIsCorrLoading(true);
    setCorrError(null);
    try {
      const res = await correctionsService.listReviewerRequests({
        page: 1,
        limit: 50,
        ...(correctionStatusFilter ? { status: correctionStatusFilter as CorrectionRequestStatus } : {}),
      });
      setCorrections(res.items);
    } catch (err: unknown) {
      setCorrError(err instanceof ApiError ? err.message : 'Unable to load correction requests.');
    } finally {
      setIsCorrLoading(false);
    }
  }, [correctionStatusFilter]);

  useEffect(() => {
    loadCorrections();
  }, [loadCorrections]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const enrollmentId = overrideTarget?.studentEnrollmentId || manualEnrollmentId.trim();
    if (!selectedSessionId || !enrollmentId) {
      setFormError('Session and Student Enrollment ID are required.');
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    try {
      await teacherAttendanceService.markManualAttendance({
        attendanceSessionId: selectedSessionId,
        studentEnrollmentId: enrollmentId,
        status: manualStatus,
        ...(manualReason.trim() ? { reason: manualReason.trim() } : {}),
      });
      setManualModalOpen(false);
      setOverrideTarget(null);
      setManualEnrollmentId('');
      setManualReason('');
      await loadSessionRecords(selectedSessionId);
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Manual override failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (reviewTarget.decision === 'approve') {
        await correctionsService.approve(reviewTarget.item.id, reviewRemarks);
      } else {
        await correctionsService.reject(reviewTarget.item.id, reviewRemarks);
      }
      setReviewTarget(null);
      setReviewRemarks('');
      await loadCorrections();
      if (selectedSessionId) await loadSessionRecords(selectedSessionId);
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Review action failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Student Rosters & Correction Queue"
        description="Manually mark or override session attendance and review student correction requests."
        breadcrumbs={[
          { label: 'Faculty Space', href: '/teacher' },
          { label: 'Student Rosters', active: true },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={reload} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
        }
      />

      <div className="flex items-center gap-1.5 bg-surface border border-border p-1 rounded-lg shadow-subtle self-start">
        <button
          type="button"
          onClick={() => setTab('manual')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'manual' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
          }`}
        >
          Session Roster & Overrides
        </button>
        <button
          type="button"
          onClick={() => setTab('corrections')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'corrections' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
          }`}
        >
          Correction Requests ({corrections.length})
        </button>
      </div>

      {tab === 'manual' ? (
        sessionsLoading ? (
          <LoadingState message="Loading sessions..." />
        ) : sessions.length === 0 ? (
          <EmptyState icon={Users} title="No sessions available" description="Create a session first to view or override its attendance roster." />
        ) : (
          <>
            <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex flex-wrap items-end justify-between gap-3">
              <div className="w-full sm:max-w-md">
                <Select
                  label="Select Session"
                  options={sessions.map((s) => ({
                    value: s.id,
                    label: `${s.title} (${s.status}) — ${new Date(s.sessionDate).toLocaleDateString()}`,
                  }))}
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                />
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setOverrideTarget(null);
                  setManualStatus('PRESENT');
                  setManualReason('');
                  setFormError(null);
                  setManualModalOpen(true);
                }}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Manual Mark Attendance
              </Button>
            </div>

            {isRecordsLoading ? (
              <LoadingState message="Loading session records..." />
            ) : records.length === 0 ? (
              <EmptyState title="No attendance records for this session" description="Students who check in or are manually marked will appear here." />
            ) : (
              <DataTable
                columns={[
                  {
                    key: 'student',
                    header: 'Student',
                    render: (r) => {
                      const u = r.studentEnrollment?.studentMembership?.user;
                      return (
                        <div className="flex flex-col">
                          <span className="font-semibold text-xs">
                            {u ? `${u.firstName} ${u.lastName}` : r.studentEnrollmentId}
                          </span>
                          <span className="font-mono text-[11px] text-text-secondary">
                            Roll: {r.studentEnrollment?.rollNumber || '—'}
                          </span>
                        </div>
                      );
                    },
                  },
                  { key: 'method', header: 'Method', render: (r) => <Badge variant="outline" size="sm">{r.attendanceMethod}</Badge> },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (r) => (
                      <Badge variant={r.status === 'PRESENT' || r.status === 'EXCUSED' ? 'success' : r.status === 'LATE' ? 'warning' : 'danger'} size="sm" dot>
                        {r.status}
                      </Badge>
                    ),
                  },
                  {
                    key: 'actions',
                    header: 'Override',
                    align: 'right',
                    render: (r) => (
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          setOverrideTarget(r);
                          setManualStatus(r.status);
                          setManualReason(r.remarks || '');
                          setFormError(null);
                          setManualModalOpen(true);
                        }}
                      >
                        Override
                      </Button>
                    ),
                  },
                ]}
                data={records}
                keyExtractor={(r) => r.id}
                density="compact"
              />
            )}
          </>
        )
      ) : (
        <>
          <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex items-end justify-between gap-3">
            <div className="w-56">
              <Select
                label="Filter Requests"
                options={[
                  { value: 'PENDING', label: 'Pending Review' },
                  { value: 'APPROVED', label: 'Approved' },
                  { value: 'REJECTED', label: 'Rejected' },
                  { value: '', label: 'All Requests' },
                ]}
                value={correctionStatusFilter}
                onChange={(e) => setCorrectionStatusFilter(e.target.value)}
              />
            </div>
            <Button variant="outline" size="sm" onClick={loadCorrections} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh Queue
            </Button>
          </div>

          {isCorrLoading ? (
            <LoadingState message="Loading correction requests..." />
          ) : corrError ? (
            <ErrorState title="Corrections error" message={corrError} onRetry={loadCorrections} />
          ) : corrections.length === 0 ? (
            <EmptyState title="No correction requests" description="No student correction disputes match the selected filter." />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'student',
                  header: 'Student',
                  render: (r) => {
                    const u = r.studentMembership?.user;
                    return (
                      <div className="flex flex-col">
                        <span className="font-semibold text-xs">
                          {u ? `${u.firstName} ${u.lastName}` : r.studentMembershipId}
                        </span>
                        <span className="text-[11px] font-mono text-text-secondary">
                          {r.studentEnrollment?.rollNumber || '—'}
                        </span>
                      </div>
                    );
                  },
                },
                {
                  key: 'session',
                  header: 'Session & Request',
                  render: (r) => (
                    <div className="flex flex-col">
                      <span className="text-xs font-medium">{r.attendanceRecord?.attendanceSession?.title || 'Attendance Record'}</span>
                      <span className="text-[11px] text-text-secondary">
                        Requested: <strong>{r.requestedStatus}</strong> — {r.reason}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <Badge
                      variant={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : r.status === 'PENDING' ? 'warning' : 'default'}
                      size="sm"
                      dot
                    >
                      {r.status}
                    </Badge>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Review',
                  align: 'right',
                  render: (r) =>
                    r.status === 'PENDING' ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          leftIcon={<CheckCircle2 className="w-3 h-3 text-semantic-success" />}
                          onClick={() => {
                            setReviewTarget({ item: r, decision: 'approve' });
                            setReviewRemarks('');
                            setFormError(null);
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          leftIcon={<XCircle className="w-3 h-3 text-semantic-danger" />}
                          onClick={() => {
                            setReviewTarget({ item: r, decision: 'reject' });
                            setReviewRemarks('');
                            setFormError(null);
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-text-muted">Reviewed</span>
                    ),
                },
              ]}
              data={corrections}
              keyExtractor={(r) => r.id}
              density="compact"
            />
          )}
        </>
      )}

      {/* Manual Override Dialog */}
      <Dialog
        isOpen={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title={overrideTarget ? 'Override Student Attendance' : 'Manual Attendance Entry'}
        maxWidth="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setManualModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="manual-attendance-form" variant="primary" size="sm" isLoading={isSubmitting}>
              Save Status
            </Button>
          </>
        }
      >
        <form id="manual-attendance-form" onSubmit={handleManualSubmit} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}

          {!overrideTarget &&
            (sectionRoster.length > 0 ? (
              <Select
                label="Enrolled Student *"
                options={sectionRoster.map((e) => {
                  const u = e.studentMembership?.user;
                  const name = u ? `${u.firstName} ${u.lastName}` : e.studentMembershipId;
                  return {
                    value: e.id,
                    label: `${name} — Roll: ${e.rollNumber}${u?.email ? ` (${u.email})` : ''}`,
                  };
                })}
                value={manualEnrollmentId}
                onChange={(e) => setManualEnrollmentId(e.target.value)}
              />
            ) : (
              <Input
                label="Student Enrollment ID (UUID) *"
                placeholder="Paste studentEnrollmentId UUID"
                value={manualEnrollmentId}
                onChange={(e) => setManualEnrollmentId(e.target.value)}
                required
              />
            ))}

          <Select
            label="Attendance Status *"
            options={[
              { value: 'PRESENT', label: 'PRESENT' },
              { value: 'LATE', label: 'LATE' },
              { value: 'EXCUSED', label: 'EXCUSED' },
              { value: 'ABSENT', label: 'ABSENT' },
            ]}
            value={manualStatus}
            onChange={(e) => setManualStatus(e.target.value as AttendanceStatus)}
          />

          <Input
            label="Remarks / Reason (Optional)"
            placeholder="e.g. Verified in person at lectern"
            value={manualReason}
            onChange={(e) => setManualReason(e.target.value)}
          />
        </form>
      </Dialog>

      {/* Approve / Reject Correction Dialog */}
      <Dialog
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget?.decision === 'approve' ? 'Approve Correction Request' : 'Reject Correction Request'}
        maxWidth="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setReviewTarget(null)}>Cancel</Button>
            <Button
              type="submit"
              form="review-correction-form"
              variant={reviewTarget?.decision === 'approve' ? 'primary' : 'destructive'}
              size="sm"
              isLoading={isSubmitting}
            >
              Confirm {reviewTarget?.decision === 'approve' ? 'Approval' : 'Rejection'}
            </Button>
          </>
        }
      >
        <form id="review-correction-form" onSubmit={handleReviewSubmit} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}
          {reviewTarget && (
            <div className="p-3 rounded-lg bg-surface-subtle border border-border text-xs">
              <p className="font-semibold text-text-primary">Requested: {reviewTarget.item.requestedStatus}</p>
              <p className="text-text-secondary mt-1">{reviewTarget.item.reason}</p>
            </div>
          )}
          <Input
            label="Reviewer Remarks (Optional)"
            placeholder="Add decision note..."
            value={reviewRemarks}
            onChange={(e) => setReviewRemarks(e.target.value)}
          />
        </form>
      </Dialog>
    </div>
  );
};

// ============================================================================
// 4. /teacher/history — Historical Sessions & Exports
// ============================================================================

export const TeacherHistoryPage: React.FC = () => {
  const { sessions, isLoading, error, reload } = useTeacherData();
  const [inspectSession, setInspectSession] = useState<TeacherSessionDetail | null>(null);
  const [sessionRecords, setSessionRecords] = useState<AttendanceRecordItem[]>([]);
  const [isRecordsLoading, setIsRecordsLoading] = useState(false);

  const handleInspect = async (s: TeacherSessionDetail) => {
    setInspectSession(s);
    setIsRecordsLoading(true);
    try {
      const data = await teacherAttendanceService.getRecordsBySession(s.id);
      setSessionRecords(data);
    } finally {
      setIsRecordsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Session History & Exports"
        description="Inspect historical attendance sessions and export session records to CSV or JSON."
        breadcrumbs={[
          { label: 'Faculty Space', href: '/teacher' },
          { label: 'Session History', active: true },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={sessions.length === 0}
              onClick={() =>
                downloadCsvFile(
                  ['Title', 'Subject', 'Section', 'Date', 'Status'],
                  sessions.map((s) => [
                    s.title,
                    s.subjectOffering?.subject?.name || '',
                    s.subjectOffering?.classSection?.name || '',
                    s.sessionDate,
                    s.status,
                  ]),
                  'teacher-session-history.csv'
                )
              }
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={sessions.length === 0}
              onClick={() => downloadJsonFile(sessions, 'teacher-session-history.json')}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export JSON
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading session history..." />
      ) : error ? (
        <ErrorState title="Unable to load history" message={error} onRetry={reload} />
      ) : sessions.length === 0 ? (
        <EmptyState icon={Calendar} title="No historical sessions" description="Sessions you create and run will appear here." />
      ) : (
        <DataTable
          columns={[
            {
              key: 'title',
              header: 'Session',
              render: (r) => (
                <div className="flex flex-col">
                  <span className="font-semibold text-xs">{r.title}</span>
                  <span className="text-[11px] text-text-secondary">
                    {r.subjectOffering?.subject?.name || '—'} • {r.subjectOffering?.classSection?.name || '—'}
                  </span>
                </div>
              ),
            },
            { key: 'date', header: 'Date', render: (r) => <span className="font-mono text-xs">{new Date(r.sessionDate).toLocaleDateString()}</span> },
            { key: 'status', header: 'Status', render: (r) => <Badge variant={r.status === 'ACTIVE' ? 'success' : 'default'} size="sm" dot>{r.status}</Badge> },
            {
              key: 'actions',
              header: 'Records',
              align: 'right',
              render: (r) => (
                <Button variant="outline" size="xs" onClick={() => handleInspect(r)}>
                  View Records
                </Button>
              ),
            },
          ]}
          data={sessions}
          keyExtractor={(r) => r.id}
          density="compact"
        />
      )}

      <Dialog
        isOpen={Boolean(inspectSession)}
        onClose={() => setInspectSession(null)}
        title={inspectSession ? `Records — ${inspectSession.title}` : 'Session Records'}
        maxWidth="lg"
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={sessionRecords.length === 0}
              onClick={() =>
                downloadCsvFile(
                  ['Roll Number', 'Student', 'Method', 'Status', 'Check-In'],
                  sessionRecords.map((r) => [
                    r.studentEnrollment?.rollNumber || '',
                    r.studentEnrollment?.studentMembership?.user
                      ? `${r.studentEnrollment.studentMembership.user.firstName} ${r.studentEnrollment.studentMembership.user.lastName}`
                      : '',
                    r.attendanceMethod,
                    r.status,
                    r.checkInAt || '',
                  ]),
                  `session-${inspectSession?.id || 'records'}.csv`
                )
              }
            >
              Export Session CSV
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setInspectSession(null)}>Close</Button>
          </div>
        }
      >
        {isRecordsLoading ? (
          <LoadingState message="Loading attendance records..." />
        ) : sessionRecords.length === 0 ? (
          <EmptyState title="No records" description="No attendance records were logged for this session." />
        ) : (
          <DataTable
            columns={[
              { key: 'roll', header: 'Roll #', render: (r) => <span className="font-mono text-xs">{r.studentEnrollment?.rollNumber || '—'}</span> },
              {
                key: 'name',
                header: 'Student',
                render: (r) => {
                  const u = r.studentEnrollment?.studentMembership?.user;
                  return <span className="text-xs font-medium">{u ? `${u.firstName} ${u.lastName}` : '—'}</span>;
                },
              },
              { key: 'method', header: 'Method', render: (r) => <Badge variant="outline" size="sm">{r.attendanceMethod}</Badge> },
              { key: 'status', header: 'Status', render: (r) => <Badge variant={r.status === 'PRESENT' ? 'success' : r.status === 'LATE' ? 'warning' : 'danger'} size="sm" dot>{r.status}</Badge> },
            ]}
            data={sessionRecords}
            keyExtractor={(r) => r.id}
            density="compact"
          />
        )}
      </Dialog>
    </div>
  );
};
