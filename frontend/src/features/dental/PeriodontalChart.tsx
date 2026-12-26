import { useMemo, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, Droplets, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';

const UPPER_ARCH = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28'];
const LOWER_ARCH = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38'];

export interface PerioToothEntry {
  /** Buccal 3-site probing depths in mm: [MB, B, DB] */
  buccal: [number, number, number];
  /** Lingual/Palatal 3-site probing depths in mm: [ML, L, DL] */
  lingual: [number, number, number];
  /** Bleeding on Probing present */
  bop: boolean;
  /** Gingival recession in mm */
  recession: number;
  /** Miller mobility grade: 0, 1, 2, 3 */
  mobility: 0 | 1 | 2 | 3;
  /** Glickman furcation grade: 0, 1, 2, 3 */
  furcation: 0 | 1 | 2 | 3;
}

export type PerioChartMap = Record<string, PerioToothEntry>;

const DEFAULT_TOOTH: PerioToothEntry = {
  buccal: [2, 2, 2],
  lingual: [2, 2, 2],
  bop: false,
  recession: 0,
  mobility: 0,
  furcation: 0,
};

export function parsePerioChart(raw: string | null | undefined): PerioChartMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function depthTone(mm: number): string {
  if (mm >= 6) return 'text-rose-600 dark:text-rose-400 font-bold';
  if (mm >= 4) return 'text-amber-600 dark:text-amber-400 font-semibold';
  return 'text-emerald-700 dark:text-emerald-400';
}

function maxDepthOf(e?: PerioToothEntry): number {
  if (!e) return 0;
  return Math.max(...e.buccal, ...e.lingual);
}

/**
 * Clinical SVG Periodontal Pocket-Depth Waveform Chart for a 16-tooth arch.
 * Plots 48 buccal sites (solid line) and 48 lingual sites (dashed line) against 4mm and 6mm clinical thresholds.
 */
function ArchPerioWaveform({
  title,
  teeth,
  chart,
  selectedFdi,
  onSelect,
}: {
  title: string;
  teeth: string[];
  chart: PerioChartMap;
  selectedFdi: string;
  onSelect: (fdi: string) => void;
}) {
  const width = 768;
  const height = 116;
  const padL = 28;
  const padR = 12;
  const padT = 10;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxMm = 10;

  const yFor = (mm: number) => padT + (Math.min(maxMm, Math.max(0, mm)) / maxMm) * plotH;
  const toothW = plotW / teeth.length;

  const buccalPts: string[] = [];
  const lingualPts: string[] = [];
  const bopDots: { x: number; y: number }[] = [];

  teeth.forEach((fdi, tIdx) => {
    const entry = chart[fdi];
    const b = entry?.buccal ?? [2, 2, 2];
    const l = entry?.lingual ?? [2, 2, 2];
    ([0, 1, 2] as const).forEach((sIdx) => {
      const x = padL + tIdx * toothW + ((sIdx + 0.5) / 3) * toothW;
      buccalPts.push(`${x.toFixed(1)},${yFor(b[sIdx] ?? 2).toFixed(1)}`);
      lingualPts.push(`${x.toFixed(1)},${yFor(l[sIdx] ?? 2).toFixed(1)}`);
    });
    if (entry?.bop) {
      const cx = padL + (tIdx + 0.5) * toothW;
      const cy = yFor(Math.max(...b, ...l));
      bopDots.push({ x: cx, y: cy });
    }
  });

  const buccalArea = `M ${padL},${padT} L ${buccalPts.join(' L ')} L ${padL + plotW},${padT} Z`;

  return (
    <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground">{title}</span>
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 bg-primary inline-block" /> Buccal PD
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 border-t border-dashed border-sky-500 inline-block" /> Lingual PD
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500 inline-block" /> BOP
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[620px] h-auto select-none">
          {/* Clinical depth zones */}
          <rect x={padL} y={yFor(4)} width={plotW} height={yFor(6) - yFor(4)} fill="#F59E0B" opacity="0.08" />
          <rect x={padL} y={yFor(6)} width={plotW} height={yFor(10) - yFor(6)} fill="#E11D48" opacity="0.09" />

          {/* Grid lines at 0, 3, 4, 6, 8 mm */}
          {[0, 3, 4, 6, 8].map((mm) => (
            <g key={mm}>
              <line
                x1={padL}
                y1={yFor(mm)}
                x2={padL + plotW}
                y2={yFor(mm)}
                stroke={mm === 6 ? '#E11D48' : mm === 4 ? '#D97706' : '#CBD5E1'}
                strokeOpacity={mm === 4 || mm === 6 ? 0.55 : 0.35}
                strokeWidth={mm === 4 || mm === 6 ? 1 : 0.75}
                strokeDasharray={mm === 4 || mm === 6 ? '3 3' : undefined}
              />
              <text x={padL - 4} y={yFor(mm) + 3} textAnchor="end" fontSize="9" fill="#94A3B8" fontFamily="monospace">
                {mm}
              </text>
            </g>
          ))}

          {/* Selected tooth column highlight */}
          {teeth.map((fdi, tIdx) => {
            const isSelected = fdi === selectedFdi;
            const entry = chart[fdi];
            const maxD = maxDepthOf(entry);
            const x = padL + tIdx * toothW;
            return (
              <g key={fdi} onClick={() => onSelect(fdi)} className="cursor-pointer">
                <rect
                  x={x}
                  y={padT}
                  width={toothW}
                  height={plotH}
                  fill={isSelected ? 'hsl(var(--primary))' : 'transparent'}
                  fillOpacity={isSelected ? 0.1 : 0}
                  stroke={isSelected ? 'hsl(var(--primary))' : '#E2E8F0'}
                  strokeOpacity={isSelected ? 0.5 : 0.2}
                  strokeWidth={isSelected ? 1.2 : 0.5}
                />
                <text
                  x={x + toothW / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="monospace"
                  fontWeight={isSelected || entry ? '700' : '500'}
                  fill={
                    isSelected
                      ? 'hsl(var(--primary))'
                      : maxD >= 6
                        ? '#E11D48'
                        : maxD >= 4
                          ? '#D97706'
                          : '#64748B'
                  }
                >
                  {fdi}
                </text>
              </g>
            );
          })}

          {/* Shaded buccal pocket envelope */}
          <path d={buccalArea} fill="hsl(var(--primary))" fillOpacity="0.1" />

          {/* Lingual dashed waveform */}
          <polyline
            fill="none"
            stroke="#0EA5E9"
            strokeWidth="1.4"
            strokeDasharray="3 2"
            points={lingualPts.join(' ')}
          />

          {/* Buccal solid waveform */}
          <polyline
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth="1.8"
            strokeLinejoin="round"
            points={buccalPts.join(' ')}
          />

          {/* BOP markers */}
          {bopDots.map((pt, i) => (
            <circle key={i} cx={pt.x} cy={pt.y} r="3.2" fill="#E11D48" stroke="#FFFFFF" strokeWidth="1" />
          ))}
        </svg>
      </div>
    </div>
  );
}

export function PeriodontalChart({
  value,
  onChange,
  readOnly = false,
}: {
  value: PerioChartMap;
  onChange?: (next: PerioChartMap) => void;
  readOnly?: boolean;
}) {
  const t = useT();
  const [selectedFdi, setSelectedFdi] = useState<string>('16');

  const current: PerioToothEntry = value[selectedFdi] ?? DEFAULT_TOOTH;

  const stats = useMemo(() => {
    const entries = Object.values(value);
    if (entries.length === 0) {
      return { charted: 0, meanPd: 0, bopPct: 0, deepSites: 0, severeTeeth: 0 };
    }
    let sum = 0;
    let sites = 0;
    let bopCount = 0;
    let deepSites = 0;
    let severeTeeth = 0;
    for (const e of entries) {
      const all = [...e.buccal, ...e.lingual];
      for (const mm of all) {
        sum += mm;
        sites++;
        if (mm >= 5) deepSites++;
      }
      if (e.bop) bopCount++;
      if (Math.max(...all) >= 6) severeTeeth++;
    }
    return {
      charted: entries.length,
      meanPd: sites > 0 ? sum / sites : 0,
      bopPct: Math.round((bopCount / entries.length) * 100),
      deepSites,
      severeTeeth,
    };
  }, [value]);

  const updateTooth = (nextEntry: PerioToothEntry) => {
    if (readOnly || !onChange) return;
    onChange({ ...value, [selectedFdi]: nextEntry });
  };

  const setSite = (side: 'buccal' | 'lingual', idx: 0 | 1 | 2, mm: number) => {
    const clamped = Math.max(1, Math.min(12, Math.round(mm) || 1));
    const copy: [number, number, number] = [...current[side]] as [number, number, number];
    copy[idx] = clamped;
    updateTooth({ ...current, [side]: copy });
  };

  const clearTooth = () => {
    if (readOnly || !onChange) return;
    const next = { ...value };
    delete next[selectedFdi];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {/* 4 Live Periodontal Telemetry Gauges */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-border border-t-2 border-t-primary bg-surface px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Mean Pocket Depth')}</span>
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <p className={cn('mt-1 text-xl font-semibold', depthTone(stats.meanPd))}>
            {stats.charted > 0 ? `${stats.meanPd.toFixed(1)} mm` : '—'}
          </p>
          <p className="text-[10px] text-muted-foreground">{stats.charted} / 32 {t('teeth charted')}</p>
        </div>

        <div className={cn('rounded-xl border border-border border-t-2 bg-surface px-3.5 py-2.5', stats.bopPct >= 20 ? 'border-t-rose-500' : 'border-t-emerald-500')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Bleeding on Probing')}</span>
            <Droplets className={cn('h-3.5 w-3.5', stats.bopPct >= 20 ? 'text-rose-500' : 'text-muted-foreground')} />
          </div>
          <p className={cn('mt-1 text-xl font-semibold', stats.bopPct >= 20 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}>
            {stats.charted > 0 ? `${stats.bopPct}%` : '—'}
          </p>
          <p className="text-[10px] text-muted-foreground">{t('Target < 10% (healthy)')}</p>
        </div>

        <div className={cn('rounded-xl border border-border border-t-2 bg-surface px-3.5 py-2.5', stats.deepSites > 0 ? 'border-t-amber-500' : 'border-t-border')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Deep Sites (≥5mm)')}</span>
            <AlertCircle className={cn('h-3.5 w-3.5', stats.deepSites > 0 ? 'text-amber-500' : 'text-muted-foreground')} />
          </div>
          <p className="mt-1 text-xl font-semibold text-foreground">{stats.deepSites}</p>
          <p className="text-[10px] text-muted-foreground">{stats.severeTeeth} {t('tooth/teeth ≥6mm')}</p>
        </div>

        <div className="rounded-xl border border-border border-t-2 border-t-emerald-500 bg-surface px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Perio Classification')}</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-1 text-sm font-semibold text-foreground truncate pt-1">
            {stats.charted === 0
              ? t('Not charted')
              : stats.severeTeeth > 0
                ? t('Stage III/IV Periodontitis')
                : stats.deepSites > 0
                  ? t('Stage I/II Periodontitis')
                  : stats.bopPct >= 10
                    ? t('Gingivitis')
                    : t('Periodontally Healthy')}
          </p>
          <p className="text-[10px] text-muted-foreground">{t('Click any tooth on chart below')}</p>
        </div>
      </div>

      {/* Upper & Lower Arch SVG Periodontal Waveform Charts */}
      <ArchPerioWaveform
        title={t('Maxillary (Upper) Arch — 6-Site Probing Profile (18–28)')}
        teeth={UPPER_ARCH}
        chart={value}
        selectedFdi={selectedFdi}
        onSelect={setSelectedFdi}
      />
      <ArchPerioWaveform
        title={t('Mandibular (Lower) Arch — 6-Site Probing Profile (48–38)')}
        teeth={LOWER_ARCH}
        chart={value}
        selectedFdi={selectedFdi}
        onSelect={setSelectedFdi}
      />

      {/* Interactive 6-Site Tooth Probing Editor */}
      {!readOnly && (
        <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-primary px-2.5 py-1 font-mono text-xs font-bold text-primary-foreground">
                FDI #{selectedFdi}
              </span>
              <span className="text-xs font-semibold text-foreground">{t('6-Point Periodontal Probing')}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateTooth({ buccal: [2, 2, 2], lingual: [2, 2, 2], bop: false, recession: 0, mobility: 0, furcation: 0 })}
                className="rounded-md border border-border bg-surface-muted px-2 py-1 text-[11px] font-medium text-foreground hover:bg-surface cursor-pointer"
              >
                {t('Healthy (2mm)')}
              </button>
              <button
                type="button"
                onClick={() => updateTooth({ buccal: [3, 3, 4], lingual: [3, 3, 3], bop: true, recession: 0, mobility: 0, furcation: 0 })}
                className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 cursor-pointer"
              >
                {t('Gingivitis (3–4mm + BOP)')}
              </button>
              <button
                type="button"
                onClick={() => updateTooth({ buccal: [6, 5, 6], lingual: [5, 6, 5], bop: true, recession: 2, mobility: 1, furcation: 1 })}
                className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                {t('Deep Pocket (6mm)')}
              </button>
              {value[selectedFdi] && (
                <button
                  type="button"
                  onClick={clearTooth}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> {t('Reset')}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                {t('Buccal / Facial (mm)')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['MB', 'B', 'DB'] as const).map((lbl, i) => (
                  <label key={lbl} className="block">
                    <span className="text-[10px] font-mono text-muted-foreground block mb-0.5">{lbl}</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={current.buccal[i] ?? 2}
                      onChange={(e) => setSite('buccal', i as 0 | 1 | 2, Number(e.target.value))}
                      className={cn(
                        'w-full h-9 rounded-lg border border-input bg-surface px-2 text-center font-mono text-sm tabular-nums focus:outline-none focus:border-primary',
                        depthTone(current.buccal[i] ?? 2),
                      )}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                {t('Lingual / Palatal (mm)')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['ML', 'L', 'DL'] as const).map((lbl, i) => (
                  <label key={lbl} className="block">
                    <span className="text-[10px] font-mono text-muted-foreground block mb-0.5">{lbl}</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={current.lingual[i] ?? 2}
                      onChange={(e) => setSite('lingual', i as 0 | 1 | 2, Number(e.target.value))}
                      className={cn(
                        'w-full h-9 rounded-lg border border-input bg-surface px-2 text-center font-mono text-sm tabular-nums focus:outline-none focus:border-primary',
                        depthTone(current.lingual[i] ?? 2),
                      )}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                {t('Indices & Mobility')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[10px] text-muted-foreground block mb-0.5">{t('Recess (mm)')}</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={current.recession}
                    onChange={(e) => updateTooth({ ...current, recession: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
                    className="w-full h-9 rounded-lg border border-input bg-surface px-2 text-center font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-muted-foreground block mb-0.5">{t('Mobility')}</span>
                  <select
                    value={current.mobility}
                    onChange={(e) => updateTooth({ ...current, mobility: Number(e.target.value) as 0 | 1 | 2 | 3 })}
                    className="w-full h-9 rounded-lg border border-input bg-surface px-1.5 text-xs"
                  >
                    <option value={0}>0</option>
                    <option value={1}>Grade I</option>
                    <option value={2}>Grade II</option>
                    <option value={3}>Grade III</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-muted-foreground block mb-0.5">{t('Furcation')}</span>
                  <select
                    value={current.furcation}
                    onChange={(e) => updateTooth({ ...current, furcation: Number(e.target.value) as 0 | 1 | 2 | 3 })}
                    className="w-full h-9 rounded-lg border border-input bg-surface px-1.5 text-xs"
                  >
                    <option value={0}>None</option>
                    <option value={1}>Class I</option>
                    <option value={2}>Class II</option>
                    <option value={3}>Class III</option>
                  </select>
                </label>
              </div>
              <label className="inline-flex items-center gap-2 pt-0.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={current.bop}
                  onChange={(e) => updateTooth({ ...current, bop: e.target.checked })}
                  className="h-4 w-4 rounded border-input accent-rose-600"
                />
                <span className="text-xs font-medium text-foreground">{t('Bleeding on Probing (BOP)')}</span>
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
