import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';

export type DegreeType = 'DIPLOMA' | 'UNDERGRADUATE' | 'POSTGRADUATE' | 'DOCTORATE';
export type TermType = 'ODD' | 'EVEN' | 'SUMMER';
export type SubjectType = 'THEORY' | 'PRACTICAL' | 'HYBRID' | 'ELECTIVE';
export type ClassroomType = 'LECTURE_HALL' | 'LABORATORY' | 'SEMINAR_HALL' | 'AUDITORIUM';

export interface DepartmentItem {
  id: string;
  institutionId: string;
  name: string;
  code: string;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  _count?: { programs?: number; subjects?: number };
}

export interface ProgramItem {
  id: string;
  institutionId: string;
  departmentId: string;
  name: string;
  code: string;
  degreeType: DegreeType;
  durationYears: number;
  totalSemesters: number;
  description?: string | null;
  isActive: boolean;
  department?: { id: string; name: string; code: string };
}

export interface AcademicYearItem {
  id: string;
  institutionId: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isActive: boolean;
}

export interface SemesterItem {
  id: string;
  institutionId: string;
  programId: string;
  academicYearId: string;
  name: string;
  semesterNumber: number;
  term: TermType;
  startDate: string;
  endDate: string;
  isActive: boolean;
  program?: { id: string; name: string; code: string };
  academicYear?: { id: string; name: string };
}

export interface ClassSectionItem {
  id: string;
  institutionId: string;
  programId: string;
  academicYearId: string;
  semesterId: string;
  name: string;
  code?: string | null;
  capacity: number;
  isActive: boolean;
  program?: { id: string; name: string; code: string };
  academicYear?: { id: string; name: string };
  semester?: { id: string; name: string; semesterNumber?: number };
}

export interface SubjectItem {
  id: string;
  institutionId: string;
  departmentId: string;
  name: string;
  code: string;
  description?: string | null;
  credits: number;
  type: SubjectType;
  isActive: boolean;
  department?: { id: string; name: string; code: string };
}

export interface ClassroomItem {
  id: string;
  institutionId: string;
  name: string;
  code: string;
  building?: string | null;
  floor?: number | null;
  roomNumber?: string | null;
  capacity: number;
  latitude: number;
  longitude: number;
  geofenceRadius: number;
  type: ClassroomType;
  isActive: boolean;
}

export interface ListAcademicParams {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  departmentId?: string;
  programId?: string;
  academicYearId?: string;
  semesterId?: string;
}

async function listResource<T>(
  basePath: string,
  params: ListAcademicParams = {}
): Promise<{ items: T[]; pagination: PaginationMeta }> {
  const q = new URLSearchParams();
  if (params.page) q.set('page', String(params.page));
  if (params.limit) q.set('limit', String(params.limit));
  if (params.search?.trim()) q.set('search', params.search.trim());
  if (params.isActive !== undefined) q.set('isActive', String(params.isActive));
  if (params.departmentId) q.set('departmentId', params.departmentId);
  if (params.programId) q.set('programId', params.programId);
  if (params.academicYearId) q.set('academicYearId', params.academicYearId);
  if (params.semesterId) q.set('semesterId', params.semesterId);

  const qs = q.toString();
  const res = await apiRequestEnvelope<T[]>(`${basePath}${qs ? `?${qs}` : ''}`);
  return {
    items: res.data || [],
    pagination: res.pagination || {
      page: params.page || 1,
      limit: params.limit || 20,
      total: (res.data || []).length,
      totalPages: 1,
    },
  };
}

