import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, AlertTriangle, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { isTestEnv } from '@/components/ui/motion';
import type { IpdVitalSign, News2Risk, VitalSignRequest } from './types';

interface IpdVitalsTrendChartProps {
  vitals: IpdVitalSign[];
}

type MetricKey = 'pulseBpm' | 'spo2Percent' | 'temperatureC' | 'bpSystolic' | 'respiratoryRate';

const PILL_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };

const METRICS: Record<
  MetricKey,
  {
    label: string;
    short: string;
    unit: string;
    color: string;
    min: number;
    max: number;
    normalMin: number;
    normalMax: number;
  }
> = {
  pulseBpm: {
    label: 'Heart Rate',
    short: 'HR',
    unit: 'bpm',
    color: '#0f172a',
    min: 40,
    max: 150,
    normalMin: 60,
    normalMax: 100,
  },
  spo2Percent: {
    label: 'SpO₂',
    short: 'SpO₂',
    unit: '%',
    color: '#0d9488',
    min: 80,
    max: 100,
    normalMin: 95,
    normalMax: 100,
  },
  temperatureC: {
    label: 'Temperature',
    short: 'Temp',
    unit: '°C',
    color: '#d97706',
    min: 35,
    max: 41,
    normalMin: 36.1,
    normalMax: 37.8,
  },
  bpSystolic: {
    label: 'Systolic BP',
    short: 'SBP',
    unit: 'mmHg',
    color: '#2563eb',
    min: 70,
    max: 200,
    normalMin: 100,
    normalMax: 140,
  },
  respiratoryRate: {
    label: 'Resp. Rate',
    short: 'RR',
    unit: '/m',
    color: '#6366f1',
    min: 8,
    max: 36,
    normalMin: 12,
    normalMax: 20,
  },
};

export function getNews2BadgeStyle(risk: News2Risk) {
  switch (risk) {
    case 'HIGH':
      return 'bg-rose-600 text-white border-rose-700';
    case 'MEDIUM':
      return 'bg-amber-500 text-white border-amber-600';
    case 'LOW_MEDIUM':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/40';
    default:
      return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  }
}

/**
 * Official Royal College of Physicians NEWS2 clinical score preview computed client-side
 * as nurses enter vitals so critical deterioration is flagged before saving.
 */
export function calculateLiveNews2(form: Partial<VitalSignRequest>): {
  score: number;
  risk: News2Risk;
  singleRed: boolean;
  guidance: string;
} {
  let score = 0;
  let singleRed = false;

  const add = (pts: number) => {
    score += pts;
    if (pts === 3) singleRed = true;
  };

  // Respiratory rate
  if (typeof form.respiratoryRate === 'number') {
    const rr = form.respiratoryRate;
    if (rr <= 8 || rr >= 25) add(3);
    else if (rr >= 21) add(2);
    else if (rr <= 11) add(1);
  }

  // SpO2 (Scale 1)
  if (typeof form.spo2Percent === 'number') {
    const sp = form.spo2Percent;
    if (sp <= 91) add(3);
    else if (sp <= 93) add(2);
    else if (sp <= 95) add(1);
  }

  // Systolic BP
  if (typeof form.bpSystolic === 'number') {
    const sbp = form.bpSystolic;
    if (sbp <= 90 || sbp >= 220) add(3);
    else if (sbp <= 100) add(2);
    else if (sbp <= 110) add(1);
  }

  // Pulse
  if (typeof form.pulseBpm === 'number') {
    const hr = form.pulseBpm;
    if (hr <= 40 || hr >= 131) add(3);
    else if (hr >= 111) add(2);
    else if (hr <= 50 || hr >= 91) add(1);
  }

  // Consciousness (GCS < 15 = CVPU abnormality -> 3 pts)
  if (typeof form.gcsScore === 'number' && form.gcsScore < 15) {
    add(3);
  }

  // Temperature
  if (typeof form.temperatureC === 'number') {
    const temp = form.temperatureC;
    if (temp <= 35.0) add(3);
    else if (temp >= 39.1) add(2);
    else if (temp <= 36.0 || temp >= 38.1) add(1);
  }

  let risk: News2Risk = 'LOW';
  let guidance = 'Routine monitoring (q4–6h)';
  if (score >= 7) {
    risk = 'HIGH';
    guidance = 'Emergency clinical response — continuous monitoring & immediate doctor review';
  } else if (score >= 5) {
    risk = 'MEDIUM';
    guidance = 'Urgent bedside clinician review — increase monitoring to q1h';
  } else if (singleRed) {
    risk = 'LOW_MEDIUM';
    guidance = 'Single-parameter extreme (3 pts) — urgent ward nurse/doctor assessment';
  }

  return { score, risk, singleRed, guidance };
}

