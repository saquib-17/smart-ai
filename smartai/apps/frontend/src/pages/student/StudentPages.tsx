import React, { useState, useEffect, useCallback } from 'react';
import {
  BookOpen,
  Calendar,
  AlertTriangle,
  Download,
  RefreshCw,
  Plus,
  AlertCircle,
  XCircle,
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
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { downloadCsvFile, downloadJsonFile } from '@/lib/utils';
import { useStudentData } from '@/hooks/useStudentData';
import {
  studentAttendanceService,
  VerificationAttemptItem,
} from '@/services/studentAttendance.service';
import { AttendanceStatus } from '@/services/teacherAttendance.service';
import {
  correctionsService,
  CorrectionRequestItem,
} from '@/services/corrections.service';

// ============================================================================
// 1. /student/courses — Enrolled Subjects & Analytics
// ============================================================================

export const StudentCoursesPage: React.FC = () => {
  const { overall, subjects, isLoading, error, reload } = useStudentData();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Course Progress & Analytics"
        description="Subject-wise attendance percentages and threshold standing across your enrolled courses."
        breadcrumbs={[
          { label: 'Student Portal', href: '/student' },
          { label: 'Course Progress', active: true },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={reload} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading course analytics..." />
      ) : error ? (
        <ErrorState title="Unable to load courses" message={error} onRetry={reload} />
      ) : (
        <>
          {overall && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <StatDisplay label="Overall Attendance" value={`${overall.overallPercentage.toFixed(1)}%`} />
              <StatDisplay label="Attended Sessions" value={`${overall.attendedSessions} / ${overall.totalSessions}`} />
              <StatDisplay label="Present / Late" value={`${overall.presentCount} / ${overall.lateCount}`} />
              <StatDisplay label="Absent / Excused" value={`${overall.absentCount} / ${overall.excusedCount}`} />
            </div>
          )}

          {subjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No enrolled subject analytics"
              description="Subject-wise statistics will populate once your class sections hold attendance sessions."
            />
          ) : (
            <DataTable
              columns={[
                { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.subjectCode}</span> },
                { key: 'name', header: 'Subject', render: (r) => <span className="font-semibold text-xs">{r.subjectName}</span> },
                { key: 'attended', header: 'Attended', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.attendedSessions} / {r.totalSessions}</span> },
                { key: 'pct', header: 'Percentage', align: 'right', render: (r) => <span className="tabular-nums font-bold text-xs">{r.percentage.toFixed(1)}%</span> },
                {
                  key: 'standing',
                  header: 'Standing',
                  render: (r) => (
                    <Badge
                      variant={r.percentage >= 80 ? 'success' : r.percentage >= 75 ? 'warning' : 'danger'}
                      size="sm"
                      dot
                    >
                      {r.percentage >= 80 ? 'SAFE' : r.percentage >= 75 ? 'BORDERLINE' : 'AT RISK'}
                    </Badge>
                  ),
                },
              ]}
              data={subjects}
              keyExtractor={(r) => r.subjectOfferingId}
            />
          )}
        </>
      )}
    </div>
  );
};

// ============================================================================
// 2. /student/history — Attendance Records & Verification Attempts
// ============================================================================

