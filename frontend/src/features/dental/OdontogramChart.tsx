import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useT } from '@/i18n';
import type { ToothChartEntry, ToothStatus } from './types';

const UPPER_RIGHT = ['18', '17', '16', '15', '14', '13', '12', '11'];
const UPPER_LEFT = ['21', '22', '23', '24', '25', '26', '27', '28'];
const LOWER_RIGHT = ['48', '47', '46', '45', '44', '43', '42', '41'];
const LOWER_LEFT = ['31', '32', '33', '34', '35', '36', '37', '38'];

const SURFACES = ['M', 'O', 'D', 'B', 'L'] as const;

/**
 * Colour and English label for each tooth status. `label` is the i18n key — render it through
 * `t(meta.label)` so the odontogram, its chips and the printed summary all translate alike.
 */
export const TOOTH_STATUS_META: Record<
  ToothStatus,
  { label: string; fill: string; stroke: string; badge: string }
> = {
  HEALTHY: { label: 'Healthy', fill: '#FFFFFF', stroke: '#94A3B8', badge: 'bg-slate-100 text-slate-700' },
  CARIES: { label: 'Caries / Decay', fill: '#FEE2E2', stroke: '#DC2626', badge: 'bg-red-100 text-red-700' },
  FILLED: { label: 'Restoration / Filling', fill: '#DBEAFE', stroke: '#2563EB', badge: 'bg-blue-100 text-blue-700' },
  CROWN: { label: 'Crown / Bridge', fill: '#FEF3C7', stroke: '#D97706', badge: 'bg-amber-100 text-amber-800' },
  RCT: { label: 'Root Canal (RCT)', fill: '#EDE9FE', stroke: '#7C3AED', badge: 'bg-violet-100 text-violet-700' },
  MISSING: { label: 'Missing / Extracted', fill: '#F1F5F9', stroke: '#64748B', badge: 'bg-slate-200 text-slate-600' },
  IMPLANT: { label: 'Dental Implant', fill: '#D1FAE5', stroke: '#059669', badge: 'bg-emerald-100 text-emerald-800' },
  EXTRACTION_NEEDED: { label: 'Extraction Advised', fill: '#FFE4E6', stroke: '#E11D48', badge: 'bg-rose-100 text-rose-700' },
  ORTHO_BRACKET: { label: 'Ortho Bracket', fill: '#CFFAFE', stroke: '#0891B2', badge: 'bg-cyan-100 text-cyan-800' },
};

export type OdontogramMap = Record<string, ToothChartEntry>;

export function parseOdontogram(raw: string | null | undefined): OdontogramMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

interface OdontogramChartProps {
  value: OdontogramMap;
  onChange?: (next: OdontogramMap) => void;
  readOnly?: boolean;
}

