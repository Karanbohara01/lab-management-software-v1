import { Activity, BedDouble, ClipboardList, LogOut, Pill, Stethoscope } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ipdApi } from '@/features/ipd/api';
import { opdApi } from '@/features/opd/api';
import { pharmacyApi } from '@/features/pharmacy/api';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  FlatDashIpdBedIcon,
  FlatDashOpdIcon,
  FlatDashPatientsIcon,
  FlatDashPharmacyIcon,
} from '../components/DashboardFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { StatTileRow, type StatTileData } from '../components/StatTile';
import { QueueShell } from '../components/queues/QueueShell';
import { SectionHeader } from '../components/SectionHeader';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

function triageTone(level: string): 'danger' | 'warning' | 'neutral' {
  if (level === 'CRITICAL' || level === 'EMERGENCY') return 'danger';
  if (level === 'URGENT') return 'warning';
  return 'neutral';
}

/** Nursing & Ward Incharge landing desk: live bed census, active inpatients, OPD triage, and ward indents. */
export function NurseDashboard({ lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasIpd, hasOpd, hasPharmacy } = useModuleAccess();

  const canIpd = hasIpd && hasPermission(PERMISSIONS.IPD_READ);
  const canOpd = hasOpd && hasPermission(PERMISSIONS.OPD_READ);
  const canPharmacy = hasPharmacy && hasPermission(PERMISSIONS.PHARMACY_READ);

  const ipdStatsQ = useQuery(() => (canIpd ? ipdApi.stats().catch(() => null) : Promise.resolve(null)), [canIpd]);
  const wardsQ = useQuery(() => (canIpd ? ipdApi.wards.list().catch(() => []) : Promise.resolve([])), [canIpd]);
  const admissionsQ = useQuery(
    () => (canIpd ? ipdApi.admissions.list({ status: 'ADMITTED', size: 8 }) : Promise.resolve(null)),
    [canIpd],
  );
  const opdStatsQ = useQuery(() => (canOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)), [canOpd]);
  const opdWaitingQ = useQuery(
    () => (canOpd ? opdApi.visits.list({ status: 'WAITING', size: 8 }) : Promise.resolve(null)),
    [canOpd],
  );
  const indentsQ = useQuery(
    () => (canPharmacy ? pharmacyApi.wardIndents.list({ status: 'PENDING', size: 6 }) : Promise.resolve(null)),
    [canPharmacy],
  );

  const refreshAll = () => {
    onRefresh();
    ipdStatsQ.refetch();
    wardsQ.refetch();
    admissionsQ.refetch();
    opdStatsQ.refetch();
    opdWaitingQ.refetch();
    indentsQ.refetch();
  };

  const ipdStats = ipdStatsQ.data;
  const opdStats = opdStatsQ.data;
  const wards = wardsQ.data ?? [];

  const stats: StatTileData[] = [
    ...(canIpd
      ? [
          {
            label: 'Occupied beds',
            value: ipdStats ? `${ipdStats.occupiedBeds} / ${ipdStats.totalBeds}` : '—',
            icon: FlatDashIpdBedIcon,
            to: '/app/ipd',
            tone: (ipdStats && ipdStats.occupancyRate >= 85 ? 'warning' : 'neutral') as 'neutral' | 'warning',
          },
          {
            label: 'Active inpatients',
            value: ipdStats?.activeAdmissionsCount ?? admissionsQ.data?.totalElements ?? 0,
            icon: FlatDashPatientsIcon,
            to: '/app/ipd/admissions',
          },
        ]
      : []),
    ...(canOpd
      ? [
          {
            label: 'Awaiting OPD triage',
            value: opdStats?.waitingCount ?? opdWaitingQ.data?.totalElements ?? 0,
            icon: FlatDashOpdIcon,
            to: '/app/opd/triage',
            tone: ((opdStats?.waitingCount ?? 0) > 0 ? 'warning' : 'neutral') as 'neutral' | 'warning',
          },
        ]
      : []),
    ...(canPharmacy
      ? [
          {
            label: 'Pending ward indents',
            value: indentsQ.data?.totalElements ?? 0,
            icon: FlatDashPharmacyIcon,
            to: '/app/pharmacy/ward-indents',
            tone: ((indentsQ.data?.totalElements ?? 0) > 0 ? 'warning' : 'neutral') as 'neutral' | 'warning',
          },
        ]
      : []),
  ];

  const primaryAction = canIpd
    ? { label: 'Bed census', icon: FlatDashIpdBedIcon, onClick: () => navigate('/app/ipd') }
    : canOpd
      ? { label: 'OPD triage', icon: FlatDashOpdIcon, onClick: () => navigate('/app/opd/triage') }
      : undefined;

  return (
    <>
      <DashboardHeader
        subtitle="Live ward census, inpatient care, and OPD nursing triage."
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={primaryAction}
      />

      <HospitalCareFlow />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {canIpd && (
          <button
            type="button"
            onClick={() => navigate('/app/ipd')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <BedDouble className="h-3.5 w-3.5 text-primary" aria-hidden />
            {t('Bed census')}
          </button>
        )}
        {canOpd && (
          <button
            type="button"
            onClick={() => navigate('/app/opd/triage')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <Activity className="h-3.5 w-3.5 text-rose-500" aria-hidden />
            {t('OPD triage')}
          </button>
        )}
        {canIpd && (
          <button
            type="button"
            onClick={() => navigate('/app/ipd/admissions')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <ClipboardList className="h-3.5 w-3.5 text-teal-600" aria-hidden />
            {t('Admissions roster')}
          </button>
        )}
        {canIpd && (
          <button
            type="button"
            onClick={() => navigate('/app/ipd/discharge')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <LogOut className="h-3.5 w-3.5 text-amber-600" aria-hidden />
            {t('Discharge clearance')}
          </button>
        )}
        {canPharmacy && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/ward-indents')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <Pill className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
            {t('Ward indents')}
          </button>
        )}
        {canOpd && (
          <button
            type="button"
            onClick={() => navigate('/app/opd')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <Stethoscope className="h-3.5 w-3.5 text-sky-600" aria-hidden />
            {t('OPD queue')}
          </button>
        )}
      </div>

      <StatTileRow stats={stats} />

      <div className="grid gap-4 lg:grid-cols-2">
        {canIpd && (
          <QueueShell
            title="Active inpatients"
            description="Admitted ward patients ready for vitals, MAR, and shift handover."
            count={admissionsQ.data?.totalElements}
            viewAllTo="/app/ipd/admissions"
            loading={admissionsQ.loading && !admissionsQ.data}
            error={admissionsQ.error}
            onRetry={admissionsQ.refetch}
            isEmpty={!!admissionsQ.data && admissionsQ.data.content.length === 0}
            emptyMessage="No active inpatient admissions right now."
          >
            <ul className="divide-y divide-border">
              {admissionsQ.data?.content.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/app/ipd/patient/${a.id}`)}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">{a.patientName}</span>
                      <span className="font-mono text-xs text-muted">{a.bedNumber}</span>
                      <Badge tone={triageTone(a.triageLevel)} variant="subtle">
                        {a.triageLevel}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted">
                      {a.wardName} · {a.attendingDoctorName} · {a.losDays}d
                    </p>
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/app/ipd/patient/${a.id}`)}>
                    {t('Workstation')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        )}

        {canOpd && (
          <QueueShell
            title="OPD triage queue"
            description="Checked-in outpatients waiting for vitals before consultation."
            count={opdWaitingQ.data?.totalElements}
            viewAllTo="/app/opd/triage"
            loading={opdWaitingQ.loading && !opdWaitingQ.data}
            error={opdWaitingQ.error}
            onRetry={opdWaitingQ.refetch}
            isEmpty={!!opdWaitingQ.data && opdWaitingQ.data.content.length === 0}
            emptyMessage="All checked-in OPD patients have triage vitals recorded."
          >
            <ul className="divide-y divide-border">
              {opdWaitingQ.data?.content.map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate('/app/opd/triage')}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-primary">{v.tokenDisplay}</span>
                      <span className="truncate text-sm font-medium text-foreground">{v.patientName}</span>
                      {v.triagePriority !== 'ROUTINE' && (
                        <Badge tone={triageTone(v.triagePriority)} variant="subtle">
                          {v.triagePriority}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted">
                      {v.doctorName}
                      {v.chiefComplaint ? ` · ${v.chiefComplaint}` : ''}
                    </p>
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/app/opd/triage')}>
                    {t('Record vitals')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        )}

        {canIpd && wards.length > 0 && (
          <Card className="min-w-0 p-5">
            <SectionHeader
              title="Ward occupancy"
              description="Bed availability across active hospital wards."
              icon={FlatDashIpdBedIcon}
              action={
                <Button size="sm" variant="ghost" onClick={() => navigate('/app/ipd/wards')}>
                  {t('View all')}
                </Button>
              }
            />
            <ul className="space-y-3">
              {wards.slice(0, 6).map((w) => {
                const total = Math.max(w.totalBeds, w.occupiedBedsCount + w.vacantBedsCount);
                const pct = total > 0 ? Math.round((w.occupiedBedsCount / total) * 100) : 0;
                return (
                  <li key={w.id}>
                    <button
                      type="button"
                      onClick={() => navigate('/app/ipd')}
                      className="block w-full text-left hover:opacity-90"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          {w.name}
                          {w.floorNumber ? <span className="text-muted"> · {w.floorNumber}</span> : null}
                        </span>
                        <span className="font-mono tabular-nums text-muted">
                          {w.occupiedBedsCount}/{total} ({w.vacantBedsCount} {t('vacant')})
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-surface-muted">
                        <div
                          className={`h-2 rounded-full ${pct >= 85 ? 'bg-warning' : 'bg-primary'}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {canPharmacy && (
          <QueueShell
            title="Ward medication indents"
            description="Pending medicine supply requests submitted by nursing stations."
            count={indentsQ.data?.totalElements}
            viewAllTo="/app/pharmacy/ward-indents"
            loading={indentsQ.loading && !indentsQ.data}
            error={indentsQ.error}
            onRetry={indentsQ.refetch}
            isEmpty={!!indentsQ.data && indentsQ.data.content.length === 0}
            emptyMessage="No pending ward medication indents."
          >
            <ul className="divide-y divide-border">
              {indentsQ.data?.content.map((ind) => (
                <li key={ind.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-foreground">{ind.indentNumber}</span>
                      <span className="truncate text-sm font-medium text-foreground">{ind.wardName}</span>
                      {ind.urgency !== 'ROUTINE' && (
                        <Badge tone={ind.urgency === 'STAT_EMERGENCY' ? 'danger' : 'warning'} variant="subtle">
                          {ind.urgency.replace('_', ' ')}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted">
                      {ind.requestedBy} · {ind.items.length} {t('items')}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/app/pharmacy/ward-indents')}>
                    {t('Open')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        )}
      </div>
    </>
  );
}
