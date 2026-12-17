import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle,
  Download,
  Layers,
  ChevronRight,
  FileCheck,
  Building2,
  RefreshCw,
  Calendar,
  BookOpen,
  Users,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Badge,
  DataTable,
  Column,
  SectionHeader,
  Select,
  LoadingState,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { downloadCsvFile, downloadJsonFile } from '@/lib/utils';
import {
  institutionsService,
  InstitutionItem,
  InstitutionStats,
} from '@/services/institutions.service';
import {
  academicService,
  DepartmentItem,
  AcademicYearItem,
  ClassSectionItem,
} from '@/services/academic.service';
import {
  analyticsService,
  DateRangeAttendanceItem,
} from '@/services/analytics.service';

export const InstitutionAdminView: React.FC = () => {
  const navigate = useNavigate();
  const { activeMembership } = useAuth();
  const institutionId = activeMembership?.institutionId;

  const [institution, setInstitution] = useState<InstitutionItem | null>(null);
  const [stats, setStats] = useState<InstitutionStats | null>(null);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearItem[]>([]);
  const [classSections, setClassSections] = useState<ClassSectionItem[]>([]);
  const [dateRangeReport, setDateRangeReport] = useState<DateRangeAttendanceItem[]>([]);

  const [selectedYearId, setSelectedYearId] = useState<string>('ALL');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!institutionId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 30);
    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);

    try {
      const [instData, statsData, deptRes, yearRes, sectionRes, rangeData] =
        await Promise.all([
          institutionsService.getById(institutionId),
          institutionsService.getStats(institutionId),
          academicService.listDepartments({ page: 1, limit: 100 }),
          academicService.listAcademicYears({ page: 1, limit: 50 }),
          academicService.listClassSections({ page: 1, limit: 100 }),
          analyticsService
            .getDateRangeReport({ startDate, endDate })
            .catch(() => [] as DateRangeAttendanceItem[]),
        ]);

      setInstitution(instData);
      setStats(statsData);
      setDepartments(deptRes.items);
      setAcademicYears(yearRes.items);
      setClassSections(sectionRes.items);
      setDateRangeReport(rangeData);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load institutional workspace data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const filteredDepartments = useMemo(() => {
    if (selectedDeptId === 'ALL') return departments;
    return departments.filter((d) => d.id === selectedDeptId);
  }, [departments, selectedDeptId]);

  const filteredSectionsCount = useMemo(() => {
    if (selectedYearId === 'ALL') return classSections.length;
    return classSections.filter((s) => s.academicYearId === selectedYearId).length;
  }, [classSections, selectedYearId]);

  const complianceMetrics = useMemo(() => {
    const threshold =
      Number(institution?.settings?.attendance_threshold_percentage) || 75.0;
    const totals = dateRangeReport.reduce(
      (acc, day) => ({
        records: acc.records + day.totalRecords,
        present: acc.present + day.presentCount + day.lateCount,
        sessions: acc.sessions + day.totalSessions,
      }),
      { records: 0, present: 0, sessions: 0 }
    );
    const average =
      totals.records > 0
        ? Math.round((totals.present / totals.records) * 1000) / 10
        : null;
    const buffer = average !== null ? Math.round((average - threshold) * 10) / 10 : null;
    return { threshold, average, buffer, ...totals };
  }, [institution, dateRangeReport]);

  const handleExportCsv = () => {
    downloadCsvFile(
      ['Code', 'Department', 'Programs', 'Subjects', 'Status'],
      filteredDepartments.map((d) => [
        d.code,
        d.name,
        d._count?.programs ?? 0,
        d._count?.subjects ?? 0,
        d.isActive ? 'ACTIVE' : 'INACTIVE',
      ]),
      `institution-departments-${institution?.code || 'export'}.csv`
    );
  };

  const handleExportJson = () => {
    downloadJsonFile(
      {
        institution,
        stats,
        departments: filteredDepartments,
        last30DaysAttendance: dateRangeReport,
      },
      `institution-overview-${institution?.code || 'export'}.json`
    );
  };

  const columns: Column<DepartmentItem>[] = [
    {
      key: 'name',
      header: 'Department',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-text-primary text-xs">{row.name}</span>
          <span className="text-[11px] text-text-secondary truncate max-w-xs">
            {row.description || 'No description'}
          </span>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      render: (row) => (
        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-border">
          {row.code}
        </span>
      ),
    },
    {
      key: 'programs',
      header: 'Programs',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums font-medium text-xs">
          {row._count?.programs ?? 0}
        </span>
      ),
    },
    {
      key: 'subjects',
      header: 'Subjects',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums font-medium text-xs">
          {row._count?.subjects ?? 0}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.isActive ? 'success' : 'default'} size="sm" dot>
          {row.isActive ? 'ACTIVE' : 'ARCHIVED'}
        </Badge>
      ),
    },
  ];

  if (!institutionId) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader
          title="Academic Operations Workspace"
          description="Institution-scoped academic hierarchy, faculty, students, and attendance compliance."
        />
        <EmptyState
          icon={Building2}
          title="No Active Institution Membership"
          description="This workspace requires an active institution membership (`x-institution-id`). Sign in with an Institution Admin account or manage tenants from the Super Admin portal."
          actionLabel="Open Portal Gateway"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Academic Operations Workspace"
        description="Live institutional overview: academic hierarchy, member counts, and 30-day attendance compliance."
        breadcrumbs={[
          { label: 'Campus Admin', href: '/institution' },
          { label: 'Academic Workspace', active: true },
        ]}
        badge={
          <Badge variant="info" size="md" dot>
            {institution?.name || activeMembership.institutionName}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={loadOverview}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={filteredDepartments.length === 0}
              onClick={handleExportCsv}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!institution}
              onClick={handleExportJson}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export JSON
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading live institutional hierarchy and attendance metrics..." />
      ) : error ? (
        <ErrorState
          title="Unable to load institution workspace"
          message={error}
          onRetry={loadOverview}
        />
      ) : (
        <>
          {/* Contextual Academic Filter Bar */}
          <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-text-secondary flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-primary" /> Filter Hierarchy:
              </span>

              <div className="w-48">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Academic Years' },
                    ...academicYears.map((y) => ({
                      value: y.id,
                      label: `${y.name}${y.isCurrent ? ' (Current)' : ''}`,
                    })),
                  ]}
                  value={selectedYearId}
                  onChange={(e) => setSelectedYearId(e.target.value)}
                />
              </div>

              <div className="w-56">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Departments' },
                    ...departments.map((d) => ({
                      value: d.id,
                      label: `${d.name} (${d.code})`,
                    })),
                  ]}
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-text-secondary">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span>
                <strong className="text-text-primary tabular-nums">
                  {filteredSectionsCount}
                </strong>{' '}
                Class Sections
              </span>
            </div>
          </div>

          {/* Academic Hierarchy & Compliance Benchmark Panels */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2 p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                    30-Day Campus Attendance
                  </span>
                  <h2 className="text-2xl font-black text-text-primary mt-1 tabular-nums">
                    {complianceMetrics.average !== null
                      ? `${complianceMetrics.average.toFixed(1)}%`
                      : 'No Records Yet'}
                    {complianceMetrics.average !== null && (
                      <span className="text-xs font-normal text-text-secondary ml-1.5">
                        ({complianceMetrics.records} check-ins)
                      </span>
                    )}
                  </h2>
                </div>
                <div className="p-2.5 rounded-lg bg-semantic-success-subtle border border-semantic-success-border text-semantic-success-text">
                  <CheckCircle className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-text-secondary font-medium">
                    Configured Threshold: {complianceMetrics.threshold.toFixed(1)}%
                  </span>
                  {complianceMetrics.buffer !== null && (
                    <span
                      className={`font-bold ${
                        complianceMetrics.buffer >= 0
                          ? 'text-semantic-success-text'
                          : 'text-semantic-danger-text'
                      }`}
                    >
                      {complianceMetrics.buffer >= 0 ? '+' : ''}
                      {complianceMetrics.buffer}% vs threshold
                    </span>
                  )}
                </div>
                <div className="w-full bg-surface-muted h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      complianceMetrics.average === null
                        ? 'bg-border'
                        : complianceMetrics.average >= complianceMetrics.threshold
                        ? 'bg-semantic-success'
                        : 'bg-semantic-danger'
                    }`}
                    style={{
                      width: `${Math.min(complianceMetrics.average ?? 0, 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-4 mt-3 border-t border-border text-xs">
                <div>
                  <span className="text-text-muted text-[11px] block">Total Sessions</span>
                  <span className="font-bold text-text-primary text-sm tabular-nums">
                    {stats?.attendance?.sessions ?? 0}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted text-[11px] block">Total Records</span>
                  <span className="font-bold text-text-primary text-sm tabular-nums">
                    {stats?.attendance?.records ?? 0}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-secondary">
                  Academic Structure
                </span>
                <Layers className="w-4 h-4 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-bold text-text-primary tabular-nums">
                  {stats?.academic.departments ?? 0} Depts
                </div>
                <p className="text-xs text-text-secondary mt-1">
                  {stats?.academic.programs ?? 0} Programs •{' '}
                  {stats?.academic.classrooms ?? 0} Classrooms
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/institution/departments')}
                className="text-[11px] text-primary font-semibold pt-2 border-t border-border flex items-center justify-between cursor-pointer hover:underline"
              >
                <span>Manage Hierarchy</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-secondary">
                  Institution Members
                </span>
                <Users className="w-4 h-4 text-semantic-success" />
              </div>
              <div>
                <div className="text-2xl font-bold text-text-primary tabular-nums">
                  {stats?.memberships?.active ?? 0} Active
                </div>
                <p className="text-xs text-text-secondary mt-1">
                  {stats?.memberships?.pending ?? 0} Pending •{' '}
                  {stats?.memberships?.suspended ?? 0} Suspended
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/institution/students')}
                className="text-[11px] text-primary font-semibold pt-2 border-t border-border flex items-center justify-between cursor-pointer hover:underline"
              >
                <span>Manage Directory</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Navigation Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              leftIcon={<BookOpen className="w-3.5 h-3.5 text-primary" />}
              onClick={() => navigate('/institution/courses')}
            >
              Subjects & Offerings
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              leftIcon={<Users className="w-3.5 h-3.5 text-primary" />}
              onClick={() => navigate('/institution/faculty')}
            >
              Faculty Roster
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              leftIcon={<FileCheck className="w-3.5 h-3.5 text-primary" />}
              onClick={() => navigate('/institution/attendance')}
            >
              Live Sessions
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              leftIcon={<CheckCircle className="w-3.5 h-3.5 text-primary" />}
              onClick={() => navigate('/institution/reports')}
            >
              Analytics Reports
            </Button>
          </div>

          {/* Departments Directory Table */}
          <div className="flex flex-col gap-2">
            <SectionHeader
              title="Departments Overview"
              subtitle="Live departments configured for this institution"
              actions={
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => navigate('/institution/departments')}
                >
                  Open Academic Management
                </Button>
              }
            />
            {filteredDepartments.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="No departments configured"
                description="Create your first academic department to start adding degree programs and subjects."
                actionLabel="Manage Departments"
                onAction={() => navigate('/institution/departments')}
              />
            ) : (
              <DataTable
                columns={columns}
                data={filteredDepartments}
                keyExtractor={(row) => row.id}
                density="normal"
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};
