import { BedDouble, ClipboardPlus, CreditCard, ScanLine, Stethoscope, UserPlus } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { opdApi } from '@/features/opd/api';
import { ipdApi } from '@/features/ipd/api';
import { formatMoney } from '@/lib/money';
import { FlatFollowUpIcon } from '@/features/opd/OpdFlatIcons';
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

/**
 * Front desk: registration, OPD token check-ins, appointments, admissions, orders, and billing.
 * Automatically adapts between full Hospital Front Desk and Pathology-only Reception.
 */
export function ReceptionistDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasRadiology, hasAnyHospitalModule } = useModuleAccess();

  const canOpd = hasOpd && hasPermission(PERMISSIONS.OPD_READ);
  const canIpd = hasIpd && hasPermission(PERMISSIONS.IPD_READ);
  const canRadiology = hasRadiology && hasPermission(PERMISSIONS.RADIOLOGY_READ);

  const opdStatsQ = useQuery(() => (canOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)), [canOpd]);
  const opdQueueQ = useQuery(() => (canOpd ? opdApi.visits.queue() : Promise.resolve(null)), [canOpd]);
  const ipdStatsQ = useQuery(() => (canIpd ? ipdApi.stats().catch(() => null) : Promise.resolve(null)), [canIpd]);

  const refreshAll = () => {
    onRefresh();
    opdStatsQ.refetch();
    opdQueueQ.refetch();
    ipdStatsQ.refetch();
  };

  const opdStats = opdStatsQ.data;
  const ipdStats = ipdStatsQ.data;
  const activeOpdQueue = (opdQueueQ.data ?? []).filter(
    (v) => v.status === 'WAITING' || v.status === 'VITALS_DONE' || v.status === 'IN_CONSULTATION',
  );

  const stats: StatTileData[] = [
    { label: "Today's patients", value: summary.todayPatients, icon: FlatDashPatientsIcon, to: '/app/patients' },
    {
      label: "Today's appointments",
      value: summary.todayAppointments,
      icon: FlatFollowUpIcon,
      to: '/app/appointments',
    },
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
    ...(!hasAnyHospitalModule
      ? [{ label: "Today's orders", value: summary.todayOrders, icon: FlatDashOrdersIcon, to: '/app/orders' }]
      : []),
    {
      label: 'Outstanding balance',
      value: formatMoney(summary.outstandingBalance),
      icon: FlatDashDuesIcon,
      to: '/app/invoices?unpaidOnly=true',
      tone: summary.outstandingBalance > 0 ? 'warning' : 'neutral',
    },
  ];

  const primaryAction =
    canOpd && hasPermission(PERMISSIONS.OPD_WRITE)
      ? { label: 'OPD check-in', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/opd') }
      : hasPermission(PERMISSIONS.PATIENT_WRITE)
        ? { label: 'Register patient', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/patients/new') }
        : undefined;

  return (
    <>
      <DashboardHeader
        subtitle={
          hasAnyHospitalModule
            ? 'Registrations, OPD check-ins, appointments, admissions, and front-desk billing.'
            : 'Registrations, draft orders and billing waiting on the front desk.'
        }
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={primaryAction}
      />

      <HospitalCareFlow />

      {hasAnyHospitalModule && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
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
          {hasPermission(PERMISSIONS.INVOICE_READ) && (
            <button
              type="button"
              onClick={() => navigate('/app/master-bill')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <CreditCard className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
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
        <TodaysAppointments />
        <DraftOrders />
        <OutstandingInvoices />
      </div>
    </>
  );
}
