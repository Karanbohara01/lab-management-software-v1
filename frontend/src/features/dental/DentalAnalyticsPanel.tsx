import { useState } from 'react';
import { BarChart3, Calendar, FlaskConical, TrendingUp } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { dentalApi } from './api';

const CATEGORY_COLORS = [
  'bg-primary',
  'bg-emerald-500',
  'bg-sky-500',
  'bg-indigo-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-teal-500',
];

const LAB_STAGE_META: Record<string, { label: string; color: string }> = {
  IMPRESSION_TAKEN: { label: 'Impression', color: 'bg-slate-400' },
  SENT_TO_LAB: { label: 'Sent to Lab', color: 'bg-sky-500' },
  TRY_IN: { label: 'Try-In', color: 'bg-amber-500' },
  RECEIVED: { label: 'Received', color: 'bg-indigo-500' },
  SEATED: { label: 'Seated', color: 'bg-emerald-500' },
  REMAKE: { label: 'Remake', color: 'bg-rose-500' },
};

export function DentalAnalyticsPanel() {
  const t = useT();
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { data, loading } = useQuery(() => dentalApi.analytics(days), [days]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 h-72 rounded-xl border border-border bg-surface animate-pulse" />
        <div className="lg:col-span-4 h-72 rounded-xl border border-border bg-surface animate-pulse" />
      </div>
    );
  }

  if (!data) return null;

  // Smooth SVG Revenue & Activity Area Chart
  const trend = data.dailyTrend;
  const maxRev = Math.max(1000, ...trend.map((p) => Math.max(p.billedRevenue, p.collectedRevenue)));
  const chartW = 640;
  const chartH = 190;
  const padL = 48;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const xFor = (i: number) => padL + (trend.length > 1 ? (i / (trend.length - 1)) * plotW : plotW / 2);
  const yFor = (val: number) => padT + plotH - (val / maxRev) * plotH;

  const collectedPts = trend.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.collectedRevenue).toFixed(1)}`);
  const billedPts = trend.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.billedRevenue).toFixed(1)}`);
  const areaPath =
    trend.length > 0
      ? `M ${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} L ${collectedPts.join(' L ')} L ${xFor(trend.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  const hovered = hoverIdx !== null ? trend[hoverIdx] : null;
  const totalCatRev = Math.max(1, data.categoryBreakdown.reduce((s, c) => s + c.revenue, 0));
  const maxLabStage = Math.max(1, ...data.labCaseStages.map((s) => s.count));
  const maxChairTotal = Math.max(
    1,
    ...data.chairLoads.map((c) => c.scheduledCount + c.activeCount + c.completedCount),
  );

  return (
    <div className="space-y-4">
      {/* Row 1: Revenue Trend Chart (8 cols) + Procedure Category Breakdown (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 rounded-xl border border-border bg-surface p-4 flex flex-col justify-between space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-foreground">{t('Dental Revenue & Case Volume Trend')}</h3>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {hovered
                    ? `${hovered.date} · ${t('Collected')} ${formatMoney(hovered.collectedRevenue)} · ${hovered.visits} ${t('visits')}, ${hovered.treatments} ${t('tx')}`
                    : `${t('Last')} ${days} ${t('days')} · ${formatMoney(data.totalCollected)} ${t('collected')} · ${data.totalVisits} ${t('visits')}`}
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg border border-border bg-surface-muted/70 p-0.5">
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors',
                    days === d ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full min-w-[460px] h-auto select-none">
              <defs>
                <linearGradient id="dentalRevGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((ratio) => {
                const v = maxRev * ratio;
                const y = yFor(v);
                return (
                  <g key={ratio}>
                    <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#94A3B8" strokeOpacity="0.2" strokeDasharray="3 3" />
                    <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94A3B8" fontFamily="monospace">
                      {v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#dentalRevGrad)" />}
              {billedPts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="1.3"
                  strokeDasharray="4 3"
                  points={billedPts.join(' ')}
                />
              )}
              {collectedPts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  points={collectedPts.join(' ')}
                />
              )}

              {trend.map((p, i) => {
                const x = xFor(i);
                const y = yFor(p.collectedRevenue);
                const showTick = trend.length <= 10 || i === 0 || i === trend.length - 1 || i % Math.ceil(trend.length / 6) === 0;
                const isHover = hoverIdx === i;
                return (
                  <g
                    key={p.date}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x - plotW / Math.max(2, trend.length * 2)}
                      y={padT}
                      width={plotW / Math.max(1, trend.length)}
                      height={plotH}
                      fill="transparent"
                    />
                    {isHover && (
                      <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="hsl(var(--primary))" strokeOpacity="0.35" strokeDasharray="2 2" />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isHover ? 4.5 : 2.5}
                      fill="hsl(var(--primary))"
                      stroke="hsl(var(--surface))"
                      strokeWidth="1.5"
                    />
                    {showTick && (
                      <text x={x} y={chartH - 6} textAnchor="middle" fontSize="9" fill="#94A3B8" fontFamily="monospace">
                        {p.date.slice(5)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-border pt-2.5 text-xs tabular-nums">
            <div>
              <span className="text-[10px] text-muted-foreground block">{t('Collected')}</span>
              <strong className="font-mono font-semibold text-foreground">{formatMoney(data.totalCollected)}</strong>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">{t('Pending Dues')}</span>
              <strong className="font-mono font-semibold text-amber-600 dark:text-amber-400">{formatMoney(data.totalPending)}</strong>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-muted-foreground block">{t('Visits / Treatments')}</span>
              <strong className="font-mono font-semibold text-foreground">
                {data.totalVisits} / {data.totalTreatments}
              </strong>
            </div>
          </div>
        </section>

        {/* Procedure Category Mix Chart */}
        <section className="lg:col-span-4 rounded-xl border border-border bg-surface p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-foreground">{t('Procedure Mix by Revenue')}</h3>
              <p className="text-[11px] text-muted-foreground">{t('Share across dental specialties')}</p>
            </div>
          </div>

          {data.categoryBreakdown.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              {t('No procedure sessions recorded in this window.')}
            </p>
          ) : (
            <div className="space-y-2.5 flex-1">
              {data.categoryBreakdown.slice(0, 6).map((c, idx) => {
                const pct = Math.round((c.revenue / totalCatRev) * 100);
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="font-medium text-foreground truncate">{c.category.replace(/_/g, ' ')}</span>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {c.count} · <strong className="font-mono text-foreground">{formatMoney(c.revenue)}</strong>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className={cn('h-full rounded-full', CATEGORY_COLORS[idx % CATEGORY_COLORS.length])}
                        style={{ width: `${Math.max(6, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Chair Utilization Chart (6 cols) + Prosthetics Lab Stage Funnel (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-foreground">{t("Today's Operatory Chair Load")}</h3>
                <p className="text-[11px] text-muted-foreground">{t('Scheduled · In Chair · Completed')}</p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {data.chairLoads.map((chair) => {
              const total = chair.scheduledCount + chair.activeCount + chair.completedCount;
              return (
                <div key={chair.chairName} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-foreground">{chair.chairName}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {chair.activeCount > 0 ? `${chair.activeCount} active · ` : ''}
                      {chair.scheduledCount} waiting · {chair.completedCount} done
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    {total > 0 && (
                      <>
                        <div className="bg-emerald-500" style={{ width: `${(chair.completedCount / maxChairTotal) * 100}%` }} />
                        <div className="bg-primary" style={{ width: `${(chair.activeCount / maxChairTotal) * 100}%` }} />
                        <div className="bg-amber-400" style={{ width: `${(chair.scheduledCount / maxChairTotal) * 100}%` }} />
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-surface p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-foreground">{t('Prosthetics Lab Case Funnel')}</h3>
              <p className="text-[11px] text-muted-foreground">{t('Crowns, bridges, dentures & aligners by stage')}</p>
            </div>
          </div>

          <div className="space-y-2">
            {data.labCaseStages.map((st) => {
              const meta = LAB_STAGE_META[st.stage] ?? { label: st.stage, color: 'bg-slate-400' };
              const pct = Math.round((st.count / maxLabStage) * 100);
              return (
                <div key={st.stage} className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="w-24 text-[11px] font-medium text-muted-foreground truncate">{t(meta.label)}</span>
                  <div className="flex-1 h-2 rounded-full bg-surface-muted overflow-hidden">
                    <div className={cn('h-full rounded-full', meta.color)} style={{ width: `${st.count > 0 ? Math.max(8, pct) : 0}%` }} />
                  </div>
                  <span className="w-7 text-right font-mono font-semibold text-foreground">{st.count}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
