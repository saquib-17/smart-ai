export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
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

export interface DepartmentFilterQuery extends PaginationQuery {}

export interface ProgramFilterQuery extends PaginationQuery {
  departmentId?: string;
  degreeType?: string;
}

export interface AcademicYearFilterQuery extends PaginationQuery {
  isCurrent?: boolean;
}

export interface SemesterFilterQuery extends PaginationQuery {
  programId?: string;
  academicYearId?: string;
  term?: string;
}

export interface ClassSectionFilterQuery extends PaginationQuery {
  programId?: string;
  academicYearId?: string;
  semesterId?: string;
}

export interface SubjectFilterQuery extends PaginationQuery {
  departmentId?: string;
  type?: string;
}

export interface ClassroomFilterQuery extends PaginationQuery {
  type?: string;
  building?: string;
}
