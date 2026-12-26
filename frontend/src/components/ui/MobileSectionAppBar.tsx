import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft, LayoutGrid, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';

export interface MobileSectionNavItem {
  to: string;
  label: string;
  hint?: string;
  icon: ComponentType<{ className?: string }>;
  active?: boolean;
  badge?: number | string;
  badgeTone?: 'primary' | 'warning' | 'danger' | 'neutral';
  onClick?: () => void;
}

export interface MobileSectionAppBarProps {
  /** Department / module label shown as small subtitle (e.g. "Pathology", "OPD", "Finance"). */
  department: string;
  /** Active screen title (e.g. "Reports", "Bed Census", "Invoices"). */
  title: string;
  /** Flat icon for the active screen or department. */
  icon: ComponentType<{ className?: string }>;
  /** Back button destination on mobile (defaults to "/app"). */
  backTo?: string;
  /** Sub-screens inside this department, rendered in a slide-up icon-card sheet. */
  items: MobileSectionNavItem[];
  /** Optional primary page actions (e.g. "+ New", "Admit Inpatient"). */
  actions?: ReactNode;
  /** Optional extra bottom-bar container className. */
  className?: string;
}

/**
 * Shared mobile-only (`sm:hidden`) native App Header + Slide-Up Icon-Card Section Switcher.
 * Replaces multi-deck desktop banners, cut-off horizontal tab strips, and clipped workflow ribbons
 * across every clinical & administrative department in the system.
 */
export function MobileSectionAppBar({
  department,
  title,
  icon: ActiveIcon,
  backTo = '/app',
  items,
  actions,
  className,
}: MobileSectionAppBarProps) {
  const t = useT();
  const { pathname } = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    setSheetOpen(false);
  }, [pathname]);

  const numericAlertTotal = items.reduce((sum, it) => {
    const n = typeof it.badge === 'number' ? it.badge : Number(it.badge);
    return sum + (Number.isFinite(n) && n > 0 ? n : 0);
  }, 0);

  return (
    <div className={cn('mb-3 space-y-2 sm:hidden', className)} data-print-hide>
      {/* Compact 1-Row Native Mobile App Bar */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-2.5 py-2 shadow-card">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to={backTo}
            aria-label={t('Back')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground transition-transform active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
            <ActiveIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold leading-tight text-foreground truncate">
              {title}
            </h1>
            <p className="text-[11px] leading-tight text-muted truncate">{department}</p>
          </div>
        </div>

        {items.length > 1 && (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label={t('Switch section')}
            className="relative flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-2.5 text-xs font-bold text-primary transition-transform active:scale-95"
          >
            <LayoutGrid className="h-4 w-4" />
            <span>{t('Menu')}</span>
            {numericAlertTotal > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-extrabold text-primary-foreground">
                {numericAlertTotal > 99 ? '99+' : numericAlertTotal}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Optional compact actions row (e.g. "+ New", "Admit Inpatient") */}
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}

      {/* Slide-Up Native Icon-Card Section Switcher Sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={department}
          onClick={() => setSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-border bg-surface shadow-2xl"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>

            <div className="flex items-center justify-between border-b border-border px-4 pb-3 pt-1">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-foreground truncate">{department}</h2>
                <p className="text-[11px] text-muted">{t('Tap any card to switch screen')}</p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-muted-foreground active:scale-95"
                aria-label={t('Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className={cn('grid gap-2.5', items.length <= 4 ? 'grid-cols-2' : 'grid-cols-3')}>
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.active ?? false;
                  const showBadge =
                    item.badge !== undefined &&
                    item.badge !== '' &&
                    item.badge !== 0 &&
                    item.badge !== '0';

                  const cardClass = cn(
                    'relative flex flex-col items-center justify-center gap-2 rounded-2xl border p-3.5 text-center transition-transform active:scale-95',
                    isActive
                      ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/25'
                      : 'border-border bg-surface hover:bg-surface-muted/40',
                  );

                  const inner = (
                    <>
                      {showBadge && (
                        <span
                          className={cn(
                            'absolute right-2 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-extrabold shadow-xs',
                            item.badgeTone === 'danger'
                              ? 'bg-danger text-white'
                              : item.badgeTone === 'warning'
                                ? 'bg-warning text-white'
                                : 'bg-primary text-primary-foreground',
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                      <div
                        className={cn(
                          'flex h-11 w-11 items-center justify-center rounded-2xl border',
                          isActive
                            ? 'border-primary/30 bg-primary/15'
                            : 'border-border bg-surface-muted/60',
                        )}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <div className="w-full min-w-0">
                        <span className="block line-clamp-1 text-xs font-semibold leading-tight text-foreground">
                          {item.label}
                        </span>
                        {item.hint && items.length <= 4 && (
                          <span className="mt-0.5 block line-clamp-1 text-[10px] text-muted">
                            {item.hint}
                          </span>
                        )}
                      </div>
                    </>
                  );

                  if (item.onClick) {
                    return (
                      <button
                        key={item.to + item.label}
                        type="button"
                        onClick={() => {
                          setSheetOpen(false);
                          item.onClick?.();
                        }}
                        className={cardClass}
                      >
                        {inner}
                      </button>
                    );
                  }

                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSheetOpen(false)}
                      className={cardClass}
                    >
                      {inner}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
