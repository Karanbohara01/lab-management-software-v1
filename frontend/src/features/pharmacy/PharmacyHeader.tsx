import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutGrid, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@/hooks/useQuery';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { pharmacyApi } from './api';
import { FlatBarcodeLabelIcon, FlatPharmacyBottleIcon } from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import { usePharmacyAccess } from './pharmacyAccess';

/**
 * Role-based, 2-tier decluttered Pharmacy Header with live queue count badges:
 * - Level 1 (Workspace pills): switches between Dispensing / Store & PO / Safety — showing ONLY
 *   workspaces the logged-in staff member's role is permitted to access.
 * - Level 2 (Tab strip): shows ONLY the 3–5 permitted screens inside the active workspace with
 *   live pending counts (Doctor Rx, Ward IPD, Reorder & PO, Expiry).
 */
export function PharmacyHeader() {
  const t = useT();
  const location = useLocation();
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);
  const skipMotion = isTestEnv();

  const {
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
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const showThermalLabels = canDispense || canCatalog || canWardIndent;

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
    <div
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
      data-print-hide
    >
      {/* Top Banner + Role-Scoped Workspace Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface-muted/35 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
            <FlatPharmacyBottleIcon className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-sm font-bold tracking-tight text-foreground sm:text-base truncate">
                {activeWorkspace ? t(activeWorkspace.label) : t('Hospital Pharmacy')}
              </h1>
              <span className="hidden xl:inline-flex rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {t('Pharmacy')}
              </span>
            </div>
            <p className="hidden text-xs text-muted truncate sm:block">
              {activeWorkspace ? t(activeWorkspace.description) : t('Role-scoped clinical pharmacy workspace')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Desktop / Tablet Workspace Switcher (only shown if role spans 2+ workspaces) */}
          {visibleWorkspaces.length > 1 && (
            <div
              role="navigation"
              aria-label={t('Pharmacy workspaces')}
              className="hidden sm:inline-flex items-center rounded-lg border border-border bg-surface p-0.5"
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
              className="h-9 sm:h-8 gap-1.5 px-2.5 text-xs font-semibold"
              title={t('Thermal Labels')}
            >
              <FlatBarcodeLabelIcon className="h-4 w-4" />
              <span className="hidden md:inline">{t('Labels')}</span>
            </Button>
          )}

          {visibleWorkspaces.length > 0 && (
            <Button
              type="button"
              variant={mobileMenuOpen ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="h-9 gap-1.5 px-2.5 text-xs font-semibold sm:hidden"
              aria-expanded={mobileMenuOpen}
              aria-label={t('Pharmacy sections')}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" aria-hidden /> : <LayoutGrid className="h-4 w-4" aria-hidden />}
              <span>{t('Menu')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Mobile Role-Scoped Quick Grid */}
      {mobileMenuOpen && (
        <div className="border-b border-border bg-surface-muted/30 p-3 space-y-3 sm:hidden">
          {visibleWorkspaces.map((ws) => (
            <div key={ws.id} className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted px-0.5">{t(ws.label)}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {ws.tabs.map((item) => {
                  const isActive = location.pathname.startsWith(item.to);
                  const Icon = item.icon;
                  const badge = tabBadgeCounts[item.id];
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex min-h-[42px] items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'border-border bg-surface text-foreground active:bg-surface-muted'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t(item.label)}</span>
                      </span>
                      {badge && (
                        <span
                          className={`inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums ${badgeClass(badge.tone, isActive)}`}
                        >
                          {badge.count > 99 ? '99+' : badge.count}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Clean Focused Tab Strip: ONLY the 3–5 permitted tabs inside the active workspace */}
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

      {/* Standalone Bedside & POS Thermal Label Modal */}
      {labelModalOpen && (
        <PharmacyThermalLabelModal
          open={labelModalOpen}
          onClose={() => setLabelModalOpen(false)}
        />
      )}
    </div>
  );
}
