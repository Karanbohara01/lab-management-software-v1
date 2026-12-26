import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, LayoutGrid } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { pharmacyApi } from './api';
import { FlatBarcodeLabelIcon, FlatPharmacyBottleIcon } from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import { PharmacyAppDrawerSheet } from './PharmacyAppDrawerSheet';
import { usePharmacyAccess } from './pharmacyAccess';

/**
 * Dual-mode Pharmacy Header:
 * - Mobile (`< sm`): Sleek 1-row native app header (Back to Pharmacy Home `←`, current screen icon
 *   & title, Thermal Label shortcut, and an App Grid trigger that opens the slide-up icon-card
 *   App Drawer Sheet) — eliminates stacked desktop chrome so phones feel like a native mobile app.
 * - Desktop / Tablet (`sm:`+): Role-based 2-tier header (Workspace switcher + focused 3–5 tab strip)
 *   with live pending queue counts.
 */
export function PharmacyHeader() {
  const t = useT();
  const location = useLocation();
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [appSheetOpen, setAppSheetOpen] = useState(false);
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);
  const skipMotion = isTestEnv();

  const {
    visibleTabs,
    visibleWorkspaces,
    activeWorkspace,
    activeWorkspaceTabs,
    canDispense,
    canPurchase,
    canCatalog,
    canWardIndent,
  } = usePharmacyAccess(location.pathname);

  const statsQ = useQuery(
    () => (canDispense || canPurchase || canCatalog ? pharmacyApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDispense, canPurchase, canCatalog]
  );
  const pendingRxQ = useQuery(
    () => (canDispense ? pharmacyApi.prescriptions.list({ status: 'PENDING', size: 1 }).catch(() => null) : Promise.resolve(null)),
    [canDispense]
  );
  const pendingIndentsQ = useQuery(
    () => (canWardIndent ? pharmacyApi.wardIndents.list({ status: 'PENDING', size: 1 }).catch(() => null) : Promise.resolve(null)),
    [canWardIndent]
  );

  const tabBadgeCounts = useMemo<Record<string, { count: number; tone: 'warning' | 'danger' | 'info' }>>(() => {
    const out: Record<string, { count: number; tone: 'warning' | 'danger' | 'info' }> = {};
    const rxCount = pendingRxQ.data?.totalElements ?? 0;
    if (rxCount > 0) out['prescriptions'] = { count: rxCount, tone: 'warning' };

    const indentCount = pendingIndentsQ.data?.totalElements ?? 0;
    if (indentCount > 0) out['ward-indents'] = { count: indentCount, tone: 'info' };

    const lowStock = statsQ.data?.lowStockCount ?? 0;
    if (lowStock > 0) out['reorder'] = { count: lowStock, tone: 'warning' };

    const expiring = statsQ.data?.expiringIn30DaysCount ?? 0;
    if (expiring > 0) out['expiry'] = { count: expiring, tone: 'danger' };
    return out;
  }, [pendingIndentsQ.data?.totalElements, pendingRxQ.data?.totalElements, statsQ.data?.expiringIn30DaysCount, statsQ.data?.lowStockCount]);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    setAppSheetOpen(false);
  }, [location.pathname]);

  const showThermalLabels = canDispense || canCatalog || canWardIndent;
  const activeTab = visibleTabs.find((tab) => location.pathname.startsWith(tab.to));
  const ActiveTabIcon = activeTab?.icon ?? FlatPharmacyBottleIcon;
  const totalAlerts = Object.values(tabBadgeCounts).reduce((sum, b) => sum + b.count, 0);

  const badgeClass = (tone: 'warning' | 'danger' | 'info', isActive: boolean) => {
    if (isActive) {
      return tone === 'danger'
        ? 'bg-danger/15 text-danger'
        : tone === 'warning'
          ? 'bg-warning/20 text-warning'
          : 'bg-primary/15 text-primary';
    }
    return tone === 'danger'
      ? 'bg-danger/15 text-danger'
      : tone === 'warning'
        ? 'bg-warning/15 text-warning'
        : 'bg-primary/10 text-primary';
  };

  return (
    <>
      {/* MOBILE-NATIVE COMPACT APP BAR (< sm) */}
      <div
        className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-2.5 py-2 shadow-card sm:hidden"
        data-print-hide
      >
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to="/app/pharmacy"
            aria-label={t('Back to Pharmacy Home')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground transition-transform active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
            <ActiveTabIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold leading-tight text-foreground truncate">
              {activeTab ? t(activeTab.label) : activeWorkspace ? t(activeWorkspace.label) : t('Pharmacy')}
            </h1>
            <p className="text-[11px] leading-tight text-muted truncate">
              {activeWorkspace ? t(activeWorkspace.shortLabel) : t('Pharmacy App')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {showThermalLabels && (
            <button
              type="button"
              onClick={() => setLabelModalOpen(true)}
              aria-label={t('Thermal Labels')}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-muted/70 text-foreground transition-transform active:scale-95"
            >
              <FlatBarcodeLabelIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setAppSheetOpen(true)}
            aria-label={t('All Pharmacy Apps')}
            className="relative flex h-9 items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-2.5 text-xs font-bold text-primary transition-transform active:scale-95"
          >
            <LayoutGrid className="h-4 w-4" />
            <span>{t('Apps')}</span>
            {totalAlerts > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-[9px] font-extrabold text-white">
                {totalAlerts > 99 ? '99+' : totalAlerts}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* DESKTOP / TABLET 2-TIER WORKSPACE HEADER (sm+) */}
      <div
        className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-card sm:block"
        data-print-hide
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface-muted/35 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/app/pharmacy"
              title={t('Pharmacy Home')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 transition-transform hover:scale-105"
            >
              <FlatPharmacyBottleIcon className="h-6 w-6" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-bold tracking-tight text-foreground truncate">
                  {activeWorkspace ? t(activeWorkspace.label) : t('Hospital Pharmacy')}
                </h1>
                <span className="hidden xl:inline-flex rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {t('Pharmacy')}
                </span>
              </div>
              <p className="text-xs text-muted truncate">
                {activeWorkspace ? t(activeWorkspace.description) : t('Role-scoped clinical pharmacy workspace')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {visibleWorkspaces.length > 1 && (
              <div
                role="navigation"
                aria-label={t('Pharmacy workspaces')}
                className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5"
              >
                {visibleWorkspaces.map((ws) => {
                  const isCurrent = ws.id === activeWorkspace?.id;
                  const firstTab = ws.tabs[0];
                  if (!firstTab) return null;
                  const wsAlertTotal = ws.tabs.reduce((sum, tab) => sum + (tabBadgeCounts[tab.id]?.count ?? 0), 0);
                  return (
                    <Link
                      key={ws.id}
                      to={firstTab.to}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isCurrent
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                      }`}
                    >
                      <span>{t(ws.shortLabel)}</span>
                      {wsAlertTotal > 0 && (
                        <span
                          className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums ${
                            isCurrent ? 'bg-white/20 text-white' : 'bg-warning/15 text-warning'
                          }`}
                        >
                          {wsAlertTotal > 99 ? '99+' : wsAlertTotal}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}

            {showThermalLabels && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setLabelModalOpen(true)}
                className="h-8 gap-1.5 px-2.5 text-xs font-semibold"
                title={t('Thermal Labels')}
              >
                <FlatBarcodeLabelIcon className="h-4 w-4" />
                <span className="hidden md:inline">{t('Labels')}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Clean Focused Tab Strip */}
        {activeWorkspaceTabs.length > 1 && (
          <nav
            aria-label={t('Pharmacy sections')}
            className="touch-scroll no-scrollbar flex snap-x items-center gap-1 overflow-x-auto bg-surface px-2.5"
          >
            {activeWorkspaceTabs.map((item) => {
              const isActive = location.pathname.startsWith(item.to);
              const Icon = item.icon;
              const badge = tabBadgeCounts[item.id];
              return (
                <Link
                  key={item.to}
                  ref={isActive ? activeTabRef : undefined}
                  to={item.to}
                  title={t(item.title)}
                  className={`relative flex min-h-[42px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs transition-colors ${
                    isActive
                      ? 'bg-primary/5 font-semibold text-primary'
                      : 'font-medium text-muted-foreground hover:bg-surface-muted/50 hover:text-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(item.label)}</span>
                  {badge && (
                    <span
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-bold tabular-nums ${badgeClass(badge.tone, isActive)}`}
                    >
                      {badge.count > 99 ? '99+' : badge.count}
                    </span>
                  )}
                  {isActive &&
                    (skipMotion ? (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary" />
                    ) : (
                      <motion.span
                        layoutId="pharmacy-nav-active-bar"
                        transition={SPRING_SNAPPY}
                        className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary"
                      />
                    ))}
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {/* Native Mobile Bottom Sheet App Launcher */}
      <PharmacyAppDrawerSheet
        open={appSheetOpen}
        onClose={() => setAppSheetOpen(false)}
        badgeCounts={tabBadgeCounts}
        onOpenLabels={showThermalLabels ? () => setLabelModalOpen(true) : undefined}
      />

      {/* Standalone Bedside & POS Thermal Label Modal */}
      {labelModalOpen && (
        <PharmacyThermalLabelModal
          open={labelModalOpen}
          onClose={() => setLabelModalOpen(false)}
        />
      )}
    </>
  );
}
