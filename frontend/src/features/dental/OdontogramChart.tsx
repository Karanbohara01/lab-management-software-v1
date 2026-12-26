import { useId, useMemo, useState } from 'react';
import { Paintbrush, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useT } from '@/i18n';
import { draftTreatmentPlanFromOdontogram, summarizeOdontogram } from './dentalPresets';
import type { ToothChartEntry, ToothStatus } from './types';

const UPPER_RIGHT_ADULT = ['18', '17', '16', '15', '14', '13', '12', '11'];
const UPPER_LEFT_ADULT = ['21', '22', '23', '24', '25', '26', '27', '28'];
const LOWER_RIGHT_ADULT = ['48', '47', '46', '45', '44', '43', '42', '41'];
const LOWER_LEFT_ADULT = ['31', '32', '33', '34', '35', '36', '37', '38'];

const UPPER_RIGHT_PED = ['55', '54', '53', '52', '51'];
const UPPER_LEFT_PED = ['61', '62', '63', '64', '65'];
const LOWER_RIGHT_PED = ['85', '84', '83', '82', '81'];
const LOWER_LEFT_PED = ['71', '72', '73', '74', '75'];

const SURFACES = ['M', 'O', 'D', 'B', 'L'] as const;

export type DentitionMode = 'adult' | 'pediatric' | 'mixed';

type ToothKind = 'central_incisor' | 'lateral_incisor' | 'canine' | 'premolar' | 'molar';

function getToothKind(fdi: string, isPediatric: boolean): ToothKind {
  const pos = fdi[1] ?? '1';
  if (isPediatric) {
    if (pos === '1') return 'central_incisor';
    if (pos === '2') return 'lateral_incisor';
    if (pos === '3') return 'canine';
    return 'molar'; // 4 and 5 in primary dentition are primary molars
  }
  if (pos === '1') return 'central_incisor';
  if (pos === '2') return 'lateral_incisor';
  if (pos === '3') return 'canine';
  if (pos === '4' || pos === '5') return 'premolar';
  return 'molar';
}

function getToothName(fdi: string, isPediatric: boolean): string {
  const kind = getToothKind(fdi, isPediatric);
  const quad = fdi[0] ?? '1';
  const arch = ['1', '2', '5', '6'].includes(quad) ? 'Upper' : 'Lower';
  const side = ['1', '4', '5', '8'].includes(quad) ? 'Right' : 'Left';
  const pos = fdi[1] ?? '1';
  const prefix = isPediatric ? 'Primary ' : '';
  if (kind === 'central_incisor') return `${arch} ${side} ${prefix}Central Incisor`;
  if (kind === 'lateral_incisor') return `${arch} ${side} ${prefix}Lateral Incisor`;
  if (kind === 'canine') return `${arch} ${side} ${prefix}Canine`;
  if (kind === 'premolar') return `${arch} ${side} ${pos === '4' ? '1st' : '2nd'} Premolar`;
  if (isPediatric) return `${arch} ${side} Primary ${pos === '4' ? '1st' : '2nd'} Molar`;
  return `${arch} ${side} ${pos === '6' ? '1st' : pos === '7' ? '2nd' : '3rd'} Molar`;
}

/**
 * Colour and English label for each tooth status. `label` is the i18n key — render it through
 * `t(meta.label)` so the odontogram, its chips and the printed summary all translate alike.
 */
export const TOOTH_STATUS_META: Record<
  ToothStatus,
  { label: string; fill: string; stroke: string; badge: string }
> = {
  HEALTHY: { label: 'Healthy', fill: '#FCFBF7', stroke: '#94A3B8', badge: 'bg-slate-100 text-slate-700' },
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
  onDraftPlan?: (draft: string) => void;
}

/**
 * Returns anatomically sculpted SVG paths in a 44×64 coordinate space
 * oriented as an UPPER tooth (roots at top y=4..32, CEJ neck y=30, crown y=28..60).
 * Lower teeth mirror vertically around y=32 so roots point down naturally.
 */
