import { Check, Snowflake, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { IvfCryoStraw, IvfStimulationDay } from './types';

/**
 * Interactive SVG Folliculometry & Endometrial Thickness Chart across Stimulation Days.
 * Plots Lead Follicle (mm) against the 18mm trigger-ready threshold and Endometrium (mm).
 */
export function FolliculometryGrowthChart({ days }: { days: IvfStimulationDay[] }) {
  if (days.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface-muted/30 p-6 text-center text-xs text-muted">
        Log stimulation monitoring days below to render the live Follicle &amp; Endometrium growth curve.
      </div>
    );
  }

  const width = 620;
  const height = 210;
  const padL = 42;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxMm = 26;

  const xAt = (idx: number) =>
    days.length === 1 ? padL + plotW / 2 : padL + (idx / (days.length - 1)) * plotW;
  const yAt = (mm: number) => padT + plotH - (Math.min(maxMm, Math.max(0, mm)) / maxMm) * plotH;

  const folliclePoints = days
    .map((d, i) => (d.leadFollicleMm != null ? `${xAt(i)},${yAt(Number(d.leadFollicleMm))}` : null))
    .filter(Boolean)
    .join(' ');
  const endoPoints = days
    .map((d, i) => (d.endometriumMm != null ? `${xAt(i)},${yAt(Number(d.endometriumMm))}` : null))
    .filter(Boolean)
    .join(' ');

  const triggerY = yAt(18);
  const optimalEndoY = yAt(8);

  return (
    <div className="rounded-xl border border-border bg-surface p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-foreground">Follicular Growth &amp; Endometrium Trajectory</span>
        <div className="flex items-center gap-4 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-blue-600" /> Lead Follicle (mm)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> Endometrium (mm)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 border-t border-dashed border-amber-500" /> 18mm Trigger Target
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0, 5, 10, 15, 20, 25].map((tick) => {
          const y = yAt(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="currentColor" className="text-border" strokeWidth="1" />
              <text x={padL - 8} y={y + 3} textAnchor="end" className="fill-muted text-[10px] font-mono">
                {tick}
              </text>
            </g>
          );
        })}

        {/* 18mm Trigger threshold */}
        <line
          x1={padL}
          y1={triggerY}
          x2={width - padR}
          y2={triggerY}
          stroke="#f59e0b"
          strokeWidth="1.2"
          strokeDasharray="4 3"
        />
        <text x={width - padR} y={triggerY - 4} textAnchor="end" fill="#d97706" className="text-[9px] font-semibold">
          Trigger ≥18mm
        </text>

        {/* 8mm Optimal Endometrium threshold */}
        <line
          x1={padL}
          y1={optimalEndoY}
          x2={width - padR}
          y2={optimalEndoY}
          stroke="#10b981"
          strokeWidth="1"
          strokeDasharray="2 3"
          opacity="0.6"
        />

        {folliclePoints && (
          <polyline fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinejoin="round" points={folliclePoints} />
        )}
        {endoPoints && (
          <polyline fill="none" stroke="#059669" strokeWidth="2" strokeLinejoin="round" points={endoPoints} />
        )}

        {days.map((d, i) => {
          const x = xAt(i);
          return (
            <g key={d.id}>
              {d.leadFollicleMm != null && (
                <g>
                  <circle cx={x} cy={yAt(Number(d.leadFollicleMm))} r="4" fill="#2563eb" stroke="#fff" strokeWidth="1.5" />
                  <text
                    x={x}
                    y={yAt(Number(d.leadFollicleMm)) - 8}
                    textAnchor="middle"
                    className="fill-foreground text-[9px] font-mono font-semibold"
                  >
                    {d.leadFollicleMm}
                  </text>
                </g>
              )}
              {d.endometriumMm != null && (
                <circle cx={x} cy={yAt(Number(d.endometriumMm))} r="3.5" fill="#059669" stroke="#fff" strokeWidth="1.5" />
              )}
              <text x={x} y={height - 10} textAnchor="middle" className="fill-muted text-[10px] font-mono">
                D{d.stimDay}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface GardnerGradeOption {
  code: string;
  tier: 'TOP' | 'GOOD' | 'FAIR';
  label: string;
  expansion: number; // 2..5
}

export const GARDNER_GRADES: GardnerGradeOption[] = [
  { code: '5AA', tier: 'TOP', label: 'Hatching · Top', expansion: 5 },
  { code: '4AA', tier: 'TOP', label: 'Expanded · Top', expansion: 4 },
  { code: '4AB', tier: 'TOP', label: 'Expanded · High', expansion: 4 },
  { code: '4BA', tier: 'GOOD', label: 'Expanded · Good', expansion: 4 },
  { code: '3AA', tier: 'GOOD', label: 'Full Blast · Top', expansion: 3 },
  { code: '3BB', tier: 'GOOD', label: 'Full Blast · Good', expansion: 3 },
  { code: '2BC', tier: 'FAIR', label: 'Early Blast · Fair', expansion: 2 },
];

function BlastocystSvg({ expansion, tier }: { expansion: number; tier: GardnerGradeOption['tier'] }) {
  const outerR = expansion >= 5 ? 19 : expansion === 4 ? 17 : expansion === 3 ? 15 : 13;
  const stroke = tier === 'TOP' ? '#059669' : tier === 'GOOD' ? '#2563eb' : '#d97706';
  return (
    <svg viewBox="0 0 46 46" className="h-10 w-10 shrink-0" aria-hidden="true">
      {/* Zona pellucida */}
      <circle cx="23" cy="23" r="20" fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray={expansion >= 5 ? '4 2' : undefined} />
      {/* Blastocoel cavity */}
      <circle cx="23" cy="23" r={outerR} fill={stroke} fillOpacity="0.12" stroke={stroke} strokeWidth="1.8" />
      {/* Inner Cell Mass (ICM) cluster */}
      <circle cx="17" cy="21" r={tier === 'TOP' ? 5.2 : 4} fill={stroke} fillOpacity="0.72" />
      <circle cx="20" cy="18" r="2.6" fill={stroke} fillOpacity="0.85" />
      {/* Hatching bulge for Grade 5 */}
      {expansion >= 5 && <circle cx="39" cy="13" r="4" fill={stroke} fillOpacity="0.35" stroke={stroke} strokeWidth="1.2" />}
    </svg>
  );
}

/**
 * Clickable Gardner Blastocyst Grade selector with click-to-unselect.
 */
export function GardnerBlastocystPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (grade: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-7">
      {GARDNER_GRADES.map((g) => {
        const active = value === g.code;
        return (
          <button
            key={g.code}
            type="button"
            aria-pressed={active}
            title={active ? `${g.code} — click to clear` : `${g.code} (${g.label})`}
            onClick={() => onChange(active ? '' : g.code)}
            className={cn(
              'group relative flex flex-col items-center rounded-lg border px-1.5 py-2 text-center transition-colors cursor-pointer',
              active
                ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                : 'border-border bg-surface hover:border-primary/45',
            )}
          >
            {active && (
              <span className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-2.5 w-2.5 group-hover:hidden" />
                <X className="hidden h-2.5 w-2.5 group-hover:block" />
              </span>
            )}
            <BlastocystSvg expansion={g.expansion} tier={g.tier} />
            <span className="mt-1 font-mono text-xs font-bold text-foreground">{g.code}</span>
            <span className="text-[9px] text-muted leading-tight">{g.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const CANISTERS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'];
const GOBLET_HEX: Record<string, string> = {
  BLUE: '#2563eb',
  PINK: '#ec4899',
  WHITE: '#cbd5e1',
  YELLOW: '#eab308',
  GREEN: '#10b981',
};

/**
 * Interactive LN2 Dewar Tank -> Canister visual inventory map.
 * Clicking a canister filters the cryo straw table below; clicking again clears the filter.
 */
export function CryoTankVisualMap({
  straws,
  selectedCanister,
  onSelectCanister,
}: {
  straws: IvfCryoStraw[];
  selectedCanister: string | null;
  onSelectCanister: (canisterKey: string | null) => void;
}) {
  const stored = straws.filter((s) => s.status === 'STORED');
  const tanks = Array.from(new Set(['TANK-A', 'TANK-B', ...stored.map((s) => s.tankCode)])).sort();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {tanks.map((tank) => {
        const tankStraws = stored.filter((s) => s.tankCode === tank);
        return (
          <div key={tank} className="rounded-xl border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Snowflake className="h-4 w-4 text-sky-500" aria-hidden />
                <span className="text-xs font-semibold text-foreground">{tank} (-196°C LN₂ Dewar)</span>
              </div>
              <span className="font-mono text-[11px] text-muted tabular-nums">
                {tankStraws.length} straw{tankStraws.length === 1 ? '' : 's'} stored
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CANISTERS.map((can) => {
                const key = `${tank}:${can}`;
                const active = selectedCanister === key;
                const items = tankStraws.filter((s) => s.canisterNo.toUpperCase() === can);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectCanister(active ? null : key)}
                    className={cn(
                      'flex flex-col items-center justify-between rounded-xl border p-2.5 text-center transition-all cursor-pointer min-h-[76px]',
                      active
                        ? 'border-primary bg-primary/10 ring-1 ring-primary/35'
                        : items.length > 0
                          ? 'border-border bg-surface-muted/40 hover:border-primary/45'
                          : 'border-dashed border-border bg-surface hover:border-primary/35',
                    )}
                  >
                    <span className="font-mono text-[11px] font-bold text-foreground">{can}</span>
                    <div className="my-1 flex flex-wrap items-center justify-center gap-1">
                      {items.length === 0 ? (
                        <span className="text-[10px] text-muted">Empty</span>
                      ) : (
                        items.slice(0, 6).map((st) => (
                          <span
                            key={st.id}
                            title={`${st.strawCode} (${st.coupleLabel})`}
                            className="h-2.5 w-2.5 rounded-full border border-black/20"
                            style={{ backgroundColor: GOBLET_HEX[st.gobletColor.toUpperCase()] ?? '#2563eb' }}
                          />
                        ))
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-muted tabular-nums">{items.length}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
