import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Activity,
  FileText,
  Settings,
  Plus,
  Search,
  Edit3,
  CheckCircle2,
  Ban,
  BarChart3,
  RefreshCw,
  Server,
  Cpu,
  ShieldCheck,
  Eye,
  Download,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Badge,
  DataTable,
  Column,
  Input,
  Select,
  LoadingState,
  EmptyState,
  ErrorState,
  Dialog,
  StatDisplay,
  SectionHeader,
} from '@/components/ui';
import { apiRequest, ApiError } from '@/lib/api';
import { downloadJsonFile } from '@/lib/utils';
import {
  institutionsService,
  InstitutionItem,
  InstitutionStats,
} from '@/services/institutions.service';
import {
  auditService,
  AuditLogItem,
  AuditActionType,
} from '@/services/audit.service';
import { systemService, BackendHealthStatus } from '@/services/system.service';
import {
  CreateInstitutionDialog,
  EditInstitutionDialog,
  InstitutionStatusDialog,
} from '@/components/super-admin/InstitutionModals';

// ============================================================================
// 1. /super-admin/institutions — Institutions Directory & Lifecycle Management
// ============================================================================

export const SuperAdminInstitutionsPage: React.FC = () => {
  const [items, setItems] = useState<InstitutionItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<InstitutionItem | null>(null);
  const [statusTarget, setStatusTarget] = useState<InstitutionItem | null>(null);

  const [statsTarget, setStatsTarget] = useState<InstitutionItem | null>(null);
  const [statsData, setStatsData] = useState<InstitutionStats | null>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  const fetchInstitutions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await institutionsService.list({
        page,
        limit: 10,
        search,
        ...(statusFilter === 'ALL' ? {} : { isActive: statusFilter === 'ACTIVE' }),
      });
      setItems(res.items);
      setTotalPages(res.pagination.totalPages);
      setTotalCount(res.pagination.total);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to load institutions.');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchInstitutions();
  }, [fetchInstitutions]);

  const handleOpenStats = async (inst: InstitutionItem) => {
    setStatsTarget(inst);
    setStatsData(null);
    setStatsError(null);
    setIsStatsLoading(true);
    try {
      const stats = await institutionsService.getStats(inst.id);
      setStatsData(stats);
    } catch (err: unknown) {
      setStatsError(err instanceof ApiError ? err.message : 'Unable to load institution stats.');
    } finally {
      setIsStatsLoading(false);
    }
  };

  const columns: Column<InstitutionItem>[] = [
    {
      key: 'name',
      header: 'Institution',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-text-primary text-xs">{row.name}</span>
          <span className="text-[11px] font-mono text-text-secondary">
            {row.slug} {row.emailDomain ? `• ${row.emailDomain}` : ''}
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
      key: 'location',
      header: 'Location',
      render: (row) => (
        <span className="text-xs text-text-secondary">
          {[row.city, row.state, row.country].filter(Boolean).join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'memberships',
      header: 'Memberships',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums font-medium text-xs">
          {(row._count?.memberships ?? 0).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.isActive ? 'success' : 'danger'} size="sm" dot>
          {row.isActive ? 'ACTIVE' : 'SUSPENDED'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => handleOpenStats(row)}
            leftIcon={<BarChart3 className="w-3 h-3" />}
          >
            Stats
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={() => setEditTarget(row)}
            leftIcon={<Edit3 className="w-3 h-3" />}
          >
            Edit
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={() => setStatusTarget(row)}
            leftIcon={
              row.isActive ? (
                <Ban className="w-3 h-3 text-semantic-danger" />
              ) : (
                <CheckCircle2 className="w-3 h-3 text-semantic-success" />
              )
            }
          >
            {row.isActive ? 'Suspend' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Institutions Directory & Provisioning"
        description="Provision new institutional tenants, edit tenant profiles, and enforce platform suspension."
        breadcrumbs={[
          { label: 'Platform Hub', href: '/super-admin' },
          { label: 'Institutions', active: true },
        ]}
        badge={<Badge variant="primary" size="md">{totalCount} Total</Badge>}
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Provision Institution
          </Button>
        }
      />

      {/* Filter Bar */}
      <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex-1 max-w-md">
          <Input
            placeholder="Search by institution name, code, or slug..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="w-44">
            <Select
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active Only' },
                { value: 'SUSPENDED', label: 'Suspended Only' },
              ]}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED');
                setPage(1);
              }}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchInstitutions}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading institutions directory..." />
      ) : error ? (
        <ErrorState title="Failed to load institutions" message={error} onRetry={fetchInstitutions} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No matching institutions"
          description="No institutions matched your current search or status filter."
          actionLabel="Provision Institution"
          onAction={() => setIsCreateOpen(true)}
        />
      ) : (
        <DataTable
          columns={columns}
          data={items}
          keyExtractor={(row) => row.id}
          currentPage={page}
          totalPages={totalPages}
          onPageChange={setPage}
        />
      )}

      <CreateInstitutionDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => {
          setPage(1);
          fetchInstitutions();
        }}
      />

      <EditInstitutionDialog
        institution={editTarget}
        onClose={() => setEditTarget(null)}
        onSuccess={fetchInstitutions}
      />

      <InstitutionStatusDialog
        institution={statusTarget}
        onClose={() => setStatusTarget(null)}
        onSuccess={fetchInstitutions}
      />

      {/* Institution Statistics Modal */}
      <Dialog
        isOpen={Boolean(statsTarget)}
        onClose={() => setStatsTarget(null)}
        title={statsTarget ? `${statsTarget.name} — Live Telemetry` : 'Institution Stats'}
        description={statsTarget ? `Code: ${statsTarget.code} • ID: ${statsTarget.id}` : undefined}
        maxWidth="lg"
        footer={
          <Button variant="outline" size="sm" onClick={() => setStatsTarget(null)}>
            Close
          </Button>
        }
      >
        {isStatsLoading ? (
          <LoadingState message="Fetching live database counts..." />
        ) : statsError ? (
          <ErrorState title="Stats unavailable" message={statsError} />
        ) : statsData ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatDisplay label="Active Members" value={statsData.memberships?.active ?? 0} />
              <StatDisplay label="Pending Members" value={statsData.memberships?.pending ?? 0} />
              <StatDisplay label="Departments" value={statsData.academic?.departments ?? 0} />
              <StatDisplay label="Programs" value={statsData.academic?.programs ?? 0} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatDisplay label="Class Sections" value={statsData.academic?.classSections ?? 0} />
              <StatDisplay label="Classrooms" value={statsData.academic?.classrooms ?? 0} />
              <StatDisplay label="Sessions" value={statsData.attendance?.sessions ?? 0} />
              <StatDisplay label="Attendance Records" value={statsData.attendance?.records ?? 0} />
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
};

