import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  QrCode,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  RefreshCw,
  ScanFace,
} from 'lucide-react';
import {
  Button,
  Badge,
  SectionHeader,
  LoadingState,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/hooks/useStudentData';
import { TeacherSessionDetail } from '@/services/teacherAttendance.service';
import { CheckInModal } from '@/components/student/CheckInModal';
import { BiometricEnrollmentModal } from '@/components/student/BiometricEnrollmentModal';

export const StudentView: React.FC = () => {
  const navigate = useNavigate();
  const { user, activeMembership } = useAuth();
  const {
    overall,
    subjects,
    activeSessions,
    records,
    consent,
    profile,
    resolveEnrollmentForSession,
    isLoading,
    error,
    reload,
  } = useStudentData();

  const [checkInSession, setCheckInSession] = useState<TeacherSessionDetail | null>(null);
  const [isBiometricsOpen, setIsBiometricsOpen] = useState(false);

  const overallPct = overall?.overallPercentage ?? 0;
  const isSafeStanding = overallPct >= 75;

  const calculateAdvice = (attended: number, total: number, pct: number) => {
    if (total === 0) {
      return { type: 'safe' as const, text: 'No sessions held yet' };
    }
    if (pct >= 75) {
      const canMiss = Math.max(0, Math.floor(attended / 0.75 - total));
      return canMiss > 0
        ? { type: 'safe' as const, text: `Safe standing: Can miss up to ${canMiss} class(es)` }
        : { type: 'borderline' as const, text: 'Right at 75% threshold — attend next class' };
    }
    const mustAttend = Math.max(1, Math.ceil((0.75 * total - attended) / 0.25));
    return {
      type: 'critical' as const,
      text: `Below 75%: Attend next ${mustAttend} class(es) consecutively`,
    };
  };

  if (!activeMembership) {
    return (
      <div className="flex flex-col gap-5 max-w-6xl mx-auto">
        <EmptyState
          icon={AlertCircle}
          title="Student Membership Required"
          description="Sign in with an active student institution membership to view attendance and check into classes."
          actionLabel="Open Portal Gateway"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-6xl mx-auto">
      {/* Personal Standing Hero Banner */}
      <div className="p-6 rounded-2xl bg-surface border border-border shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {activeMembership.memberNumber && (
              <Badge variant="primary" size="sm">
                ID: {activeMembership.memberNumber}
              </Badge>
            )}
            <span className="text-xs text-text-secondary">
              {activeMembership.institutionName}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-text-primary">
            Welcome back, {user?.firstName || 'Student'}!
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1 leading-relaxed max-w-xl">
            {overall ? (
              <>
                Your cumulative attendance is{' '}
                <strong
                  className={
                    isSafeStanding
                      ? 'text-semantic-success-text'
                      : 'text-semantic-danger-text'
                  }
                >
                  {overallPct.toFixed(1)}% ({overall.attendedSessions} / {overall.totalSessions} sessions)
                </strong>
                . {isSafeStanding ? 'You meet the 75% eligibility threshold.' : 'Attendance is currently below the 75% threshold.'}
              </>
            ) : (
              'Track your live course attendance, verify active sessions, and manage your biometric profile.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-4 p-4 rounded-xl bg-surface-subtle border border-border shrink-0">
          <div className="flex flex-col text-right">
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
              Cumulative Standing
            </span>
            <span className="text-3xl font-black text-text-primary tabular-nums mt-0.5">
              {overall ? `${overallPct.toFixed(1)}%` : '—'}
            </span>
            <span
              className={`text-[11px] font-semibold flex items-center justify-end gap-0.5 mt-0.5 ${
                isSafeStanding ? 'text-semantic-success-text' : 'text-semantic-warning-text'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              {overall ? `${overall.presentCount} Present • ${overall.lateCount} Late` : 'Loading...'}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Button variant="outline" size="xs" onClick={reload} leftIcon={<RefreshCw className="w-3 h-3" />}>
              Sync
            </Button>
            <Button variant="outline" size="xs" onClick={() => setIsBiometricsOpen(true)} leftIcon={<ScanFace className="w-3 h-3" />}>
              Biometrics
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading your courses, active sessions, and biometric status..." />
      ) : error ? (
        <ErrorState title="Unable to load student portal" message={error} onRetry={reload} />
      ) : (
        <>
          {/* Active Sessions Check-In Banner(s) */}
          {activeSessions.length > 0 ? (
            <div className="flex flex-col gap-3">
              {activeSessions.map((session) => (
                <div
                  key={session.id}
                  className="p-5 rounded-xl bg-primary-subtle border border-primary-muted/60 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary text-white flex items-center justify-center shadow-subtle shrink-0">
                      <QrCode className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-primary">
                          Active Attendance Session
                        </span>
                        <span className="w-2 h-2 rounded-full bg-semantic-success animate-pulse" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-text-primary mt-0.5">
                        {session.title}
                      </h2>
                      <p className="text-xs text-text-secondary mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{session.subjectOffering?.subject?.name || 'Course Session'}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-text-primary font-medium">
                          <Clock className="w-3.5 h-3.5 text-text-muted" />
                          Ends {new Date(session.scheduledEnd).toLocaleTimeString()}
                        </span>
                        <span>•</span>
                        <span>
                          {[
                            session.qrEnabled && 'QR',
                            session.gpsVerificationEnabled && 'GPS',
                            session.faceVerificationEnabled && 'Face',
                          ]
                            .filter(Boolean)
                            .join(' + ')}
                        </span>
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => setCheckInSession(session)}
                    className="shrink-0 font-semibold"
                    leftIcon={<ShieldCheck className="w-4 h-4" />}
                  >
                    Check In Now
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-surface border border-border shadow-subtle flex items-center justify-between gap-4 text-xs text-text-secondary">
              <span>No active attendance sessions are currently open for check-in.</span>
              <Button variant="outline" size="xs" onClick={reload} leftIcon={<RefreshCw className="w-3 h-3" />}>
                Check Again
              </Button>
            </div>
          )}

          {/* Subject-Wise Progress Cards */}
          <div className="flex flex-col gap-3">
            <SectionHeader
              title="Subject-Wise Attendance Progress"
              subtitle="Live calculation across enrolled subject offerings (75% statutory target)"
              actions={
                <Button variant="ghost" size="xs" onClick={() => navigate('/student/courses')}>
                  All Courses
                </Button>
              }
            />

            {subjects.length === 0 ? (
              <EmptyState
                title="No subject attendance analytics yet"
                description="Once you are enrolled in active class sections and sessions are conducted, your subject breakdown will appear here."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {subjects.map((sub) => {
                  const advice = calculateAdvice(
                    sub.attendedSessions,
                    sub.totalSessions,
                    sub.percentage
                  );

                  return (
                    <div
                      key={sub.subjectOfferingId}
                      className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div>
                            <span className="text-[11px] font-mono font-bold text-primary px-2 py-0.5 rounded bg-primary-subtle border border-primary-muted/40">
                              {sub.subjectCode}
                            </span>
                            <h3 className="text-sm font-bold text-text-primary mt-2">
                              {sub.subjectName}
                            </h3>
                          </div>

                          <div className="text-right">
                            <span className="text-2xl font-black text-text-primary tabular-nums">
                              {sub.percentage.toFixed(1)}%
                            </span>
                            <span className="text-[11px] text-text-muted block mt-0.5">
                              {sub.attendedSessions} of {sub.totalSessions} sessions
                            </span>
                          </div>
                        </div>

                        <div className="mt-2 mb-3">
                          <div className="relative w-full bg-surface-muted h-3 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                sub.percentage >= 85
                                  ? 'bg-semantic-success'
                                  : sub.percentage >= 75
                                  ? 'bg-semantic-warning'
                                  : 'bg-semantic-danger'
                              }`}
                              style={{ width: `${Math.min(sub.percentage, 100)}%` }}
                            />
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-text-primary/70 z-10"
                              style={{ left: '75%' }}
                              title="75% Mandatory Goal"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                        <span
                          className={`font-semibold flex items-center gap-1.5 ${
                            advice.type === 'safe'
                              ? 'text-semantic-success-text'
                              : advice.type === 'borderline'
                              ? 'text-semantic-warning-text'
                              : 'text-semantic-danger-text'
                          }`}
                        >
                          {advice.type === 'safe' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                          )}
                          {advice.text}
                        </span>
                        <ChevronRight className="w-4 h-4 text-text-muted" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Grid: Recent Check-Ins & Biometric Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
              <SectionHeader
                title="Recent Attendance Records"
                subtitle="Latest check-ins recorded for your enrollment"
                actions={
                  <Button variant="ghost" size="xs" onClick={() => navigate('/student/history')}>
                    Full History
                  </Button>
                }
              />

              {records.length === 0 ? (
                <p className="text-xs text-text-secondary py-6 text-center">
                  No attendance records logged yet.
                </p>
              ) : (
                <div className="divide-y divide-border/70 text-xs">
                  {records.slice(0, 4).map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary truncate">
                          {item.attendanceSession?.title || 'Attendance Session'}
                        </p>
                        <p className="text-[11px] text-text-secondary mt-0.5">
                          {item.checkInAt
                            ? new Date(item.checkInAt).toLocaleString()
                            : '—'}{' '}
                          • <span className="font-mono text-primary">{item.attendanceMethod}</span>
                        </p>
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
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col justify-between gap-4">
              <div>
                <SectionHeader
                  title="Biometric & Consent Status"
                  subtitle="Explicit consent and encrypted face template status"
                />
                <div className="flex flex-col gap-2.5 text-xs mt-2">
                  <div className="p-3 rounded-lg bg-surface-subtle border border-border flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      <div>
                        <p className="font-semibold text-text-primary">Biometric Consent</p>
                        <p className="text-[11px] text-text-secondary">
                          {consent?.hasActiveConsent
                            ? 'Active consent recorded'
                            : 'Consent required before face enrollment'}
                        </p>
                      </div>
                    </div>
                    <Badge variant={consent?.hasActiveConsent ? 'success' : 'warning'} size="sm">
                      {consent?.hasActiveConsent ? 'Granted' : 'Not Granted'}
                    </Badge>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-subtle border border-border flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <ScanFace className="w-4 h-4 text-semantic-success" />
                      <div>
                        <p className="font-semibold text-text-primary">Encrypted Face Profile</p>
                        <p className="text-[11px] text-text-secondary">
                          {profile
                            ? `${profile.modelName} • v${profile.templateVersion}`
                            : 'No active face template enrolled'}
                        </p>
                      </div>
                    </div>
                    <Badge variant={profile ? 'success' : 'default'} size="sm">
                      {profile ? profile.status : 'Missing'}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <Button variant="outline" size="xs" onClick={() => setIsBiometricsOpen(true)}>
                  Manage Biometrics
                </Button>
                <Button variant="outline" size="xs" onClick={() => navigate('/student/corrections')}>
                  File Correction Request
                </Button>
              </div>
            </div>
          </div>
        </>
      )}

      <CheckInModal
        session={checkInSession}
        defaultEnrollmentId={resolveEnrollmentForSession(
          checkInSession?.subjectOffering?.classSection?.id
        )}
        onClose={() => setCheckInSession(null)}
        onSuccess={() => reload()}
      />

      <BiometricEnrollmentModal
        isOpen={isBiometricsOpen}
        onClose={() => setIsBiometricsOpen(false)}
        onUpdated={reload}
      />
    </div>
  );
};
