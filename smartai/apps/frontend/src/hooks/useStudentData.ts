import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import {
  studentAttendanceService,
  StudentAttendanceSummary,
  StudentSubjectAttendance,
} from '@/services/studentAttendance.service';
import {
  AttendanceRecordItem,
  TeacherSessionDetail,
} from '@/services/teacherAttendance.service';
import {
  biometricsService,
  BiometricConsentStatusResponse,
  BiometricProfileMetadata,
} from '@/services/biometrics.service';
import { correctionsService } from '@/services/corrections.service';
import {
  academicRelationshipsService,
  StudentEnrollmentItem,
} from '@/services/academicRelationships.service';

export function useStudentData() {
  const { activeMembership } = useAuth();
  const membershipId = activeMembership?.id;

  const [overall, setOverall] = useState<StudentAttendanceSummary | null>(null);
  const [subjects, setSubjects] = useState<StudentSubjectAttendance[]>([]);
  const [activeSessions, setActiveSessions] = useState<TeacherSessionDetail[]>([]);
  const [records, setRecords] = useState<AttendanceRecordItem[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollmentItem[]>([]);
  const [consent, setConsent] = useState<BiometricConsentStatusResponse | null>(null);
  const [profile, setProfile] = useState<BiometricProfileMetadata | null>(null);
  const [fallbackEnrollmentId, setFallbackEnrollmentId] = useState<string>('');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadStudentWorkspace = useCallback(async () => {
    if (!membershipId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [
        overallRes,
        subjectsRes,
        sessionsRes,
        recordsRes,
        myEnrollmentsRes,
        consentRes,
        profileRes,
        myRequestsRes,
      ] = await Promise.all([
        studentAttendanceService.getOverallAnalytics(membershipId).catch(() => null),
        studentAttendanceService.getSubjectAnalytics(membershipId).catch(() => []),
        studentAttendanceService.listActiveSessions().catch(() => []),
        studentAttendanceService.getStudentRecords(membershipId).catch(() => []),
        academicRelationshipsService.getMyStudentEnrollments().catch(() => []),
        biometricsService.getConsentStatus().catch(() => null),
        biometricsService.getProfile().catch(() => null),
        correctionsService.listMyRequests({ page: 1, limit: 5 }).catch(() => ({ items: [] })),
      ]);

      setOverall(overallRes);
      setSubjects(subjectsRes);
      setActiveSessions(sessionsRes);
      setRecords(recordsRes);
      setEnrollments(myEnrollmentsRes);
      setConsent(consentRes);
      setProfile(profileRes);

      const discoveredEnrollment =
        myEnrollmentsRes[0]?.id ||
        recordsRes[0]?.studentEnrollmentId ||
        recordsRes[0]?.studentEnrollment?.id ||
        myRequestsRes.items[0]?.studentEnrollmentId ||
        '';
      if (discoveredEnrollment) {
        setFallbackEnrollmentId(discoveredEnrollment);
      }
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load student portal data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [membershipId]);

  useEffect(() => {
    loadStudentWorkspace();
  }, [loadStudentWorkspace]);

  const resolvedEnrollmentId = useMemo(
    () =>
      enrollments[0]?.id ||
      records[0]?.studentEnrollmentId ||
      records[0]?.studentEnrollment?.id ||
      fallbackEnrollmentId,
    [enrollments, records, fallbackEnrollmentId]
  );

  const resolveEnrollmentForSession = useCallback(
    (classSectionId?: string | null): string => {
      if (classSectionId) {
        const matched = enrollments.find((e) => e.classSectionId === classSectionId);
        if (matched) return matched.id;
      }
      return resolvedEnrollmentId;
    },
    [enrollments, resolvedEnrollmentId]
  );

  return {
    overall,
    subjects,
    activeSessions,
    records,
    enrollments,
    consent,
    profile,
    resolvedEnrollmentId,
    resolveEnrollmentForSession,
    isLoading,
    error,
    reload: loadStudentWorkspace,
  };
}
