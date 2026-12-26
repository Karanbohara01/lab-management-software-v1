import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, ScanLine, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { FlatBarcodeLabelIcon } from './PharmacyFlatIcons';
import { usePharmacyAccess } from './pharmacyAccess';

export interface PharmacyBadgeMap {
  [tabId: string]: { count: number; tone: 'warning' | 'danger' | 'info' };
}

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

export interface PharmacyAppDrawerSheetProps {
  open: boolean;
  onClose: () => void;
  badgeCounts?: PharmacyBadgeMap;
  onOpenLabels?: () => void;
  onOpenScanner?: () => void;
}

/**
 * Native iOS/Android-style slide-up Bottom Sheet App Launcher for Pharmacy.
 * Shows all role-permitted pharmacy modules as crisp 3-column icon cards with live badges,
 * plus 1-tap Pharmacy Home, Camera Scan, Thermal Labels, and Global Search actions.
 */
export function PharmacyAppDrawerSheet({
  open,
  onClose,
  badgeCounts = {},
  onOpenLabels,
  onOpenScanner,
}: PharmacyAppDrawerSheetProps) {
  const t = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const { visibleWorkspaces, canDispense, canCatalog, canWardIndent } = usePharmacyAccess(location.pathname);

  if (!open) return null;

  const showLabels = canDispense || canCatalog || canWardIndent;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 backdrop-blur-[2px] sm:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t('Pharmacy Apps')}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-border bg-surface shadow-2xl"
      >
        {/* Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between border-b border-border px-4 pb-3 pt-1">
          <div>
            <h2 className="font-display text-base font-bold text-foreground">{t('Pharmacy Apps')}</h2>
            <p className="text-[11px] text-muted">{t('Tap any module to switch instantly')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-muted-foreground active:scale-95"
            aria-label={t('Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Top Quick Action Pills */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/app/pharmacy');
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-[11px] font-semibold transition-transform active:scale-95',
                location.pathname === '/app/pharmacy'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border bg-surface-muted/60 text-foreground',
              )}
            >
              <Home className="h-4 w-4 text-primary" />
              <span>{t('App Home')}</span>
            </button>

            {onOpenScanner ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenScanner();
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-muted/60 p-2.5 text-[11px] font-semibold text-foreground transition-transform active:scale-95"
              >
                <ScanLine className="h-4 w-4 text-primary" />
                <span>{t('Scan Code')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('lims:open-command-palette'));
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-muted/60 p-2.5 text-[11px] font-semibold text-foreground transition-transform active:scale-95"
              >
                <Search className="h-4 w-4 text-primary" />
                <span>{t('Search')}</span>
              </button>
            )}

            {showLabels && onOpenLabels ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLabels();
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-muted/60 p-2.5 text-[11px] font-semibold text-foreground transition-transform active:scale-95"
              >
                <FlatBarcodeLabelIcon className="h-4 w-4" />
                <span>{t('Labels')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('lims:open-command-palette'));
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-muted/60 p-2.5 text-[11px] font-semibold text-foreground transition-transform active:scale-95"
              >
                <Search className="h-4 w-4 text-primary" />
                <span>{t('Search')}</span>
              </button>
            )}
          </div>

          {/* Role-Scoped Icon-Card Launcher Grids */}
          {visibleWorkspaces.map((ws) => (
            <div key={ws.id} className="space-y-2">
              <p className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                {t(ws.label)}
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {ws.tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = location.pathname.startsWith(tab.to);
                  const badge = badgeCounts[tab.id];
                  return (
                    <Link
                      key={tab.to}
                      to={tab.to}
                      onClick={onClose}
                      className={cn(
                        'relative flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-all active:scale-95',
                        isActive
                          ? 'border-primary bg-primary/[0.07] shadow-xs ring-1 ring-primary/25'
                          : 'border-border bg-surface hover:bg-surface-muted/40',
                      )}
                    >
                      {badge && badge.count > 0 && (
                        <span
                          className={cn(
                            'absolute right-2 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-extrabold text-white shadow-xs',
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
                          'flex h-12 w-12 items-center justify-center rounded-2xl border',
                          ICON_WELL_STYLES[tab.id] ?? 'bg-primary/10 border-primary/20',
                        )}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <span className="line-clamp-1 text-[11px] font-semibold leading-tight text-foreground">
                        {t(tab.label)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