/** Monotone cubic Hermite spline path that never overshoots clinical thresholds. */
function buildSmoothCurve(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`;
  const n = pts.length;
  const d: number[] = new Array(n).fill(0);
  const m: number[] = new Array(n).fill(0);

  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(pts[i + 1]!.x - pts[i]!.x, 1e-4);
    d[i] = (pts[i + 1]!.y - pts[i]!.y) / dx;
  }

  m[0] = d[0]!;
  m[n - 1] = d[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1]! * d[i]! <= 0) m[i] = 0;
    else m[i] = (d[i - 1]! + d[i]!) / 2;
  }

  let path = `M ${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i]!;
    const p1 = pts[i + 1]!;
    const dx = (p1.x - p0.x) / 3;
    const cp1x = p0.x + dx;
    const cp1y = p0.y + m[i]! * dx;
    const cp2x = p1.x - dx;
    const cp2y = p1.y - m[i + 1]! * dx;
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return path;
}

export function IpdVitalsTrendChart({ vitals }: IpdVitalsTrendChartProps) {
  const [metric, setMetric] = useState<MetricKey>('pulseBpm');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const skipMotion = isTestEnv();

  const chronological = useMemo(() => [...vitals].reverse().slice(-14), [vitals]);
  const latest = vitals[0] ?? null;
  const cfg = METRICS[metric];

  const chart = useMemo(() => {
    const w = 680;
    const h = 176;
    const padX = 40;
    const padTop = 18;
    const padBottom = 26;
    const usableW = w - padX * 2;
    const usableH = h - padTop - padBottom;

    const valid = chronological
      .map((v, idx) => ({ v, val: v[metric], idx }))
      .filter((x): x is { v: IpdVitalSign; val: number; idx: number } => typeof x.val === 'number');

    const mapY = (val: number) => {
      const clamped = Math.max(cfg.min, Math.min(cfg.max, val));
      const ratio = (clamped - cfg.min) / (cfg.max - cfg.min);
      return padTop + usableH * (1 - ratio);
    };

    const mapped = valid.map((item, i) => {
      const x = valid.length === 1 ? padX + usableW / 2 : padX + (i / (valid.length - 1)) * usableW;
      return { ...item, x, y: mapY(item.val) };
    });

    const linePath = buildSmoothCurve(mapped);
    const baselineY = padTop + usableH;
    const areaPath =
      mapped.length > 1
        ? `${linePath} L ${mapped[mapped.length - 1]!.x.toFixed(1)} ${baselineY.toFixed(1)} L ${mapped[0]!.x.toFixed(1)} ${baselineY.toFixed(1)} Z`
        : '';

    return {
      w,
      h,
      padX,
      padTop,
      padBottom,
      baselineY,
      mapped,
      bandTop: mapY(cfg.normalMax),
      bandBottom: mapY(cfg.normalMin),
      linePath,
      areaPath,
    };
  }, [chronological, metric, cfg]);

  if (vitals.length === 0) return null;

  const activePoint =
    hoveredIdx != null && chart.mapped[hoveredIdx]
      ? chart.mapped[hoveredIdx]!
      : chart.mapped[chart.mapped.length - 1] ?? null;
  const activeVital = activePoint?.v ?? latest;

  return (
    <div className="bg-surface rounded-xl border border-border p-4 lg:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg border border-border bg-surface-muted flex items-center justify-center text-primary">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">Clinical Vitals Trend & NEWS2 Monitor</h4>
            <p className="text-[11px] text-muted-foreground">
              Shaded band shows physiological reference ({cfg.normalMin}–{cfg.normalMax} {cfg.unit}) · hover points to inspect all vitals
            </p>
          </div>
        </div>

        {latest && (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border tabular-nums',
              getNews2BadgeStyle(latest.news2Risk),
            )}
          >
            {latest.news2Risk === 'HIGH' || latest.news2Risk === 'MEDIUM' ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            NEWS2 {latest.news2Score} · {latest.news2Risk.replace('_', '-')}
          </span>
        )}
      </div>

      {/* Animated Metric Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-muted/60 p-0.5">
          {(Object.keys(METRICS) as MetricKey[]).map((key) => {
            const active = metric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMetric(key);
                  setHoveredIdx(null);
                }}
                className={cn(
                  'relative px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                  active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {active &&
                  (skipMotion ? (
                    <span className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs" />
                  ) : (
                    <motion.span
                      layoutId="ipd-vitals-metric-pill"
                      transition={PILL_SPRING}
                      className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs"
                    />
                  ))}
                <span className="relative z-10">
                  {METRICS[key].label} ({METRICS[key].unit})
                </span>
              </button>
            );
          })}
        </div>

        {/* Synchronized Multi-Vital Scrubbed Readout */}
        {activeVital && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums bg-surface-muted/40 border border-border rounded-lg px-2.5 py-1">
            <span className="text-muted-foreground font-mono">
              {new Date(activeVital.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="text-border">|</span>
            <span>
              HR <strong className="text-foreground">{activeVital.pulseBpm ?? '—'}</strong>
            </span>
            <span>
              SpO₂ <strong className="text-foreground">{activeVital.spo2Percent ?? '—'}%</strong>
            </span>
            <span>
              BP <strong className="text-foreground">{activeVital.bpSystolic ?? '—'}/{activeVital.bpDiastolic ?? '—'}</strong>
            </span>
            <span>
              T <strong className="text-foreground">{activeVital.temperatureC ?? '—'}°</strong>
            </span>
            <span>
              RR <strong className="text-foreground">{activeVital.respiratoryRate ?? '—'}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Smooth Interactive SVG Trend Monitor */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chart.w} ${chart.h}`}
          className="w-full min-w-[480px] h-44 select-none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id={`vital-area-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={cfg.color} stopOpacity="0.14" />
              <stop offset="100%" stopColor={cfg.color} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Physiological Normal Reference Band */}
          <rect
            x={chart.padX}
            y={chart.bandTop}
            width={chart.w - chart.padX * 2}
            height={Math.max(4, chart.bandBottom - chart.bandTop)}
            fill="currentColor"
            className="text-emerald-500/12"
            rx="3"
          />

          {/* Horizontal Y-Axis Guides */}
          {[cfg.max, cfg.normalMax, cfg.normalMin, cfg.min].map((val, idx) => {
            const y =
              chart.padTop +
              (chart.baselineY - chart.padTop) * (1 - (val - cfg.min) / (cfg.max - cfg.min));
            return (
              <g key={idx}>
                <line
                  x1={chart.padX}
                  x2={chart.w - chart.padX}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={chart.padX - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="currentColor"
                  className="text-muted-foreground font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Area Fill & Smooth Monotone Spline */}
          {chart.areaPath && <path d={chart.areaPath} fill={`url(#vital-area-${metric})`} />}
          {chart.linePath && (
            <path
              d={chart.linePath}
              fill="none"
              stroke={cfg.color}
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Active Vertical Crosshair */}
          {activePoint && hoveredIdx != null && (
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={chart.padTop}
              y2={chart.baselineY}
              stroke="currentColor"
              className="text-foreground/25"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Interactive Data Points */}
          {chart.mapped.map((p, i) => {
            const isHovered = hoveredIdx === i;
            const outOfRange = p.val < cfg.normalMin || p.val > cfg.normalMax;
            const dotColor = outOfRange ? '#e11d48' : cfg.color;
            return (
              <g
                key={p.v.id}
                onMouseEnter={() => setHoveredIdx(i)}
                className="cursor-pointer"
              >
                {/* Wider invisible hit column for effortless hover scrubbing */}
                <rect
                  x={p.x - 18}
                  y={chart.padTop}
                  width="36"
                  height={chart.baselineY - chart.padTop + 18}
                  fill="transparent"
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 5.5 : 3.8}
                  fill={dotColor}
                  stroke="#ffffff"
                  strokeWidth="1.75"
                />
                <text
                  x={p.x}
                  y={p.y - 9}
                  textAnchor="middle"
                  fontSize={isHovered ? '10' : '9'}
                  fontWeight={isHovered ? '700' : '600'}
                  fill="currentColor"
                  className={cn('font-mono', outOfRange ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}
                >
                  {p.val}
                </text>
                <text
                  x={p.x}
                  y={chart.h - 6}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="currentColor"
                  className="text-muted-foreground font-mono"
                >
                  {new Date(p.v.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
