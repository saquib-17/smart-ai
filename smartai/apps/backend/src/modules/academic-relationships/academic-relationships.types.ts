import { EnrollmentStatus, OfferingStatus, AssignmentStatus } from '@prisma/client';

export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface StudentEnrollmentFilterQuery extends PaginationQuery {
  studentMembershipId?: string;
  programId?: string;
  academicYearId?: string;
  semesterId?: string;
  classSectionId?: string;
  status?: EnrollmentStatus;
}

export interface SubjectOfferingFilterQuery extends PaginationQuery {
  subjectId?: string;
  classSectionId?: string;
  semesterId?: string;
  academicYearId?: string;
  status?: OfferingStatus;
}

export interface TeacherAssignmentFilterQuery extends PaginationQuery {
  teacherMembershipId?: string;
  subjectOfferingId?: string;
  isPrimary?: boolean;
  status?: AssignmentStatus;
}
