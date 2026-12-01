import { useMemo, useState } from 'react';
import { FaHeartPulse, FaTriangleExclamation, FaShieldHeart } from 'react-icons/fa6';
import type { IpdVitalSign, News2Risk } from './types';

interface IpdVitalsTrendChartProps {
  vitals: IpdVitalSign[];
}

type MetricKey = 'pulseBpm' | 'spo2Percent' | 'temperatureC' | 'bpSystolic';

const METRICS: Record<
  MetricKey,
  {
    label: string;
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
    unit: 'bpm',
    color: '#e11d48',
    min: 40,
    max: 150,
    normalMin: 60,
    normalMax: 100,
  },
  spo2Percent: {
    label: 'SpO₂',
    unit: '%',
    color: '#0d9488',
    min: 80,
    max: 100,
    normalMin: 95,
    normalMax: 100,
  },
  temperatureC: {
    label: 'Temperature',
    unit: '°C',
    color: '#d97706',
    min: 35,
    max: 41,
    normalMin: 36.1,
    normalMax: 37.8,
  },
  bpSystolic: {
    label: 'Systolic BP',
    unit: 'mmHg',
    color: '#2563eb',
    min: 70,
    max: 200,
    normalMin: 100,
    normalMax: 140,
  },
};

export function getNews2BadgeStyle(risk: News2Risk) {
  switch (risk) {
    case 'HIGH':
      return 'bg-rose-600 text-white border-rose-700';
    case 'MEDIUM':
      return 'bg-amber-500 text-white border-amber-600';
    case 'LOW_MEDIUM':
      return 'bg-yellow-400 text-neutral-900 border-yellow-500';
    default:
      return 'bg-emerald-600 text-white border-emerald-700';
  }
}

export function IpdVitalsTrendChart({ vitals }: IpdVitalsTrendChartProps) {
  const [metric, setMetric] = useState<MetricKey>('pulseBpm');

  const chronological = useMemo(() => [...vitals].reverse().slice(-14), [vitals]);
  const latest = vitals[0] ?? null;
  const cfg = METRICS[metric];

  const points = useMemo(() => {
    const w = 640;
    const h = 160;
    const padX = 36;
    const padY = 18;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;

    const valid = chronological
      .map((v, idx) => ({ v, val: v[metric], idx }))
      .filter((x): x is { v: IpdVitalSign; val: number; idx: number } => typeof x.val === 'number');

    const mapY = (val: number) => {
      const clamped = Math.max(cfg.min, Math.min(cfg.max, val));
      const ratio = (clamped - cfg.min) / (cfg.max - cfg.min);
      return padY + usableH * (1 - ratio);
    };

    const mapped = valid.map((item, i) => {
      const x = valid.length === 1 ? padX + usableW / 2 : padX + (i / (valid.length - 1)) * usableW;
      return { ...item, x, y: mapY(item.val) };
    });

    return {
      w,
      h,
      padX,
      padY,
      mapped,
      bandTop: mapY(cfg.normalMax),
      bandBottom: mapY(cfg.normalMin),
      polyline: mapped.map((p) => `${p.x},${p.y}`).join(' '),
    };
  }, [chronological, metric, cfg]);

  if (vitals.length === 0) return null;

  return (
    <div className="bg-surface rounded-2xl border border-border shadow-xs p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300 flex items-center justify-center">
            <FaHeartPulse className="text-base" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">Clinical Vitals Trend & NEWS2 Early Warning</h4>
            <p className="text-[11px] text-muted-foreground">
              Shaded band indicates physiological normal range ({cfg.normalMin}–{cfg.normalMax} {cfg.unit})
            </p>
          </div>
        </div>

        {/* Latest NEWS2 Clinical Risk Pill */}
        {latest && (
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border shadow-xs ${getNews2BadgeStyle(
                latest.news2Risk,
              )}`}
            >
              {latest.news2Risk === 'HIGH' || latest.news2Risk === 'MEDIUM' ? (
                <FaTriangleExclamation className="text-xs" />
              ) : (
                <FaShieldHeart className="text-xs" />
              )}
              NEWS2 Score: {latest.news2Score} ({latest.news2Risk.replace('_', '-')})
            </span>
          </div>
        )}
      </div>

      {/* Metric Selector Pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {(Object.keys(METRICS) as MetricKey[]).map((key) => {
          const active = metric === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                active
                  ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/40 shadow-xs'
                  : 'bg-surface-muted text-muted-foreground border-border hover:text-foreground'
              }`}
            >
              {METRICS[key].label} ({METRICS[key].unit})
            </button>
          );
        })}
      </div>

      {/* Responsive SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${points.w} ${points.h}`} className="w-full min-w-[460px] h-44">
          {/* Normal Range Band */}
          <rect
            x={points.padX}
            y={points.bandTop}
            width={points.w - points.padX * 2}
            height={Math.max(4, points.bandBottom - points.bandTop)}
            fill="currentColor"
            className="text-emerald-500/15"
            rx="4"
          />

          {/* Horizontal Guides */}
          {[cfg.max, cfg.normalMax, cfg.normalMin, cfg.min].map((val, idx) => {
            const y =
              points.padY +
              (points.h - points.padY * 2) * (1 - (val - cfg.min) / (cfg.max - cfg.min));
            return (
              <g key={idx}>
                <line
                  x1={points.padX}
                  x2={points.w - points.padX}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={points.padX - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="currentColor"
                  className="text-muted-foreground font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Trend Polyline */}
          {points.mapped.length > 1 && (
            <polyline
              fill="none"
              stroke={cfg.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points.polyline}
            />
          )}

          {/* Data Points */}
          {points.mapped.map((p) => (
            <g key={p.v.id}>
              <circle cx={p.x} cy={p.y} r="4.5" fill={cfg.color} stroke="#ffffff" strokeWidth="1.5">
                <title>
                  {cfg.label}: {p.val} {cfg.unit} • NEWS2: {p.v.news2Score} •{' '}
                  {new Date(p.v.recordedAt).toLocaleString()}
                </title>
              </circle>
              <text
                x={p.x}
                y={p.y - 8}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="currentColor"
                className="text-foreground font-mono"
              >
                {p.val}
              </text>
              <text
                x={p.x}
                y={points.h - 3}
                textAnchor="middle"
                fontSize="8"
                fill="currentColor"
                className="text-muted-foreground font-mono"
              >
                {new Date(p.v.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
