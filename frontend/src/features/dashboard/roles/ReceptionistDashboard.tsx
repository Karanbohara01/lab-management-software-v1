import { BedDouble, ClipboardPlus, CreditCard, ScanLine, Smile, Stethoscope, UserPlus } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { opdApi } from '@/features/opd/api';
import { ipdApi } from '@/features/ipd/api';
import { dentalApi } from '@/features/dental/api';
import { billingCounterApi } from '@/features/billing/counterApi';
import { formatMoney } from '@/lib/money';
import { FlatFollowUpIcon } from '@/features/opd/OpdFlatIcons';
import { FlatDentalDeskIcon } from '@/components/ui/SectionFlatIcons';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  FlatDashDuesIcon,
  FlatDashIpdBedIcon,
  FlatDashNewOrderIcon,
  FlatDashOpdIcon,
  FlatDashOrdersIcon,
  FlatDashPatientsIcon,
} from '../components/DashboardFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { StatTileRow, type StatTileData } from '../components/StatTile';
import { QueueShell } from '../components/queues/QueueShell';
import { TodaysAppointments } from '../components/queues/TodaysAppointments';
import { DraftOrders } from '../components/queues/DraftOrders';
import { OutstandingInvoices } from '../components/queues/OutstandingInvoices';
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

/**
 * Front desk: registration, OPD/Dental check-ins, appointments, admissions, orders, and billing.
 * Automatically adapts between full Hospital Front Desk, dedicated Dental Clinic, and Pathology Reception.
 */