// ============================================================================
// 2. /super-admin/tenants — Tenant Health & Per-Institution Metrics Explorer
// ============================================================================

export const SuperAdminTenantsPage: React.FC = () => {
  const [institutions, setInstitutions] = useState<InstitutionItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [stats, setStats] = useState<InstitutionStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<InstitutionItem | null>(null);

  const loadTenants = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await institutionsService.list({ page: 1, limit: 100 });
      setInstitutions(res.items);
      const nextId =
        selectedId && res.items.some((i) => i.id === selectedId)
          ? selectedId
          : res.items[0]?.id || '';
      setSelectedId(nextId);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load tenants.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadTenants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setStats(null);
      return;
    }
    let cancelled = false;
    setIsStatsLoading(true);
    institutionsService
      .getStats(selectedId)
      .then((res) => {
        if (!cancelled) setStats(res);
      })
      .catch(() => {
        if (!cancelled) setStats(null);
      })
      .finally(() => {
        if (!cancelled) setIsStatsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const selectedInstitution = institutions.find((i) => i.id === selectedId) || null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tenant Health & Telemetry"
        description="Inspect per-tenant membership distribution, academic structure counts, and attendance volume."
        breadcrumbs={[
          { label: 'Platform Hub', href: '/super-admin' },
          { label: 'Tenant Health', active: true },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={loadTenants}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh Tenants
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState message="Loading provisioned tenants..." />
      ) : error ? (
        <ErrorState title="Unable to load tenants" message={error} onRetry={loadTenants} />
      ) : institutions.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No tenants available"
          description="Provision an institution first to inspect tenant telemetry."
        />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="w-full sm:max-w-md">
              <Select
                label="Inspect Tenant"
                options={institutions.map((i) => ({
                  value: i.id,
                  label: `${i.name} (${i.code}) — ${i.isActive ? 'ACTIVE' : 'SUSPENDED'}`,
                }))}
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              />
            </div>

            {selectedInstitution && (
              <div className="flex items-center gap-2">
                <Badge
                  variant={selectedInstitution.isActive ? 'success' : 'danger'}
                  size="md"
                  dot
                >
                  {selectedInstitution.isActive ? 'ACTIVE' : 'SUSPENDED'}
                </Badge>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStatusTarget(selectedInstitution)}
                >
                  {selectedInstitution.isActive ? 'Suspend Tenant' : 'Activate Tenant'}
                </Button>
              </div>
            )}
          </div>

          {isStatsLoading ? (
            <LoadingState message="Loading tenant statistics..." />
          ) : stats ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatDisplay label="Active Memberships" value={stats.memberships?.active ?? 0} timeframe={`Total: ${stats.memberships?.total ?? 0}`} />
                <StatDisplay label="Pending / Suspended" value={`${stats.memberships?.pending ?? 0} / ${stats.memberships?.suspended ?? 0}`} timeframe={`Archived: ${stats.memberships?.archived ?? 0}`} />
                <StatDisplay label="Academic Structure" value={`${stats.academic?.departments ?? 0} Depts`} timeframe={`${stats.academic?.programs ?? 0} Programs • ${stats.academic?.classSections ?? 0} Sections`} />
                <StatDisplay label="Attendance Activity" value={stats.attendance?.sessions ?? 0} timeframe={`${stats.attendance?.records ?? 0} Total Check-In Records`} />
              </div>

              {selectedInstitution && (
                <div className="p-4 rounded-xl bg-surface border border-border shadow-card">
                  <SectionHeader
                    title="Tenant Policy Configuration"
                    subtitle="Configured settings stored on institution record"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs mt-2">
                    <div className="p-3 rounded-lg bg-surface-subtle border border-border">
                      <span className="text-text-muted block">Default Geofence Radius</span>
                      <span className="font-bold text-text-primary text-sm">
                        {selectedInstitution.settings?.default_geofence_radius ?? '—'} m
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-surface-subtle border border-border">
                      <span className="text-text-muted block">Session Duration</span>
                      <span className="font-bold text-text-primary text-sm">
                        {selectedInstitution.settings?.default_session_duration_minutes ?? '—'} mins
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-surface-subtle border border-border">
                      <span className="text-text-muted block">Compliance Threshold</span>
                      <span className="font-bold text-text-primary text-sm">
                        {selectedInstitution.settings?.attendance_threshold_percentage ?? '—'}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      <InstitutionStatusDialog
        institution={statusTarget}
        onClose={() => setStatusTarget(null)}
        onSuccess={loadTenants}
      />
    </div>
  );
};

// ============================================================================
// 3. /super-admin/audit-logs — Filterable Audit Logs Explorer
// ============================================================================

const AUDIT_ACTIONS: AuditActionType[] = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'LOGOUT',
  'ATTENDANCE_MARKED',
  'ATTENDANCE_CORRECTED',
  'CONSENT_GRANTED',
  'CONSENT_WITHDRAWN',
  'ROLE_CHANGED',
  'INSTITUTION_SETTINGS_CHANGED',
  'SECURITY_EVENT',
];

export const SuperAdminAuditLogsPage: React.FC = () => {
  const [institutions, setInstitutions] = useState<InstitutionItem[]>([]);
  const [institutionId, setInstitutionId] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('');
  const [entityType, setEntityType] = useState<string>('');
  const [requestId, setRequestId] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [isInstLoading, setIsInstLoading] = useState(true);
  const [isLogsLoading, setIsLogsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  useEffect(() => {
    institutionsService
      .list({ page: 1, limit: 100 })
      .then((res) => {
        setInstitutions(res.items);
        if (res.items.length > 0) {
          setInstitutionId(res.items[0].id);
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Unable to load institutions.');
      })
      .finally(() => setIsInstLoading(false));
  }, []);

  const fetchLogs = useCallback(async () => {
    if (!institutionId) return;
    setIsLogsLoading(true);
    setError(null);
    try {
      const res = await auditService.list({
        institutionId,
        page,
        limit: 15,
        ...(actionFilter ? { action: actionFilter as AuditActionType } : {}),
        ...(entityType.trim() ? { entityType: entityType.trim() } : {}),
        ...(requestId.trim() ? { requestId: requestId.trim() } : {}),
      });
      setLogs(res.items);
      setTotalPages(res.pagination.totalPages);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Unable to load audit logs.');
    } finally {
      setIsLogsLoading(false);
    }
  }, [institutionId, page, actionFilter, entityType, requestId]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleExportJson = () => {
    if (logs.length === 0) return;
    downloadJsonFile(logs, `audit-logs-${institutionId}-page-${page}.json`);
  };

  const columns: Column<AuditLogItem>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (row) => (
        <span className="font-mono text-[11px] text-text-secondary">
          {new Date(row.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => (
        <Badge
          variant={
            row.action === 'SECURITY_EVENT' || row.action === 'DELETE'
              ? 'danger'
              : row.action === 'CREATE'
              ? 'success'
              : 'primary'
          }
          size="sm"
        >
          {row.action}
        </Badge>
      ),
    },
    {
      key: 'entityType',
      header: 'Entity',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-xs text-text-primary">{row.entityType}</span>
          {row.entityId && (
            <span className="font-mono text-[10px] text-text-muted">{row.entityId}</span>
          )}
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) => (
        <span className="text-xs text-text-secondary font-mono">
          {row.actorUser?.email || row.actorUserId}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Payload',
      align: 'right',
      render: (row) => (
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setSelectedLog(row)}
          leftIcon={<Eye className="w-3 h-3" />}
        >
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Global Audit Logs"
        description="Inspect immutable, sanitized audit logs per institutional tenant."
        breadcrumbs={[
          { label: 'Platform Hub', href: '/super-admin' },
          { label: 'Global Audit Logs', active: true },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={logs.length === 0}
            onClick={handleExportJson}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            Export Page JSON
          </Button>
        }
      />

      {isInstLoading ? (
        <LoadingState message="Loading institutional scopes..." />
      ) : institutions.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No institutions available"
          description="Audit logs are scoped by institution (`x-institution-id`). Provision an institution first."
        />
      ) : (
        <>
          <div className="p-3 rounded-lg bg-surface border border-border shadow-subtle grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Select
              label="Institution Scope *"
              options={institutions.map((i) => ({
                value: i.id,
                label: `${i.name} (${i.code})`,
              }))}
              value={institutionId}
              onChange={(e) => {
                setInstitutionId(e.target.value);
                setPage(1);
              }}
            />
            <Select
              label="Audit Action"
              options={[
                { value: '', label: 'All Actions' },
                ...AUDIT_ACTIONS.map((a) => ({ value: a, label: a })),
              ]}
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            />
            <Input
              label="Entity Type"
              placeholder="e.g. institutions, users"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
            />
            <Input
              label="Request ID"
              placeholder="Filter by requestId"
              value={requestId}
              onChange={(e) => {
                setRequestId(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {isLogsLoading ? (
            <LoadingState message="Querying audit logs..." />
          ) : error ? (
            <ErrorState title="Audit query failed" message={error} onRetry={fetchLogs} />
          ) : logs.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No audit entries found"
              description="No audit logs matched the selected institution and filter criteria."
            />
          ) : (
            <DataTable
              columns={columns}
              data={logs}
              keyExtractor={(row) => row.id}
              currentPage={page}
              totalPages={totalPages}
              onPageChange={setPage}
              density="compact"
            />
          )}
        </>
      )}

      <Dialog
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Log Details"
        description={selectedLog ? `Action: ${selectedLog.action} • Entity: ${selectedLog.entityType}` : undefined}
        maxWidth="lg"
        footer={
          <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
            Close
          </Button>
        }
      >
        {selectedLog && (
          <div className="flex flex-col gap-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-lg bg-surface-subtle border border-border font-mono text-[11px]">
              <div>
                <span className="text-text-muted block">Actor</span>
                <span className="text-text-primary">{selectedLog.actorUser?.email || selectedLog.actorUserId}</span>
              </div>
              <div>
                <span className="text-text-muted block">Request ID</span>
                <span className="text-text-primary">{selectedLog.requestId || '—'}</span>
              </div>
            </div>

            <div>
              <span className="font-bold text-text-primary block mb-1">Previous State</span>
              <pre className="p-3 rounded-lg bg-surface-subtle border border-border font-mono text-[11px] overflow-x-auto">
                {JSON.stringify(selectedLog.previousState, null, 2) || 'null'}
              </pre>
            </div>

            <div>
              <span className="font-bold text-text-primary block mb-1">New State</span>
              <pre className="p-3 rounded-lg bg-surface-subtle border border-border font-mono text-[11px] overflow-x-auto">
                {JSON.stringify(selectedLog.newState, null, 2) || 'null'}
              </pre>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};

// ============================================================================
// 4. /super-admin/system — Live Backend Health & Diagnostics
// ============================================================================

export const SuperAdminSystemPage: React.FC = () => {
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await systemService.getBackendHealth();
      setHealth(data);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Backend health endpoint unreachable.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="System Health & Diagnostics"
        description="Live runtime health check from the Node.js Express Modular Monolith (/api/v1/health)."
        breadcrumbs={[
          { label: 'Platform Hub', href: '/super-admin' },
          { label: 'System Settings', active: true },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={checkHealth}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Re-check Health
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState message="Probing /api/v1/health..." />
      ) : error ? (
        <ErrorState title="Backend health check failed" message={error} onRetry={checkHealth} />
      ) : health ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatDisplay label="Service Status" value={health.status.toUpperCase()} timeframe={health.service} icon={Server} />
            <StatDisplay label="Environment" value={health.environment.toUpperCase()} timeframe={`Version ${health.version}`} icon={Settings} />
            <StatDisplay label="Process Uptime" value={`${health.uptimeSeconds}s`} timeframe={new Date(health.timestamp).toLocaleTimeString()} icon={Activity} />
            <StatDisplay label="Memory (Heap / RSS)" value={`${health.memoryUsage.heapUsedMb} MB`} timeframe={`RSS: ${health.memoryUsage.rssMb} MB`} icon={Cpu} />
          </div>

          <div className="p-4 rounded-xl bg-surface border border-border shadow-card text-xs text-text-secondary leading-relaxed">
            <span className="font-bold text-text-primary block mb-1">
              Python Biometric AI Microservice Note
            </span>
            The Python FastAPI biometric service (YuNet + SFace) communicates internally with the Node.js backend via `AI_SERVICE_URL` and `X-Internal-API-Key`. No unauthenticated public proxy is exposed on `/api/v1/health` by design; biometric readiness is validated server-side during enrollment and verification calls.
          </div>
        </div>
      ) : null}
    </div>
  );
};

// ============================================================================
// 5. /super-admin/api-docs — Interactive Backend Module & Permission Catalog
// ============================================================================

interface PermissionRecord {
  id: string;
  code: string;
  module: string;
  description?: string | null;
}

const API_ROUTE_GROUPS = [
  { group: 'Health', base: '/api/v1/health', scope: 'Public', notes: 'Service status, uptime, and memory telemetry' },
  { group: 'Authentication', base: '/api/v1/auth', scope: 'Public / Bearer', notes: 'Register, login, refresh token rotation, logout, /me' },
  { group: 'Institutions', base: '/api/v1/institutions', scope: 'Super Admin / Tenant', notes: 'Provisioning, listing, status toggles, stats' },
  { group: 'Users', base: '/api/v1/users', scope: 'Tenant / USER_READ', notes: 'User directory, profile updates, membership lookup' },
  { group: 'Memberships', base: '/api/v1/memberships', scope: 'Tenant / USER_MANAGE_STATUS', notes: 'Create, activate, suspend, archive, role mutation' },
  { group: 'Roles & Permissions', base: '/api/v1/roles', scope: 'Auth / Tenant', notes: 'System permissions catalog and institutional roles' },
  { group: 'Academic Structure', base: '/api/v1/{departments,programs,...}', scope: 'Tenant / ACADEMIC', notes: 'Departments, programs, years, semesters, sections, subjects, classrooms' },
  { group: 'Academic Relationships', base: '/api/v1/{student-enrollments,subject-offerings,teacher-assignments}', scope: 'Tenant', notes: 'Enrollments, offerings, faculty assignments' },
  { group: 'Attendance & Verification', base: '/api/v1/{attendance-sessions,attendance-records,qr-challenges,...}', scope: 'Tenant', notes: 'Sessions, check-ins, dynamic QR, GPS geofencing, analytics' },
  { group: 'Biometrics', base: '/api/v1/biometrics', scope: 'Tenant / Student', notes: 'Consent grant/withdraw, AES-256-GCM enrollment, face verification' },
  { group: 'Attendance Corrections', base: '/api/v1/attendance-corrections', scope: 'Tenant', notes: 'Student disputes and faculty review decisions' },
  { group: 'Notifications', base: '/api/v1/notifications', scope: 'Tenant Membership', notes: 'In-app feed, unread count, mark read/all-read' },
  { group: 'Audit Logs', base: '/api/v1/audit-logs', scope: 'Tenant / AUDIT_LOG_READ', notes: 'Append-only sanitized audit trail' },
];

export const SuperAdminApiDocsPage: React.FC = () => {
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<PermissionRecord[]>('/roles/permissions')
      .then((data) => setPermissions(data || []))
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Unable to fetch permissions catalog.');
      })
      .finally(() => setIsLoading(false));
  }, []);

  const filteredPermissions = permissions.filter(
    (p) =>
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      p.module.toLowerCase().includes(search.toLowerCase()) ||
      (p.description || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="API Governance & Permission Catalog"
        description="Reference of all 13 mounted backend route groups and the live RBAC permissions catalog (/api/v1/roles/permissions)."
        breadcrumbs={[
          { label: 'Platform Hub', href: '/super-admin' },
          { label: 'API Governance', active: true },
        ]}
        badge={<Badge variant="primary" size="md">{permissions.length} Permissions</Badge>}
      />

      <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
        <SectionHeader
          title="Mounted Modular Monolith Route Groups"
          subtitle="Required headers: Authorization: Bearer <token> and x-institution-id: <UUID> for tenant-scoped endpoints"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {API_ROUTE_GROUPS.map((item) => (
            <div
              key={item.group}
              className="p-3 rounded-lg bg-surface-subtle border border-border flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-text-primary">{item.group}</span>
                <Badge variant="outline" size="sm">{item.scope}</Badge>
              </div>
              <span className="font-mono text-[11px] text-primary">{item.base}</span>
              <span className="text-[11px] text-text-secondary">{item.notes}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <SectionHeader
          title="Live System Permissions Catalog"
          subtitle="Fetched from GET /api/v1/roles/permissions"
        />
        <div className="max-w-md">
          <Input
            placeholder="Filter permissions by code or module..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        {isLoading ? (
          <LoadingState variant="skeleton" rows={5} />
        ) : error ? (
          <ErrorState title="Could not load permissions" message={error} />
        ) : (
          <DataTable
            columns={[
              {
                key: 'code',
                header: 'Permission Code',
                render: (row) => (
                  <span className="font-mono text-xs font-semibold text-primary flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />
                    {row.code}
                  </span>
                ),
              },
              {
                key: 'module',
                header: 'Module',
                render: (row) => <Badge variant="default" size="sm">{row.module}</Badge>,
              },
              {
                key: 'description',
                header: 'Description',
                render: (row) => (
                  <span className="text-xs text-text-secondary">{row.description || '—'}</span>
                ),
              },
            ]}
            data={filteredPermissions}
            keyExtractor={(row) => row.id}
            density="compact"
          />
        )}
      </div>
    </div>
  );
};