export const academicService = {
  // Departments
  listDepartments: (params?: ListAcademicParams) => listResource<DepartmentItem>('/departments', params),
  createDepartment: (payload: { name: string; code: string; description?: string; isActive?: boolean }) =>
    apiRequest<DepartmentItem>('/departments', { method: 'POST', body: JSON.stringify(payload) }),
  updateDepartment: (id: string, payload: Partial<{ name: string; code: string; description: string | null; isActive: boolean }>) =>
    apiRequest<DepartmentItem>(`/departments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Programs
  listPrograms: (params?: ListAcademicParams) => listResource<ProgramItem>('/programs', params),
  createProgram: (payload: {
    departmentId: string;
    name: string;
    code: string;
    degreeType?: DegreeType;
    durationYears?: number;
    totalSemesters?: number;
    description?: string;
    isActive?: boolean;
  }) => apiRequest<ProgramItem>('/programs', { method: 'POST', body: JSON.stringify(payload) }),
  updateProgram: (id: string, payload: Partial<{ name: string; code: string; departmentId: string; degreeType: DegreeType; durationYears: number; totalSemesters: number; isActive: boolean }>) =>
    apiRequest<ProgramItem>(`/programs/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Academic Years
  listAcademicYears: (params?: ListAcademicParams) => listResource<AcademicYearItem>('/academic-years', params),
  createAcademicYear: (payload: { name: string; startDate: string; endDate: string; isCurrent?: boolean; isActive?: boolean }) =>
    apiRequest<AcademicYearItem>('/academic-years', { method: 'POST', body: JSON.stringify(payload) }),
  updateAcademicYear: (id: string, payload: Partial<{ name: string; startDate: string; endDate: string; isCurrent: boolean; isActive: boolean }>) =>
    apiRequest<AcademicYearItem>(`/academic-years/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  setCurrentAcademicYear: (id: string) =>
    apiRequest<AcademicYearItem>(`/academic-years/${id}/set-current`, { method: 'PATCH' }),

  // Semesters
  listSemesters: (params?: ListAcademicParams) => listResource<SemesterItem>('/semesters', params),
  createSemester: (payload: {
    programId: string;
    academicYearId: string;
    name: string;
    semesterNumber: number;
    term: TermType;
    startDate: string;
    endDate: string;
    isActive?: boolean;
  }) => apiRequest<SemesterItem>('/semesters', { method: 'POST', body: JSON.stringify(payload) }),
  updateSemester: (id: string, payload: Partial<{ name: string; semesterNumber: number; term: TermType; startDate: string; endDate: string; isActive: boolean }>) =>
    apiRequest<SemesterItem>(`/semesters/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Class Sections
  listClassSections: (params?: ListAcademicParams) => listResource<ClassSectionItem>('/class-sections', params),
  createClassSection: (payload: { semesterId: string; programId?: string; academicYearId?: string; name: string; code?: string; capacity?: number; isActive?: boolean }) =>
    apiRequest<ClassSectionItem>('/class-sections', { method: 'POST', body: JSON.stringify(payload) }),
  updateClassSection: (id: string, payload: Partial<{ name: string; code: string | null; capacity: number; isActive: boolean }>) =>
    apiRequest<ClassSectionItem>(`/class-sections/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Subjects
  listSubjects: (params?: ListAcademicParams) => listResource<SubjectItem>('/subjects', params),
  createSubject: (payload: { departmentId: string; name: string; code: string; description?: string; credits?: number; type?: SubjectType; isActive?: boolean }) =>
    apiRequest<SubjectItem>('/subjects', { method: 'POST', body: JSON.stringify(payload) }),
  updateSubject: (id: string, payload: Partial<{ departmentId: string; name: string; code: string; credits: number; type: SubjectType; isActive: boolean }>) =>
    apiRequest<SubjectItem>(`/subjects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Classrooms
  listClassrooms: (params?: ListAcademicParams) => listResource<ClassroomItem>('/classrooms', params),
  createClassroom: (payload: {
    name: string;
    code: string;
    building?: string;
    floor?: number;
    roomNumber?: string;
    capacity?: number;
    latitude: number;
    longitude: number;
    geofenceRadius?: number;
    type?: ClassroomType;
    isActive?: boolean;
  }) => apiRequest<ClassroomItem>('/classrooms', { method: 'POST', body: JSON.stringify(payload) }),
  updateClassroom: (id: string, payload: Partial<{ name: string; code: string; building: string | null; capacity: number; latitude: number; longitude: number; geofenceRadius: number; type: ClassroomType; isActive: boolean }>) =>
    apiRequest<ClassroomItem>(`/classrooms/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
};
