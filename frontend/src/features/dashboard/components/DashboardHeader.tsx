import type { ComponentType } from 'react';
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useT, getLocale, LOCALE_TAG, translate } from '@/i18n';
import dashboardLabBanner from '@/assets/dashboard-lab-banner.jpg';

export type DashboardRange = 1 | 7 | 30;
const RANGES: { value: DashboardRange; label: string }[] = [
  { value: 1, label: 'Today' },
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
];

function greeting(): string {
  const h = new Date().getHours();
  const t = (key: string) => translate(getLocale(), key);
  if (h < 12) return t('Good morning');
  if (h < 17) return t('Good afternoon');
  return t('Good evening');
}

const HONORIFICS = new Set(['dr', 'dr.', 'prof', 'prof.', 'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'er', 'er.']);

function displayGreetingName(fullName?: string | null): string {
  if (!fullName) return '';
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  const first = parts[0] ?? '';
  // Keep title + first name ("Dr. Prabin") and avoid 2-letter acronyms ("GM Diagnostic")
  if (parts.length > 1 && (first.length <= 2 || HONORIFICS.has(first.toLowerCase()))) {
    return parts.slice(0, 2).join(' ');
  }
  return first;
}

export interface PrimaryAction {
  label: string;
  icon: ComponentType<{ className?: string }>;
  onClick: () => void;
}

/** Clean executive dashboard header — crisp greeting, date, segmented range control, refresh, and primary CTA. */
export function DashboardHeader({
  subtitle,
  range,
  onRangeChange,
  lastUpdated,
  refreshing,
  onRefresh,
  primaryAction,
}: {
  subtitle: string;
  range?: DashboardRange;
  onRangeChange?: (r: DashboardRange) => void;
  lastUpdated: Date | null;
  refreshing: boolean;
  onRefresh: () => void;
  primaryAction?: PrimaryAction;
}) {
  const t = useT();
  const { user } = useAuth();
  const name = displayGreetingName(user?.fullName);
  const today = new Date().toLocaleDateString(LOCALE_TAG[getLocale()], {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="relative mb-4 flex flex-col gap-3.5 overflow-hidden rounded-2xl border border-border bg-surface px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <img
        src={dashboardLabBanner}
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-auto max-w-[46%] select-none object-cover object-right opacity-85 dark:opacity-15 sm:block"
      />
      <div className="relative z-10 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {greeting()}
            {name ? `, ${name}` : ''}
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
            {t('Live')}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {today} · {t(subtitle)}
        </p>
      </div>

      <div className="relative z-10 flex flex-wrap items-center gap-2">
        {range != null && onRangeChange && (
          <div className="inline-flex rounded-xl border border-border/80 bg-surface p-0.5 shadow-xs">
            {RANGES.map((r) => {
              const active = range === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => onRangeChange(r.value)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    active
                      ? 'bg-primary font-semibold text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(r.label)}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-surface px-3 text-xs font-medium text-muted-foreground shadow-xs transition-colors hover:border-foreground/20 hover:text-foreground disabled:opacity-50 cursor-pointer"
          title={t('Refresh dashboard data')}
        >
          <RotateCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} aria-hidden />
          <span className="tabular-nums">
            {lastUpdated
              ? lastUpdated.toLocaleTimeString(LOCALE_TAG[getLocale()], { hour: '2-digit', minute: '2-digit' })
              : t('Refresh')}
          </span>
        </button>

        {primaryAction && (
          <Button size="sm" onClick={primaryAction.onClick} className="h-9 rounded-xl px-4">
            <primaryAction.icon className="h-4 w-4" aria-hidden />
            {t(primaryAction.label)}
          </Button>
        )}
      </div>
    </div>
  );
}