function getAnatomicalPaths(kind: ToothKind, isUpper: boolean): {
  rootPath: string;
  crownPath: string;
  highlightPath: string;
  cuspGroovePath?: string;
  canalPaths: string[];
} {
  if (kind === 'molar') {
    // Upper molar: 3 curved roots (mesiobuccal, palatal, distobuccal); Lower molar: 2 curved bifurcated roots
    const rootPath = isUpper
      ? 'M 10 31 C 9 20, 7 11, 11 5 C 13 4, 15 11, 16 22 C 18 14, 19 6, 22 4 C 25 6, 26 14, 28 22 C 29 11, 31 4, 33 5 C 37 11, 35 20, 34 31 Z'
      : 'M 10 31 C 9 20, 9 10, 14 5 C 17 5, 18 13, 20 22 C 21 25, 23 25, 24 22 C 26 13, 27 5, 30 5 C 35 10, 35 20, 34 31 Z';

    const crownPath =
      'M 10 30 C 7 35, 6 47, 8 54 C 10 59, 15 60, 19 58 C 21 57, 23 57, 25 58 C 29 60, 34 59, 36 54 C 38 47, 37 35, 34 30 C 29 32, 15 32, 10 30 Z';

    const highlightPath = 'M 12 36 C 11 42, 11 49, 14 53';
    const cuspGroovePath = 'M 14 50 Q 22 46 30 50 M 22 44 L 22 54';
    const canalPaths = isUpper
      ? ['M 12 8 Q 14 22 18 35', 'M 22 7 L 22 35', 'M 32 8 Q 30 22 26 35']
      : ['M 15 8 Q 16 22 19 35', 'M 29 8 Q 28 22 25 35'];

    return { rootPath, crownPath, highlightPath, cuspGroovePath, canalPaths };
  }

  if (kind === 'premolar') {
    const rootPath = isUpper
      ? 'M 14 31 C 13 21, 13 11, 17 6 C 19 6, 20 14, 22 21 C 24 14, 25 6, 27 6 C 31 11, 31 21, 30 31 Z'
      : 'M 14 31 C 14 20, 16 9, 22 5 C 28 9, 30 20, 30 31 Z';
    const crownPath =
      'M 13 30 C 10 36, 10 47, 12 54 C 14 59, 18 59, 22 57 C 26 59, 30 59, 32 54 C 34 47, 34 36, 31 30 C 27 32, 17 32, 13 30 Z';
    const highlightPath = 'M 15 36 C 14 42, 14 48, 16 52';
    const cuspGroovePath = 'M 17 49 Q 22 46 27 49';
    const canalPaths = isUpper
      ? ['M 18 9 Q 19 22 20 35', 'M 26 9 Q 25 22 24 35']
      : ['M 22 8 L 22 36'];
    return { rootPath, crownPath, highlightPath, cuspGroovePath, canalPaths };
  }

  if (kind === 'canine') {
    const rootPath = 'M 15 31 C 15 19, 17 7, 22 3 C 27 7, 29 19, 29 31 Z';
    const crownPath =
      'M 14 30 C 11 36, 11 46, 13 52 C 15 56, 19 60, 22 61 C 25 60, 29 56, 31 52 C 33 46, 33 36, 30 30 C 26 32, 18 32, 14 30 Z';
    const highlightPath = 'M 17 36 C 16 43, 17 50, 20 55';
    const canalPaths = ['M 22 6 L 22 37'];
    return { rootPath, crownPath, highlightPath, canalPaths };
  }

  if (kind === 'lateral_incisor') {
    const rootPath = 'M 16 31 C 16 20, 18 10, 22 6 C 26 10, 28 20, 28 31 Z';
    const crownPath =
      'M 15 30 C 13 36, 13 48, 14 55 C 15 58, 18 59, 22 59 C 26 59, 29 58, 30 55 C 31 48, 31 36, 29 30 C 26 32, 18 32, 15 30 Z';
    const highlightPath = 'M 17 36 C 16.5 42, 16.5 49, 17.5 54';
    const canalPaths = ['M 22 9 L 22 36'];
    return { rootPath, crownPath, highlightPath, canalPaths };
  }

  // central_incisor (broadest anterior for upper, slightly slimmer for lower)
  const w = isUpper ? 0 : 2;
  const rootPath = `M ${15 + w} 31 C ${15 + w} 20, ${17 + w} 10, 22 6 C ${27 - w} 10, ${29 - w} 20, ${29 - w} 31 Z`;
  const crownPath = `M ${13 + w} 30 C ${11 + w} 36, ${11 + w} 49, ${12 + w} 56 C ${13 + w} 59, 17 59.5, 22 59.5 C 27 59.5, ${31 - w} 59, ${32 - w} 56 C ${33 - w} 49, ${33 - w} 36, ${31 - w} 30 C 27 32, 17 32, ${13 + w} 30 Z`;
  const highlightPath = `M ${15 + w} 36 C ${14.5 + w} 43, ${14.5 + w} 50, ${15.5 + w} 55`;
  const canalPaths = ['M 22 9 L 22 36'];
  return { rootPath, crownPath, highlightPath, canalPaths };
}

