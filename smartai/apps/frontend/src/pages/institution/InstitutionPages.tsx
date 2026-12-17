import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  Download,
  Play,
  Square,
  AlertCircle,
  ShieldCheck,
  Save,
  Edit3,
  Star,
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
  SectionHeader,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { downloadCsvFile, downloadJsonFile } from '@/lib/utils';
import {
  academicService,
  SubjectItem,
  DepartmentItem,
  ClassSectionItem,
  SubjectType,
} from '@/services/academic.service';
import {
  academicRelationshipsService,
  SubjectOfferingItem,
  TeacherAssignmentItem,
} from '@/services/academicRelationships.service';
import {
  membershipsService,
  InstitutionMemberItem,
  RoleItem,
} from '@/services/memberships.service';
import {
  analyticsService,
  AttendanceSessionItem,
  SessionStatus,
  DateRangeAttendanceItem,
  ClassAttendanceSummary,
  SubjectAttendanceSummary,
} from '@/services/analytics.service';
import {
  institutionsService,
  InstitutionItem,
} from '@/services/institutions.service';
import { AcademicStructurePanels } from '@/components/institution/AcademicStructurePanels';
import { PeopleDirectoryPanel } from '@/components/institution/PeopleDirectoryPanel';

// ============================================================================
// 1. /institution/departments — Academic Structure
// ============================================================================

export const InstitutionDepartmentsPage: React.FC = () => (
  <div className="flex flex-col gap-5">
    <PageHeader
      title="Academic Structure & Hierarchy"
      description="Manage departments, degree programs, academic years, semesters, class sections, and geofenced classrooms."
      breadcrumbs={[
        { label: 'Campus Admin', href: '/institution' },
        { label: 'Academic Structure', active: true },
      ]}
    />
    <AcademicStructurePanels />
  </div>
);

// ============================================================================
// 2. /institution/courses — Subjects, Offerings & Teacher Assignments
// ============================================================================

