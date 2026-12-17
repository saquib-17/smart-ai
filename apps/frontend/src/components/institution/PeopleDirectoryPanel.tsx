import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Ban,
  AlertCircle,
  UserPlus,
  Shield,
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
  membershipsService,
  InstitutionMemberItem,
  RoleItem,
} from '@/services/memberships.service';
import { academicService, ClassSectionItem } from '@/services/academic.service';
import {
  academicRelationshipsService,
  StudentEnrollmentItem,
} from '@/services/academicRelationships.service';

export interface PeopleDirectoryPanelProps {
  defaultRoleCode: 'TEACHER' | 'STUDENT';
  includeEnrollments?: boolean;
}

export const PeopleDirectoryPanel: React.FC<PeopleDirectoryPanelProps> = ({
  defaultRoleCode,
  includeEnrollments = false,
}) => {
  const [subTab, setSubTab] = useState<'members' | 'enrollments'>('members');

  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [members, setMembers] = useState<InstitutionMemberItem[]>([]);
  const [allStudentMembers, setAllStudentMembers] = useState<InstitutionMemberItem[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollmentItem[]>([]);
  const [sections, setSections] = useState<ClassSectionItem[]>([]);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add Member modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [onboardMode, setOnboardMode] = useState<'existing' | 'new'>('existing');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [memberNumber, setMemberNumber] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Enroll Student modal state
  const [isEnrollOpen, setIsEnrollOpen] = useState(false);
  const [enrollMembershipId, setEnrollMembershipId] = useState('');
  const [enrollSectionId, setEnrollSectionId] = useState('');
  const [enrollRollNumber, setEnrollRollNumber] = useState('');

  // Change Role modal state
  const [roleTarget, setRoleTarget] = useState<InstitutionMemberItem | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState('');

  const loadDirectory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const rolesData = await membershipsService.listRoles();
      setRoles(rolesData);
      const targetRole = rolesData.find((r) => r.code === defaultRoleCode);

      const memRes = await membershipsService.listMemberships({
        page,
        limit: 15,
        search,
        ...(targetRole ? { roleId: targetRole.id } : {}),
      });
      setMembers(memRes.items);
      setTotalPages(memRes.pagination.totalPages);

      if (includeEnrollments) {
        const [enrollRes, secRes, allStuRes] = await Promise.all([
          academicRelationshipsService.listStudentEnrollments({ page: 1, limit: 50, search }),
          academicService.listClassSections({ limit: 100 }),
          membershipsService.listMemberships({
            page: 1,
            limit: 100,
            status: 'ACTIVE',
            ...(targetRole ? { roleId: targetRole.id } : {}),
          }),
        ]);
        setEnrollments(enrollRes.items);
        setSections(secRes.items);
        setAllStudentMembers(allStuRes.items);
        if (!enrollMembershipId && allStuRes.items[0]) setEnrollMembershipId(allStuRes.items[0].id);
        if (!enrollSectionId && secRes.items[0]) setEnrollSectionId(secRes.items[0].id);
      }
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load directory.');
    } finally {
      setIsLoading(false);
    }
  }, [defaultRoleCode, includeEnrollments, page, search, enrollMembershipId, enrollSectionId]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const targetRole = roles.find((r) => r.code === defaultRoleCode);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRole) {
      setFormError(`Role ${defaultRoleCode} not found in this institution.`);
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (onboardMode === 'existing') {
        await membershipsService.createMembership({
          email: email.trim(),
          roleId: targetRole.id,
          ...(memberNumber.trim() ? { memberNumber: memberNumber.trim() } : {}),
          status: 'ACTIVE',
        });
      } else {
        await membershipsService.registerAndAddMember({
          email: email.trim(),
          password,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          roleId: targetRole.id,
          ...(memberNumber.trim() ? { memberNumber: memberNumber.trim() } : {}),
        });
      }
      setIsAddOpen(false);
      setEmail('');
      setPassword('');
      setFirstName('');
      setLastName('');
      setMemberNumber('');
      await loadDirectory();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to onboard member.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);
    try {
      await academicRelationshipsService.createStudentEnrollment({
        studentMembershipId: enrollMembershipId,
        classSectionId: enrollSectionId,
        rollNumber: enrollRollNumber.trim(),
      });
      setIsEnrollOpen(false);
      setEnrollRollNumber('');
      await loadDirectory();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to enroll student.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTarget || !selectedRoleId) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      await membershipsService.changeRole(roleTarget.id, selectedRoleId);
      setRoleTarget(null);
      await loadDirectory();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to change member role.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const memberCols: Column<InstitutionMemberItem>[] = [
    {
      key: 'user',
      header: defaultRoleCode === 'TEACHER' ? 'Faculty Member' : 'Student',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-xs text-text-primary">
            {r.user.firstName} {r.user.lastName}
          </span>
          <span className="text-[11px] text-text-secondary font-mono">{r.user.email}</span>
        </div>
      ),
    },
    {
      key: 'memberNumber',
      header: 'Member #',
      render: (r) => (
        <span className="font-mono text-xs text-text-secondary">{r.memberNumber || '—'}</span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (r) => <Badge variant="outline" size="sm">{r.role.name}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={r.status === 'ACTIVE' ? 'success' : r.status === 'PENDING' ? 'warning' : 'danger'}
          size="sm"
          dot
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Controls',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {r.status === 'PENDING' && (
            <Button
              variant="outline"
              size="xs"
              onClick={async () => {
                await membershipsService.activate(r.id);
                loadDirectory();
              }}
              leftIcon={<CheckCircle2 className="w-3 h-3 text-semantic-success" />}
            >
              Activate
            </Button>
          )}
          {r.status === 'ACTIVE' && (
            <Button
              variant="outline"
              size="xs"
              onClick={async () => {
                await membershipsService.suspend(r.id);
                loadDirectory();
              }}
              leftIcon={<Ban className="w-3 h-3 text-semantic-danger" />}
            >
              Suspend
            </Button>
          )}
          {r.status === 'SUSPENDED' && (
            <Button
              variant="outline"
              size="xs"
              onClick={async () => {
                await membershipsService.reactivate(r.id);
                loadDirectory();
              }}
              leftIcon={<CheckCircle2 className="w-3 h-3 text-semantic-success" />}
            >
              Reactivate
            </Button>
          )}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setRoleTarget(r);
              setSelectedRoleId(r.role.id);
              setFormError(null);
            }}
            leftIcon={<Shield className="w-3 h-3 text-primary" />}
          >
            Role
          </Button>
        </div>
      ),
    },
  ];

  const enrollmentCols: Column<StudentEnrollmentItem>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-xs">
            {r.studentMembership?.user
              ? `${r.studentMembership.user.firstName} ${r.studentMembership.user.lastName}`
              : r.studentMembershipId}
          </span>
          <span className="font-mono text-[11px] text-text-secondary">
            Roll: {r.rollNumber}
          </span>
        </div>
      ),
    },
    {
      key: 'section',
      header: 'Class Section',
      render: (r) => (
        <span className="text-xs font-medium">
          {r.classSection?.name || r.classSectionId}
        </span>
      ),
    },
    {
      key: 'semester',
      header: 'Semester',
      render: (r) => <span className="text-xs text-text-secondary">{r.semester?.name || '—'}</span>,
    },
    {
      key: 'status',
      header: 'Enrollment',
      render: (r) => (
        <Badge variant={r.status === 'ACTIVE' ? 'success' : 'default'} size="sm" dot>
          {r.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[240px]">
          {includeEnrollments && (
            <div className="flex items-center gap-1 bg-surface-subtle border border-border p-1 rounded-md">
              <button
                type="button"
                onClick={() => setSubTab('members')}
                className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                  subTab === 'members' ? 'bg-primary text-white' : 'text-text-secondary'
                }`}
              >
                Members ({members.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('enrollments')}
                className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                  subTab === 'enrollments' ? 'bg-primary text-white' : 'text-text-secondary'
                }`}
              >
                Enrollments ({enrollments.length})
              </button>
            </div>
          )}

          <div className="flex-1 max-w-sm">
            <Input
              placeholder="Search by name, email, or member #..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadDirectory} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
          {includeEnrollments && subTab === 'enrollments' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setFormError(null);
                setIsEnrollOpen(true);
              }}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Enroll Student
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setFormError(null);
                setIsAddOpen(true);
              }}
              leftIcon={<UserPlus className="w-3.5 h-3.5" />}
            >
              Add {defaultRoleCode === 'TEACHER' ? 'Faculty' : 'Student'}
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading institutional directory..." />
      ) : error ? (
        <ErrorState title="Unable to load directory" message={error} onRetry={loadDirectory} />
      ) : subTab === 'enrollments' && includeEnrollments ? (
        enrollments.length === 0 ? (
          <EmptyState
            title="No student enrollments"
            description="Enroll active student members into a class section."
            actionLabel="Enroll Student"
            onAction={() => setIsEnrollOpen(true)}
          />
        ) : (
          <DataTable columns={enrollmentCols} data={enrollments} keyExtractor={(r) => r.id} density="compact" />
        )
      ) : members.length === 0 ? (
        <EmptyState
          title={`No ${defaultRoleCode.toLowerCase()} memberships`}
          description="Onboard an existing user by email or register a new account into this institution."
          actionLabel={`Add ${defaultRoleCode === 'TEACHER' ? 'Faculty' : 'Student'}`}
          onAction={() => setIsAddOpen(true)}
        />
      ) : (
        <DataTable
          columns={memberCols}
          data={members}
          keyExtractor={(r) => r.id}
          currentPage={page}
          totalPages={totalPages}
          onPageChange={setPage}
          density="compact"
        />
      )}

      {/* Onboard Member Modal */}
      <Dialog
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title={`Onboard ${defaultRoleCode === 'TEACHER' ? 'Faculty Member' : 'Student'}`}
        description={`Assigns role ${targetRole?.name || defaultRoleCode} in the active institution`}
        maxWidth="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button type="submit" form="add-member-form" variant="primary" size="sm" isLoading={isSubmitting}>
              Add Membership
            </Button>
          </>
        }
      >
        <form id="add-member-form" onSubmit={handleAddMember} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-surface-subtle border border-border">
            <button
              type="button"
              onClick={() => setOnboardMode('existing')}
              className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                onboardMode === 'existing' ? 'bg-surface text-primary shadow-subtle' : 'text-text-secondary'
              }`}
            >
              Existing User Email
            </button>
            <button
              type="button"
              onClick={() => setOnboardMode('new')}
              className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                onboardMode === 'new' ? 'bg-surface text-primary shadow-subtle' : 'text-text-secondary'
              }`}
            >
              Register New Account
            </button>
          </div>

          {onboardMode === 'new' && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name *" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
              <Input label="Last Name *" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            </div>
          )}

          <Input label="Email Address *" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

          {onboardMode === 'new' && (
            <Input
              label="Initial Password *"
              type="password"
              helperText="Min 8 chars, 1 upper, 1 lower, 1 number"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}

          <Input
            label="Member Number (Optional)"
            placeholder={defaultRoleCode === 'TEACHER' ? 'FAC-2026-01' : 'STU-2026-01'}
            value={memberNumber}
            onChange={(e) => setMemberNumber(e.target.value)}
          />
        </form>
      </Dialog>

      {/* Enroll Student Modal */}
      {includeEnrollments && (
        <Dialog
          isOpen={isEnrollOpen}
          onClose={() => setIsEnrollOpen(false)}
          title="Enroll Student in Class Section"
          maxWidth="sm"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setIsEnrollOpen(false)}>Cancel</Button>
              <Button type="submit" form="enroll-student-form" variant="primary" size="sm" isLoading={isSubmitting}>
                Enroll
              </Button>
            </>
          }
        >
          <form id="enroll-student-form" onSubmit={handleEnrollStudent} className="flex flex-col gap-3">
            {formError && (
              <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
                <span>{formError}</span>
              </div>
            )}
            <Select
              label="Student Member *"
              options={allStudentMembers.map((m) => ({
                value: m.id,
                label: `${m.user.firstName} ${m.user.lastName} (${m.user.email})`,
              }))}
              value={enrollMembershipId}
              onChange={(e) => setEnrollMembershipId(e.target.value)}
            />
            <Select
              label="Class Section *"
              options={sections.map((s) => ({ value: s.id, label: s.name }))}
              value={enrollSectionId}
              onChange={(e) => setEnrollSectionId(e.target.value)}
            />
            <Input
              label="Roll Number *"
              placeholder="e.g. CS2026-042"
              value={enrollRollNumber}
              onChange={(e) => setEnrollRollNumber(e.target.value)}
              required
            />
          </form>
        </Dialog>
      )}

      {/* Change Role Modal */}
      <Dialog
        isOpen={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title="Change Membership Role"
        description={
          roleTarget
            ? `${roleTarget.user.firstName} ${roleTarget.user.lastName} (${roleTarget.user.email})`
            : undefined
        }
        maxWidth="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setRoleTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="change-role-form"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              Update Role
            </Button>
          </>
        }
      >
        <form id="change-role-form" onSubmit={handleChangeRole} className="flex flex-col gap-3">
          {formError && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{formError}</span>
            </div>
          )}
          <Select
            label="Assigned Institutional Role *"
            options={roles
              .filter((r) => r.code !== 'SUPER_ADMIN')
              .map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }))}
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
          />
        </form>
      </Dialog>
    </div>
  );
};