export const StudentHistoryPage: React.FC = () => {
  const { activeMembership } = useAuth();
  const { records, isLoading, error, reload } = useStudentData();
  const [tab, setTab] = useState<'records' | 'attempts'>('records');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [attempts, setAttempts] = useState<VerificationAttemptItem[]>([]);
  const [isAttemptsLoading, setIsAttemptsLoading] = useState(false);

  const loadAttempts = useCallback(async () => {
    if (!activeMembership?.id) return;
    setIsAttemptsLoading(true);
    try {
      const res = await studentAttendanceService.getStudentVerificationAttempts(
        activeMembership.id,
        1,
        50
      );
      setAttempts(res.items);
    } finally {
      setIsAttemptsLoading(false);
    }
  }, [activeMembership?.id]);

  useEffect(() => {
    if (tab === 'attempts') {
      loadAttempts();
    }
  }, [tab, loadAttempts]);

  const filteredRecords = statusFilter
    ? records.filter((r) => r.status === (statusFilter as AttendanceStatus))
    : records;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Attendance History & Verification Logs"
        description="Inspect your recorded attendance sessions, verification modalities, and attempt telemetry."
        breadcrumbs={[
          { label: 'Student Portal', href: '/student' },
          { label: 'Attendance History', active: true },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={filteredRecords.length === 0}
              onClick={() =>
                downloadCsvFile(
                  ['Session', 'Date', 'Method', 'Verification', 'Status', 'Check-In'],
                  filteredRecords.map((r) => [
                    r.attendanceSession?.title || r.attendanceSessionId,
                    r.attendanceSession?.sessionDate || '',
                    r.attendanceMethod,
                    r.verificationStatus,
                    r.status,
                    r.checkInAt || '',
                  ]),
                  'my-attendance-history.csv'
                )
              }
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={filteredRecords.length === 0}
              onClick={() => downloadJsonFile(filteredRecords, 'my-attendance-history.json')}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export JSON
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-surface border border-border p-1 rounded-lg shadow-subtle">
          <button
            type="button"
            onClick={() => setTab('records')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'records' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
            }`}
          >
            Attendance Records ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('attempts')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'attempts' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
            }`}
          >
            Verification Attempts
          </button>
        </div>

        {tab === 'records' && (
          <div className="w-48">
            <Select
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'PRESENT', label: 'Present' },
                { value: 'LATE', label: 'Late' },
                { value: 'EXCUSED', label: 'Excused' },
                { value: 'ABSENT', label: 'Absent' },
              ]}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        )}
      </div>

      {tab === 'records' ? (
        isLoading ? (
          <LoadingState message="Loading attendance history..." />
        ) : error ? (
          <ErrorState title="Unable to load history" message={error} onRetry={reload} />
        ) : filteredRecords.length === 0 ? (
          <EmptyState icon={Calendar} title="No attendance records" description="No records match the current filter." />
        ) : (
          <DataTable
            columns={[
              {
                key: 'session',
                header: 'Session',
                render: (r) => (
                  <span className="font-semibold text-xs">
                    {r.attendanceSession?.title || r.attendanceSessionId}
                  </span>
                ),
              },
              { key: 'method', header: 'Method', render: (r) => <Badge variant="outline" size="sm">{r.attendanceMethod}</Badge> },
              { key: 'verification', header: 'Verification', render: (r) => <Badge variant="primary" size="sm">{r.verificationStatus}</Badge> },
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
                key: 'time',
                header: 'Check-In Time',
                render: (r) => (
                  <span className="font-mono text-[11px] text-text-secondary">
                    {r.checkInAt ? new Date(r.checkInAt).toLocaleString() : '—'}
                  </span>
                ),
              },
            ]}
            data={filteredRecords}
            keyExtractor={(r) => r.id}
            density="compact"
          />
        )
      ) : isAttemptsLoading ? (
        <LoadingState message="Loading verification attempts..." />
      ) : attempts.length === 0 ? (
        <EmptyState title="No verification attempts" description="Multi-factor verification attempts will appear here." />
      ) : (
        <DataTable
          columns={[
            { key: 'method', header: 'Factor', render: (r) => <Badge variant="outline" size="sm">{r.method}</Badge> },
            {
              key: 'result',
              header: 'Result',
              render: (r) => (
                <Badge variant={r.result === 'SUCCESS' ? 'success' : r.result === 'FAILED' ? 'danger' : 'default'} size="sm" dot>
                  {r.result}
                </Badge>
              ),
            },
            { key: 'reason', header: 'Details', render: (r) => <span className="text-xs text-text-secondary">{r.failureReason || 'Passed'}</span> },
            { key: 'attemptedAt', header: 'Timestamp', render: (r) => <span className="font-mono text-[11px] text-text-secondary">{new Date(r.attemptedAt).toLocaleString()}</span> },
          ]}
          data={attempts}
          keyExtractor={(r) => r.id}
          density="compact"
        />
      )}
    </div>
  );
};

// ============================================================================
// 3. /student/corrections — Submit & Track Correction Requests
// ============================================================================