export const InstitutionCoursesPage: React.FC = () => {
  const [tab, setTab] = useState<'subjects' | 'offerings' | 'assignments'>('subjects');

  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [sections, setSections] = useState<ClassSectionItem[]>([]);
  const [teachers, setTeachers] = useState<InstitutionMemberItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [offerings, setOfferings] = useState<SubjectOfferingItem[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignmentItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Subject form
  const [departmentId, setDepartmentId] = useState('');
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [credits, setCredits] = useState('4');
  const [subType, setSubType] = useState<SubjectType>('THEORY');

  // Offering form
  const [subjectId, setSubjectId] = useState('');
  const [classSectionId, setClassSectionId] = useState('');
  const [offeringCode, setOfferingCode] = useState('');

  // Assignment form
  const [offeringId, setOfferingId] = useState('');
  const [teacherMembershipId, setTeacherMembershipId] = useState('');
  const [isPrimary, setIsPrimary] = useState('true');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [deptRes, secRes, subRes, offRes, assignRes, rolesRes] =
        await Promise.all([
          academicService.listDepartments({ limit: 100 }),
          academicService.listClassSections({ limit: 100 }),
          academicService.listSubjects({ limit: 100 }),
          academicRelationshipsService.listSubjectOfferings({ limit: 100 }),
          academicRelationshipsService.listTeacherAssignments({ limit: 100 }),
          membershipsService.listRoles(),
        ]);

      const teacherRole = rolesRes.find((r) => r.code === 'TEACHER');
      const teacherRes = await membershipsService.listMemberships({
        limit: 100,
        ...(teacherRole ? { roleId: teacherRole.id } : {}),
      });

      setDepartments(deptRes.items);
      setSections(secRes.items);
      setSubjects(subRes.items);
      setOfferings(offRes.items);
      setAssignments(assignRes.items);
      setTeachers(teacherRes.items);

      if (!departmentId && deptRes.items[0]) setDepartmentId(deptRes.items[0].id);
      if (!subjectId && subRes.items[0]) setSubjectId(subRes.items[0].id);
      if (!classSectionId && secRes.items[0]) setClassSectionId(secRes.items[0].id);
      if (!offeringId && offRes.items[0]) setOfferingId(offRes.items[0].id);
      if (!teacherMembershipId && teacherRes.items[0]) {
        setTeacherMembershipId(teacherRes.items[0].id);
      }
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load courses data.');
    } finally {
      setIsLoading(false);
    }
  }, [departmentId, subjectId, classSectionId, offeringId, teacherMembershipId]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (tab === 'subjects') {
        if (editingSubjectId) {
          await academicService.updateSubject(editingSubjectId, {
            departmentId,
            name: subName.trim(),
            code: subCode.trim().toUpperCase(),
            credits: Number(credits),
            type: subType,
          });
        } else {
          await academicService.createSubject({
            departmentId,
            name: subName.trim(),
            code: subCode.trim().toUpperCase(),
            credits: Number(credits),
            type: subType,
          });
        }
      } else if (tab === 'offerings') {
        await academicRelationshipsService.createSubjectOffering({
          subjectId,
          classSectionId,
          ...(offeringCode.trim() ? { code: offeringCode.trim() } : {}),
        });
      } else {
        await academicRelationshipsService.createTeacherAssignment({
          subjectOfferingId: offeringId,
          teacherMembershipId,
          isPrimary: isPrimary === 'true',
        });
      }
      setModalOpen(false);
      setEditingSubjectId(null);
      setSubName('');
      setSubCode('');
      setOfferingCode('');
      await loadData();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Operation failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const subjectCols: Column<SubjectItem>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.code}</span> },
    { key: 'name', header: 'Subject Name', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
    { key: 'type', header: 'Type', render: (r) => <Badge variant="outline" size="sm">{r.type}</Badge> },
    { key: 'credits', header: 'Credits', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.credits}</span> },
    { key: 'isActive', header: 'Status', render: (r) => <Badge variant={r.isActive ? 'success' : 'default'} size="sm" dot>{r.isActive ? 'ACTIVE' : 'ARCHIVED'}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="outline"
            size="xs"
            leftIcon={<Edit3 className="w-3 h-3" />}
            onClick={() => {
              setEditingSubjectId(r.id);
              setDepartmentId(r.departmentId);
              setSubName(r.name);
              setSubCode(r.code);
              setCredits(String(r.credits));
              setSubType(r.type);
              setFormError(null);
              setModalOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={async () => {
              await academicService.updateSubject(r.id, { isActive: !r.isActive });
              loadData();
            }}
          >
            {r.isActive ? 'Archive' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  const offeringCols: Column<SubjectOfferingItem>[] = [
    { key: 'subject', header: 'Subject', render: (r) => <span className="font-semibold text-xs">{r.subject?.name || r.subjectId} ({r.subject?.code || '—'})</span> },
    { key: 'section', header: 'Class Section', render: (r) => <span className="text-xs">{r.classSection?.name || r.classSectionId}</span> },
    { key: 'code', header: 'Offering Code', render: (r) => <span className="font-mono text-xs">{r.code || '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge variant={r.status === 'ACTIVE' ? 'success' : 'default'} size="sm" dot>{r.status}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <Button
          variant="outline"
          size="xs"
          onClick={async () => {
            await academicRelationshipsService.updateOfferingStatus(
              r.id,
              r.status === 'ACTIVE' ? 'CANCELLED' : 'ACTIVE'
            );
            loadData();
          }}
        >
          {r.status === 'ACTIVE' ? 'Cancel' : 'Reactivate'}
        </Button>
      ),
    },
  ];

  const assignCols: Column<TeacherAssignmentItem>[] = [
    {
      key: 'teacher',
      header: 'Faculty Member',
      render: (r) => (
        <span className="font-semibold text-xs">
          {r.teacherMembership?.user
            ? `${r.teacherMembership.user.firstName} ${r.teacherMembership.user.lastName}`
            : r.teacherMembershipId}
        </span>
      ),
    },
    {
      key: 'offering',
      header: 'Subject Offering',
      render: (r) => (
        <span className="text-xs">
          {r.subjectOffering?.subject?.name || r.subjectOfferingId}{' '}
          {r.subjectOffering?.classSection?.name ? `• ${r.subjectOffering.classSection.name}` : ''}
        </span>
      ),
    },
    {
      key: 'isPrimary',
      header: 'Role',
      render: (r) => (
        <Badge variant={r.isPrimary ? 'primary' : 'default'} size="sm">
          {r.isPrimary ? 'Primary Instructor' : 'Co-Instructor'}
        </Badge>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <Badge variant={r.status === 'ACTIVE' ? 'success' : 'default'} size="sm" dot>{r.status}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {!r.isPrimary && r.status === 'ACTIVE' && (
            <Button
              variant="outline"
              size="xs"
              leftIcon={<Star className="w-3 h-3 text-primary" />}
              onClick={async () => {
                await academicRelationshipsService.updateTeacherAssignment(r.id, { isPrimary: true });
                loadData();
              }}
            >
              Make Primary
            </Button>
          )}
          <Button
            variant="outline"
            size="xs"
            onClick={async () => {
              await academicRelationshipsService.updateTeacherAssignment(r.id, {
                status: r.status === 'ACTIVE' ? 'COMPLETED' : 'ACTIVE',
              });
              loadData();
            }}
          >
            {r.status === 'ACTIVE' ? 'End' : 'Reactivate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Courses, Offerings & Faculty Assignments"
        description="Manage curriculum subjects, map offerings to class sections, and assign primary faculty instructors."
        breadcrumbs={[
          { label: 'Campus Admin', href: '/institution' },
          { label: 'Courses & Programs', active: true },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingSubjectId(null);
                setSubName('');
                setSubCode('');
                setFormError(null);
                setModalOpen(true);
              }}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              {tab === 'subjects' ? 'Create Subject' : tab === 'offerings' ? 'Create Offering' : 'Assign Faculty'}
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-1.5 bg-surface border border-border p-1 rounded-lg shadow-subtle self-start">
        <button
          type="button"
          onClick={() => setTab('subjects')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'subjects' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
          }`}
        >
          Subjects ({subjects.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('offerings')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'offerings' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
          }`}
        >
          Subject Offerings ({offerings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('assignments')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'assignments' ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-subtle'
          }`}
        >
          Teacher Assignments ({assignments.length})
        </button>
      </div>

      {isLoading ? (
        <LoadingState message="Loading subjects and offerings..." />
      ) : error ? (
        <ErrorState title="Unable to load courses" message={error} onRetry={loadData} />
      ) : tab === 'subjects' ? (
        subjects.length === 0 ? (
          <EmptyState title="No subjects" description="Create a subject under a department." actionLabel="Create Subject" onAction={() => setModalOpen(true)} />
        ) : (
          <DataTable columns={subjectCols} data={subjects} keyExtractor={(r) => r.id} density="compact" />
        )
      ) : tab === 'offerings' ? (
        offerings.length === 0 ? (
          <EmptyState title="No subject offerings" description="Link a subject to a class section." actionLabel="Create Offering" onAction={() => setModalOpen(true)} />
        ) : (
          <DataTable columns={offeringCols} data={offerings} keyExtractor={(r) => r.id} density="compact" />
        )
      ) : assignments.length === 0 ? (
        <EmptyState title="No teacher assignments" description="Assign a faculty member to a subject offering." actionLabel="Assign Faculty" onAction={() => setModalOpen(true)} />
      ) : (
        <DataTable columns={assignCols} data={assignments} keyExtractor={(r) => r.id} density="compact" />
      )}

      <Dialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          tab === 'subjects'
            ? editingSubjectId
              ? 'Edit Subject'
              : 'Create Subject'
            : tab === 'offerings'
            ? 'Create Subject Offering'
            : 'Assign Teacher to Offering'
        }
        maxWidth="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="course-modal-form" variant="primary" size="sm" isLoading={isSubmitting}>
              Save
            </Button>
          </>
        }
      >
        <form id="course-modal-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}

          {tab === 'subjects' && (
            <>
              <Select
                label="Department *"
                options={departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))}
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              />
              <Input label="Subject Name *" value={subName} onChange={(e) => setSubName(e.target.value)} required />
              <div className="grid grid-cols-3 gap-2">
                <Input label="Code *" value={subCode} onChange={(e) => setSubCode(e.target.value.toUpperCase())} required />
                <Input label="Credits" type="number" value={credits} onChange={(e) => setCredits(e.target.value)} />
                <Select
                  label="Type"
                  options={[
                    { value: 'THEORY', label: 'Theory' },
                    { value: 'PRACTICAL', label: 'Practical' },
                    { value: 'HYBRID', label: 'Hybrid' },
                    { value: 'ELECTIVE', label: 'Elective' },
                  ]}
                  value={subType}
                  onChange={(e) => setSubType(e.target.value as SubjectType)}
                />
              </div>
            </>
          )}

          {tab === 'offerings' && (
            <>
              <Select
                label="Subject *"
                options={subjects.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))}
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              />
              <Select
                label="Class Section *"
                options={sections.map((s) => ({ value: s.id, label: s.name }))}
                value={classSectionId}
                onChange={(e) => setClassSectionId(e.target.value)}
              />
              <Input label="Offering Code (Optional)" value={offeringCode} onChange={(e) => setOfferingCode(e.target.value)} />
            </>
          )}

          {tab === 'assignments' && (
            <>
              <Select
                label="Subject Offering *"
                options={offerings.map((o) => ({
                  value: o.id,
                  label: `${o.subject?.name || o.subjectId} — ${o.classSection?.name || o.classSectionId}`,
                }))}
                value={offeringId}
                onChange={(e) => setOfferingId(e.target.value)}
              />
              <Select
                label="Faculty Member *"
                options={teachers.map((t) => ({
                  value: t.id,
                  label: `${t.user.firstName} ${t.user.lastName} (${t.user.email})`,
                }))}
                value={teacherMembershipId}
                onChange={(e) => setTeacherMembershipId(e.target.value)}
              />
              <Select
                label="Assignment Role"
                options={[
                  { value: 'true', label: 'Primary Instructor' },
                  { value: 'false', label: 'Co-Instructor' },
                ]}
                value={isPrimary}
                onChange={(e) => setIsPrimary(e.target.value)}
              />
            </>
          )}
        </form>
      </Dialog>
    </div>
  );
};

// ============================================================================
// 3 & 4. /institution/faculty & /institution/students
// ============================================================================

export const InstitutionFacultyPage: React.FC = () => (
  <div className="flex flex-col gap-5">
    <PageHeader
      title="Faculty & Teachers Directory"
      description="Onboard faculty members, manage institutional memberships, and control account status."
      breadcrumbs={[
        { label: 'Campus Admin', href: '/institution' },
        { label: 'Faculty & Teachers', active: true },
      ]}
    />
    <PeopleDirectoryPanel defaultRoleCode="TEACHER" />
  </div>
);

export const InstitutionStudentsPage: React.FC = () => (
  <div className="flex flex-col gap-5">
    <PageHeader
      title="Student Directory & Enrollments"
      description="Manage student memberships and enroll students into semester class sections."
      breadcrumbs={[
        { label: 'Campus Admin', href: '/institution' },
        { label: 'Student Directory', active: true },
      ]}
    />
    <PeopleDirectoryPanel defaultRoleCode="STUDENT" includeEnrollments />
  </div>
);

// ============================================================================
// 5. /institution/attendance — Attendance Sessions Oversight
// ============================================================================

export const InstitutionAttendancePage: React.FC = () => {
  const [sessions, setSessions] = useState<AttendanceSessionItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await analyticsService.listSessions({
        page,
        limit: 15,
        ...(statusFilter ? { status: statusFilter as SessionStatus } : {}),
      });
      setSessions(res.items);
      setTotalPages(res.pagination.totalPages);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load attendance sessions.');
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const cols: Column<AttendanceSessionItem>[] = [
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
      header: 'Schedule',
      render: (r) => (
        <span className="font-mono text-[11px] text-text-secondary">
          {new Date(r.scheduledStart).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'modes',
      header: 'Factors',
      render: (r) => (
        <div className="flex items-center gap-1 flex-wrap">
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
      header: 'Control',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {r.status === 'SCHEDULED' && (
            <Button
              variant="outline"
              size="xs"
              leftIcon={<Play className="w-3 h-3 text-semantic-success" />}
              onClick={async () => {
                await analyticsService.startSession(r.id);
                loadSessions();
              }}
            >
              Start
            </Button>
          )}
          {r.status === 'ACTIVE' && (
            <Button
              variant="outline"
              size="xs"
              leftIcon={<Square className="w-3 h-3 text-semantic-danger" />}
              onClick={async () => {
                await analyticsService.closeSession(r.id);
                loadSessions();
              }}
            >
              End
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Attendance Compliance & Sessions"
        description="Monitor live and scheduled attendance sessions across the institution."
        breadcrumbs={[
          { label: 'Campus Admin', href: '/institution' },
          { label: 'Attendance Compliance', active: true },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={loadSessions} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
        }
      />

      <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex items-center justify-between gap-3">
        <div className="w-56">
          <Select
            label="Session Status"
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'ACTIVE', label: 'Active Now' },
              { value: 'SCHEDULED', label: 'Scheduled' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'CANCELLED', label: 'Cancelled' },
            ]}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading attendance sessions..." />
      ) : error ? (
        <ErrorState title="Unable to load sessions" message={error} onRetry={loadSessions} />
      ) : sessions.length === 0 ? (
        <EmptyState title="No attendance sessions found" description="No sessions match the selected status filter." />
      ) : (
        <DataTable
          columns={cols}
          data={sessions}
          keyExtractor={(r) => r.id}
          currentPage={page}
          totalPages={totalPages}
          onPageChange={setPage}
          density="compact"
        />
      )}
    </div>
  );
};

// ============================================================================
// 6. /institution/reports — Analytics & Export
// ============================================================================

export const InstitutionReportsPage: React.FC = () => {
  const endDefault = new Date().toISOString().slice(0, 10);
  const startObj = new Date();
  startObj.setDate(startObj.getDate() - 30);
  const startDefault = startObj.toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(startDefault);
  const [endDate, setEndDate] = useState(endDefault);
  const [sections, setSections] = useState<ClassSectionItem[]>([]);
  const [offerings, setOfferings] = useState<SubjectOfferingItem[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedOfferingId, setSelectedOfferingId] = useState('');

  const [dateReport, setDateReport] = useState<DateRangeAttendanceItem[]>([]);
  const [classSummary, setClassSummary] = useState<ClassAttendanceSummary | null>(null);
  const [offeringSummary, setOfferingSummary] = useState<SubjectAttendanceSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [secRes, offRes, rangeData] = await Promise.all([
        academicService.listClassSections({ limit: 100 }),
        academicRelationshipsService.listSubjectOfferings({ limit: 100 }),
        analyticsService.getDateRangeReport({ startDate, endDate }),
      ]);
      setSections(secRes.items);
      setOfferings(offRes.items);
      setDateReport(rangeData);

      const secId = selectedSectionId || secRes.items[0]?.id || '';
      const offId = selectedOfferingId || offRes.items[0]?.id || '';
      if (secId && !selectedSectionId) setSelectedSectionId(secId);
      if (offId && !selectedOfferingId) setSelectedOfferingId(offId);

      const [cSum, oSum] = await Promise.all([
        secId ? analyticsService.getClassSummary(secId).catch(() => null) : Promise.resolve(null),
        offId ? analyticsService.getOfferingSummary(offId).catch(() => null) : Promise.resolve(null),
      ]);
      setClassSummary(cSum);
      setOfferingSummary(oSum);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate analytics report.');
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, selectedSectionId, selectedOfferingId]);

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClassChange = async (id: string) => {
    setSelectedSectionId(id);
    if (!id) return;
    const sum = await analyticsService.getClassSummary(id).catch(() => null);
    setClassSummary(sum);
  };

  const handleOfferingChange = async (id: string) => {
    setSelectedOfferingId(id);
    if (!id) return;
    const sum = await analyticsService.getOfferingSummary(id).catch(() => null);
    setOfferingSummary(sum);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Institutional Analytics & Reports"
        description="Date-range attendance trends, class section compliance, and subject offering summaries."
        breadcrumbs={[
          { label: 'Campus Admin', href: '/institution' },
          { label: 'Institutional Reports', active: true },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={dateReport.length === 0}
              onClick={() =>
                downloadCsvFile(
                  ['Date', 'Sessions', 'Records', 'Present', 'Late', 'Absent', 'Attendance %'],
                  dateReport.map((d) => [
                    d.date,
                    d.totalSessions,
                    d.totalRecords,
                    d.presentCount,
                    d.lateCount,
                    d.absentCount,
                    d.attendancePercentage,
                  ]),
                  `attendance-report-${startDate}-to-${endDate}.csv`
                )
              }
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={dateReport.length === 0}
              onClick={() =>
                downloadJsonFile(
                  { startDate, endDate, dateReport, classSummary, offeringSummary },
                  `attendance-report-${startDate}-to-${endDate}.json`
                )
              }
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export JSON
            </Button>
          </div>
        }
      />

      <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Input label="Start Date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="w-44">
          <Input label="End Date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <Button variant="primary" size="sm" onClick={loadReports} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Run Report
        </Button>
      </div>

      {isLoading ? (
        <LoadingState message="Calculating attendance analytics..." />
      ) : error ? (
        <ErrorState title="Report error" message={error} onRetry={loadReports} />
      ) : (
        <>
          {/* Class Section & Subject Offering Drilldown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
              <Select
                label="Class Section Summary"
                options={sections.map((s) => ({ value: s.id, label: s.name }))}
                value={selectedSectionId}
                onChange={(e) => handleClassChange(e.target.value)}
              />
              {classSummary ? (
                <div className="grid grid-cols-3 gap-2">
                  <StatDisplay label="Overall %" value={`${classSummary.overallPercentage}%`} />
                  <StatDisplay label="Students" value={classSummary.totalStudents} />
                  <StatDisplay label="Sessions" value={classSummary.totalSessions} />
                </div>
              ) : (
                <p className="text-xs text-text-secondary">Select a class section to view summary.</p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
              <Select
                label="Subject Offering Summary"
                options={offerings.map((o) => ({
                  value: o.id,
                  label: `${o.subject?.name || o.subjectId} (${o.classSection?.name || '—'})`,
                }))}
                value={selectedOfferingId}
                onChange={(e) => handleOfferingChange(e.target.value)}
              />
              {offeringSummary ? (
                <div className="grid grid-cols-3 gap-2">
                  <StatDisplay label="Avg %" value={`${offeringSummary.averageAttendancePercentage}%`} />
                  <StatDisplay label="Enrolled" value={offeringSummary.totalStudentsEnrolled} />
                  <StatDisplay label="Sessions" value={offeringSummary.totalSessions} />
                </div>
              ) : (
                <p className="text-xs text-text-secondary">Select an offering to view summary.</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <SectionHeader title="Daily Attendance Breakdown" subtitle={`${startDate} to ${endDate}`} />
            {dateReport.length === 0 ? (
              <EmptyState title="No attendance records in date range" description="Try expanding the start/end date window." />
            ) : (
              <DataTable
                columns={[
                  { key: 'date', header: 'Date', render: (r) => <span className="font-mono text-xs">{r.date}</span> },
                  { key: 'totalSessions', header: 'Sessions', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.totalSessions}</span> },
                  { key: 'presentCount', header: 'Present', align: 'right', render: (r) => <span className="tabular-nums text-xs text-semantic-success-text font-semibold">{r.presentCount}</span> },
                  { key: 'lateCount', header: 'Late', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.lateCount}</span> },
                  { key: 'absentCount', header: 'Absent', align: 'right', render: (r) => <span className="tabular-nums text-xs text-semantic-danger-text">{r.absentCount}</span> },
                  { key: 'attendancePercentage', header: 'Rate', align: 'right', render: (r) => <span className="tabular-nums font-bold text-xs">{r.attendancePercentage}%</span> },
                ]}
                data={dateReport}
                keyExtractor={(r) => r.date}
                density="compact"
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};

// ============================================================================
// 7. /institution/settings — Campus Settings & Roles Matrix
// ============================================================================

export const InstitutionSettingsPage: React.FC = () => {
  const { activeMembership } = useAuth();
  const institutionId = activeMembership?.institutionId;

  const [institution, setInstitution] = useState<InstitutionItem | null>(null);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [geofenceRadius, setGeofenceRadius] = useState('40');
  const [sessionDuration, setSessionDuration] = useState('45');
  const [thresholdPct, setThresholdPct] = useState('75');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    if (!institutionId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const [inst, rolesData] = await Promise.all([
        institutionsService.getById(institutionId),
        membershipsService.listRoles(),
      ]);
      setInstitution(inst);
      setRoles(rolesData);
      setGeofenceRadius(String(inst.settings?.default_geofence_radius ?? 40));
      setSessionDuration(String(inst.settings?.default_session_duration_minutes ?? 45));
      setThresholdPct(String(inst.settings?.attendance_threshold_percentage ?? 75));
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load campus settings.');
    } finally {
      setIsLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institutionId) return;
    setIsSaving(true);
    setSaveMessage(null);
    setError(null);
    try {
      const updated = await institutionsService.update(institutionId, {
        settings: {
          ...(institution?.settings || {}),
          default_geofence_radius: Number(geofenceRadius),
          default_session_duration_minutes: Number(sessionDuration),
          attendance_threshold_percentage: Number(thresholdPct),
        },
      });
      setInstitution(updated);
      setSaveMessage('Institution settings saved successfully.');
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to update settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Campus Settings & RBAC Roles"
        description="Configure default attendance policies and inspect institutional roles."
        breadcrumbs={[
          { label: 'Campus Admin', href: '/institution' },
          { label: 'Campus Settings', active: true },
        ]}
      />

      {isLoading ? (
        <LoadingState message="Loading campus configuration..." />
      ) : error ? (
        <ErrorState title="Settings error" message={error} onRetry={loadSettings} />
      ) : institution ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleSave} className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-4">
            <SectionHeader
              title="Attendance Policy Defaults"
              subtitle={`${institution.name} (${institution.code})`}
            />

            {saveMessage && (
              <div className="p-2.5 rounded-lg bg-semantic-success-subtle border border-semantic-success-border text-semantic-success-text text-xs font-medium">
                {saveMessage}
              </div>
            )}

            <Input
              label="Default Geofence Radius (meters)"
              type="number"
              value={geofenceRadius}
              onChange={(e) => setGeofenceRadius(e.target.value)}
            />
            <Input
              label="Default Session Duration (minutes)"
              type="number"
              value={sessionDuration}
              onChange={(e) => setSessionDuration(e.target.value)}
            />
            <Input
              label="Minimum Attendance Threshold (%)"
              type="number"
              value={thresholdPct}
              onChange={(e) => setThresholdPct(e.target.value)}
            />

            <div className="pt-2 flex justify-end">
              <Button type="submit" variant="primary" size="sm" isLoading={isSaving} leftIcon={<Save className="w-3.5 h-3.5" />}>
                Save Policy Settings
              </Button>
            </div>
          </form>

          <div className="p-5 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
            <SectionHeader title="Institutional Roles Matrix" subtitle="Fetched from GET /api/v1/roles" />
            <DataTable
              columns={[
                {
                  key: 'name',
                  header: 'Role',
                  render: (r) => (
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                        {r.name}
                      </span>
                      <span className="font-mono text-[10px] text-text-muted">{r.code}</span>
                    </div>
                  ),
                },
                { key: 'perms', header: 'Permissions', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r._count?.permissions ?? '—'}</span> },
                { key: 'members', header: 'Members', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r._count?.memberships ?? '—'}</span> },
              ]}
              data={roles}
              keyExtractor={(r) => r.id}
              density="compact"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};
