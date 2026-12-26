import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  PackagePlus,
  ScanLine,
  Search,
  ShoppingCart,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useT } from '@/i18n';
import { pharmacyApi } from './api';
import { usePharmacyAccess } from './pharmacyAccess';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyPageMotion } from './PharmacyUi';
import { PharmacyCameraScannerModal } from './PharmacyCameraScannerModal';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import {
  FlatAlertWarningIcon,
  FlatBarcodeLabelIcon,
  FlatCashMoneyIcon,
  FlatExpiryHourglassIcon,
  FlatInvoiceReceiptIcon,
  FlatPharmacyBottleIcon,
  FlatPosRegisterIcon,
} from './PharmacyFlatIcons';

const ICON_WELL_STYLES: Record<string, string> = {
  pos: 'bg-primary/10 border-primary/20',
  prescriptions: 'bg-sky-500/10 border-sky-500/20',
  sales: 'bg-emerald-500/10 border-emerald-500/20',
  'ward-indents': 'bg-indigo-500/10 border-indigo-500/20',
  refills: 'bg-violet-500/10 border-violet-500/20',
  purchases: 'bg-amber-500/10 border-amber-500/20',
  medicines: 'bg-cyan-500/10 border-cyan-500/20',
  reorder: 'bg-orange-500/10 border-orange-500/20',
  wholesalers: 'bg-slate-500/10 border-slate-500/20',
  transfers: 'bg-teal-500/10 border-teal-500/20',
  expiry: 'bg-rose-500/10 border-rose-500/20',
  returns: 'bg-pink-500/10 border-pink-500/20',
  narcotics: 'bg-red-500/10 border-red-500/20',
};

/**
 * Native Mobile-App Home Hub for Pharmacy (`/app/pharmacy`).
 * Designed so pharmacists can run counter billing, camera barcode scanning, GRN receiving,
 * prescription fulfillment, and stock checks completely from a smartphone without a laptop.
 */
