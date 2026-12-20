import { cn } from '@/lib/cn';
import { Skeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/motion';
import { useT } from '@/i18n';
import type { PlatformSummary } from './types';

/** Which slice of the clinic table the console is currently showing. */
export type ClinicFilter = 'all' | 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'pastDue';

interface CountTile {
  filter: ClinicFilter;
  label: string;
  value: number;
  /**
   * Warn only when the number is one somebody has to act on. Deliberately driven by the value,
   * not the category: "Suspended" is a bad thing to have, but "Suspended: 0" is good news and
   * must not be coloured — or shaped — like an alarm.
   */
  warn?: boolean;
}

/**
 * Monthly recurring revenue is the one number this console exists to protect, so it gets display
 * type and its own panel; the clinic counts beside it are navigation, not headlines.
 *
 * <p>Those counts were five equal tiles that reported a number and did nothing with it. They are
 * now the table's filter control — pressing one narrows the list below and stays pressed — which
 * also retired the separate row of status tabs that duplicated them without the counts.
 */
export function PlatformMetrics({
  summary,
  loading,
  filter,
  onFilterChange,
}: {
  summary: PlatformSummary | null;
  loading: boolean;
  filter: ClinicFilter;
  onFilterChange: (next: ClinicFilter) => void;
}) {
  const t = useT();

  if (!summary) {
    return (
      <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2.4fr)]">
        <Skeleton className="h-[7.5rem] rounded-lg" />
        <Skeleton className="h-[7.5rem] rounded-lg" />
      </div>
    );
  }

  const tiles: CountTile[] = [
    { filter: 'all', label: 'All clinics', value: summary.totalOrganizations },
    { filter: 'ACTIVE', label: 'Active', value: summary.activeOrganizations },
    { filter: 'TRIAL', label: 'Trial', value: summary.trialOrganizations },
    {
      filter: 'SUSPENDED',
      label: 'Suspended',
      value: summary.suspendedOrganizations,
      warn: summary.suspendedOrganizations > 0,
    },
    {
      filter: 'pastDue',
      label: 'Past due',
      value: summary.pastDueSubscriptions,
      warn: summary.pastDueSubscriptions > 0,
    },
  ];

  return (
    <div
      className={cn(
        'mb-5 grid gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2.4fr)]',
        loading && 'opacity-60 transition-opacity',
      )}
    >
      <div className="rounded-lg border border-primary/25 bg-primary/5 p-5">
        <p className="text-sm font-medium text-muted">{t('Monthly recurring revenue')}</p>
        <p className="mt-1 text-display-3 tabular-nums text-foreground">
          <span className="text-muted">{t('NPR')} </span>
          <AnimatedNumber value={summary.monthlyRecurringRevenue} format={(n) => Math.round(n).toLocaleString()} />
        </p>
        <p className="mt-1.5 text-xs text-muted">
          {summary.activeSubscriptions === 1
            ? t('From 1 active subscription')
            : t('From {count} active subscriptions', { count: summary.activeSubscriptions })}
        </p>
      </div>

      <div
        role="group"
        aria-label={t('Filter clinics by status')}
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
      >
        {tiles.map((tile) => {
          const selected = filter === tile.filter;
          return (
            <button
              key={tile.filter}
              type="button"
              aria-pressed={selected}
              onClick={() => onFilterChange(tile.filter)}
              className={cn(
                'flex flex-col justify-between rounded-lg border bg-surface p-3 text-left transition-colors',
                selected
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                  : 'border-border hover:border-primary/40 hover:bg-surface-muted/50',
              )}
            >
              <span className="flex items-center gap-1.5">
                {tile.warn && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" aria-hidden />}
                <span className="text-xs font-medium text-muted">{t(tile.label)}</span>
              </span>
              <span
                className={cn('mt-3 text-heading-3 tabular-nums', tile.warn ? 'text-warning' : 'text-foreground')}
              >
                <AnimatedNumber value={tile.value} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
