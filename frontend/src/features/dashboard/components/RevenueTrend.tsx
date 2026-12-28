import { useEffect, useId, useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { formatMoney } from '@/lib/money';
import { FlatDashTrendIcon } from './DashboardFlatIcons';
import { SectionHeader } from './SectionHeader';
import type { AnalyticsPoint } from '@/features/analytics/api';
import { useT } from '@/i18n';

const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

/** Builds a smooth, non-overshooting Catmull-Rom / monotone SVG path across chart points. */
function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`;
  const d: string[] = [`M${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    // Clamp control point Y to avoid overshoot below baseline or above peak
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    const clampedCp1y = Math.min(maxY, Math.max(minY, cp1y));
    const clampedCp2y = Math.min(maxY, Math.max(minY, cp2y));
    d.push(
      `C${cp1x.toFixed(1)} ${clampedCp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${clampedCp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    );
  }
  return d.join(' ');
}

export function RevenueTrend({
  points,
  days,
  detailed = false,
}: {
  points: AnalyticsPoint[];
  days: number;
  detailed?: boolean;
}) {
  const t = useT();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const rawMax = Math.max(1, ...points.map((p) => p.value));
  // Round ceiling up nicely so the top gridline has breathing room
  const max = rawMax * 1.12;
  const total = points.reduce((s, p) => s + p.value, 0);
  const activeDays = Math.max(1, points.length);
  const dailyAvg = total / activeDays;
  const peak = points.reduce<AnalyticsPoint | null>(
    (best, cur) => (!best || cur.value > best.value ? cur : best),
    null,
  );

  const W = detailed ? 500 : 540;
  const H = detailed ? 210 : 150;
  const padLeft = 40;
  const padRight = 14;
  const padTop = detailed ? 24 : 12;
  const padBottom = 26;
  const plotW = W - padLeft - padRight;
  const slot = points.length > 0 ? plotW / points.length : 0;
  const few = points.length <= 14;
  const baseline = H - padBottom;
  const gradientId = `revenue-fill-${useId().replace(/:/g, '')}`;

  const coords = points.map((p, i) => ({
    ...p,
    x: padLeft + slot * (i + 0.5),
    y: baseline - ((baseline - padTop) * p.value) / max,
  }));

  const linePath = buildSmoothPath(coords);
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    first && last ? `${linePath} L${last.x.toFixed(1)} ${baseline} L${first.x.toFixed(1)} ${baseline} Z` : '';

  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [points]);

  const hovered = hoverIdx != null ? coords[hoverIdx] : null;

  return (
    <Card className="flex min-w-0 flex-col rounded-2xl border-border/80 p-5">
      <div>
        <SectionHeader
          icon={FlatDashTrendIcon}
          title="Revenue trend"
          description={t('Booked per day · last {days} day(s)', { days })}
          action={
            hovered ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/[0.06] px-2.5 py-1 text-xs">
                <span className="text-muted">{hovered.label.slice(5)}</span>
                <span className="font-semibold tabular-nums text-primary">{formatMoney(hovered.value)}</span>
              </span>
            ) : (
              <span className="rounded-md border border-border bg-surface-muted/50 px-2.5 py-1 text-xs font-semibold tabular-nums text-foreground">
                {formatMoney(total)}
              </span>
            )
          }
        />

        {points.length === 0 || total === 0 ? (
          <p className="py-10 text-center text-sm text-muted">{t('No billed revenue in this period yet.')}</p>
        ) : (
          <div ref={scroller} className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className={detailed ? 'w-full min-w-[360px]' : 'w-full min-w-[380px]'}
              role="img"
              aria-label={t('Revenue by day')}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" className="[stop-color:hsl(var(--primary))]" stopOpacity={0.14} />
                  <stop offset="100%" className="[stop-color:hsl(var(--primary))]" stopOpacity={0} />
                </linearGradient>
              </defs>

              {/* Subtle horizontal reference gridlines + Y-axis ticks */}
              {[0, 0.5, 1].map((f) => {
                const y = baseline - (baseline - padTop) * f;
                const tickVal = max * f;
                return (
                  <g key={f}>
                    <line
                      x1={padLeft}
                      x2={W - padRight}
                      y1={y}
                      y2={y}
                      className="stroke-border/80"
                      strokeWidth={1}
                      strokeDasharray={f === 0 ? undefined : '3 4'}
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-muted"
                      style={{ fontSize: 9.5 }}
                    >
                      {f === 0 ? '0' : COMPACT.format(tickVal)}
                    </text>
                  </g>
                );
              })}

              <path d={areaPath} fill={`url(#${gradientId})`} />
              <path
                d={linePath}
                fill="none"
                className="stroke-primary"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {hovered && (
                <line
                  x1={hovered.x}
                  x2={hovered.x}
                  y1={padTop}
                  y2={baseline}
                  className="stroke-primary/35"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              )}

              {coords.map((c, i) => {
                const isLast = i === coords.length - 1;
                const isHovered = hoverIdx === i;
                const showLabel = points.length <= 14 || i % 5 === 0 || isLast;
                return (
                  <g key={c.label} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
                    <rect
                      x={c.x - slot / 2}
                      y={padTop}
                      width={Math.max(4, slot)}
                      height={baseline - padTop}
                      fill="transparent"
                    />
                    {(few || isHovered) && (
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHovered ? 4.5 : isLast ? 4 : 3}
                        className={isLast || isHovered ? 'fill-primary stroke-surface' : 'fill-surface stroke-primary'}
                        strokeWidth={2}
                      >
                        <title>{t('{label}: {amount}', { label: c.label, amount: formatMoney(c.value) })}</title>
                      </circle>
                    )}
                    {detailed && few && c.value > 0 && (
                      <text
                        x={c.x}
                        y={Math.max(padTop + 4, c.y - 11)}
                        textAnchor="middle"
                        className="fill-foreground stroke-surface"
                        strokeWidth={3.5}
                        strokeLinejoin="round"
                        style={{ fontSize: 9.5, fontWeight: 600, paintOrder: 'stroke' }}
                      >
                        {COMPACT.format(c.value)}
                      </text>
                    )}
                    {(points.length <= 14 || detailed) && showLabel && (
                      <text
                        x={c.x}
                        y={H - 7}
                        textAnchor="middle"
                        className={isHovered ? 'fill-foreground font-semibold' : 'fill-muted'}
                        style={{ fontSize: 9.5 }}
                      >
                        {c.label.slice(5)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Balanced 3-Column Executive Summary Footer */}
      {detailed && points.length > 0 && total > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border/80 pt-3.5 text-xs">
          <div className="min-w-0">
            <span className="block text-[11px] text-muted">{t('{days}-day total', { days })}</span>
            <span className="mt-0.5 block truncate font-semibold tabular-nums text-foreground">
              {formatMoney(total)}
            </span>
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] text-muted">{t('Daily average')}</span>
            <span className="mt-0.5 block truncate font-semibold tabular-nums text-foreground">
              {formatMoney(dailyAvg)}
            </span>
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] text-muted">{t('Peak day')}</span>
            <span className="mt-0.5 block truncate font-semibold tabular-nums text-foreground">
              {peak ? `${COMPACT.format(peak.value)} (${peak.label.slice(5)})` : '—'}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}
