import { AlertTriangle, FileText, Film, Layers, ScanLine } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { ROLES } from '@/features/auth/permissions';
import { radiologyApi } from '@/features/radiology/api';
import { formatDateTime } from '@/features/patients/format';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  FlatDashDuesIcon,
  FlatDashOrdersIcon,
  FlatDashRadiologyIcon,
  FlatDashReportsIcon,
} from '../components/DashboardFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { StatTileRow } from '../components/StatTile';
import { QueueShell } from '../components/queues/QueueShell';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

/** Radiologist & Radiology Technologist landing desk: modality worklist, PACS studies, reporting & critical findings. */
export function RadiologistDashboard({ lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasRole } = useAuth();
  const isTech = hasRole(ROLES.RADIOLOGY_TECHNOLOGIST) && !hasRole(ROLES.RADIOLOGIST);

  const statsQ = useQuery(() => radiologyApi.stats().catch(() => null), []);
  const orderedQ = useQuery(() => radiologyApi.orders.list({ status: 'ORDERED', size: 8 }), []);
  const acquiredQ = useQuery(() => radiologyApi.studies.list({ status: 'ACQUIRED', size: 8 }), []);
  const criticalQ = useQuery(() => radiologyApi.reports.list({ isCritical: true, size: 6 }), []);

  const refreshAll = () => {
    onRefresh();
    statsQ.refetch();
    orderedQ.refetch();
    acquiredQ.refetch();
    criticalQ.refetch();
  };

  const stats = statsQ.data;

  return (
    <>
      <DashboardHeader
        subtitle={
          isTech
            ? 'Modality worklist, image acquisition, and urgent imaging orders.'
            : 'Studies awaiting reporting, critical findings, and imaging worklist.'
        }
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={
          isTech
            ? { label: 'Imaging queue', icon: FlatDashRadiologyIcon, onClick: () => navigate('/app/radiology') }
            : { label: 'Reporting desk', icon: FlatDashReportsIcon, onClick: () => navigate('/app/radiology/reporting') }
        }
      />

      <HospitalCareFlow />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => navigate('/app/radiology')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <ScanLine className="h-3.5 w-3.5 text-primary" aria-hidden />
          {t('Imaging queue')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/radiology/studies')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <Film className="h-3.5 w-3.5 text-sky-600" aria-hidden />
          {t('PACS studies')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/radiology/reporting')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <FileText className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
          {t('Reporting desk')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/radiology/templates')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <Layers className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
          {t('Report templates')}
        </button>
      </div>

      <StatTileRow
        stats={[
          {
            label: "Today's imaging orders",
            value: stats?.totalOrdersToday ?? 0,
            icon: FlatDashOrdersIcon,
            to: '/app/radiology',
          },
          {
            label: 'Pending acquisitions',
            value: stats?.pendingAcquisitions ?? orderedQ.data?.totalElements ?? 0,
            icon: FlatDashRadiologyIcon,
            to: '/app/radiology',
            tone: (stats?.pendingAcquisitions ?? 0) > 0 ? 'warning' : 'neutral',
          },
          {
            label: 'Pending reports',
            value: stats?.pendingReports ?? acquiredQ.data?.totalElements ?? 0,
            icon: FlatDashReportsIcon,
            to: '/app/radiology/reporting',
            tone: (stats?.pendingReports ?? 0) > 0 ? 'warning' : 'neutral',
          },
          {
            label: 'Critical findings',
            value: stats?.criticalAlertsCount ?? criticalQ.data?.totalElements ?? 0,
            icon: FlatDashDuesIcon,
            to: '/app/radiology/reporting',
            tone: (stats?.criticalAlertsCount ?? 0) > 0 ? 'warning' : 'neutral',
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <QueueShell
          title="Studies awaiting reporting"
          description="Acquired PACS studies ready for radiologist interpretation."
          count={acquiredQ.data?.totalElements}
          viewAllTo="/app/radiology/reporting"
          loading={acquiredQ.loading && !acquiredQ.data}
          error={acquiredQ.error}
          onRetry={acquiredQ.refetch}
          isEmpty={!!acquiredQ.data && acquiredQ.data.content.length === 0}
          emptyMessage="Every acquired study has been reported."
        >
          <ul className="divide-y divide-border">
            {acquiredQ.data?.content.map((st) => (
              <li key={st.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {st.patientName || st.accessionNumber}
                    </span>
                    <Badge tone="info" variant="subtle">
                      {st.modalityCode}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted">
                    {st.bodyPart} · {st.accessionNumber} · {formatDateTime(st.studyDate)}
                  </p>
                </div>
                <Button size="sm" onClick={() => navigate(`/app/radiology/reporting?orderId=${st.orderId}`)}>
                  {t('Report')}
                </Button>
              </li>
            ))}
          </ul>
        </QueueShell>

        <QueueShell
          title="Modality acquisition worklist"
          description="Ordered imaging scans awaiting capture by modality technologists."
          count={orderedQ.data?.totalElements}
          viewAllTo="/app/radiology"
          loading={orderedQ.loading && !orderedQ.data}
          error={orderedQ.error}
          onRetry={orderedQ.refetch}
          isEmpty={!!orderedQ.data && orderedQ.data.content.length === 0}
          emptyMessage="No pending imaging acquisitions right now."
        >
          <ul className="divide-y divide-border">
            {orderedQ.data?.content.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">{o.patientName}</span>
                    <span className="font-mono text-xs text-muted">{o.orderNumber}</span>
                    {o.urgency !== 'ROUTINE' && (
                      <Badge tone={o.urgency === 'STAT_EMERGENCY' ? 'danger' : 'warning'} variant="subtle">
                        {o.urgency.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted">
                    {o.items.map((i) => `${i.modalityCode}: ${i.procedureName}`).join(', ') || t('Imaging study')}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => navigate('/app/radiology')}>
                  {t('Acquire')}
                </Button>
              </li>
            ))}
          </ul>
        </QueueShell>

        <QueueShell
          title="Critical imaging alerts"
          description="Flagged radiology findings requiring prompt clinician communication."
          count={criticalQ.data?.totalElements}
          viewAllTo="/app/radiology/reporting"
          loading={criticalQ.loading && !criticalQ.data}
          error={criticalQ.error}
          onRetry={criticalQ.refetch}
          isEmpty={!!criticalQ.data && criticalQ.data.content.length === 0}
          emptyMessage="No critical imaging alerts logged."
        >
          <ul className="divide-y divide-border">
            {criticalQ.data?.content.map((rep) => (
              <li key={rep.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-foreground">{rep.reportNumber}</span>
                    <Badge tone="danger" variant="subtle">
                      {rep.status}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted">{rep.impression}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => navigate(`/app/radiology/reporting?orderId=${rep.orderId}`)}>
                  {t('Open')}
                </Button>
              </li>
            ))}
          </ul>
        </QueueShell>
      </div>
    </>
  );
}
