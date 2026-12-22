import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  HardDrive,
  Megaphone,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, type Tone } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { Pagination } from '@/components/ui/Pagination';
import { Alert } from '@/components/ui/Alert';
import { LoadingState, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useToast } from '@/components/ui/toast';
import { useNavigateFrom } from '@/lib/navigation';
import { ApiError } from '@/types/api';
import { PlatformHeader } from './PlatformHeader';
import { platformApi } from './api';
import { ORGANIZATION_TYPE_LABEL, type OrganizationType } from './types';

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function formatBytes(bytes: number | null): string {
  if (bytes == null) return '—';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function relativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function diskTone(status: string): Tone {
  if (status === 'CRITICAL') return 'danger';
  if (status === 'WARNING') return 'warning';
  return 'success';
}

function barColor(pct: number): string {
  if (pct >= 90) return 'bg-danger';
  if (pct >= 80) return 'bg-warning';
  return 'bg-success';
}

export function PlatformOpsPage() {
  const toast = useToast();
  const navigate = useNavigateFrom();
  const [runningBackup, setRunningBackup] = useState(false);
  const [runningSweep, setRunningSweep] = useState(false);

  const [auditQuery, setAuditQuery] = useState('');
  const [auditModule, setAuditModule] = useState('');
  const [auditPage, setAuditPage] = useState(0);

  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annSeverity, setAnnSeverity] = useState<'INFO' | 'WARNING' | 'CRITICAL'>('INFO');
  const [annTarget, setAnnTarget] = useState<string>('');
  const [savingAnn, setSavingAnn] = useState(false);

  const healthQ = useQuery(() => platformApi.opsHealth(), []);
  const announcementsQ = useQuery(() => platformApi.announcements(), []);
  const auditQ = useQuery(
    () =>
      platformApi.globalAudit({
        module: auditModule || undefined,
        query: auditQuery.trim() || undefined,
        page: auditPage,
        size: 20,
      }),
    [auditModule, auditQuery, auditPage],
  );

  const handleRunBackup = async () => {
    setRunningBackup(true);
    try {
      await platformApi.runBackup();
      toast.success('Full database backup completed');
      healthQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Backup failed');
    } finally {
      setRunningBackup(false);
    }
  };

  const handleRunSweep = async () => {
    setRunningSweep(true);
    try {
      await platformApi.runBillingSweep();
      toast.success('Subscription billing sweep completed');
      healthQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Billing sweep failed');
    } finally {
      setRunningSweep(false);
    }
  };

  const handlePublishAnnouncement = async () => {
    if (!annTitle.trim() || !annMessage.trim()) {
      toast.error('Title and message are required');
      return;
    }
    setSavingAnn(true);
    try {
      await platformApi.createAnnouncement({
        title: annTitle.trim(),
        message: annMessage.trim(),
        severity: annSeverity,
        targetType: (annTarget || null) as OrganizationType | null,
      });
      setAnnTitle('');
      setAnnMessage('');
      toast.success('Announcement published');
      announcementsQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to publish announcement');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (id: number) => {
    try {
      await platformApi.toggleAnnouncement(id);
      announcementsQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update announcement');
    }
  };

  const handleDeleteAnnouncement = async (id: number) => {
    try {
      await platformApi.deleteAnnouncement(id);
      toast.success('Announcement removed');
      announcementsQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to delete announcement');
    }
  };

  const health = healthQ.data;
  const primaryDisk = health?.disks[0];
  const offlineAnalyzers = (health?.analyzers ?? []).filter((a) => !a.online);
  const irdIssues = (health?.irdHealth.failedCount ?? 0) + (health?.irdHealth.creditNoteFailedCount ?? 0);

  return (
    <>
      <PlatformHeader
        active="ops"
        title="System Health & Operations"
        description="Live infrastructure telemetry, database storage breakdown, cross-tenant LIS/IRD fleet status, backups, and global security audit explorer."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleRunSweep} loading={runningSweep}>
              <Play className="h-3.5 w-3.5" aria-hidden />
              Run billing sweep
            </Button>
            <Button variant="secondary" size="sm" onClick={handleRunBackup} loading={runningBackup}>
              <Database className="h-3.5 w-3.5" aria-hidden />
              Run DB backup
            </Button>
            <Button
              size="sm"
              onClick={() => {
                healthQ.refetch();
                auditQ.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              Refresh
            </Button>
          </div>
        }
      />

      {healthQ.loading && !health ? (
        <LoadingState label="Collecting platform telemetry…" />
      ) : healthQ.error || !health ? (
        <ErrorState message={healthQ.error ?? 'Failed to load telemetry'} onRetry={healthQ.refetch} />
      ) : (
        <div className="space-y-5">
          {/* Active Ops Alerts */}
          {(primaryDisk && primaryDisk.status !== 'OK') || offlineAnalyzers.length > 0 || irdIssues > 0 ? (
            <Alert
              tone={primaryDisk?.status === 'CRITICAL' ? 'danger' : 'warning'}
              title="Operational attention required"
            >
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                {primaryDisk && primaryDisk.status !== 'OK' && (
                  <li>
                    <strong>Disk {primaryDisk.path}</strong> is at <strong>{primaryDisk.usedPercent}%</strong> (only{' '}
                    {primaryDisk.freeGb} GB free of {primaryDisk.totalGb} GB). Prune old backups or expand storage.
                  </li>
                )}
                {offlineAnalyzers.length > 0 && (
                  <li>
                    <strong>{offlineAnalyzers.length} LIS analyzer bridge(s)</strong> have not sent a heartbeat in the
                    last 15 minutes ({offlineAnalyzers.map((a) => `${a.organizationName}: ${a.name}`).join(', ')}).
                  </li>
                )}
                {irdIssues > 0 && (
                  <li>
                    <strong>{irdIssues} IRD / CBMS submission(s)</strong> are currently in FAILED state across tenants.
                  </li>
                )}
              </ul>
            </Alert>
          ) : null}

          {/* 4-column Infrastructure Telemetry */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Disk */}
            <Card>
              <CardBody className="space-y-2.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <HardDrive className="h-4 w-4 text-primary" aria-hidden />
                    Server Disk
                  </span>
                  {primaryDisk && (
                    <Badge tone={diskTone(primaryDisk.status)} variant="subtle">
                      {primaryDisk.status}
                    </Badge>
                  )}
                </div>
                {primaryDisk ? (
                  <>
                    <div className="text-2xl font-bold tabular-nums text-foreground">{primaryDisk.usedPercent}%</div>
                    <div className="h-2 w-full rounded-full bg-surface-muted">
                      <div
                        className={`h-2 rounded-full ${barColor(primaryDisk.usedPercent)}`}
                        style={{ width: `${primaryDisk.usedPercent}%` }}
                      />
                    </div>
                    <p className="text-xs tabular-nums text-muted">
                      {primaryDisk.usedGb} GB used · <strong>{primaryDisk.freeGb} GB free</strong> of {primaryDisk.totalGb} GB
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted">Unavailable</p>
                )}
              </CardBody>
            </Card>

            {/* JVM Runtime */}
            <Card>
              <CardBody className="space-y-2.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <Cpu className="h-4 w-4 text-primary" aria-hidden />
                    JVM Heap & Uptime
                  </span>
                  <Badge tone="info" variant="subtle">
                    Java {health.runtime.javaVersion}
                  </Badge>
                </div>
                <div className="text-2xl font-bold tabular-nums text-foreground">
                  {health.runtime.jvmHeapUsedMb} <span className="text-sm font-normal text-muted">/ {health.runtime.jvmHeapMaxMb} MB</span>
                </div>
                <div className="h-2 w-full rounded-full bg-surface-muted">
                  <div
                    className={`h-2 rounded-full ${barColor(health.runtime.jvmHeapUsagePercent)}`}
                    style={{ width: `${health.runtime.jvmHeapUsagePercent}%` }}
                  />
                </div>
                <p className="text-xs text-muted">
                  Uptime <strong>{formatUptime(health.runtime.uptimeSeconds)}</strong> · {health.runtime.availableProcessors} vCPU
                  {health.runtime.activeProfiles.length > 0 ? ` · [${health.runtime.activeProfiles.join(', ')}]` : ''}
                </p>
              </CardBody>
            </Card>

            {/* Database */}
            <Card>
              <CardBody className="space-y-2.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <Database className="h-4 w-4 text-primary" aria-hidden />
                    MySQL & Pool
                  </span>
                  <Badge tone="neutral" variant="subtle">
                    v{health.database.databaseVersion.split('-')[0]}
                  </Badge>
                </div>
                <div className="text-2xl font-bold tabular-nums text-foreground">
                  {health.database.totalDatabaseMb} <span className="text-sm font-normal text-muted">MB</span>
                </div>
                <p className="text-xs tabular-nums text-muted">
                  Connections: <strong>{health.database.activeConnections}</strong> MySQL
                  {health.database.hikariMax != null && (
                    <>
                      {' '}· Pool {health.database.hikariActive ?? 0} active / {health.database.hikariIdle ?? 0} idle (max {health.database.hikariMax})
                    </>
                  )}
                </p>
              </CardBody>
            </Card>

            {/* Fleet & Compliance */}
            <Card>
              <CardBody className="space-y-2.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <Activity className="h-4 w-4 text-primary" aria-hidden />
                    LIS & IRD Fleet
                  </span>
                  <Badge tone={irdIssues > 0 || offlineAnalyzers.length > 0 ? 'warning' : 'success'} variant="subtle">
                    {irdIssues > 0 || offlineAnalyzers.length > 0 ? 'Attention' : 'Healthy'}
                  </Badge>
                </div>
                <div className="flex items-baseline gap-3">
                  <div>
                    <div className="text-xl font-bold tabular-nums text-foreground">
                      {health.analyzers.filter((a) => a.online).length}/{health.analyzers.length}
                    </div>
                    <div className="text-[11px] text-muted">LIS online</div>
                  </div>
                  <div className="h-7 w-px bg-border" />
                  <div>
                    <div className="text-xl font-bold tabular-nums text-foreground">
                      {health.irdHealth.submittedCount.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-muted">
                      IRD synced · <span className={irdIssues > 0 ? 'font-semibold text-danger' : ''}>{irdIssues} failed</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] text-muted">
                  {Object.entries(health.organizationsByType).map(([type, count]) => (
                    <span key={type} className="rounded bg-surface-muted px-1.5 py-0.5">
                      {ORGANIZATION_TYPE_LABEL[type as OrganizationType] ?? type}: <strong>{count}</strong>
                    </span>
                  ))}
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Middle row: LIS Bridges + Database Largest Tables */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="LIS Analyzer Bridges (All Tenants)"
                description="Live heartbeat monitor across connected lab machines (online = heartbeat within 15m)."
              />
              <CardBody className="p-0">
                {health.analyzers.length === 0 ? (
                  <div className="p-5">
                    <EmptyState title="No active analyzers" message="No clinics have configured LIS analyzer bridges yet." />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                        <tr>
                          <th className="px-4 py-2.5">Clinic</th>
                          <th className="px-4 py-2.5">Analyzer</th>
                          <th className="px-4 py-2.5">Protocol</th>
                          <th className="px-4 py-2.5">Last Heartbeat</th>
                          <th className="px-4 py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {health.analyzers.map((a) => (
                          <tr key={a.id}>
                            <td className="px-4 py-2.5 font-medium text-foreground">{a.organizationName}</td>
                            <td className="px-4 py-2.5">
                              <span className="font-medium text-foreground">{a.name}</span>
                              <div className="font-mono text-[10px] text-muted">{a.code}</div>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{a.protocol}</td>
                            <td className="px-4 py-2.5 tabular-nums text-muted">{relativeTime(a.lastSeenAt)}</td>
                            <td className="px-4 py-2.5 text-right">
                              <Badge tone={a.online ? 'success' : 'warning'} variant="subtle">
                                <span className="inline-flex items-center gap-1">
                                  {a.online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                                  {a.online ? 'Online' : 'Offline'}
                                </span>
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Database Storage Breakdown (Top 12 Tables)"
                description="Spots fast-growing tables like audit_log before disk pressure hits."
              />
              <CardBody className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Table</th>
                        <th className="px-4 py-2.5 text-right">Rows</th>
                        <th className="px-4 py-2.5 text-right">Data</th>
                        <th className="px-4 py-2.5 text-right">Index</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 tabular-nums">
                      {health.database.largestTables.map((row) => (
                        <tr key={row.tableName}>
                          <td className="px-4 py-2 font-mono text-[11px] font-medium text-foreground">{row.tableName}</td>
                          <td className="px-4 py-2 text-right text-muted">{row.rowCount.toLocaleString()}</td>
                          <td className="px-4 py-2 text-right text-muted">{row.dataMb} MB</td>
                          <td className="px-4 py-2 text-right text-muted">{row.indexMb} MB</td>
                          <td className="px-4 py-2 text-right font-semibold text-foreground">{row.totalMb} MB</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Recent Database Backups */}
          <Card>
            <CardHeader
              title="Recent Platform Backups"
              description="Whole-instance MySQL dumps (platform-operator only since V162)."
              action={
                <Button size="sm" variant="secondary" onClick={() => navigate('/app/backups')}>
                  Manage all backups
                </Button>
              }
            />
            <CardBody className="p-0">
              {health.recentBackups.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="No backup runs recorded" message="Click 'Run DB backup' above to create an on-demand snapshot." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Started</th>
                        <th className="px-4 py-2.5">Triggered By</th>
                        <th className="px-4 py-2.5 text-right">Size</th>
                        <th className="px-4 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 tabular-nums">
                      {health.recentBackups.map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-2 text-foreground">
                            {new Date(b.startedAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-2 text-muted">{b.triggeredBy ?? 'scheduler'}</td>
                          <td className="px-4 py-2 text-right font-medium">{formatBytes(b.sizeBytes)}</td>
                          <td className="px-4 py-2 text-right">
                            <Badge tone={b.status === 'SUCCEEDED' ? 'success' : b.status === 'FAILED' ? 'danger' : 'info'} variant="subtle">
                              {b.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Platform-Wide Announcements & Maintenance Banners */}
          <Card>
            <CardHeader
              title="Platform Announcements & Maintenance Banners"
              description="Publish targeted in-app banners to all clinics or a specific facility type (shown live at the top of AppShell)."
            />
            <CardBody className="space-y-4">
              <div className="grid gap-3 rounded-lg border border-border bg-surface-muted/30 p-3.5 sm:grid-cols-12">
                <input
                  type="text"
                  placeholder="Banner title (e.g. Scheduled maintenance Sunday 2:00 AM)"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="h-9 rounded-md border border-input bg-surface px-3 text-xs text-foreground sm:col-span-5"
                />
                <select
                  aria-label="Announcement severity"
                  value={annSeverity}
                  onChange={(e) => setAnnSeverity(e.target.value as 'INFO' | 'WARNING' | 'CRITICAL')}
                  className="h-9 rounded-md border border-input bg-surface px-2.5 text-xs text-foreground sm:col-span-2"
                >
                  <option value="INFO">Info</option>
                  <option value="WARNING">Warning</option>
                  <option value="CRITICAL">Critical</option>
                </select>
                <select
                  aria-label="Target facility type"
                  value={annTarget}
                  onChange={(e) => setAnnTarget(e.target.value)}
                  className="h-9 rounded-md border border-input bg-surface px-2.5 text-xs text-foreground sm:col-span-3"
                >
                  <option value="">All clinics</option>
                  <option value="PATHOLOGY_LAB">Pathology labs only</option>
                  <option value="POLYCLINIC">Polyclinics only</option>
                  <option value="HOSPITAL">Hospitals only</option>
                  <option value="CUSTOM">Custom only</option>
                </select>
                <Button
                  size="sm"
                  onClick={handlePublishAnnouncement}
                  loading={savingAnn}
                  className="sm:col-span-2"
                >
                  <Megaphone className="h-3.5 w-3.5" aria-hidden />
                  Publish
                </Button>
                <input
                  type="text"
                  placeholder="Banner message shown to users…"
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  className="h-9 rounded-md border border-input bg-surface px-3 text-xs text-foreground sm:col-span-12"
                />
              </div>

              {announcementsQ.data && announcementsQ.data.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border text-xs">
                  {announcementsQ.data.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            tone={a.severity === 'CRITICAL' ? 'danger' : a.severity === 'WARNING' ? 'warning' : 'info'}
                            variant="subtle"
                          >
                            {a.severity}
                          </Badge>
                          <Badge tone={a.liveNow ? 'success' : 'neutral'} variant="subtle">
                            {a.liveNow ? 'Live' : 'Paused'}
                          </Badge>
                          <span className="font-semibold text-foreground">{a.title}</span>
                          <span className="text-[11px] text-muted">
                            ({a.targetType ? ORGANIZATION_TYPE_LABEL[a.targetType] : 'All clinics'})
                          </span>
                        </div>
                        <p className="mt-0.5 text-muted">{a.message}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => handleToggleAnnouncement(a.id)}>
                          {a.active ? 'Pause' : 'Resume'}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          aria-label="Delete announcement"
                          onClick={() => handleDeleteAnnouncement(a.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          {/* Cross-Tenant Global Security & Audit Explorer */}
          <Card>
            <CardHeader
              title="Cross-Tenant Security & Audit Explorer"
              description="Search platform-wide operator, RBAC, backup, authentication, and clinical audit trails across all organizations."
            />
            <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
              <div className="w-full sm:w-64">
                <SearchInput
                  value={auditQuery}
                  onChange={(e) => {
                    setAuditQuery(e.target.value);
                    setAuditPage(0);
                  }}
                  placeholder="Search actor, summary, entity ID…"
                />
              </div>
              <select
                aria-label="Filter by module"
                value={auditModule}
                onChange={(e) => {
                  setAuditModule(e.target.value);
                  setAuditPage(0);
                }}
                className="h-9 rounded-md border border-input bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="">All modules</option>
                <option value="PLATFORM">PLATFORM</option>
                <option value="AUTH">AUTH</option>
                <option value="USER">USER</option>
                <option value="RBAC">RBAC</option>
                <option value="BACKUP">BACKUP</option>
                <option value="BILLING">BILLING</option>
                <option value="IRD">IRD</option>
                <option value="LAB_ORDER">LAB_ORDER</option>
                <option value="IPD">IPD</option>
                <option value="OPD">OPD</option>
              </select>
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden />
                {auditQ.data ? `${auditQ.data.totalElements.toLocaleString()} events` : ''}
              </span>
            </div>
            <CardBody className="p-0">
              {auditQ.loading && !auditQ.data ? (
                <div className="p-5">
                  <LoadingState label="Loading global audit log…" />
                </div>
              ) : auditQ.error ? (
                <div className="p-5">
                  <ErrorState message={auditQ.error} onRetry={auditQ.refetch} />
                </div>
              ) : auditQ.data && auditQ.data.content.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="No matching audit events" message="Broaden your search or module filter." />
                </div>
              ) : (
                auditQ.data && (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                          <tr>
                            <th className="px-4 py-2.5">Time</th>
                            <th className="px-4 py-2.5">Clinic</th>
                            <th className="px-4 py-2.5">Actor</th>
                            <th className="px-4 py-2.5">Module / Action</th>
                            <th className="px-4 py-2.5">Summary</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {auditQ.data.content.map((ev) => (
                            <tr key={ev.id}>
                              <td className="whitespace-nowrap px-4 py-2 tabular-nums text-muted">
                                {ev.createdAt ? relativeTime(ev.createdAt) : '—'}
                              </td>
                              <td className="px-4 py-2 font-medium text-foreground">{ev.organizationName}</td>
                              <td className="px-4 py-2 font-mono text-[11px] text-muted">{ev.actor}</td>
                              <td className="whitespace-nowrap px-4 py-2">
                                <Badge tone={ev.module === 'PLATFORM' || ev.module === 'BACKUP' ? 'warning' : 'neutral'} variant="subtle">
                                  {ev.module}:{ev.action}
                                </Badge>
                              </td>
                              <td className="max-w-md truncate px-4 py-2 text-foreground" title={ev.summary ?? undefined}>
                                {ev.summary ?? `${ev.entityType ?? ''} #${ev.entityId ?? ''}`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination
                      page={auditQ.data.page}
                      totalPages={auditQ.data.totalPages}
                      totalElements={auditQ.data.totalElements}
                      onPageChange={(p) => setAuditPage(p)}
                      pageSize={20}
                    />
                  </>
                )
              )}
            </CardBody>
          </Card>

          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            Telemetry snapshot captured at {new Date(health.capturedAt).toLocaleTimeString()}.
          </p>
        </div>
      )}
    </>
  );
}
