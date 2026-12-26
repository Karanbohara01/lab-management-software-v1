import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { AnimatedNumber } from '@/components/ui/motion';
import { useNavigateFrom } from '@/lib/navigation';
import { FlatDashWorkloadIcon } from './DashboardFlatIcons';
import { SectionHeader } from './SectionHeader';
import type { AnalyticsPoint } from '@/features/analytics/api';
import { useT } from '@/i18n';

/** Restrained corporate-clinical palette for distinguishing department shares without visual noise. */
const DEPT_BAR_COLORS = [
  'bg-primary',
  'bg-sky-600 dark:bg-sky-500',
  'bg-teal-600 dark:bg-teal-500',
  'bg-indigo-500 dark:bg-indigo-400',
  'bg-amber-500 dark:bg-amber-400',
  'bg-slate-400 dark:bg-slate-500',
];

/** Share of test volume per department, over the selected period. */
export function DepartmentWorkload({ points, days }: { points: AnalyticsPoint[]; days: number }) {
  const t = useT();
  const navigate = useNavigateFrom();
  const rawTotal = points.reduce((s, p) => s + p.value, 0);
  const total = rawTotal || 1;
  const top = [...points].sort((a, b) => b.value - a.value).slice(0, 6);

  return (
    <Card className="flex h-full min-w-0 flex-col justify-between p-5">
      <div>
        <SectionHeader
          icon={FlatDashWorkloadIcon}
          title="Department workload"
          description={t('Share of tests ordered · last {days} day(s)', { days })}
          action={
            rawTotal > 0 ? (
              <span className="rounded-md border border-border bg-surface-muted/50 px-2.5 py-1 text-xs font-semibold tabular-nums text-foreground">
                {rawTotal.toLocaleString()} {t('tests')}
              </span>
            ) : undefined
          }
        />

        {top.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">{t('No tests ordered in this period.')}</p>
        ) : (
          <>
            {/* Compact stacked distribution bar for instant mix visibility */}
            <div
              className="mb-4 flex h-2 w-full overflow-hidden rounded-full bg-surface-muted"
              aria-hidden
            >
              {top.map((p, idx) => {
                const widthPct = (p.value / total) * 100;
                return (
                  <div
                    key={p.label}
                    style={{ width: `${widthPct}%` }}
                    className={`${DEPT_BAR_COLORS[idx % DEPT_BAR_COLORS.length]} border-r border-surface last:border-r-0`}
                    title={`${p.label}: ${p.value} (${Math.round(widthPct)}%)`}
                  />
                );
              })}
            </div>

            <ul className="space-y-1.5">
              {top.map((p, idx) => {
                const pct = Math.round((p.value / total) * 100);
                const color = DEPT_BAR_COLORS[idx % DEPT_BAR_COLORS.length]!;
                return (
                  <li key={p.label}>
                    <button
                      type="button"
                      onClick={() => navigate('/app/results')}
                      className="group block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-muted/60"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-foreground transition-colors group-hover:text-primary">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${color}`} aria-hidden />
                          <span className="truncate">{p.label}</span>
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-70"
                            aria-hidden
                          />
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted">
                          <AnimatedNumber value={p.value} className="font-semibold text-foreground" />
                          <span className="mx-1 text-border">·</span>
                          <AnimatedNumber value={pct} format={(n) => `${Math.round(n)}%`} />
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-1.5 rounded-full transition-all duration-300 ${color}`}
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}
