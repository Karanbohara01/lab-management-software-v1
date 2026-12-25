import { AlertTriangle, BedDouble, ClipboardList, Pill, RefreshCw, ShieldAlert, ShoppingCart } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from '@/features/pharmacy/api';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  FlatDashDuesIcon,
  FlatDashOrdersIcon,
  FlatDashPharmacyIcon,
  FlatDashRevenueIcon,
} from '../components/DashboardFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { StatTileRow } from '../components/StatTile';
import { QueueShell } from '../components/queues/QueueShell';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

/** Pharmacist landing desk: e-prescriptions queue, ward indents, expiry radar, and counter POS. */
export function PharmacistDashboard({ lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();

  const statsQ = useQuery(() => pharmacyApi.stats().catch(() => null), []);
  const pendingRxQ = useQuery(() => pharmacyApi.prescriptions.list({ status: 'PENDING', size: 8 }), []);
  const indentsQ = useQuery(() => pharmacyApi.wardIndents.list({ status: 'PENDING', size: 8 }), []);
  const expiringQ = useQuery(() => pharmacyApi.batches.expiring(60), []);
  const recentSalesQ = useQuery(() => pharmacyApi.dispense.listSales({ size: 6 }), []);

  const refreshAll = () => {
    onRefresh();
    statsQ.refetch();
    pendingRxQ.refetch();
    indentsQ.refetch();
    expiringQ.refetch();
    recentSalesQ.refetch();
  };

  const stats = statsQ.data;
  const expiringBatches = expiringQ.data ?? [];

  return (
    <>
      <DashboardHeader
        subtitle="Doctor e-prescriptions, counter POS, ward indents, and stock alerts."
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={{
          label: 'Open POS',
          icon: FlatDashPharmacyIcon,
          onClick: () => navigate('/app/pharmacy/pos'),
        }}
      />

      <HospitalCareFlow />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/pos')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <ShoppingCart className="h-3.5 w-3.5 text-primary" aria-hidden />
          {t('Pharmacy POS')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/prescriptions')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <ClipboardList className="h-3.5 w-3.5 text-rose-500" aria-hidden />
          {t('Prescriptions')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/ward-indents')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <BedDouble className="h-3.5 w-3.5 text-teal-600" aria-hidden />
          {t('Ward indents')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/expiry')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden />
          {t('Expiry alerts')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/reorder')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <RefreshCw className="h-3.5 w-3.5 text-sky-600" aria-hidden />
          {t('Reorder stock')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/narcotics')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
          {t('Narcotics register')}
        </button>
      </div>

      <StatTileRow
        stats={[
          {
            label: 'Pending prescriptions',
            value: pendingRxQ.data?.totalElements ?? 0,
            icon: FlatDashPharmacyIcon,
            to: '/app/pharmacy/prescriptions',
            tone: (pendingRxQ.data?.totalElements ?? 0) > 0 ? 'warning' : 'neutral',
          },
          {
            label: "Today's pharmacy sales",
            value: formatMoney(stats?.todaySalesAmount ?? 0),
            icon: FlatDashRevenueIcon,
            to: '/app/pharmacy/sales',
          },
          {
            label: 'Low stock items',
            value: stats?.lowStockCount ?? 0,
            icon: FlatDashOrdersIcon,
            to: '/app/pharmacy/reorder',
            tone: (stats?.lowStockCount ?? 0) > 0 ? 'warning' : 'neutral',
          },
          {
            label: 'Expiring in 30 days',
            value: stats?.expiringIn30DaysCount ?? 0,
            icon: FlatDashDuesIcon,
            to: '/app/pharmacy/expiry',
            tone: (stats?.expiringIn30DaysCount ?? 0) > 0 ? 'warning' : 'neutral',
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <QueueShell
          title="Pending e-prescriptions"
          description="Doctor prescriptions ready to dispense at Pharmacy POS."
          count={pendingRxQ.data?.totalElements}
          viewAllTo="/app/pharmacy/prescriptions"
          loading={pendingRxQ.loading && !pendingRxQ.data}
          error={pendingRxQ.error}
          onRetry={pendingRxQ.refetch}
          isEmpty={!!pendingRxQ.data && pendingRxQ.data.content.length === 0}
          emptyMessage="No pending doctor prescriptions right now."
        >
          <ul className="divide-y divide-border">
            {pendingRxQ.data?.content.map((rx) => (
              <li key={rx.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">{rx.patientName}</span>
                    <span className="font-mono text-xs text-muted">{rx.prescriptionNumber}</span>
                  </div>
                  <p className="truncate text-xs text-muted">
                    {rx.doctorName} · {rx.items.length} {t('items')}
                    {rx.diagnosis ? ` · ${rx.diagnosis}` : ''}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => navigate(`/app/pharmacy/pos?rx=${encodeURIComponent(rx.prescriptionNumber)}`)}
                >
                  {t('Dispense')}
                </Button>
              </li>
            ))}
          </ul>
        </QueueShell>

        <QueueShell
          title="Ward medication indents"
          description="Inpatient ward supply requests waiting for pharmacy fulfillment."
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
                  {t('Fulfill')}
                </Button>
              </li>
            ))}
          </ul>
        </QueueShell>

        <QueueShell
          title="Batches expiring soon"
          description="Medicine batches expiring within the next 60 days."
          count={expiringBatches.length}
          viewAllTo="/app/pharmacy/expiry"
          loading={expiringQ.loading && !expiringQ.data}
          error={expiringQ.error}
          onRetry={expiringQ.refetch}
          isEmpty={!!expiringQ.data && expiringBatches.length === 0}
          emptyMessage="No batches expiring within 60 days."
        >
          <ul className="divide-y divide-border">
            {expiringBatches.slice(0, 6).map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <Pill className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {b.itemName} <span className="font-mono text-xs text-muted">{b.batchNumber}</span>
                  </p>
                  <p className="truncate text-xs text-muted">
                    {t('Expires')} {formatDate(b.expiryDate)} · {b.remainingUnits} {t('units left')}
                  </p>
                </div>
                <Badge tone={b.isExpired ? 'danger' : 'warning'} variant="subtle">
                  {b.isExpired ? t('Expired') : t('Expiring')}
                </Badge>
              </li>
            ))}
          </ul>
        </QueueShell>

        <QueueShell
          title="Recent pharmacy sales"
          description="Latest dispensed bills and inpatient medication charges."
          count={recentSalesQ.data?.totalElements}
          viewAllTo="/app/pharmacy/sales"
          loading={recentSalesQ.loading && !recentSalesQ.data}
          error={recentSalesQ.error}
          onRetry={recentSalesQ.refetch}
          isEmpty={!!recentSalesQ.data && recentSalesQ.data.content.length === 0}
          emptyMessage="No pharmacy bills dispensed yet today."
        >
          <ul className="divide-y divide-border">
            {recentSalesQ.data?.content.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {s.customerName} <span className="font-mono text-xs text-muted">{s.invoiceNumber}</span>
                  </p>
                  <p className="truncate text-xs text-muted">
                    {s.items.length} {t('items')} · {s.paymentMethod}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                  {formatMoney(s.netTotal)}
                </span>
              </li>
            ))}
          </ul>
        </QueueShell>
      </div>
    </>
  );
}