/** Mini 5-surface occlusal indicator ring (M/D/B/L/O) shown beneath/above charted teeth */
function MiniOcclusalRing({
  surfaces,
  status,
}: {
  surfaces: string[];
  status: ToothStatus;
}) {
  const accent =
    status === 'CARIES'
      ? '#DC2626'
      : status === 'FILLED'
        ? '#2563EB'
        : status === 'CROWN'
          ? '#D97706'
          : status === 'RCT'
            ? '#7C3AED'
            : '#0284C7';
  const has = (s: string) => surfaces.includes(s);
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden>
      {/* Top (B), Bottom (L), Left (M), Right (D), Center (O) */}
      <path d="M 4 4 L 20 4 L 16 8 L 8 8 Z" fill={has('B') ? accent : 'transparent'} stroke="#94A3B8" strokeWidth="1" />
      <path d="M 8 16 L 16 16 L 20 20 L 4 20 Z" fill={has('L') ? accent : 'transparent'} stroke="#94A3B8" strokeWidth="1" />
      <path d="M 4 4 L 8 8 L 8 16 L 4 20 Z" fill={has('M') ? accent : 'transparent'} stroke="#94A3B8" strokeWidth="1" />
      <path d="M 20 4 L 20 20 L 16 16 L 16 8 Z" fill={has('D') ? accent : 'transparent'} stroke="#94A3B8" strokeWidth="1" />
      <rect x="8" y="8" width="8" height="8" fill={has('O') ? accent : 'transparent'} stroke="#94A3B8" strokeWidth="1" />
    </svg>
  );
}

/** Interactive 5-zone Occlusal Surface Wheel for the Selected Tooth Inspector */
function InteractiveSurfaceWheel({
  surfaces,
  status,
  onToggle,
}: {
  surfaces: string[];
  status: ToothStatus;
  onToggle: (surf: string) => void;
}) {
  const activeFill =
    status === 'CARIES'
      ? '#EF4444'
      : status === 'FILLED'
        ? '#3B82F6'
        : status === 'CROWN'
          ? '#F59E0B'
          : status === 'RCT'
            ? '#8B5CF6'
            : '#0284C7';
  const has = (s: string) => surfaces.includes(s);

  return (
    <svg viewBox="0 0 88 88" className="h-20 w-20 shrink-0 select-none">
      {/* Buccal / Facial (Top) */}
      <path
        d="M 10 10 L 78 10 L 60 28 L 28 28 Z"
        fill={has('B') ? activeFill : '#F8FAFC'}
        stroke="#64748B"
        strokeWidth="1.4"
        className="cursor-pointer transition-colors hover:opacity-85"
        onClick={() => onToggle('B')}
      />
      <text x="44" y="22" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={has('B') ? '#FFFFFF' : '#475569'} className="pointer-events-none">
        B
      </text>

      {/* Lingual / Palatal (Bottom) */}
      <path
        d="M 28 60 L 60 60 L 78 78 L 10 78 Z"
        fill={has('L') ? activeFill : '#F8FAFC'}
        stroke="#64748B"
        strokeWidth="1.4"
        className="cursor-pointer transition-colors hover:opacity-85"
        onClick={() => onToggle('L')}
      />
      <text x="44" y="73" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={has('L') ? '#FFFFFF' : '#475569'} className="pointer-events-none">
        L
      </text>

      {/* Mesial (Left) */}
      <path
        d="M 10 10 L 28 28 L 28 60 L 10 78 Z"
        fill={has('M') ? activeFill : '#F8FAFC'}
        stroke="#64748B"
        strokeWidth="1.4"
        className="cursor-pointer transition-colors hover:opacity-85"
        onClick={() => onToggle('M')}
      />
      <text x="19" y="47" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={has('M') ? '#FFFFFF' : '#475569'} className="pointer-events-none">
        M
      </text>

      {/* Distal (Right) */}
      <path
        d="M 78 10 L 78 78 L 60 60 L 60 28 Z"
        fill={has('D') ? activeFill : '#F8FAFC'}
        stroke="#64748B"
        strokeWidth="1.4"
        className="cursor-pointer transition-colors hover:opacity-85"
        onClick={() => onToggle('D')}
      />
      <text x="69" y="47" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={has('D') ? '#FFFFFF' : '#475569'} className="pointer-events-none">
        D
      </text>

      {/* Occlusal / Incisal (Center) */}
      <rect
        x="28"
        y="28"
        width="32"
        height="32"
        rx="4"
        fill={has('O') ? activeFill : '#FFFFFF'}
        stroke="#64748B"
        strokeWidth="1.4"
        className="cursor-pointer transition-colors hover:opacity-85"
        onClick={() => onToggle('O')}
      />
      <text x="44" y="47" textAnchor="middle" fontSize="10" fontWeight="700" fill={has('O') ? '#FFFFFF' : '#334155'} className="pointer-events-none">
        O
      </text>
    </svg>
  );
}