function ToothTile({
  fdi,
  entry,
  selected,
  isUpper,
  onClick,
}: {
  fdi: string;
  entry?: ToothChartEntry;
  selected: boolean;
  isUpper: boolean;
  onClick: () => void;
}) {
  const t = useT();
  const status: ToothStatus = entry?.status ?? 'HEALTHY';
  const meta = TOOTH_STATUS_META[status];
  const isMolar = ['6', '7', '8'].includes(fdi[1] ?? '');

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-center rounded-lg border p-1 transition-all ${
        selected
          ? 'border-sky-600 bg-sky-50 ring-2 ring-sky-500/30 dark:bg-sky-950/40'
          : 'border-border/70 bg-surface hover:border-sky-400 hover:bg-surface-muted/40'
      }`}
      title={`${t('FDI {n}', { n: fdi })} · ${t(meta.label)}${entry?.surfaces?.length ? ` (${entry.surfaces.join('')})` : ''}`}
    >
      {!isUpper && (
        <span className="mb-0.5 font-mono text-[10px] font-bold text-foreground">{fdi}</span>
      )}
      <svg viewBox="0 0 36 44" className="h-10 w-8">
        {status === 'IMPLANT' ? (
          <>
            <rect x="9" y={isUpper ? 18 : 6} width="18" height="18" rx="4" fill={meta.fill} stroke={meta.stroke} strokeWidth="2" />
            <path d={isUpper ? 'M14 4v14M22 4v14M13 8h10M13 13h10' : 'M14 24v16M22 24v16M13 28h10M13 33h10'} stroke="#059669" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : (
          <>
            {/* Root */}
            <path
              d={
                isUpper
                  ? isMolar
                    ? 'M10 20 L8 4 L15 16 L18 3 L21 16 L28 4 L26 20 Z'
                    : 'M11 20 L18 3 L25 20 Z'
                  : isMolar
                    ? 'M10 24 L8 40 L18 28 L28 40 L26 24 Z'
                    : 'M11 24 L18 41 L25 24 Z'
              }
              fill={status === 'MISSING' ? '#E2E8F0' : '#F8FAFC'}
              stroke={meta.stroke}
              strokeWidth="1.6"
              strokeDasharray={status === 'MISSING' ? '2 2' : undefined}
            />
            {/* Crown */}
            <rect
              x="7"
              y={isUpper ? 18 : 8}
              width={isMolar ? 22 : 20}
              height="18"
              rx="5"
              fill={meta.fill}
              stroke={meta.stroke}
              strokeWidth="2"
              strokeDasharray={status === 'MISSING' ? '2 2' : undefined}
            />
            {status === 'RCT' && (
              <line x1="18" y1="7" x2="18" y2="37" stroke="#7C3AED" strokeWidth="2.2" />
            )}
            {status === 'EXTRACTION_NEEDED' && (
              <path d="M10 10 L26 34 M26 10 L10 34" stroke="#E11D48" strokeWidth="2.2" strokeLinecap="round" />
            )}
            {status === 'ORTHO_BRACKET' && (
              <rect x="13" y={isUpper ? 23 : 13} width="10" height="8" rx="1.5" fill="#0891B2" />
            )}
          </>
        )}
      </svg>
      {isUpper && (
        <span className="mt-0.5 font-mono text-[10px] font-bold text-foreground">{fdi}</span>
      )}
      {entry?.surfaces && entry.surfaces.length > 0 && (
        <span className="mt-0.5 rounded bg-sky-600/15 px-1 font-mono text-[9px] font-bold text-sky-700 dark:text-sky-300">
          {entry.surfaces.join('')}
        </span>
      )}
    </button>
  );
}

/**
 * Interactive 32-Tooth Adult FDI Odontogram Chart.
 */
export function OdontogramChart({ value, onChange, readOnly = false }: OdontogramChartProps) {
  const t = useT();
  const [selectedFdi, setSelectedFdi] = useState<string>('16');
  const activeEntry: ToothChartEntry = value[selectedFdi] ?? {
    fdi: selectedFdi,
    status: 'HEALTHY',
    surfaces: [],
    notes: '',
  };

  const updateTooth = (patch: Partial<ToothChartEntry>) => {
    if (readOnly || !onChange) return;
    const nextEntry: ToothChartEntry = {
      ...activeEntry,
      fdi: selectedFdi,
      ...patch,
    };
    const nextMap = { ...value };
    if (nextEntry.status === 'HEALTHY' && nextEntry.surfaces.length === 0 && !nextEntry.notes) {
      delete nextMap[selectedFdi];
    } else {
      nextMap[selectedFdi] = nextEntry;
    }
    onChange(nextMap);
  };

  const toggleSurface = (surf: string) => {
    const exists = activeEntry.surfaces.includes(surf);
    const nextSurfaces = exists
      ? activeEntry.surfaces.filter((s) => s !== surf)
      : [...activeEntry.surfaces, surf];
    updateTooth({ surfaces: nextSurfaces });
  };

  const chartedEntries = Object.values(value).sort((a, b) => a.fdi.localeCompare(b.fdi));

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(TOOTH_STATUS_META) as ToothStatus[]).map((st) => (
          <span
            key={st}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TOOTH_STATUS_META[st].badge}`}
          >
            <span
              className="h-2 w-2 rounded-full border"
              style={{ backgroundColor: TOOTH_STATUS_META[st].fill, borderColor: TOOTH_STATUS_META[st].stroke }}
            />
            {t(TOOTH_STATUS_META[st].label)}
          </span>
        ))}
      </div>

      {/* 32-Tooth FDI Grid */}
      <div className="overflow-x-auto rounded-xl border border-border bg-surface-muted/25 p-3">
        <div className="min-w-[740px] space-y-3">
          {/* Upper Arch */}
          <div className="flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-8 gap-1 border-r-2 border-dashed border-sky-400/60 pr-2">
              {UPPER_RIGHT.map((fdi) => (
                <ToothTile
                  key={fdi}
                  fdi={fdi}
                  entry={value[fdi]}
                  selected={selectedFdi === fdi}
                  isUpper={true}
                  onClick={() => setSelectedFdi(fdi)}
                />
              ))}
            </div>
            <div className="grid flex-1 grid-cols-8 gap-1 pl-2">
              {UPPER_LEFT.map((fdi) => (
                <ToothTile
                  key={fdi}
                  fdi={fdi}
                  entry={value[fdi]}
                  selected={selectedFdi === fdi}
                  isUpper={true}
                  onClick={() => setSelectedFdi(fdi)}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between px-2 text-[10px] font-bold uppercase tracking-widest text-muted">
            <span>{t('Right Quadrant (Q1 / Q4)')}</span>
            <span>{t('Midline')}</span>
            <span>{t('Left Quadrant (Q2 / Q3)')}</span>
          </div>

          {/* Lower Arch */}
          <div className="flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-8 gap-1 border-r-2 border-dashed border-sky-400/60 pr-2">
              {LOWER_RIGHT.map((fdi) => (
                <ToothTile
                  key={fdi}
                  fdi={fdi}
                  entry={value[fdi]}
                  selected={selectedFdi === fdi}
                  isUpper={false}
                  onClick={() => setSelectedFdi(fdi)}
                />
              ))}
            </div>
            <div className="grid flex-1 grid-cols-8 gap-1 pl-2">
              {LOWER_LEFT.map((fdi) => (
                <ToothTile
                  key={fdi}
                  fdi={fdi}
                  entry={value[fdi]}
                  selected={selectedFdi === fdi}
                  isUpper={false}
                  onClick={() => setSelectedFdi(fdi)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Tooth Inspector */}
      {!readOnly && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-sky-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {t('FDI #{n}', { n: selectedFdi })}
              </span>
              <span className="text-sm font-semibold text-foreground">
                {t(TOOTH_STATUS_META[activeEntry.status].label)}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => updateTooth({ status: 'HEALTHY', surfaces: [], notes: '' })}
            >
              {t('Reset Tooth #{n}', { n: selectedFdi })}
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(TOOTH_STATUS_META) as ToothStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => updateTooth({ status: st })}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  activeEntry.status === st
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-border bg-surface text-foreground hover:bg-surface-muted'
                }`}
              >
                {t(TOOTH_STATUS_META[st].label)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted">{t('Surfaces')}:</span>
              {SURFACES.map((surf) => {
                const active = activeEntry.surfaces.includes(surf);
                return (
                  <button
                    key={surf}
                    type="button"
                    onClick={() => toggleSurface(surf)}
                    className={`h-7 w-7 rounded border font-mono text-xs font-bold ${
                      active
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-border bg-surface text-foreground hover:bg-surface-muted'
                    }`}
                  >
                    {surf}
                  </button>
                );
              })}
            </div>
            <div className="min-w-[240px] flex-1">
              <Input
                placeholder={t('Notes for tooth #{n} (e.g., MOD deep caries, GP obturation)...', { n: selectedFdi })}
                value={activeEntry.notes ?? ''}
                onChange={(e) => updateTooth({ notes: e.target.value })}
              />
            </div>
          </div>
        </div>
      )}

      {/* Summary Chips */}
      {chartedEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chartedEntries.map((item) => (
            <Badge
              key={item.fdi}
              tone={item.status === 'CARIES' || item.status === 'EXTRACTION_NEEDED' ? 'danger' : 'info'}
            >
              #{item.fdi}: {t(TOOTH_STATUS_META[item.status].label)}
              {item.surfaces.length ? ` (${item.surfaces.join('')})` : ''}
              {item.notes ? ` — ${item.notes}` : ''}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