export function ReceptionistDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasDental, hasRadiology, isDentalOnly, hasAnyHospitalModule } = useModuleAccess();

  const canOpd = hasOpd && hasPermission(PERMISSIONS.OPD_READ);
  const canIpd = hasIpd && hasPermission(PERMISSIONS.IPD_READ);
  const canDental = hasDental && hasPermission(PERMISSIONS.DENTAL_READ);
  const canRadiology = hasRadiology && hasPermission(PERMISSIONS.RADIOLOGY_READ);
  const canLabOrders = hasPermission(PERMISSIONS.LAB_ORDER_READ);
  const canBillingCounter = hasPermission(PERMISSIONS.INVOICE_READ);
  const todayIso = localTodayIso();

  const opdStatsQ = useQuery(() => (canOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)), [canOpd]);
  const opdQueueQ = useQuery(() => (canOpd ? opdApi.visits.queue() : Promise.resolve(null)), [canOpd]);
  const ipdStatsQ = useQuery(() => (canIpd ? ipdApi.stats().catch(() => null) : Promise.resolve(null)), [canIpd]);
  const dentalStatsQ = useQuery(
    () => (canDental ? dentalApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDental],
  );
  const dentalQueueQ = useQuery(
    () => (canDental ? dentalApi.visits.list({ visitDate: todayIso, size: 12 }) : Promise.resolve(null)),
    [canDental, todayIso],
  );
  const pendingDuesQ = useQuery(
    () => (canBillingCounter ? billingCounterApi.pendingDues().catch(() => []) : Promise.resolve([])),
    [canBillingCounter],
  );

  const refreshAll = () => {
    onRefresh();
    opdStatsQ.refetch();
    opdQueueQ.refetch();
    ipdStatsQ.refetch();
    dentalStatsQ.refetch();
    dentalQueueQ.refetch();
    pendingDuesQ.refetch();
  };

  const opdStats = opdStatsQ.data;
  const ipdStats = ipdStatsQ.data;
  const dentalStats = dentalStatsQ.data;
  const activeOpdQueue = (opdQueueQ.data ?? []).filter(
    (v) => v.status === 'WAITING' || v.status === 'VITALS_DONE' || v.status === 'IN_CONSULTATION',
  );
  const todayDentalVisits = (dentalQueueQ.data?.content ?? []).filter((v) => v.status !== 'CANCELLED');
  const pendingDues = pendingDuesQ.data ?? [];

  const stats: StatTileData[] = [
    { label: "Today's patients", value: summary.todayPatients, icon: FlatDashPatientsIcon, to: '/app/patients' },
    {
      label: "Today's appointments",
      value: summary.todayAppointments,
      icon: FlatFollowUpIcon,
      to: '/app/appointments',
    },
    ...(canDental
      ? [
          {
            label: "Today's dental visits",
            value: dentalStats?.totalVisitsToday ?? todayDentalVisits.length,
            icon: FlatDentalDeskIcon,
            to: '/app/dental',
          },
        ]
      : []),
    ...(canOpd
      ? [
          {
            label: 'OPD queue waiting',
            value: (opdStats?.waitingCount ?? 0) + (opdStats?.vitalsDoneCount ?? 0),
            icon: FlatDashOpdIcon,
            to: '/app/opd',
            tone: ((opdStats?.emergencyCount ?? 0) > 0 ? 'warning' : 'neutral') as 'neutral' | 'warning',
          },
        ]
      : []),
    ...(canIpd
      ? [
          {
            label: 'Occupied beds',
            value: ipdStats ? `${ipdStats.occupiedBeds} / ${ipdStats.totalBeds}` : '—',
            icon: FlatDashIpdBedIcon,
            to: '/app/ipd',
          },
        ]
      : []),
    ...(!hasAnyHospitalModule && canLabOrders
      ? [{ label: "Today's orders", value: summary.todayOrders, icon: FlatDashOrdersIcon, to: '/app/orders' }]
      : []),
    {
      label: 'Outstanding balance',
      value: formatMoney(summary.outstandingBalance),
      icon: FlatDashDuesIcon,
      to: canBillingCounter ? '/app/billing-counter' : '/app/invoices?unpaidOnly=true',
      tone: summary.outstandingBalance > 0 ? 'warning' : 'neutral',
    },
  ];

  const primaryAction =
    canOpd && hasPermission(PERMISSIONS.OPD_WRITE)
      ? { label: 'OPD check-in', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/opd') }
      : canDental && hasPermission(PERMISSIONS.DENTAL_WRITE)
        ? { label: 'Dental Desk', icon: FlatDentalDeskIcon, onClick: () => navigate('/app/dental') }
        : hasPermission(PERMISSIONS.PATIENT_WRITE)
          ? { label: 'Register patient', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/patients/new') }
          : undefined;

  return (
    <>
      <DashboardHeader
        subtitle={
          isDentalOnly
            ? 'Registrations, dental chair check-ins, appointments, and front-desk billing.'
            : hasAnyHospitalModule
              ? 'Registrations, OPD check-ins, appointments, admissions, and front-desk billing.'
              : 'Registrations, draft orders and billing waiting on the front desk.'
        }
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={primaryAction}
      />

      <HospitalCareFlow dentalStats={dentalStats} />

      {hasAnyHospitalModule && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {canDental && (
            <button
              type="button"
              onClick={() => navigate('/app/dental')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <Smile className="h-3.5 w-3.5 text-sky-600" aria-hidden />
              {t('Dental Desk')}
            </button>
          )}
          {canOpd && (
            <button
              type="button"
              onClick={() => navigate('/app/opd')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <Stethoscope className="h-3.5 w-3.5 text-rose-500" aria-hidden />
              {t('OPD check-in')}
            </button>
          )}
          {hasPermission(PERMISSIONS.PATIENT_WRITE) && (
            <button
              type="button"
              onClick={() => navigate('/app/patients/new')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <UserPlus className="h-3.5 w-3.5 text-primary" aria-hidden />
              {t('Register patient')}
            </button>
          )}
          {canIpd && (
            <button
              type="button"
              onClick={() => navigate('/app/ipd')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <BedDouble className="h-3.5 w-3.5 text-teal-600" aria-hidden />
              {t('Admit IPD')}
            </button>
          )}
          {canRadiology && (
            <button
              type="button"
              onClick={() => navigate('/app/radiology')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <ScanLine className="h-3.5 w-3.5 text-sky-600" aria-hidden />
              {t('Order imaging')}
            </button>
          )}
          {hasPermission(PERMISSIONS.LAB_ORDER_WRITE) && (
            <button
              type="button"
              onClick={() => navigate('/app/orders/new')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <ClipboardPlus className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
              {t('New lab order')}
            </button>
          )}
          {canBillingCounter && (
            <button
              type="button"
              onClick={() => navigate('/app/billing-counter')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <CreditCard className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
              {t('Billing Counter')}
            </button>
          )}
          {canBillingCounter && (
            <button
              type="button"
              onClick={() => navigate('/app/master-bill')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <CreditCard className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" aria-hidden />
              {t('Master bill')}
            </button>
          )}
        </div>
      )}

      <StatTileRow stats={stats} />

      <div className="grid gap-4 lg:grid-cols-2">
        {canOpd && (
          <QueueShell
            title="Live OPD queue"
            description="Outpatients checked in today waiting for triage or consultation."
            count={activeOpdQueue.length}
            viewAllTo="/app/opd"
            loading={opdQueueQ.loading && !opdQueueQ.data}
            error={opdQueueQ.error}
            onRetry={opdQueueQ.refetch}
            isEmpty={!!opdQueueQ.data && activeOpdQueue.length === 0}
            emptyMessage="No patients currently waiting in the OPD queue."
          >
            <ul className="divide-y divide-border">
              {activeOpdQueue.slice(0, 8).map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/app/opd/consult/${v.id}`)}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-primary">{v.tokenDisplay}</span>
                      <span className="truncate text-sm font-medium text-foreground">{v.patientName}</span>
                      <Badge
                        tone={
                          v.triagePriority === 'EMERGENCY'
                            ? 'danger'
                            : v.status === 'IN_CONSULTATION'
                              ? 'info'
                              : 'warning'
                        }
                        variant="subtle"
                      >
                        {v.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted">
                      {v.doctorName}
                      {v.paymentStatus !== 'PAID' ? ` · ${t('Fee due')} ${formatMoney(Math.max(0, v.netFee - v.paidAmount))}` : ''}
                    </p>
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/app/opd')}>
                    {t('Open')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        )}

        {canDental && (
          <QueueShell
            title="Today's dental chair queue"
            description="Patients checked in for dental consultations, procedures, and follow-ups today."
            count={todayDentalVisits.length}
            viewAllTo="/app/dental"
            loading={dentalQueueQ.loading && !dentalQueueQ.data}
            error={dentalQueueQ.error}
            onRetry={dentalQueueQ.refetch}
            isEmpty={!!dentalQueueQ.data && todayDentalVisits.length === 0}
            emptyMessage="No dental visits scheduled for today."
          >
            <ul className="divide-y divide-border">
              {todayDentalVisits.slice(0, 8).map((v) => (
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
                      {v.doctorName}
                      {v.paymentStatus !== 'PAID'
                        ? ` · ${t('Due')} ${formatMoney(Math.max(0, v.consultationFee - v.paidAmount))}`
                        : ''}
                    </p>
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/app/dental/visit/${v.id}`)}>
                    {t('Open EMR')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        )}

        <TodaysAppointments />

        {canLabOrders && <DraftOrders />}

        {canBillingCounter && pendingDues.length > 0 ? (
          <QueueShell
            title="Pending orders & counter dues"
            description="Unbilled consultations, procedures, and balances ready for Billing Counter settlement."
            count={pendingDues.length}
            viewAllTo="/app/billing-counter"
            loading={pendingDuesQ.loading && !pendingDuesQ.data}
            error={pendingDuesQ.error}
            onRetry={pendingDuesQ.refetch}
            isEmpty={false}
            emptyMessage="No pending orders waiting for payment."
          >
            <ul className="divide-y divide-border">
              {pendingDues.slice(0, 8).map((item) => (
                <li key={`${item.kind}-${item.id}`} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate('/app/billing-counter')}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">{item.patientName}</span>
                      <Badge tone="warning" variant="subtle">
                        {item.department}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted">
                      {item.description} ·{' '}
                      <span className="font-semibold tabular-nums text-danger">{formatMoney(item.balanceDue)}</span>
                    </p>
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/app/billing-counter')}>
                    {t('Collect')}
                  </Button>
                </li>
              ))}
            </ul>
          </QueueShell>
        ) : (
          <OutstandingInvoices />
        )}
      </div>
    </>
  );
}
