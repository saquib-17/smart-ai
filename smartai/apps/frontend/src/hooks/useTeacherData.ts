import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import {
  teacherAttendanceService,
  TeacherSessionDetail,
} from '@/services/teacherAttendance.service';
import { academicService, ClassroomItem } from '@/services/academic.service';
import {
  academicRelationshipsService,
  TeacherAssignmentItem,
} from '@/services/academicRelationships.service';

export interface DerivedOfferingOption {
  subjectOfferingId: string;
  teacherAssignmentId: string;
  subjectName: string;
  subjectCode: string;
  classSectionId?: string;
  classSectionName: string;
  isPrimary: boolean;
}

export function useTeacherData() {
  const { activeMembership, user } = useAuth();
  const membershipId = activeMembership?.id;

  const [sessions, setSessions] = useState<TeacherSessionDetail[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignmentItem[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadTeacherWorkspace = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      let loadedSessions: TeacherSessionDetail[] = [];

      if (membershipId) {
        loadedSessions = await teacherAttendanceService.listSessionsByTeacher(membershipId);
      } else if (user?.isSuperAdmin) {
        const res = await teacherAttendanceService.listSessions({ page: 1, limit: 50 });
        loadedSessions = res.items;
      }

      setSessions(loadedSessions);

      const [myAssignments, roomRes] = await Promise.all([
        membershipId
          ? academicRelationshipsService.getMyTeacherAssignments().catch(() => [])
          : user?.isSuperAdmin
          ? academicRelationshipsService
              .listTeacherAssignments({ limit: 100 })
              .then((r) => r.items)
              .catch(() => [])
          : Promise.resolve([]),
        membershipId || user?.isSuperAdmin
          ? academicService.listClassrooms({ limit: 100 }).catch(() => null)
          : Promise.resolve(null),
      ]);

      setAssignments(myAssignments);
      if (roomRes) setClassrooms(roomRes.items);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load teaching cockpit data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [membershipId, user?.isSuperAdmin]);

  useEffect(() => {
    loadTeacherWorkspace();
  }, [loadTeacherWorkspace]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.status === 'ACTIVE') || null,
    [sessions]
  );

  // Merge offerings from teacher's assignments and teacher's sessions
  const assignedOfferings = useMemo<DerivedOfferingOption[]>(() => {
    const map = new Map<string, DerivedOfferingOption>();

    for (const a of assignments) {
      map.set(a.subjectOfferingId, {
        subjectOfferingId: a.subjectOfferingId,
        teacherAssignmentId: a.id,
        subjectName: a.subjectOffering?.subject?.name || 'Assigned Subject',
        subjectCode: a.subjectOffering?.subject?.code || 'SUBJ',
        classSectionId: a.subjectOffering?.classSection?.id,
        classSectionName: a.subjectOffering?.classSection?.name || 'Section',
        isPrimary: a.isPrimary,
      });
    }

    for (const s of sessions) {
      if (!map.has(s.subjectOfferingId)) {
        map.set(s.subjectOfferingId, {
          subjectOfferingId: s.subjectOfferingId,
          teacherAssignmentId: s.teacherAssignmentId,
          subjectName: s.subjectOffering?.subject?.name || s.title,
          subjectCode: s.subjectOffering?.subject?.code || 'CLASS',
          classSectionId: s.subjectOffering?.classSection?.id,
          classSectionName: s.subjectOffering?.classSection?.name || 'Section',
          isPrimary: s.teacherAssignment?.isPrimary ?? true,
        });
      }
    }

    return Array.from(map.values());
  }, [assignments, sessions]);

  return {
    sessions,
    activeSession,
    assignedOfferings,
    classrooms,
    isLoading,
    error,
    reload: loadTeacherWorkspace,
  };
}
