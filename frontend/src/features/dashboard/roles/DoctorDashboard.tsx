import { BedDouble, Smile, Stethoscope } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { opdApi } from '@/features/opd/api';
import { dentalApi } from '@/features/dental/api';
import { ordersApi } from '@/features/orders/api';
import { reportsApi } from '@/features/reports/api';
import { ORDER_STATUS_TONE } from '@/features/orders/types';
import { REPORT_STATUS_TONE } from '@/features/reports/types';
import { formatDateTime } from '@/features/patients/format';
import { DashboardHeader } from '../components/DashboardHeader';
import { FlatDashOpdIcon, FlatDashOrdersIcon, FlatDashReportsIcon } from '../components/DashboardFlatIcons';
import { FlatDentalDeskIcon } from '@/components/ui/SectionFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { QueueShell } from '../components/queues/QueueShell';
import { SectionHeader } from '../components/SectionHeader';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Clinician landing view: live OPD & Dental consultation queues (when enabled) plus permitted lab orders & reports. */
export function DoctorDashboard({ lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasDental } = useModuleAccess();

  const canOpd = hasOpd && hasPermission(PERMISSIONS.OPD_READ);
  const canIpd = hasIpd && hasPermission(PERMISSIONS.IPD_READ);
  const canDental = hasDental && hasPermission(PERMISSIONS.DENTAL_READ);
  const canLabOrders = hasPermission(PERMISSIONS.LAB_ORDER_READ);
  const canLabReports = hasPermission(PERMISSIONS.REPORT_READ);
  const todayIso = localTodayIso();

  const opdQueueQ = useQuery(() => (canOpd ? opdApi.visits.queue() : Promise.resolve(null)), [canOpd]);
  const dentalQueueQ = useQuery(
    () => (canDental ? dentalApi.visits.list({ visitDate: todayIso, size: 15 }) : Promise.resolve(null)),
    [canDental, todayIso],
  );
  const ordersQ = useQuery(() => (canLabOrders ? ordersApi.list({ size: 8 }) : Promise.resolve(null)), [canLabOrders]);
  const reportsQ = useQuery(() => (canLabReports ? reportsApi.list({ size: 8 }) : Promise.resolve(null)), [canLabReports]);

  const refreshAll = () => {
    onRefresh();
    opdQueueQ.refetch();
    dentalQueueQ.refetch();
    ordersQ.refetch();
    reportsQ.refetch();
  };

  const activeConsults = (opdQueueQ.data ?? []).filter(
    (v) => v.status === 'WAITING' || v.status === 'VITALS_DONE' || v.status === 'IN_CONSULTATION',
  );
  const todayDentalVisits = (dentalQueueQ.data?.content ?? []).filter((v) => v.status !== 'CANCELLED');

  return (
    <>
      <DashboardHeader
        subtitle={
          canDental && !canOpd
            ? "Today's dental chair schedule, odontogram EMR, and active treatment cases."
            : canOpd
              ? 'Outpatient consultation queue, inpatient rounds, and diagnostic reports.'
              : 'Recent lab orders and reports.'
        }
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={
          canOpd
            ? { label: 'Doctor desk', icon: FlatDashOpdIcon, onClick: () => navigate('/app/opd/doctor-desk') }
            : canDental
              ? { label: 'Dental Desk', icon: FlatDentalDeskIcon, onClick: () => navigate('/app/dental') }
              : undefined
        }
      />

      <HospitalCareFlow />

      {(canOpd || canIpd || canDental) && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {canDental && (
            <button
              type="button"
              onClick={() => navigate('/app/dental')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <Smile className="h-3.5 w-3.5 text-sky-600" aria-hidden />
              {t('Dental Desk & Odontogram')}
            </button>
          )}
          {canOpd && (
            <button
              type="button"
              onClick={() => navigate('/app/opd/doctor-desk')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <Stethoscope className="h-3.5 w-3.5 text-rose-500" aria-hidden />
              {t('Doctor desk')}
            </button>
          )}
          {canIpd && (
            <button
              type="button"
              onClick={() => navigate('/app/ipd/admissions')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <BedDouble className="h-3.5 w-3.5 text-teal-600" aria-hidden />
              {t('Inpatient rounds')}
            </button>
          )}
        </div>
      )}

      {canDental && (
        <div className="mb-4">
          <QueueShell
            title="Today's dental chair schedule"
            description="Patients checked in today ready for odontogram charting, perio exam, and procedures."
            count={todayDentalVisits.length}
            viewAllTo="/app/dental"
            loading={dentalQueueQ.loading && !dentalQueueQ.data}
            error={dentalQueueQ.error}
            onRetry={dentalQueueQ.refetch}
            isEmpty={!!dentalQueueQ.data && todayDentalVisits.length === 0}
            emptyMessage="No dental consultations scheduled today."
          >
            <ul className="divide-y divide-border">
              {todayDentalVisits.slice(0, 10).map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/app/dental/visit/${v.id}`)}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {v.chairName && (
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                          {v.chairName}
                          {v.scheduledTime ? ` · ${v.scheduledTime}` : ''}
                        </span>
                      )}
                      <span className="truncate text-sm font-medium text-foreground">{v.patientName}</span>
                      <Badge
                        tone={
                          v.status === 'COMPLETED'
                            ? 'success'
                            : v.status === 'PROCEDURE_IN_PROGRESS' || v.status === 'IN_CONSULTATION'
                              ? 'info'
                              : 'warning'
                        }
                        variant="subtle"
                      >
                        {v.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted">
                      {v.chiefComplaint || v.doctorName}
                      {v.medicalAlerts && !v.medicalAlerts.startsWith('NKDA') ? ` · ⚠ ${v.medicalAlerts}` : ''}
                    </p>
                  </button>
                  <Button size="sm" onClick={() => navigate(`/app/dental/visit/${v.id}`)}>
                    {t('Open EMR')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        </div>
      )}

      {canOpd && (
        <div className="mb-4">
          <QueueShell
            title="OPD consultation queue"
            description="Patients checked in today ready for clinician consultation and EMR orders."
            count={activeConsults.length}
            viewAllTo="/app/opd/doctor-desk"
            loading={opdQueueQ.loading && !opdQueueQ.data}
            error={opdQueueQ.error}
            onRetry={opdQueueQ.refetch}
            isEmpty={!!opdQueueQ.data && activeConsults.length === 0}
            emptyMessage="No patients currently waiting for consultation."
          >
            <ul className="divide-y divide-border">
              {activeConsults.slice(0, 8).map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/app/opd/consult/${v.id}`)}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-primary">{v.tokenDisplay}</span>
                      <span className="truncate text-sm font-medium text-foreground">{v.patientName}</span>
                      {v.triagePriority !== 'ROUTINE' && (
                        <Badge tone={v.triagePriority === 'EMERGENCY' ? 'danger' : 'warning'} variant="subtle">
                          {v.triagePriority}
                        </Badge>
                      )}
                      <Badge tone={v.status === 'IN_CONSULTATION' ? 'info' : 'neutral'} variant="subtle">
                        {v.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted">
                      {v.chiefComplaint || v.departmentName || v.doctorName}
                    </p>
                  </button>
                  <Button size="sm" onClick={() => navigate(`/app/opd/consult/${v.id}`)}>
                    {t('Open EMR')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        </div>
      )}

      {(canLabOrders || canLabReports) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {canLabOrders && (
            <Card className="min-w-0 p-5">
              <SectionHeader title="Recent orders" icon={FlatDashOrdersIcon} />
              {ordersQ.loading && !ordersQ.data ? (
                <LoadingState />
              ) : ordersQ.error ? (
                <ErrorState message={ordersQ.error} onRetry={ordersQ.refetch} />
              ) : (
                <ul className="divide-y divide-border">
                  {ordersQ.data?.content.map((o) => (
                    <li key={o.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/app/orders/${o.id}`)}
                        className="flex w-full items-center gap-3 py-2.5 text-left first:pt-0 last:pb-0 hover:underline"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {o.patientName} <span className="font-mono text-xs text-muted">{o.orderNumber}</span>
                          </p>
                          <p className="text-xs text-muted">{formatDateTime(o.orderedAt)}</p>
                        </div>
                        <Badge tone={ORDER_STATUS_TONE[o.status]}>{o.status}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {canLabReports && (
            <Card className="min-w-0 p-5">
              <SectionHeader title="Recent reports" icon={FlatDashReportsIcon} />
              {reportsQ.loading && !reportsQ.data ? (
                <LoadingState />
              ) : reportsQ.error ? (
                <ErrorState message={reportsQ.error} onRetry={reportsQ.refetch} />
              ) : (
                <ul className="divide-y divide-border">
                  {reportsQ.data?.content.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/app/reports/${r.id}`)}
                        className="flex w-full items-center gap-3 py-2.5 text-left first:pt-0 last:pb-0 hover:underline"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {r.patientName} <span className="font-mono text-xs text-muted">{r.reportNumber}</span>
                          </p>
                        </div>
                        <Badge tone={REPORT_STATUS_TONE[r.status]}>{r.status}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}
    </>
  );
}
