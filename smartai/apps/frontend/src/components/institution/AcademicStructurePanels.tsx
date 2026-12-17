import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  CheckCircle2,
  Ban,
  Star,
  AlertCircle,
  Edit3,
} from 'lucide-react';
import {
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
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  academicService,
  DepartmentItem,
  ProgramItem,
  AcademicYearItem,
  SemesterItem,
  ClassSectionItem,
  ClassroomItem,
  DegreeType,
  TermType,
  ClassroomType,
} from '@/services/academic.service';

type StructureTab =
  | 'departments'
  | 'programs'
  | 'years'
  | 'semesters'
  | 'sections'
  | 'classrooms';

export const AcademicStructurePanels: React.FC = () => {
  const [activeTab, setActiveTab] = useState<StructureTab>('departments');

  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [years, setYears] = useState<AcademicYearItem[]>([]);
  const [semesters, setSemesters] = useState<SemesterItem[]>([]);
  const [sections, setSections] = useState<ClassSectionItem[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Shared form fields
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [degreeType, setDegreeType] = useState<DegreeType>('UNDERGRADUATE');
  const [durationYears, setDurationYears] = useState('4');
  const [totalSemesters, setTotalSemesters] = useState('8');
  const [semesterNumber, setSemesterNumber] = useState('1');
  const [term, setTerm] = useState<TermType>('ODD');
  const [startDate, setStartDate] = useState('2026-08-01');
  const [endDate, setEndDate] = useState('2026-12-20');
  const [capacity, setCapacity] = useState('60');
  const [building, setBuilding] = useState('');
  const [latitude, setLatitude] = useState('12.9716');
  const [longitude, setLongitude] = useState('77.5946');
  const [geofenceRadius, setGeofenceRadius] = useState('40');
  const [classroomType, setClassroomType] = useState<ClassroomType>('LECTURE_HALL');

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [deptRes, progRes, yearRes, semRes, secRes, roomRes] =
        await Promise.all([
          academicService.listDepartments({ limit: 100 }),
          academicService.listPrograms({ limit: 100 }),
          academicService.listAcademicYears({ limit: 100 }),
          academicService.listSemesters({ limit: 100 }),
          academicService.listClassSections({ limit: 100 }),
          academicService.listClassrooms({ limit: 100 }),
        ]);

      setDepartments(deptRes.items);
      setPrograms(progRes.items);
      setYears(yearRes.items);
      setSemesters(semRes.items);
      setSections(secRes.items);
      setClassrooms(roomRes.items);

      if (!departmentId && deptRes.items[0]) setDepartmentId(deptRes.items[0].id);
      if (!programId && progRes.items[0]) setProgramId(progRes.items[0].id);
      if (!academicYearId && yearRes.items[0]) setAcademicYearId(yearRes.items[0].id);
      if (!semesterId && semRes.items[0]) setSemesterId(semRes.items[0].id);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load academic structure.');
    } finally {
      setIsLoading(false);
    }
  }, [departmentId, programId, academicYearId, semesterId]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setDescription('');
    setBuilding('');
    setCapacity('60');
    setLatitude('12.9716');
    setLongitude('77.5946');
    setGeofenceRadius('40');
    setFormError(null);
    if (!departmentId && departments[0]) setDepartmentId(departments[0].id);
    if (!programId && programs[0]) setProgramId(programs[0].id);
    if (!academicYearId && years[0]) setAcademicYearId(years[0].id);
    if (!semesterId && semesters[0]) setSemesterId(semesters[0].id);
    setModalOpen(true);
  };

  const openEditDepartment = (item: DepartmentItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCode(item.code);
    setDescription(item.description || '');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditProgram = (item: ProgramItem) => {
    setEditingId(item.id);
    setDepartmentId(item.departmentId);
    setName(item.name);
    setCode(item.code);
    setDegreeType(item.degreeType);
    setDurationYears(String(item.durationYears));
    setTotalSemesters(String(item.totalSemesters));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditYear = (item: AcademicYearItem) => {
    setEditingId(item.id);
    setName(item.name);
    setStartDate(item.startDate.slice(0, 10));
    setEndDate(item.endDate.slice(0, 10));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditSemester = (item: SemesterItem) => {
    setEditingId(item.id);
    setProgramId(item.programId);
    setAcademicYearId(item.academicYearId);
    setName(item.name);
    setSemesterNumber(String(item.semesterNumber));
    setTerm(item.term);
    setStartDate(item.startDate.slice(0, 10));
    setEndDate(item.endDate.slice(0, 10));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditSection = (item: ClassSectionItem) => {
    setEditingId(item.id);
    setSemesterId(item.semesterId);
    setName(item.name);
    setCode(item.code || '');
    setCapacity(String(item.capacity));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditClassroom = (item: ClassroomItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCode(item.code);
    setBuilding(item.building || '');
    setClassroomType(item.type);
    setLatitude(String(item.latitude));
    setLongitude(String(item.longitude));
    setGeofenceRadius(String(item.geofenceRadius));
    setCapacity(String(item.capacity));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (editingId) {
        if (activeTab === 'departments') {
          await academicService.updateDepartment(editingId, {
            name: name.trim(),
            code: code.trim().toUpperCase(),
            description: description.trim() || null,
          });
        } else if (activeTab === 'programs') {
          await academicService.updateProgram(editingId, {
            departmentId,
            name: name.trim(),
            code: code.trim().toUpperCase(),
            degreeType,
            durationYears: Number(durationYears),
            totalSemesters: Number(totalSemesters),
          });
        } else if (activeTab === 'years') {
          await academicService.updateAcademicYear(editingId, {
            name: name.trim(),
            startDate,
            endDate,
          });
        } else if (activeTab === 'semesters') {
          await academicService.updateSemester(editingId, {
            name: name.trim(),
            semesterNumber: Number(semesterNumber),
            term,
            startDate,
            endDate,
          });
        } else if (activeTab === 'sections') {
          await academicService.updateClassSection(editingId, {
            name: name.trim(),
            code: code.trim() ? code.trim().toUpperCase() : null,
            capacity: Number(capacity),
          });
        } else if (activeTab === 'classrooms') {
          await academicService.updateClassroom(editingId, {
            name: name.trim(),
            code: code.trim().toUpperCase(),
            building: building.trim() || null,
            capacity: Number(capacity),
            latitude: Number(latitude),
            longitude: Number(longitude),
            geofenceRadius: Number(geofenceRadius),
            type: classroomType,
          });
        }
      } else if (activeTab === 'departments') {
        await academicService.createDepartment({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          ...(description.trim() ? { description: description.trim() } : {}),
        });
      } else if (activeTab === 'programs') {
        await academicService.createProgram({
          departmentId,
          name: name.trim(),
          code: code.trim().toUpperCase(),
          degreeType,
          durationYears: Number(durationYears),
          totalSemesters: Number(totalSemesters),
        });
      } else if (activeTab === 'years') {
        await academicService.createAcademicYear({
          name: name.trim(),
          startDate,
          endDate,
        });
      } else if (activeTab === 'semesters') {
        await academicService.createSemester({
          programId,
          academicYearId,
          name: name.trim(),
          semesterNumber: Number(semesterNumber),
          term,
          startDate,
          endDate,
        });
      } else if (activeTab === 'sections') {
        await academicService.createClassSection({
          semesterId,
          name: name.trim(),
          ...(code.trim() ? { code: code.trim().toUpperCase() } : {}),
          capacity: Number(capacity),
        });
      } else if (activeTab === 'classrooms') {
        await academicService.createClassroom({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          ...(building.trim() ? { building: building.trim() } : {}),
          capacity: Number(capacity),
          latitude: Number(latitude),
          longitude: Number(longitude),
          geofenceRadius: Number(geofenceRadius),
          type: classroomType,
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to create record.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabs: Array<{ id: StructureTab; label: string; count: number }> = [
    { id: 'departments', label: 'Departments', count: departments.length },
    { id: 'programs', label: 'Programs', count: programs.length },
    { id: 'years', label: 'Academic Years', count: years.length },
    { id: 'semesters', label: 'Semesters', count: semesters.length },
    { id: 'sections', label: 'Class Sections', count: sections.length },
    { id: 'classrooms', label: 'Classrooms', count: classrooms.length },
  ];

  const renderTabContent = () => {
    if (isLoading) return <LoadingState message="Loading academic structure..." />;
    if (error) return <ErrorState title="Load failed" message={error} onRetry={loadAll} />;

    if (activeTab === 'departments') {
      const cols: Column<DepartmentItem>[] = [
        { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.code}</span> },
        { key: 'name', header: 'Department Name', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
        { key: 'programs', header: 'Programs', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r._count?.programs ?? 0}</span> },
        { key: 'isActive', header: 'Status', render: (r) => <Badge variant={r.isActive ? 'success' : 'default'} size="sm" dot>{r.isActive ? 'ACTIVE' : 'ARCHIVED'}</Badge> },
        {
          key: 'actions',
          header: 'Action',
          align: 'right',
          render: (r) => (
            <div className="flex items-center justify-end gap-1.5">
              <Button variant="outline" size="xs" onClick={() => openEditDepartment(r)} leftIcon={<Edit3 className="w-3 h-3" />}>
                Edit
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={async () => {
                  await academicService.updateDepartment(r.id, { isActive: !r.isActive });
                  loadAll();
                }}
                leftIcon={r.isActive ? <Ban className="w-3 h-3 text-semantic-danger" /> : <CheckCircle2 className="w-3 h-3 text-semantic-success" />}
              >
                {r.isActive ? 'Archive' : 'Activate'}
              </Button>
            </div>
          ),
        },
      ];
      return departments.length === 0 ? (
        <EmptyState title="No departments" description="Create your first academic department." actionLabel="Add Department" onAction={openCreateModal} />
      ) : (
        <DataTable columns={cols} data={departments} keyExtractor={(r) => r.id} density="compact" />
      );
    }

    if (activeTab === 'programs') {
      const cols: Column<ProgramItem>[] = [
        { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.code}</span> },
        { key: 'name', header: 'Program', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
        { key: 'degreeType', header: 'Level', render: (r) => <Badge variant="outline" size="sm">{r.degreeType}</Badge> },
        { key: 'duration', header: 'Duration', render: (r) => <span className="text-xs">{r.durationYears}y / {r.totalSemesters} sems</span> },
        { key: 'isActive', header: 'Status', render: (r) => <Badge variant={r.isActive ? 'success' : 'default'} size="sm" dot>{r.isActive ? 'ACTIVE' : 'ARCHIVED'}</Badge> },
        {
          key: 'actions',
          header: 'Action',
          align: 'right',
          render: (r) => (
            <div className="flex items-center justify-end gap-1.5">
              <Button variant="outline" size="xs" onClick={() => openEditProgram(r)} leftIcon={<Edit3 className="w-3 h-3" />}>
                Edit
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={async () => {
                  await academicService.updateProgram(r.id, { isActive: !r.isActive });
                  loadAll();
                }}
              >
                {r.isActive ? 'Archive' : 'Activate'}
              </Button>
            </div>
          ),
        },
      ];
      return programs.length === 0 ? (
        <EmptyState title="No programs" description="Create a degree program under a department." actionLabel="Add Program" onAction={openCreateModal} />
      ) : (
        <DataTable columns={cols} data={programs} keyExtractor={(r) => r.id} density="compact" />
      );
    }

    if (activeTab === 'years') {
      const cols: Column<AcademicYearItem>[] = [
        { key: 'name', header: 'Academic Year', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
        { key: 'dates', header: 'Duration', render: (r) => <span className="font-mono text-xs text-text-secondary">{r.startDate.slice(0, 10)} → {r.endDate.slice(0, 10)}</span> },
        { key: 'isCurrent', header: 'Current', render: (r) => r.isCurrent ? <Badge variant="primary" size="sm" dot>CURRENT</Badge> : <span className="text-xs text-text-muted">—</span> },
        {
          key: 'actions',
          header: 'Action',
          align: 'right',
          render: (r) => (
            <div className="flex items-center justify-end gap-1.5">
              {!r.isCurrent && (
                <Button
                  variant="outline"
                  size="xs"
                  leftIcon={<Star className="w-3 h-3 text-primary" />}
                  onClick={async () => {
                    await academicService.setCurrentAcademicYear(r.id);
                    loadAll();
                  }}
                >
                  Set Current
                </Button>
              )}
              <Button variant="outline" size="xs" onClick={() => openEditYear(r)} leftIcon={<Edit3 className="w-3 h-3" />}>
                Edit
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={async () => {
                  await academicService.updateAcademicYear(r.id, { isActive: !r.isActive });
                  loadAll();
                }}
              >
                {r.isActive ? 'Archive' : 'Activate'}
              </Button>
            </div>
          ),
        },
      ];
      return years.length === 0 ? (
        <EmptyState title="No academic years" description="Create an academic year (e.g. 2026-27)." actionLabel="Add Academic Year" onAction={openCreateModal} />
      ) : (
        <DataTable columns={cols} data={years} keyExtractor={(r) => r.id} density="compact" />
      );
    }

    if (activeTab === 'semesters') {
      const cols: Column<SemesterItem>[] = [
        { key: 'name', header: 'Semester', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
        { key: 'number', header: '#', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.semesterNumber}</span> },
        { key: 'term', header: 'Term', render: (r) => <Badge variant="outline" size="sm">{r.term}</Badge> },
        { key: 'dates', header: 'Window', render: (r) => <span className="font-mono text-xs text-text-secondary">{r.startDate.slice(0, 10)} → {r.endDate.slice(0, 10)}</span> },
        {
          key: 'actions',
          header: 'Action',
          align: 'right',
          render: (r) => (
            <div className="flex items-center justify-end gap-1.5">
              <Button variant="outline" size="xs" onClick={() => openEditSemester(r)} leftIcon={<Edit3 className="w-3 h-3" />}>
                Edit
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={async () => {
                  await academicService.updateSemester(r.id, { isActive: !r.isActive });
                  loadAll();
                }}
              >
                {r.isActive ? 'Archive' : 'Activate'}
              </Button>
            </div>
          ),
        },
      ];
      return semesters.length === 0 ? (
        <EmptyState title="No semesters" description="Create a semester linked to a program and academic year." actionLabel="Add Semester" onAction={openCreateModal} />
      ) : (
        <DataTable columns={cols} data={semesters} keyExtractor={(r) => r.id} density="compact" />
      );
    }

    if (activeTab === 'sections') {
      const cols: Column<ClassSectionItem>[] = [
        { key: 'name', header: 'Section Name', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
        { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.code || '—'}</span> },
        { key: 'capacity', header: 'Capacity', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.capacity}</span> },
        { key: 'isActive', header: 'Status', render: (r) => <Badge variant={r.isActive ? 'success' : 'default'} size="sm" dot>{r.isActive ? 'ACTIVE' : 'ARCHIVED'}</Badge> },
        {
          key: 'actions',
          header: 'Action',
          align: 'right',
          render: (r) => (
            <div className="flex items-center justify-end gap-1.5">
              <Button variant="outline" size="xs" onClick={() => openEditSection(r)} leftIcon={<Edit3 className="w-3 h-3" />}>
                Edit
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={async () => {
                  await academicService.updateClassSection(r.id, { isActive: !r.isActive });
                  loadAll();
                }}
              >
                {r.isActive ? 'Archive' : 'Activate'}
              </Button>
            </div>
          ),
        },
      ];
      return sections.length === 0 ? (
        <EmptyState title="No class sections" description="Create a class section inside a semester." actionLabel="Add Class Section" onAction={openCreateModal} />
      ) : (
        <DataTable columns={cols} data={sections} keyExtractor={(r) => r.id} density="compact" />
      );
    }

    const roomCols: Column<ClassroomItem>[] = [
      { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.code}</span> },
      { key: 'name', header: 'Classroom', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
      { key: 'type', header: 'Type', render: (r) => <Badge variant="outline" size="sm">{r.type}</Badge> },
      { key: 'geofence', header: 'Geofence', render: (r) => <span className="font-mono text-xs text-text-secondary">{r.geofenceRadius}m @ ({r.latitude.toFixed(4)}, {r.longitude.toFixed(4)})</span> },
      { key: 'capacity', header: 'Cap.', align: 'right', render: (r) => <span className="tabular-nums text-xs">{r.capacity}</span> },
      {
        key: 'actions',
        header: 'Action',
        align: 'right',
        render: (r) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button variant="outline" size="xs" onClick={() => openEditClassroom(r)} leftIcon={<Edit3 className="w-3 h-3" />}>
              Edit
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={async () => {
                await academicService.updateClassroom(r.id, { isActive: !r.isActive });
                loadAll();
              }}
            >
              {r.isActive ? 'Archive' : 'Activate'}
            </Button>
          </div>
        ),
      },
    ];
    return classrooms.length === 0 ? (
      <EmptyState title="No classrooms" description="Create a classroom with GPS coordinates and geofence radius." actionLabel="Add Classroom" onAction={openCreateModal} />
    ) : (
      <DataTable columns={roomCols} data={classrooms} keyExtractor={(r) => r.id} density="compact" />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-surface border border-border p-1 rounded-lg shadow-subtle">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === t.id
                  ? 'bg-primary text-white shadow-subtle'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-subtle'
              }`}
            >
              <span>{t.label}</span>
              <span className={`text-[10px] px-1.5 rounded-full ${activeTab === t.id ? 'bg-white/20 text-white' : 'bg-surface-subtle text-text-muted'}`}>
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadAll} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal} leftIcon={<Plus className="w-3.5 h-3.5" />}>
            Create {tabs.find((t) => t.id === activeTab)?.label.slice(0, -1) || 'Item'}
          </Button>
        </div>
      </div>

      {renderTabContent()}

      <Dialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Edit' : 'Create'} ${tabs.find((t) => t.id === activeTab)?.label}`}
        maxWidth="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="academic-create-form" variant="primary" size="sm" isLoading={isSubmitting}>
              {editingId ? 'Save Changes' : 'Create'}
            </Button>
          </>
        }
      >
        <form id="academic-create-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}

          {activeTab === 'programs' && (
            <Select
              label="Department *"
              options={departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            />
          )}

          {activeTab === 'semesters' && !editingId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Program *"
                options={programs.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
              />
              <Select
                label="Academic Year *"
                options={years.map((y) => ({ value: y.id, label: y.name }))}
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
              />
            </div>
          )}

          {activeTab === 'sections' && !editingId && (
            <Select
              label="Semester *"
              options={semesters.map((s) => ({ value: s.id, label: `${s.name} (Sem ${s.semesterNumber})` }))}
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
            />
          )}

          <Input label="Name *" value={name} onChange={(e) => setName(e.target.value)} required />

          {(activeTab === 'departments' || activeTab === 'programs' || activeTab === 'sections' || activeTab === 'classrooms') && (
            <Input
              label={activeTab === 'sections' ? 'Code (Optional)' : 'Code *'}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              required={activeTab !== 'sections'}
            />
          )}

          {activeTab === 'departments' && (
            <Input label="Description (Optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
          )}

          {activeTab === 'programs' && (
            <div className="grid grid-cols-3 gap-2">
              <Select
                label="Degree"
                options={[
                  { value: 'UNDERGRADUATE', label: 'Undergraduate' },
                  { value: 'POSTGRADUATE', label: 'Postgraduate' },
                  { value: 'DIPLOMA', label: 'Diploma' },
                  { value: 'DOCTORATE', label: 'Doctorate' },
                ]}
                value={degreeType}
                onChange={(e) => setDegreeType(e.target.value as DegreeType)}
              />
              <Input label="Years" type="number" value={durationYears} onChange={(e) => setDurationYears(e.target.value)} />
              <Input label="Semesters" type="number" value={totalSemesters} onChange={(e) => setTotalSemesters(e.target.value)} />
            </div>
          )}

          {(activeTab === 'years' || activeTab === 'semesters') && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Start Date *" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              <Input label="End Date *" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
          )}

          {activeTab === 'semesters' && !editingId && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Semester #" type="number" value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} />
              <Select
                label="Term"
                options={[
                  { value: 'ODD', label: 'ODD' },
                  { value: 'EVEN', label: 'EVEN' },
                  { value: 'SUMMER', label: 'SUMMER' },
                ]}
                value={term}
                onChange={(e) => setTerm(e.target.value as TermType)}
              />
            </div>
          )}

          {activeTab === 'sections' && !editingId && (
            <Input label="Capacity" type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          )}

          {activeTab === 'classrooms' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Building" value={building} onChange={(e) => setBuilding(e.target.value)} />
                <Select
                  label="Room Type"
                  options={[
                    { value: 'LECTURE_HALL', label: 'Lecture Hall' },
                    { value: 'LABORATORY', label: 'Laboratory' },
                    { value: 'SEMINAR_HALL', label: 'Seminar Hall' },
                    { value: 'AUDITORIUM', label: 'Auditorium' },
                  ]}
                  value={classroomType}
                  onChange={(e) => setClassroomType(e.target.value as ClassroomType)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Latitude *" type="number" step="any" value={latitude} onChange={(e) => setLatitude(e.target.value)} required />
                <Input label="Longitude *" type="number" step="any" value={longitude} onChange={(e) => setLongitude(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Geofence Radius (m)" type="number" value={geofenceRadius} onChange={(e) => setGeofenceRadius(e.target.value)} />
                <Input label="Capacity" type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              </div>
            </>
          )}
        </form>
      </Dialog>
    </div>
  );
};