export const StudentCorrectionsPage: React.FC = () => {
  const { records, reload: reloadStudent } = useStudentData();
  const [requests, setRequests] = useState<CorrectionRequestItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState('');
  const [requestedStatus, setRequestedStatus] = useState<AttendanceStatus>('PRESENT');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await correctionsService.listMyRequests({ page: 1, limit: 50 });
      setRequests(res.items);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load correction requests.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    if (!selectedRecordId && records[0]) {
      setSelectedRecordId(records[0].id);
    }
  }, [records, selectedRecordId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecordId) {
      setFormError('Select an attendance record to dispute.');
      return;
    }
    if (reason.trim().length < 5) {
      setFormError('Please provide a reason of at least 5 characters.');
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    try {
      await correctionsService.submit({
        attendanceRecordId: selectedRecordId,
        requestedStatus,
        reason: reason.trim(),
      });
      setIsSubmitOpen(false);
      setReason('');
      await Promise.all([loadRequests(), reloadStudent()]);
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to submit correction request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const cols: Column<CorrectionRequestItem>[] = [
    {
      key: 'session',
      header: 'Session',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-xs">
            {r.attendanceRecord?.attendanceSession?.title || 'Attendance Record'}
          </span>
          <span className="text-[11px] text-text-secondary">{r.reason}</span>
        </div>
      ),
    },
    { key: 'requestedStatus', header: 'Requested', render: (r) => <Badge variant="outline" size="sm">{r.requestedStatus}</Badge> },
    {
      key: 'status',
      header: 'Review Status',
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
      key: 'remarks',
      header: 'Reviewer Remarks',
      render: (r) => <span className="text-xs text-text-secondary">{r.reviewerRemarks || '—'}</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (r) =>
        r.status === 'PENDING' ? (
          <Button
            variant="ghost"
            size="xs"
            leftIcon={<XCircle className="w-3 h-3 text-semantic-danger" />}
            onClick={async () => {
              await correctionsService.cancel(r.id);
              loadRequests();
            }}
          >
            Cancel
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Attendance Correction Requests"
        description="Submit correction disputes for eligible attendance records and track faculty review."
        breadcrumbs={[
          { label: 'Student Portal', href: '/student' },
          { label: 'Correction Requests', active: true },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadRequests} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={records.length === 0}
              onClick={() => {
                setFormError(null);
                setIsSubmitOpen(true);
              }}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              New Request
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading your correction requests..." />
      ) : error ? (
        <ErrorState title="Unable to load requests" message={error} onRetry={loadRequests} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No correction requests submitted"
          description={
            records.length > 0
              ? 'If an attendance record was marked incorrectly, submit a correction request for faculty review.'
              : 'You need at least one recorded attendance entry before submitting a correction request.'
          }
          actionLabel={records.length > 0 ? 'Submit Correction Request' : undefined}
          onAction={records.length > 0 ? () => setIsSubmitOpen(true) : undefined}
        />
      ) : (
        <DataTable columns={cols} data={requests} keyExtractor={(r) => r.id} density="compact" />
      )}

      <Dialog
        isOpen={isSubmitOpen}
        onClose={() => setIsSubmitOpen(false)}
        title="Submit Attendance Correction Request"
        maxWidth="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setIsSubmitOpen(false)}>Cancel</Button>
            <Button type="submit" form="student-correction-form" variant="primary" size="sm" isLoading={isSubmitting}>
              Submit Request
            </Button>
          </>
        }
      >
        <form id="student-correction-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}

          <Select
            label="Attendance Record *"
            options={records.map((r) => ({
              value: r.id,
              label: `${r.attendanceSession?.title || r.id} — Current: ${r.status}`,
            }))}
            value={selectedRecordId}
            onChange={(e) => setSelectedRecordId(e.target.value)}
          />

          <Select
            label="Requested Status *"
            options={[
              { value: 'PRESENT', label: 'PRESENT' },
              { value: 'LATE', label: 'LATE' },
              { value: 'EXCUSED', label: 'EXCUSED' },
            ]}
            value={requestedStatus}
            onChange={(e) => setRequestedStatus(e.target.value as AttendanceStatus)}
          />

          <Input
            label="Reason (min 5 characters) *"
            placeholder="Explain why this attendance record should be corrected..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </form>
      </Dialog>
    </div>
  );
};