function ToothTile({
  fdi,
  entry,
  selected,
  isUpper,
  isPediatric = false,
  uid,
  onClick,
}: {
  fdi: string;
  entry?: ToothChartEntry;
  selected: boolean;
  isUpper: boolean;
  isPediatric?: boolean;
  uid: string;
  onClick: () => void;
}) {
  const t = useT();
  const status: ToothStatus = entry?.status ?? 'HEALTHY';
  const meta = TOOTH_STATUS_META[status];
  const kind = getToothKind(fdi, isPediatric);
  const paths = useMemo(() => getAnatomicalPaths(kind, isUpper), [kind, isUpper]);
  const surfaces = entry?.surfaces ?? [];

  const enamelGradId = `${uid}-enamel-${fdi}`;
  const rootGradId = `${uid}-root-${fdi}`;
  const crownFillId =
    status === 'CROWN'
      ? `${uid}-gold`
      : status === 'MISSING'
        ? 'none'
        : `url(#${enamelGradId})`;

  const crownStroke =
    status === 'HEALTHY'
      ? '#9A8F7C'
      : status === 'CROWN'
        ? '#B45309'
        : meta.stroke;

  const isMissing = status === 'MISSING';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center rounded-xl border px-0.5 py-1.5 transition-all ${
        selected
          ? 'border-sky-600 bg-sky-50/90 shadow-sm ring-2 ring-sky-500/30 dark:bg-sky-950/50'
          : status !== 'HEALTHY'
            ? 'border-border bg-surface shadow-xs hover:border-sky-400'
            : 'border-transparent bg-transparent hover:border-sky-300/70 hover:bg-surface/80'
      }`}
      title={`${t('FDI {n}', { n: fdi })} · ${getToothName(fdi, isPediatric)} · ${t(meta.label)}${surfaces.length ? ` (${surfaces.join('')})` : ''}`}
    >
      {!isUpper && (
        <div className="mb-0.5 flex items-center gap-0.5">
          <span className={`font-mono text-[10px] font-bold ${selected ? 'text-sky-700 dark:text-sky-300' : 'text-foreground'}`}>
            {fdi}
          </span>
        </div>
      )}

      {!isUpper && surfaces.length > 0 && (
        <div className="mb-0.5">
          <MiniOcclusalRing surfaces={surfaces} status={status} />
        </div>
      )}

      <svg
        viewBox="0 0 44 64"
        className={`${isPediatric ? 'h-12 w-9' : 'h-16 w-11'} drop-shadow-[0_1px_1.5px_rgba(15,23,42,0.12)] transition-transform duration-150 group-hover:scale-[1.06]`}
      >
        <defs>
          <radialGradient id={enamelGradId} cx="38%" cy="35%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor={status === 'HEALTHY' ? '#FBF9F2' : meta.fill} />
            <stop offset="100%" stopColor={status === 'HEALTHY' ? '#E9E2D0' : meta.fill} />
          </radialGradient>
          <linearGradient id={rootGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E6D9C2" />
            <stop offset="100%" stopColor="#F5EFE2" />
          </linearGradient>
        </defs>

        <g transform={isUpper ? undefined : 'translate(0, 64) scale(1, -1)'}>
          {status === 'IMPLANT' ? (
            <>
              {/* Realistic Threaded Titanium Implant Fixture */}
              <path
                d="M 16 7 C 16 4, 28 4, 28 7 L 26.5 29 L 17.5 29 Z"
                fill={`url(#${uid}-titanium)`}
                stroke="#047857"
                strokeWidth="1.2"
              />
              {/* Screw threads */}
              <path
                d="M 16 11 L 28 12.5 M 16.3 15.5 L 27.7 17 M 16.7 20 L 27.3 21.5 M 17.1 24.5 L 26.9 26"
                stroke="#065F46"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              {/* Abutment collar */}
              <rect x="17" y="28" width="10" height="4.5" rx="1" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
              {/* Implant Porcelain Crown */}
              <path d={paths.crownPath} fill={crownFillId} stroke="#059669" strokeWidth="1.6" />
              <path d={paths.highlightPath} fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
            </>
          ) : (
            <>
              {/* Root Anatomy */}
              <path
                d={paths.rootPath}
                fill={isMissing ? 'transparent' : `url(#${rootGradId})`}
                stroke={isMissing ? '#94A3B8' : '#B5A48B'}
                strokeWidth={isMissing ? '1.3' : '1.2'}
                strokeDasharray={isMissing ? '2.5 2.5' : undefined}
                opacity={isMissing ? 0.55 : 0.95}
              />

              {/* Endodontic Gutta-Percha Root Canal Fill */}
              {status === 'RCT' && (
                <g stroke="#7C3AED" strokeWidth="2.1" strokeLinecap="round" fill="none">
                  {paths.canalPaths.map((d, i) => (
                    <path key={i} d={d} />
                  ))}
                  <ellipse cx="22" cy="38" rx="4.5" ry="3.2" fill="#8B5CF6" stroke="none" opacity="0.85" />
                </g>
              )}

              {/* Anatomical Enamel Crown */}
              <path
                d={paths.crownPath}
                fill={crownFillId}
                stroke={crownStroke}
                strokeWidth={status === 'HEALTHY' ? '1.4' : '1.7'}
                strokeDasharray={isMissing ? '2.5 2.5' : undefined}
                opacity={isMissing ? 0.45 : 1}
              />

              {/* Subtle Cervical CEJ Line */}
              {!isMissing && (
                <path
                  d={kind === 'molar' ? 'M 11 31 Q 22 33 33 31' : 'M 14 31 Q 22 33 30 31'}
                  fill="none"
                  stroke="#C4B69F"
                  strokeWidth="0.9"
                  opacity="0.7"
                />
              )}

              {/* Occlusal Cusp Groove Detail (Molars & Premolars) */}
              {!isMissing && paths.cuspGroovePath && (
                <path
                  d={paths.cuspGroovePath}
                  fill="none"
                  stroke={status === 'CROWN' ? '#B45309' : '#CFC5B1'}
                  strokeWidth="1"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              )}

              {/* Natural Specular Enamel Shine */}
              {!isMissing && (
                <path
                  d={paths.highlightPath}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  opacity={status === 'CROWN' ? 0.7 : 0.88}
                />
              )}

              {/* Organic Caries / Decay Lesion Overlay */}
              {status === 'CARIES' && (
                <path
                  d="M 16 42 C 15 39, 21 37, 25 40 C 29 42, 29 48, 25 51 C 21 53, 15 51, 15 47 C 14 45, 16 44, 16 42 Z"
                  fill="#B91C1C"
                  opacity="0.78"
                />
              )}

              {/* Sculpted Composite Restoration / Filling Patch */}
              {status === 'FILLED' && (
                <path
                  d="M 15 43 Q 22 38 29 43 Q 30 50 22 52 Q 14 50 15 43 Z"
                  fill="#2563EB"
                  stroke="#1D4ED8"
                  strokeWidth="1"
                  opacity="0.72"
                />
              )}

              {/* Orthodontic Stainless Bracket + Archwire */}
              {status === 'ORTHO_BRACKET' && (
                <g>
                  <line x1="2" y1="45" x2="42" y2="45" stroke="#0E7490" strokeWidth="1.6" />
                  <rect x="16" y="40" width="12" height="10" rx="2" fill="#E2E8F0" stroke="#0891B2" strokeWidth="1.5" />
                  <line x1="19" y1="45" x2="25" y2="45" stroke="#0891B2" strokeWidth="1.4" />
                  <circle cx="18.5" cy="42.5" r="1" fill="#0891B2" />
                  <circle cx="25.5" cy="42.5" r="1" fill="#0891B2" />
                  <circle cx="18.5" cy="47.5" r="1" fill="#0891B2" />
                  <circle cx="25.5" cy="47.5" r="1" fill="#0891B2" />
                </g>
              )}

              {/* Extraction Advised Bold Crimson Cross */}
              {status === 'EXTRACTION_NEEDED' && (
                <path
                  d="M 11 33 L 33 57 M 33 33 L 11 57"
                  stroke="#E11D48"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
            </>
          )}
        </g>
      </svg>

      {isUpper && surfaces.length > 0 && (
        <div className="mt-0.5">
          <MiniOcclusalRing surfaces={surfaces} status={status} />
        </div>
      )}

      {isUpper && (
        <span className={`mt-0.5 font-mono text-[10px] font-bold ${selected ? 'text-sky-700 dark:text-sky-300' : 'text-foreground'}`}>
          {fdi}
        </span>
      )}
    </button>
  );
}

