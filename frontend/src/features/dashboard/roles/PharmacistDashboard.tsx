import {
  AlertTriangle,
  BedDouble,
  Building2,
  ClipboardList,
  PackagePlus,
  Pill,
  RefreshCw,
  ShieldAlert,
  ShoppingCart,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from '@/features/pharmacy/api';
import { usePharmacyAccess } from '@/features/pharmacy/pharmacyAccess';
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
import { StatTileRow, type StatTileData } from '../components/StatTile';
import { QueueShell } from '../components/queues/QueueShell';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

/**
 * Role-scoped Pharmacy landing desk:
 * - Chief Pharmacist (dispense + purchase + narcotics): full pharmacy overview.
 * - Pharmacy Dispenser (counter): POS, doctor e-Rx, ward indents, sales, and expiry radar.
 * - Pharmacy Store Manager (store & PO): GRN purchases, formulary catalog, reorder, and expiry radar.
 */
export function PharmacistDashboard({ lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { canDispense, canPurchase, canCatalog, canNarcotics, canWardIndent, defaultPharmacyPath } =
    usePharmacyAccess();

  const statsQ = useQuery(() => pharmacyApi.stats().catch(() => null), []);
  const pendingRxQ = useQuery(
    () => (canDispense ? pharmacyApi.prescriptions.list({ status: 'PENDING', size: 8 }) : Promise.resolve(null)),
    [canDispense],
  );
  const indentsQ = useQuery(
    () => (canWardIndent ? pharmacyApi.wardIndents.list({ status: 'PENDING', size: 8 }) : Promise.resolve(null)),
    [canWardIndent],
  );
  const expiringQ = useQuery(() => pharmacyApi.batches.expiring(60), []);
  const recentSalesQ = useQuery(
    () => (canDispense || canPurchase ? pharmacyApi.dispense.listSales({ size: 6 }) : Promise.resolve(null)),
    [canDispense, canPurchase],
  );
  const recentPurchasesQ = useQuery(
    () => (canPurchase ? pharmacyApi.purchases.list({ size: 6 }) : Promise.resolve(null)),
    [canPurchase],
  );

  const refreshAll = () => {
    onRefresh();
    statsQ.refetch();
    if (canDispense) pendingRxQ.refetch();
    if (canWardIndent) indentsQ.refetch();
    expiringQ.refetch();
    if (canDispense || canPurchase) recentSalesQ.refetch();
    if (canPurchase) recentPurchasesQ.refetch();
  };

  const stats = statsQ.data;
  const expiringBatches = expiringQ.data ?? [];
  const isStoreFocused = canPurchase && !canDispense;

  const subtitle = isStoreFocused
    ? 'Supplier purchases (GRN), medicine formulary, reorder alerts, and expiry tracking.'
    : canDispense && !canPurchase
      ? 'Counter POS, doctor e-prescriptions, ward indents, and expiry alerts.'
      : 'Doctor e-prescriptions, counter POS, ward indents, and stock alerts.';

  const primaryAction = isStoreFocused
    ? {
        label: 'Purchases (GRN)',
        icon: FlatDashOrdersIcon,
        onClick: () => navigate('/app/pharmacy/purchases'),
      }
    : {
        label: 'Open POS',
        icon: FlatDashPharmacyIcon,
        onClick: () => navigate(defaultPharmacyPath),
      };

  const statItems: StatTileData[] = [];
  if (canDispense) {
    statItems.push({
      label: 'Pending prescriptions',
      value: pendingRxQ.data?.totalElements ?? 0,
      icon: FlatDashPharmacyIcon,
      to: '/app/pharmacy/prescriptions',
      tone: (pendingRxQ.data?.totalElements ?? 0) > 0 ? 'warning' : 'neutral',
    });
  }
  if (canDispense || canPurchase) {
    statItems.push({
      label: "Today's pharmacy sales",
      value: formatMoney(stats?.todaySalesAmount ?? 0),
      icon: FlatDashRevenueIcon,
      to: '/app/pharmacy/sales',
    });
  }
  if (canPurchase || canCatalog) {
    statItems.push({
      label: 'Low stock items',
      value: stats?.lowStockCount ?? 0,
      icon: FlatDashOrdersIcon,
      to: canPurchase ? '/app/pharmacy/reorder' : '/app/pharmacy/medicines',
      tone: (stats?.lowStockCount ?? 0) > 0 ? 'warning' : 'neutral',
    });
  }
  if (canWardIndent && !canPurchase) {
    statItems.push({
      label: 'Ward medication indents',
      value: indentsQ.data?.totalElements ?? 0,
      icon: FlatDashOrdersIcon,
      to: '/app/pharmacy/ward-indents',
      tone: (indentsQ.data?.totalElements ?? 0) > 0 ? 'warning' : 'neutral',
    });
  }
  statItems.push({
    label: 'Expiring in 30 days',
    value: stats?.expiringIn30DaysCount ?? 0,
    icon: FlatDashDuesIcon,
    to: '/app/pharmacy/expiry',
    tone: (stats?.expiringIn30DaysCount ?? 0) > 0 ? 'warning' : 'neutral',
  });
  if (isStoreFocused) {
    statItems.push({
      label: 'Recent GRN purchases',
      value: recentPurchasesQ.data?.totalElements ?? 0,
      icon: FlatDashPharmacyIcon,
      to: '/app/pharmacy/purchases',
    });
  }

  return (
    <>
      <DashboardHeader
        subtitle={subtitle}
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={refreshAll}
        primaryAction={primaryAction}
      />

      <HospitalCareFlow />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {canDispense && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/pos')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <ShoppingCart className="h-3.5 w-3.5 text-primary" aria-hidden />
            {t('Pharmacy POS')}
          </button>
        )}
        {canDispense && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/prescriptions')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <ClipboardList className="h-3.5 w-3.5 text-rose-500" aria-hidden />
            {t('Prescriptions')}
          </button>
        )}
        {canWardIndent && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/ward-indents')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <BedDouble className="h-3.5 w-3.5 text-teal-600" aria-hidden />
            {t('Ward indents')}
          </button>
        )}
        {canPurchase && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/purchases')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <PackagePlus className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
            {t('Purchases (GRN)')}
          </button>
        )}
        {canCatalog && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/medicines')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <Pill className="h-3.5 w-3.5 text-cyan-600" aria-hidden />
            {t('Medicines catalog')}
          </button>
        )}
        {canPurchase && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/reorder')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <RefreshCw className="h-3.5 w-3.5 text-sky-600" aria-hidden />
            {t('Reorder stock')}
          </button>
        )}
        {canPurchase && !canDispense && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/wholesalers')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <Building2 className="h-3.5 w-3.5 text-violet-600" aria-hidden />
            {t('Wholesalers')}
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate('/app/pharmacy/expiry')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden />
          {t('Expiry alerts')}
        </button>
        {canNarcotics && (
          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/narcotics')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
            {t('Narcotics register')}
          </button>
        )}
      </div>

      <StatTileRow stats={statItems} />

      <div className="grid gap-4 lg:grid-cols-2">
        {canDispense && (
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
        )}

        {canWardIndent && (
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
        )}

        {canPurchase && (
          <QueueShell
            title="Recent GRN purchases"
            description="Latest supplier stock inward invoices logged in the pharmacy store."
            count={recentPurchasesQ.data?.totalElements}
            viewAllTo="/app/pharmacy/purchases"
            loading={recentPurchasesQ.loading && !recentPurchasesQ.data}
            error={recentPurchasesQ.error}
            onRetry={recentPurchasesQ.refetch}
            isEmpty={!!recentPurchasesQ.data && recentPurchasesQ.data.content.length === 0}
            emptyMessage="No supplier GRN purchases logged yet."
          >
            <ul className="divide-y divide-border">
              {recentPurchasesQ.data?.content.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {p.wholesalerName} <span className="font-mono text-xs text-muted">{p.purchaseNumber}</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {formatDate(p.invoiceDate)} · {p.itemCount} {t('items')}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                    {formatMoney(p.netTotal)}
                  </span>
                </li>
              ))}
            </ul>
          </QueueShell>
        )}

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

        {(canDispense || canPurchase) && (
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
        )}
      </div>
    </>
  );
}
