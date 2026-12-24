import type { ComponentType } from 'react';
import { RotateCw } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { getLocale, LOCALE_TAG, translate, useT } from '@/i18n';
import { FlatDashPatientsIcon } from './DashboardFlatIcons';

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

export interface PrimaryAction {
  label: string;
  icon: ComponentType<{ className?: string }>;
  onClick: () => void;
}

/** Shared dashboard header — greeting, date, an optional spring-animated range switcher, refresh, and one primary action. */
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
  const skipMotion = isTestEnv();
  const today = new Date().toLocaleDateString(LOCALE_TAG[getLocale()], {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <motion.span
          whileHover={skipMotion ? undefined : { rotate: [-5, 5, 0], scale: 1.08 }}
          transition={{ duration: 0.4 }}
          className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface shadow-card sm:flex"
        >
          <FlatDashPatientsIcon className="h-9 w-9" />
        </motion.span>
        <div className="min-w-0">
          <h1 className="font-display text-heading-2 font-bold text-foreground">
            {greeting()}
            {user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}.
          </h1>
          <p className="mt-1 text-caption text-muted">
            {today} · {t(subtitle)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {range != null && onRangeChange && (
          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            {RANGES.map((r) => {
              const active = range === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => onRangeChange(r.value)}
                  aria-pressed={active}
                  className={cn(
                    'relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'text-primary-foreground'
                      : 'text-muted hover:bg-surface-muted hover:text-foreground',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId={skipMotion ? undefined : 'dashboard-range-pill'}
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-md bg-primary"
                      aria-hidden
                    />
                  )}
                  <span className="relative z-10">{t(r.label)}</span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
          title={t('Refresh dashboard data')}
        >
          <RotateCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} aria-hidden />
          {lastUpdated
            ? t('Updated {time}', {
                time: lastUpdated.toLocaleTimeString(LOCALE_TAG[getLocale()], { hour: '2-digit', minute: '2-digit' }),
              })
            : t('Refresh')}
        </button>

        {primaryAction && (
          <Button onClick={primaryAction.onClick}>
            <primaryAction.icon className="h-4 w-4" aria-hidden />
            {t(primaryAction.label)}
          </Button>
        )}
      </div>
    </div>
  );
}