/**
 * Realistic Anatomical Adult (32-tooth) + Pediatric Primary (20-tooth) + Mixed FDI Odontogram Chart
 * with Quick Paint-Brush Mode, Interactive 5-Surface Occlusal Wheel, DMFT counters & 1-click Plan Drafting.
 */
export function OdontogramChart({ value, onChange, readOnly = false, onDraftPlan }: OdontogramChartProps) {
  const t = useT();
  const uid = useId().replace(/:/g, '');
  const hasPedTeeth = useMemo(
    () => Object.keys(value).some((fdi) => ['5', '6', '7', '8'].includes(fdi[0] ?? '')),
    [value],
  );
  const [dentition, setDentition] = useState<DentitionMode>(() => (hasPedTeeth ? 'mixed' : 'adult'));
  const [selectedFdi, setSelectedFdi] = useState<string>('16');
  const [brushStatus, setBrushStatus] = useState<ToothStatus | null>(null);

  const summary = useMemo(() => summarizeOdontogram(value), [value]);
  const selectedIsPediatric = ['5', '6', '7', '8'].includes(selectedFdi[0] ?? '');

  const activeEntry: ToothChartEntry = value[selectedFdi] ?? {
    fdi: selectedFdi,
    status: 'HEALTHY',
    surfaces: [],
    notes: '',
  };

  const applyToothUpdate = (fdi: string, patch: Partial<ToothChartEntry>) => {
    if (readOnly || !onChange) return;
    const base: ToothChartEntry = value[fdi] ?? { fdi, status: 'HEALTHY', surfaces: [], notes: '' };
    const nextEntry: ToothChartEntry = { ...base, fdi, ...patch };
    const nextMap = { ...value };
    if (nextEntry.status === 'HEALTHY' && nextEntry.surfaces.length === 0 && !nextEntry.notes) {
      delete nextMap[fdi];
    } else {
      nextMap[fdi] = nextEntry;
    }
    onChange(nextMap);
  };

  const handleToothClick = (fdi: string) => {
    setSelectedFdi(fdi);
    if (!readOnly && brushStatus) {
      if (brushStatus === 'HEALTHY') {
        applyToothUpdate(fdi, { status: 'HEALTHY', surfaces: [], notes: '' });
      } else {
        applyToothUpdate(fdi, { status: brushStatus });
      }
    }
  };

  const toggleSurface = (surf: string) => {
    const exists = activeEntry.surfaces.includes(surf);
    const nextSurfaces = exists
      ? activeEntry.surfaces.filter((s) => s !== surf)
      : [...activeEntry.surfaces, surf];
    applyToothUpdate(selectedFdi, { surfaces: nextSurfaces });
  };

  const chartedEntries = Object.values(value).sort((a, b) => a.fdi.localeCompare(b.fdi));

  const showAdult = dentition === 'adult' || dentition === 'mixed';
  const showPed = dentition === 'pediatric' || dentition === 'mixed';

  return (
    <div className="space-y-4">
      {/* Shared SVG Gradients for Gold Crowns & Titanium Implants */}
      <svg className="sr-only" aria-hidden width="0" height="0">
        <defs>
          <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="48%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={`${uid}-titanium`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="50%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>
      </svg>

      {/* Top Bar: Dentition Mode Switcher + DMFT / Chart Summary + Draft Plan */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-surface-muted/50 p-0.5">
          {(
            [
              { id: 'adult', label: t('Adult (32)') },
              { id: 'pediatric', label: t('Pediatric (20)') },
              { id: 'mixed', label: t('Mixed Dentition') },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setDentition(m.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                dentition === m.id ? 'bg-sky-600 text-white shadow-sm' : 'text-muted hover:text-foreground'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-foreground">
            DMFT: <strong className="font-mono text-sky-700 dark:text-sky-300">{summary.dmft}</strong>
          </span>
          {summary.decayed > 0 && <Badge tone="danger">Caries {summary.decayed}</Badge>}
          {summary.rct > 0 && <Badge tone="info">RCT {summary.rct}</Badge>}
          {summary.crowns > 0 && <Badge tone="warning">Crowns {summary.crowns}</Badge>}
          {summary.extractions > 0 && <Badge tone="danger">Extract {summary.extractions}</Badge>}
          {summary.implants > 0 && <Badge tone="success">Implants {summary.implants}</Badge>}
          {onDraftPlan && summary.totalCharted > 0 && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                const draft = draftTreatmentPlanFromOdontogram(value);
                if (draft) onDraftPlan(draft);
              }}
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-600" aria-hidden />
              {t('Draft Plan from Chart')}
            </Button>
          )}
        </div>
      </div>

      {/* Quick Paint-Brush Bar */}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface-muted/35 p-2.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-muted">
            <Paintbrush className="h-3.5 w-3.5 text-sky-600" aria-hidden />
            {t('Quick Brush')}:
          </span>
          <button
            type="button"
            onClick={() => setBrushStatus(null)}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              brushStatus === null
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-border bg-surface text-muted hover:text-foreground'
            }`}
          >
            {t('Select Only')}
          </button>
          {(Object.keys(TOOTH_STATUS_META) as ToothStatus[]).map((st) => {
            const active = brushStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setBrushStatus(active ? null : st)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all ${
                  active
                    ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                    : `border-transparent ${TOOTH_STATUS_META[st].badge} hover:border-sky-400`
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full border"
                  style={{ backgroundColor: TOOTH_STATUS_META[st].fill, borderColor: TOOTH_STATUS_META[st].stroke }}
                />
                {t(TOOTH_STATUS_META[st].label)}
              </button>
            );
          })}
        </div>
      )}

      {/* Anatomical FDI Dental Arch Board with Soft Gingival Backdrop */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-gradient-to-b from-rose-50/45 via-surface to-rose-50/45 p-4 dark:from-rose-950/15 dark:via-surface dark:to-rose-950/15">
        <div className="min-w-[780px] space-y-3">
          {showAdult && (
            <div className="relative rounded-2xl border border-rose-200/50 bg-gradient-to-b from-rose-100/55 via-rose-50/20 to-transparent px-2.5 pb-2 pt-3 dark:border-rose-900/30 dark:from-rose-950/30">
              <div className="flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-8 gap-1 border-r-2 border-dashed border-sky-400/50 pr-2">
                  {UPPER_RIGHT_ADULT.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={true}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
                <div className="grid flex-1 grid-cols-8 gap-1 pl-2">
                  {UPPER_LEFT_ADULT.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={true}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {showPed && (
            <div className="mx-auto max-w-[560px] rounded-xl border border-amber-200/50 bg-gradient-to-b from-amber-50/45 to-transparent px-2.5 py-2 dark:border-amber-900/30 dark:from-amber-950/20">
              <div className="flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-5 gap-1 border-r-2 border-dashed border-amber-400/55 pr-2">
                  {UPPER_RIGHT_PED.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={true}
                      isPediatric={true}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
                <div className="grid flex-1 grid-cols-5 gap-1 pl-2">
                  {UPPER_LEFT_PED.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={true}
                      isPediatric={true}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Occlusal Plane Divider */}
          <div className="flex items-center justify-between px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-muted">
            <span>{showPed && !showAdult ? t('Patient Right (Q5 / Q8)') : t('Patient Right (Q1 / Q4)')}</span>
            <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[9px] text-sky-700 dark:text-sky-300">
              {t('Occlusal Midline')}
            </span>
            <span>{showPed && !showAdult ? t('Patient Left (Q6 / Q7)') : t('Patient Left (Q2 / Q3)')}</span>
          </div>

          {showPed && (
            <div className="mx-auto max-w-[560px] rounded-xl border border-amber-200/50 bg-gradient-to-t from-amber-50/45 to-transparent px-2.5 py-2 dark:border-amber-900/30 dark:from-amber-950/20">
              <div className="flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-5 gap-1 border-r-2 border-dashed border-amber-400/55 pr-2">
                  {LOWER_RIGHT_PED.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={false}
                      isPediatric={true}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
                <div className="grid flex-1 grid-cols-5 gap-1 pl-2">
                  {LOWER_LEFT_PED.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={false}
                      isPediatric={true}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {showAdult && (
            <div className="relative rounded-2xl border border-rose-200/50 bg-gradient-to-t from-rose-100/55 via-rose-50/20 to-transparent px-2.5 pb-3 pt-2 dark:border-rose-900/30 dark:from-rose-950/30">
              <div className="flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-8 gap-1 border-r-2 border-dashed border-sky-400/50 pr-2">
                  {LOWER_RIGHT_ADULT.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={false}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
                <div className="grid flex-1 grid-cols-8 gap-1 pl-2">
                  {LOWER_LEFT_ADULT.map((fdi) => (
                    <ToothTile
                      key={fdi}
                      fdi={fdi}
                      entry={value[fdi]}
                      selected={selectedFdi === fdi}
                      isUpper={false}
                      uid={uid}
                      onClick={() => handleToothClick(fdi)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Selected Tooth Anatomical Inspector with Interactive 5-Surface Wheel */}
      {!readOnly && (
        <div className="space-y-3 rounded-xl border border-sky-500/30 bg-sky-500/[0.04] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-sky-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {t('FDI #{n}', { n: selectedFdi })}
              </span>
              <span className="text-sm font-bold text-foreground">
                {getToothName(selectedFdi, selectedIsPediatric)}
              </span>
              <Badge tone={activeEntry.status === 'CARIES' || activeEntry.status === 'EXTRACTION_NEEDED' ? 'danger' : 'info'}>
                {t(TOOTH_STATUS_META[activeEntry.status].label)}
              </Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => applyToothUpdate(selectedFdi, { status: 'HEALTHY', surfaces: [], notes: '' })}
            >
              {t('Reset Tooth #{n}', { n: selectedFdi })}
            </Button>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <InteractiveSurfaceWheel
                surfaces={activeEntry.surfaces}
                status={activeEntry.status}
                onToggle={toggleSurface}
              />
              <div className="space-y-1 text-[11px] text-muted">
                <div className="font-bold uppercase tracking-wide text-foreground">{t('Occlusal Surfaces')}</div>
                <div>{t('Click wheel or letters: M=Mesial · O=Occlusal · D=Distal · B=Buccal · L=Lingual')}</div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {SURFACES.map((surf) => {
                    const active = activeEntry.surfaces.includes(surf);
                    return (
                      <button
                        key={surf}
                        type="button"
                        onClick={() => toggleSurface(surf)}
                        className={`h-6 w-6 rounded border font-mono text-[11px] font-bold ${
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
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(TOOTH_STATUS_META) as ToothStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => applyToothUpdate(selectedFdi, { status: st })}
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
              <Input
                placeholder={t('Notes for tooth #{n} (e.g., MOD deep caries, GP obturation)...', { n: selectedFdi })}
                value={activeEntry.notes ?? ''}
                onChange={(e) => applyToothUpdate(selectedFdi, { notes: e.target.value })}
              />
            </div>
          </div>
        </div>
      )}

      {/* Summary Chips */}
      {chartedEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chartedEntries.map((item) => (
            <button
              key={item.fdi}
              type="button"
              onClick={() => setSelectedFdi(item.fdi)}
              className="text-left"
            >
              <Badge tone={item.status === 'CARIES' || item.status === 'EXTRACTION_NEEDED' ? 'danger' : 'info'}>
                #{item.fdi}: {t(TOOTH_STATUS_META[item.status].label)}
                {item.surfaces.length ? ` (${item.surfaces.join('')})` : ''}
                {item.notes ? ` — ${item.notes}` : ''}
              </Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