export function PharmacyMobileHomePage() {
  const t = useT();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelModalOpen, setLabelModalOpen] = useState(false);

  const {
    visibleWorkspaces,
    canDispense,
    canPurchase,
    canCatalog,
    canWardIndent,
  } = usePharmacyAccess('/app/pharmacy');

  const statsQ = useQuery(
    () => (canDispense || canPurchase || canCatalog ? pharmacyApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDispense, canPurchase, canCatalog],
  );
  const pendingRxQ = useQuery(
    () => (canDispense ? pharmacyApi.prescriptions.list({ status: 'PENDING', size: 1 }).catch(() => null) : Promise.resolve(null)),
    [canDispense],
  );
  const pendingIndentsQ = useQuery(
    () => (canWardIndent ? pharmacyApi.wardIndents.list({ status: 'PENDING', size: 1 }).catch(() => null) : Promise.resolve(null)),
    [canWardIndent],
  );

  const stats = statsQ.data;
  const rxCount = pendingRxQ.data?.totalElements ?? 0;
  const indentCount = pendingIndentsQ.data?.totalElements ?? 0;
  const lowStockCount = stats?.lowStockCount ?? 0;
  const expiringCount = stats?.expiringIn30DaysCount ?? 0;

  const badgeCounts = useMemo<Record<string, { count: number; tone: 'warning' | 'danger' | 'info' }>>(() => {
    const out: Record<string, { count: number; tone: 'warning' | 'danger' | 'info' }> = {};
    if (rxCount > 0) out['prescriptions'] = { count: rxCount, tone: 'warning' };
    if (indentCount > 0) out['ward-indents'] = { count: indentCount, tone: 'info' };
    if (lowStockCount > 0) out['reorder'] = { count: lowStockCount, tone: 'warning' };
    if (expiringCount > 0) out['expiry'] = { count: expiringCount, tone: 'danger' };
    return out;
  }, [rxCount, indentCount, lowStockCount, expiringCount]);

  const handleBarcodeDetected = (code: string) => {
    if (canDispense) {
      navigate(`/app/pharmacy/pos?scan=${encodeURIComponent(code)}`);
    } else if (canCatalog) {
      navigate(`/app/pharmacy/medicines?q=${encodeURIComponent(code)}`);
    } else if (canPurchase) {
      navigate(`/app/pharmacy/purchases`);
    }
  };

  const actionAlerts = [
    rxCount > 0 && canDispense
      ? {
          id: 'rx',
          to: '/app/pharmacy/prescriptions',
          label: t('{n} Pending Doctor e-Rx', { n: rxCount }),
          sub: t('Tap to review & dispense straight to POS'),
          tone: 'warning' as const,
        }
      : null,
    indentCount > 0 && canWardIndent
      ? {
          id: 'indent',
          to: '/app/pharmacy/ward-indents',
          label: t('{n} Ward IPD Requisitions', { n: indentCount }),
          sub: t('Awaiting nurse/ward stock issue'),
          tone: 'info' as const,
        }
      : null,
    expiringCount > 0
      ? {
          id: 'expiry',
          to: '/app/pharmacy/expiry',
          label: t('{n} Batches Expiring in 30d', { n: expiringCount }),
          sub: t('FEFO quarantine & return review'),
          tone: 'danger' as const,
        }
      : null,
    lowStockCount > 0 && canPurchase
      ? {
          id: 'reorder',
          to: '/app/pharmacy/reorder',
          label: t('{n} Low Stock Items', { n: lowStockCount }),
          sub: t('Tap to generate supplier PO'),
          tone: 'warning' as const,
        }
      : null,
  ].filter(Boolean) as Array<{ id: string; to: string; label: string; sub: string; tone: 'warning' | 'danger' | 'info' }>;

  const firstName = user?.fullName?.trim().split(/\s+/)[0] ?? t('Pharmacist');

  return (
    <PharmacyPageMotion className="space-y-4">
      {/* Desktop keeps the full PharmacyHeader; mobile hides it here because Home IS the app shell */}
      <div className="hidden sm:block">
        <PharmacyHeader />
      </div>

      {/* App Hero Card — Clean Clinical Brand Navy (Light) / Elevated Slate Surface (Dark) */}
      <section className="overflow-hidden rounded-3xl border border-primary/20 bg-primary text-white shadow-card dark:border-border dark:bg-surface dark:text-foreground">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 dark:bg-surface-muted dark:ring-border">
              <FlatPharmacyBottleIcon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-white/75 dark:text-muted-foreground">{t('Pharmacy Counter App')}</p>
              <h1 className="font-display text-base font-bold tracking-tight truncate sm:text-lg text-white dark:text-foreground">
                {t('Hello, {name}', { name: firstName })}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/20 transition-transform active:scale-95 dark:bg-surface-muted dark:text-foreground dark:ring-border cursor-pointer"
              aria-label={t('Scan barcode')}
              title={t('Scan barcode')}
            >
              <ScanLine className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('lims:open-command-palette'))}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/20 transition-transform active:scale-95 dark:bg-surface-muted dark:text-foreground dark:ring-border cursor-pointer"
              aria-label={t('Search')}
              title={t('Search')}
            >
              <Search className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Today's Live 2x2 Metric Tiles inside Hero */}
        <div className="grid grid-cols-2 gap-2 px-3 pb-3.5 sm:grid-cols-4 sm:px-5 sm:pb-4">
          <Link
            to="/app/pharmacy/sales"
            className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                {t("Today's Sales")}
              </span>
              <FlatCashMoneyIcon className="h-4 w-4 opacity-90" />
            </div>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums sm:text-lg text-white dark:text-foreground">
              Rs. {(stats?.todaySalesAmount ?? 0).toLocaleString()}
            </p>
          </Link>

          <Link
            to="/app/pharmacy/sales"
            className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                {t('Bills Today')}
              </span>
              <FlatInvoiceReceiptIcon className="h-4 w-4 opacity-90" />
            </div>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums sm:text-lg text-white dark:text-foreground">
              {stats?.todaySalesCount ?? 0}
            </p>
          </Link>

          <Link
            to={canPurchase ? '/app/pharmacy/reorder' : '/app/pharmacy/medicines'}
            className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                {t('Low Stock')}
              </span>
              <FlatAlertWarningIcon className="h-4 w-4 opacity-90" />
            </div>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums sm:text-lg text-white dark:text-foreground">
              {lowStockCount}
            </p>
          </Link>

          <Link
            to="/app/pharmacy/expiry"
            className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                {t('Expiring 30d')}
              </span>
              <FlatExpiryHourglassIcon className="h-4 w-4 opacity-90" />
            </div>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums sm:text-lg text-white dark:text-foreground">
              {expiringCount}
            </p>
          </Link>
        </div>
      </section>

      {/* Primary Thumb-First Action Cards (Replace Laptop Workflow) */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {canDispense && (
          <Link
            to="/app/pharmacy/pos"
            className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-surface p-3.5 shadow-card transition-all active:scale-[0.97] hover:border-primary/50"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground truncate">{t('New POS Bill')}</p>
              <p className="text-[11px] text-muted truncate">{t('Fast dispense')}</p>
            </div>
          </Link>
        )}

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left shadow-card transition-all active:scale-[0.97] hover:border-primary/40"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/20">
            <ScanLine className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground truncate">{t('Scan Barcode')}</p>
            <p className="text-[11px] text-muted truncate">{t('Phone camera')}</p>
          </div>
        </button>

        {canPurchase && (
          <Link
            to="/app/pharmacy/purchases"
            className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-card transition-all active:scale-[0.97] hover:border-primary/40"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/20">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground truncate">{t('Receive GRN')}</p>
              <p className="text-[11px] text-muted truncate">{t('Stock inward')}</p>
            </div>
          </Link>
        )}

        {(canDispense || canCatalog || canWardIndent) && (
          <button
            type="button"
            onClick={() => setLabelModalOpen(true)}
            className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left shadow-card transition-all active:scale-[0.97] hover:border-primary/40"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 border border-emerald-500/20">
              <FlatBarcodeLabelIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground truncate">{t('Print Labels')}</p>
              <p className="text-[11px] text-muted truncate">{t('Thermal sticker')}</p>
            </div>
          </button>
        )}
      </section>

      {/* Live Action-Needed Queue Cards */}
      {actionAlerts.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">{t('Needs Attention')}</h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
              <Clock className="h-3 w-3" /> {t('Live')}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {actionAlerts.map((alert) => (
              <Link
                key={alert.id}
                to={alert.to}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-2xl border bg-surface px-3.5 py-3 shadow-xs transition-transform active:scale-[0.98]',
                  alert.tone === 'danger'
                    ? 'border-danger/30 bg-danger/[0.04]'
                    : alert.tone === 'warning'
                      ? 'border-warning/35 bg-warning/[0.05]'
                      : 'border-primary/25 bg-primary/[0.04]',
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                      alert.tone === 'danger'
                        ? 'bg-danger/15 text-danger'
                        : alert.tone === 'warning'
                          ? 'bg-warning/15 text-warning'
                          : 'bg-primary/15 text-primary',
                    )}
                  >
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{alert.label}</p>
                    <p className="text-[11px] text-muted truncate">{alert.sub}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Native Mobile Icon-Card App Grid — Grouped by Role-Permitted Workspace */}
      <section className="space-y-4">
        {visibleWorkspaces.map((ws) => (
          <div key={ws.id} className="space-y-2.5">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted">{t(ws.label)}</h2>
              <span className="text-[11px] text-muted">{ws.tabs.length} {t('apps')}</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
              {ws.tabs.map((tab) => {
                const Icon = tab.icon;
                const badge = badgeCounts[tab.id];
                return (
                  <Link
                    key={tab.to}
                    to={tab.to}
                    className="group relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-3.5 text-center shadow-card transition-all active:scale-95 hover:border-primary/40 hover:shadow-md"
                  >
                    {badge && badge.count > 0 && (
                      <span
                        className={cn(
                          'absolute right-2 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-extrabold text-white shadow-xs',
                          badge.tone === 'danger'
                            ? 'bg-danger'
                            : badge.tone === 'warning'
                              ? 'bg-warning'
                              : 'bg-primary',
                        )}
                      >
                        {badge.count > 99 ? '99+' : badge.count}
                      </span>
                    )}
                    <div
                      className={cn(
                        'flex h-12 w-12 items-center justify-center rounded-2xl border transition-transform group-hover:scale-105',
                        ICON_WELL_STYLES[tab.id] ?? 'bg-primary/10 border-primary/20',
                      )}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="line-clamp-1 text-xs font-semibold leading-tight text-foreground">
                      {t(tab.label)}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* Quick POS Shortcut Banner if user can dispense */}
      {canDispense && (
        <div className="pt-1 sm:hidden">
          <Link
            to="/app/pharmacy/pos"
            className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/8 px-4 py-3 text-primary active:scale-[0.98]"
          >
            <div className="flex items-center gap-3">
              <FlatPosRegisterIcon className="h-6 w-6" />
              <div>
                <p className="text-xs font-bold">{t('Open Express POS Counter')}</p>
                <p className="text-[11px] text-primary/80">{t('Tap products or scan strip barcodes')}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      )}

      {/* Camera Barcode Scanner Sheet */}
      <PharmacyCameraScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
        title={t('Scan Medicine Barcode')}
        subtitle={
          canDispense
            ? t('Scanned item will be added straight to POS cart')
            : t('Scanned item will open in Stock Catalog')
        }
      />

      {/* Thermal Label Sheet */}
      {labelModalOpen && (
        <PharmacyThermalLabelModal open={labelModalOpen} onClose={() => setLabelModalOpen(false)} />
      )}
    </PharmacyPageMotion>
  );
}
