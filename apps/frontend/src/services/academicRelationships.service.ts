import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';

export type OfferingStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type AssignmentStatus = 'ACTIVE' | 'COMPLETED' | 'TRANSFERRED';
export type EnrollmentStatus = 'ACTIVE' | 'COMPLETED' | 'WITHDRAWN' | 'SUSPENDED' | 'PROMOTED' | 'DETAINED';

export interface SubjectOfferingItem {
  id: string;
  institutionId: string;
  subjectId: string;
  classSectionId: string;
  code?: string | null;
  status: OfferingStatus;
  subject?: { id: string; name: string; code: string; credits?: number; type?: string };
  classSection?: {
    id: string;
    name: string;
    code?: string | null;
    semester?: { id: string; name: string };
    program?: { id: string; name: string; code: string };
  };
}

export interface TeacherAssignmentItem {
  id: string;
  institutionId: string;
  subjectOfferingId: string;
  teacherMembershipId: string;
  isPrimary: boolean;
  status: AssignmentStatus;
  assignedAt: string;
  subjectOffering?: {
    id: string;
    code?: string | null;
    subject?: { id: string; name: string; code: string };
    classSection?: { id: string; name: string };
  };
  teacherMembership?: {
    id: string;
    memberNumber?: string | null;
    user?: { id: string; firstName: string; lastName: string; email: string };
  };
}

export interface StudentEnrollmentItem {
  id: string;
  institutionId: string;
  studentMembershipId: string;
  classSectionId: string;
  programId: string;
  academicYearId: string;
  semesterId: string;
  rollNumber: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  studentMembership?: {
    id: string;
    memberNumber?: string | null;
    user?: { id: string; firstName: string; lastName: string; email: string };
  };
  classSection?: { id: string; name: string; code?: string | null };
  program?: { id: string; name: string; code: string };
  semester?: { id: string; name: string };
}

async function listEnvelope<T>(path: string, query: URLSearchParams): Promise<{ items: T[]; pagination: PaginationMeta }> {
  const qs = query.toString();
  const res = await apiRequestEnvelope<T[]>(`${path}${qs ? `?${qs}` : ''}`);
  return {
    items: res.data || [],
    pagination: res.pagination || {
      page: 1,
      limit: 20,
      total: (res.data || []).length,
      totalPages: 1,
    },
  };
}

export const academicRelationshipsService = {
  // Subject Offerings
  listSubjectOfferings: (params: { page?: number; limit?: number; search?: string; subjectId?: string; classSectionId?: string; status?: OfferingStatus } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.subjectId) q.set('subjectId', params.subjectId);
    if (params.classSectionId) q.set('classSectionId', params.classSectionId);
    if (params.status) q.set('status', params.status);
    return listEnvelope<SubjectOfferingItem>('/subject-offerings', q);
  },
  createSubjectOffering: (payload: { subjectId: string; classSectionId: string; code?: string; status?: OfferingStatus }) =>
    apiRequest<SubjectOfferingItem>('/subject-offerings', { method: 'POST', body: JSON.stringify(payload) }),
  updateOfferingStatus: (id: string, status: OfferingStatus) =>
    apiRequest<SubjectOfferingItem>(`/subject-offerings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Teacher Assignments
  listTeacherAssignments: (params: { page?: number; limit?: number; search?: string; teacherMembershipId?: string; subjectOfferingId?: string; status?: AssignmentStatus } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.teacherMembershipId) q.set('teacherMembershipId', params.teacherMembershipId);
    if (params.subjectOfferingId) q.set('subjectOfferingId', params.subjectOfferingId);
    if (params.status) q.set('status', params.status);
    return listEnvelope<TeacherAssignmentItem>('/teacher-assignments', q);
  },
  getMyTeacherAssignments: () =>
    apiRequest<TeacherAssignmentItem[]>('/teacher-assignments/my'),
  createTeacherAssignment: (payload: { subjectOfferingId: string; teacherMembershipId: string; isPrimary?: boolean; status?: AssignmentStatus }) =>
    apiRequest<TeacherAssignmentItem>('/teacher-assignments', { method: 'POST', body: JSON.stringify(payload) }),
  updateTeacherAssignment: (id: string, payload: { isPrimary?: boolean; status?: AssignmentStatus }) =>
    apiRequest<TeacherAssignmentItem>(`/teacher-assignments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Student Enrollments
  listStudentEnrollments: (params: { page?: number; limit?: number; search?: string; classSectionId?: string; semesterId?: string; status?: EnrollmentStatus } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.classSectionId) q.set('classSectionId', params.classSectionId);
    if (params.semesterId) q.set('semesterId', params.semesterId);
    if (params.status) q.set('status', params.status);
    return listEnvelope<StudentEnrollmentItem>('/student-enrollments', q);
  },
  getMyStudentEnrollments: () =>
    apiRequest<StudentEnrollmentItem[]>('/student-enrollments/my'),
  getSectionRoster: (classSectionId: string) =>
    listEnvelope<StudentEnrollmentItem>(`/student-enrollments/by-section/${classSectionId}`, new URLSearchParams()),
  createStudentEnrollment: (payload: { studentMembershipId: string; classSectionId: string; rollNumber: string; status?: EnrollmentStatus }) =>
    apiRequest<StudentEnrollmentItem>('/student-enrollments', { method: 'POST', body: JSON.stringify(payload) }),
  updateEnrollmentStatus: (id: string, status: EnrollmentStatus) =>
    apiRequest<StudentEnrollmentItem>(`/student-enrollments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};
