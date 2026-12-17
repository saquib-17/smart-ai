import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Server,
  Activity,
  Cpu,
  Download,
  Plus,
  RefreshCw,
  Clock,
  Building2,
  Users,
  CheckCircle2,
  Ban,
  ArrowUpRight,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Badge,
  DataTable,
  Column,
  SectionHeader,
  LoadingState,
  ErrorState,
  EmptyState,
  Select,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { downloadJsonFile } from '@/lib/utils';
import {
  institutionsService,
  InstitutionItem,
} from '@/services/institutions.service';
import { auditService, AuditLogItem } from '@/services/audit.service';
import { systemService, BackendHealthStatus } from '@/services/system.service';
import {
  CreateInstitutionDialog,
  InstitutionStatusDialog,
} from '@/components/super-admin/InstitutionModals';

export const SuperAdminView: React.FC = () => {
  const navigate = useNavigate();

  const [institutions, setInstitutions] = useState<InstitutionItem[]>([]);
  const [totalInstitutions, setTotalInstitutions] = useState(0);
  const [selectedAuditInstId, setSelectedAuditInstId] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAuditLoading, setIsAuditLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<InstitutionItem | null>(null);

  const loadAuditLogs = useCallback(async (institutionId: string) => {
    if (!institutionId) {
      setAuditLogs([]);
      return;
    }
    setIsAuditLoading(true);
    setAuditError(null);
    try {
      const res = await auditService.list({
        institutionId,
        page: 1,
        limit: 10,
      });
      setAuditLogs(res.items);
    } catch (err: unknown) {
      setAuditError(
        err instanceof ApiError ? err.message : 'Unable to fetch audit logs.'
      );
    } finally {
      setIsAuditLoading(false);
    }
  }, []);

  const loadDashboard = useCallback(
    async (isManualSync = false) => {
      if (isManualSync) {
        setIsSyncing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const [instRes, healthRes] = await Promise.all([
          institutionsService.list({ page: 1, limit: 100 }),
          systemService.getBackendHealth().catch(() => null),
        ]);

        setInstitutions(instRes.items);
        setTotalInstitutions(instRes.pagination.total);
        setHealth(healthRes);

        const nextAuditInst =
          selectedAuditInstId &&
          instRes.items.some((i) => i.id === selectedAuditInstId)
            ? selectedAuditInstId
            : instRes.items[0]?.id || '';

        if (nextAuditInst !== selectedAuditInstId) {
          setSelectedAuditInstId(nextAuditInst);
        }

        if (nextAuditInst) {
          await loadAuditLogs(nextAuditInst);
        } else {
          setAuditLogs([]);
        }
      } catch (err: unknown) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load platform overview from backend.'
        );
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [selectedAuditInstId, loadAuditLogs]
  );

  useEffect(() => {
    loadDashboard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuditInstitutionChange = (newId: string) => {
    setSelectedAuditInstId(newId);
    loadAuditLogs(newId);
  };

  const handleExportLogs = () => {
    if (auditLogs.length === 0) return;
    downloadJsonFile(
      auditLogs,
      `smartai-audit-logs-${selectedAuditInstId || 'export'}.json`
    );
  };

  const metrics = useMemo(() => {
    const activeCount = institutions.filter((i) => i.isActive).length;
    const suspendedCount = institutions.filter((i) => !i.isActive).length;
    const totalMemberships = institutions.reduce(
      (sum, i) => sum + (i._count?.memberships || 0),
      0
    );
    const activePct =
      institutions.length > 0
        ? Math.round((activeCount / institutions.length) * 100)
        : 0;
    const suspendedPct =
      institutions.length > 0 ? 100 - activePct : 0;

    return {
      activeCount,
      suspendedCount,
      totalMemberships,
      activePct,
      suspendedPct,
    };
  }, [institutions]);

  const recentInstitutions = useMemo(() => institutions.slice(0, 6), [institutions]);

  const columns: Column<InstitutionItem>[] = [
    {
      key: 'name',
      header: 'Tenant Institution',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-text-primary text-xs">{row.name}</span>
          <span className="text-[11px] font-mono text-text-secondary">
            {row.code} {row.emailDomain ? `• ${row.emailDomain}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Region',
      render: (row) => (
        <span className="text-xs text-text-secondary">
          {[row.city, row.country].filter(Boolean).join(', ') || '—'}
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
      header: 'Tenant Status',
      render: (row) => (
        <Badge variant={row.isActive ? 'success' : 'danger'} size="sm" dot>
          {row.isActive ? 'ACTIVE' : 'SUSPENDED'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Controls',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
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

  const formatUptime = (seconds?: number) => {
    if (seconds === undefined) return 'Unavailable';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m ${secs}s`;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Platform Operations Command Centre"
        description="Live multi-tenant governance, institution provisioning, and tenant-scoped audit observation."
        breadcrumbs={[
          { label: 'Platform Hub', href: '/super-admin' },
          { label: 'Enterprise Operations', active: true },
        ]}
        badge={
          <Badge
            variant={health?.status === 'healthy' ? 'success' : 'warning'}
            size="md"
            dot
          >
            {health
              ? `API: ${health.status} (${health.environment})`
              : 'API Status: Checking'}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadDashboard(true)}
              isLoading={isSyncing}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Sync Telemetry
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={auditLogs.length === 0}
              onClick={handleExportLogs}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export Logs
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Provision Tenant
            </Button>
          </div>
        }
      />

      {/* Real-Time Backend & Tenant Telemetry Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-lg bg-surface border border-border shadow-subtle text-xs">
        <div className="flex items-center gap-3 p-2 rounded bg-surface-subtle border border-border/80">
          <div className="w-8 h-8 rounded-md bg-primary-subtle border border-primary-muted/50 text-primary flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">
              Total Institutions
            </span>
            <span className="font-semibold text-text-primary tabular-nums">
              {totalInstitutions} Provisioned
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-2 rounded bg-surface-subtle border border-border/80">
          <div className="w-8 h-8 rounded-md bg-semantic-success-subtle border border-semantic-success-border text-semantic-success-text flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">
              Tenant Memberships
            </span>
            <span className="font-semibold text-text-primary tabular-nums">
              {metrics.totalMemberships.toLocaleString()} Linked
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-2 rounded bg-surface-subtle border border-border/80">
          <div className="w-8 h-8 rounded-md bg-semantic-info-subtle border border-semantic-info-border text-semantic-info-text flex items-center justify-center shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">
              Backend Uptime
            </span>
            <span className="font-semibold text-text-primary tabular-nums">
              {formatUptime(health?.uptimeSeconds)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-2 rounded bg-surface-subtle border border-border/80">
          <div className="w-8 h-8 rounded-md bg-semantic-warning-subtle border border-semantic-warning-border text-semantic-warning-text flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">
              Node Heap / RSS
            </span>
            <span className="font-semibold text-text-primary tabular-nums">
              {health
                ? `${health.memoryUsage.heapUsedMb} / ${health.memoryUsage.rssMb} MB`
                : '—'}
            </span>
          </div>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading live platform institutions and telemetry..." />
      ) : error ? (
        <ErrorState
          title="Unable to load platform overview"
          message={error}
          onRetry={() => loadDashboard(false)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left Column (2/3): Tenant Status Summary & Recent Institutions */}
          <div className="lg:col-span-2 flex flex-col gap-5">
            <div className="p-4 rounded-xl bg-surface border border-border shadow-card flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    Institution Lifecycle Distribution
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Live status breakdown from /api/v1/institutions
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => navigate('/super-admin/institutions')}
                  rightIcon={<ArrowUpRight className="w-3.5 h-3.5" />}
                >
                  Manage All
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-lg bg-surface-subtle border border-border">
                  <div className="flex items-center justify-between text-xs text-text-secondary">
                    <span>Active Institutions</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-semantic-success" />
                  </div>
                  <div className="text-xl font-bold text-text-primary mt-1 tabular-nums">
                    {metrics.activeCount} Institutions
                  </div>
                  <div className="w-full bg-border h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className="bg-semantic-success h-full rounded-full transition-all"
                      style={{ width: `${metrics.activePct}%` }}
                    />
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-surface-subtle border border-border">
                  <div className="flex items-center justify-between text-xs text-text-secondary">
                    <span>Suspended / Inactive</span>
                    <Ban className="w-3.5 h-3.5 text-semantic-danger" />
                  </div>
                  <div className="text-xl font-bold text-text-primary mt-1 tabular-nums">
                    {metrics.suspendedCount} Institutions
                  </div>
                  <div className="w-full bg-border h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className="bg-semantic-danger h-full rounded-full transition-all"
                      style={{ width: `${metrics.suspendedPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <SectionHeader
                title="Provisioned Institutions"
                subtitle="Manage tenant status directly or open full directory"
                badge={
                  <Badge variant="default" size="sm">
                    {recentInstitutions.length} of {totalInstitutions}
                  </Badge>
                }
                actions={
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => navigate('/super-admin/institutions')}
                  >
                    View Directory
                  </Button>
                }
              />

              {institutions.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No institutions provisioned"
                  description="Provision your first university or college tenant to start onboarding administrators, faculty, and students."
                  actionLabel="Provision Tenant"
                  onAction={() => setIsCreateOpen(true)}
                />
              ) : (
                <DataTable
                  columns={columns}
                  data={recentInstitutions}
                  keyExtractor={(row) => row.id}
                  density="compact"
                />
              )}
            </div>
          </div>

          {/* Right Column (1/3): Live Scoped Audit Feed */}
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-surface border border-border shadow-card p-4 flex flex-col h-full">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" />
                  <h3 className="text-sm font-bold text-text-primary">
                    Institution Audit Feed
                  </h3>
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => navigate('/super-admin/audit-logs')}
                >
                  Full Logs
                </Button>
              </div>

              {institutions.length > 0 && (
                <div className="py-3 border-b border-border/70">
                  <Select
                    label="Tenant Audit Scope"
                    options={institutions.map((i) => ({
                      value: i.id,
                      label: `${i.name} (${i.code})`,
                    }))}
                    value={selectedAuditInstId}
                    onChange={(e) => handleAuditInstitutionChange(e.target.value)}
                  />
                </div>
              )}

              <div className="flex-1 overflow-y-auto max-h-[420px] py-2">
                {institutions.length === 0 ? (
                  <p className="text-xs text-text-secondary py-6 text-center">
                    Create an institution to inspect tenant audit events.
                  </p>
                ) : isAuditLoading ? (
                  <LoadingState variant="skeleton" rows={4} />
                ) : auditError ? (
                  <ErrorState
                    title="Audit query failed"
                    message={auditError}
                    onRetry={() => loadAuditLogs(selectedAuditInstId)}
                  />
                ) : auditLogs.length === 0 ? (
                  <p className="text-xs text-text-secondary py-8 text-center">
                    No audit log entries recorded for this institution yet.
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-border/70">
                    {auditLogs.map((item) => (
                      <div key={item.id} className="py-3 flex flex-col gap-1 text-xs">
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-mono text-text-muted flex items-center gap-1">
                            <Clock className="w-3 h-3" />{' '}
                            {new Date(item.createdAt).toLocaleTimeString()}
                          </span>
                          <Badge variant="outline" size="sm">
                            {item.action}
                          </Badge>
                        </div>
                        <p className="font-medium text-text-primary leading-snug">
                          {item.entityType}
                          {item.entityId ? ` (${item.entityId.slice(0, 8)}…)` : ''}
                        </p>
                        <span className="text-[10px] text-text-secondary font-mono truncate">
                          by {item.actorUser?.email || item.actorUserId}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <CreateInstitutionDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => loadDashboard(true)}
      />

      <InstitutionStatusDialog
        institution={statusTarget}
        onClose={() => setStatusTarget(null)}
        onSuccess={() => loadDashboard(true)}
      />
    </div>
  );
};
