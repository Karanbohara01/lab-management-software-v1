import { useId, useMemo, useState } from 'react';
import { Paintbrush, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useT } from '@/i18n';
import { draftTreatmentPlanFromOdontogram, summarizeOdontogram } from './dentalPresets';
import { getStatusAccent, getToothGeometry } from './odontogramAnatomy';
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
 * Clickable 5-surface occlusal rosette displayed directly above/below every tooth
 * (standard in professional dental EHR charts like Dentally / OpenDental / Dentrix).
 */
function OcclusalRosette({
  surfaces,
  status,
  size = 24,
  interactive = false,
  onToggleSurface,
}: {
  surfaces: string[];
  status: ToothStatus;
  size?: number;
  interactive?: boolean;
  onToggleSurface?: (surf: string) => void;
}) {
  const accent = getStatusAccent(status);
  const has = (s: string) => surfaces.includes(s);
  const segClass = interactive ? 'cursor-pointer hover:opacity-80 transition-opacity' : '';

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="shrink-0 select-none">
      {/* Outer circular / rounded tooth cross-section */}
      <circle cx="20" cy="20" r="18" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
      {/* Buccal (Top) */}
      <path
        d="M 7.3 7.3 A 18 18 0 0 1 32.7 7.3 L 26.5 13.5 A 9 9 0 0 0 13.5 13.5 Z"
        fill={has('B') ? accent : '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1"
        className={segClass}
        onClick={(e) => {
          if (!interactive || !onToggleSurface) return;
          e.stopPropagation();
          onToggleSurface('B');
        }}
      />
      {/* Lingual (Bottom) */}
      <path
        d="M 32.7 32.7 A 18 18 0 0 1 7.3 32.7 L 13.5 26.5 A 9 9 0 0 0 26.5 26.5 Z"
        fill={has('L') ? accent : '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1"
        className={segClass}
        onClick={(e) => {
          if (!interactive || !onToggleSurface) return;
          e.stopPropagation();
          onToggleSurface('L');
        }}
      />
      {/* Mesial (Left) */}
      <path
        d="M 7.3 32.7 A 18 18 0 0 1 7.3 7.3 L 13.5 13.5 A 9 9 0 0 0 13.5 26.5 Z"
        fill={has('M') ? accent : '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1"
        className={segClass}
        onClick={(e) => {
          if (!interactive || !onToggleSurface) return;
          e.stopPropagation();
          onToggleSurface('M');
        }}
      />
      {/* Distal (Right) */}
      <path
        d="M 32.7 7.3 A 18 18 0 0 1 32.7 32.7 L 26.5 26.5 A 9 9 0 0 0 26.5 13.5 Z"
        fill={has('D') ? accent : '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1"
        className={segClass}
        onClick={(e) => {
          if (!interactive || !onToggleSurface) return;
          e.stopPropagation();
          onToggleSurface('D');
        }}
      />
      {/* Occlusal / Incisal (Center) */}
      <circle
        cx="20"
        cy="20"
        r="8.5"
        fill={has('O') ? accent : '#FFFFFF'}
        stroke="#94A3B8"
        strokeWidth="1"
        className={segClass}
        onClick={(e) => {
          if (!interactive || !onToggleSurface) return;
          e.stopPropagation();
          onToggleSurface('O');
        }}
      />
      {size >= 56 && (
        <g fontSize="6.5" fontWeight="700" textAnchor="middle" className="pointer-events-none">
          <text x="20" y="9.5" fill={has('B') ? '#FFF' : '#475569'}>B</text>
          <text x="20" y="35" fill={has('L') ? '#FFF' : '#475569'}>L</text>
          <text x="7.5" y="22.2" fill={has('M') ? '#FFF' : '#475569'}>M</text>
          <text x="32.5" y="22.2" fill={has('D') ? '#FFF' : '#475569'}>D</text>
          <text x="20" y="22.3" fill={has('O') ? '#FFF' : '#334155'}>O</text>
        </g>
      )}
    </svg>
  );
}

/**
 * Full-arch continuous anatomical SVG dental row:
 *  - Proportional realistic teeth sitting shoulder-to-shoulder (NO boxy card grid!)
 *  - Scalloped translucent pink gingiva hugging every cervical tooth neck
 *  - Multi-stop 3D ivory enamel shading, incisal translucency, root dentin gradients & specular highlights
 *  - Clipped clinical overlays (Caries, Fillings, Gold Crowns, Multi-canal RCT, Threaded Titanium Implants, Ortho Archwire)
 *  - Aligned clickable Occlusal 5-surface rosettes + FDI numbers right along the occlusal plane!
 */
function DentalArchBand({
  rightIds,
  leftIds,
  isUpper,
  isPediatric,
  value,
  selectedFdi,
  uid,
  readOnly,
  onToothClick,
  onSurfaceToggle,
}: {
  rightIds: string[];
  leftIds: string[];
  isUpper: boolean;
  isPediatric: boolean;
  value: OdontogramMap;
  selectedFdi: string;
  uid: string;
  readOnly: boolean;
  onToothClick: (fdi: string) => void;
  onSurfaceToggle: (fdi: string, surf: string) => void;
}) {
  const t = useT();
  const midlineGap = 14;
  const toothGap = 2;

  const layout = useMemo(() => {
    let cursor = 14;
    const items: {
      fdi: string;
      x: number;
      w: number;
      isLeft: boolean;
      geom: ReturnType<typeof getToothGeometry>;
    }[] = [];

    for (const fdi of rightIds) {
      const geom = getToothGeometry(fdi);
      items.push({ fdi, x: cursor, w: geom.width, isLeft: false, geom });
      cursor += geom.width + toothGap;
    }
    const midlineX = cursor + midlineGap / 2 - toothGap / 2;
    cursor += midlineGap;
    for (const fdi of leftIds) {
      const geom = getToothGeometry(fdi);
      items.push({ fdi, x: cursor, w: geom.width, isLeft: true, geom });
      cursor += geom.width + toothGap;
    }
    return { items, totalWidth: cursor + 12, midlineX };
  }, [rightIds, leftIds]);

  const toothHeight = isPediatric ? 86 : 104;
  const scaleY = toothHeight / 105;
  const alveolarHeight = Math.round(50 * scaleY);

  // Build scalloped anatomical gingival margin path hugging every tooth neck
  const gingivaPath = useMemo(() => {
    const { items, totalWidth } = layout;
    if (items.length === 0) return '';
    const edgeY = Math.round(44 * scaleY);
    if (isUpper) {
      // Gum sits from top (y=0) down to scalloped cervical line hugging each CEJ
      let d = `M 0 0 L ${totalWidth} 0 L ${totalWidth} ${edgeY}`;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]!;
        const xEnd = it.x + it.w;
        const xMid = it.x + it.w / 2;
        const peakY = (43 + it.geom.archOffsetY * 0.7) * scaleY;
        const papillaY = (53 + it.geom.archOffsetY * 0.7) * scaleY;
        d += ` Q ${xEnd} ${papillaY.toFixed(1)}, ${xMid.toFixed(1)} ${peakY.toFixed(1)} Q ${it.x} ${papillaY.toFixed(1)}, ${(it.x - 1).toFixed(1)} ${papillaY.toFixed(1)}`;
      }
      d += ` L 0 ${edgeY} Z`;
      return d;
    }
    // Lower gum sits from bottom (y=toothHeight) up to scalloped cervical line
    const baseY = toothHeight;
    let d = `M 0 ${baseY} L ${totalWidth} ${baseY} L ${totalWidth} ${baseY - edgeY}`;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      const xEnd = it.x + it.w;
      const xMid = it.x + it.w / 2;
      const peakY = baseY - (43 + it.geom.archOffsetY * 0.7) * scaleY;
      const papillaY = baseY - (53 + it.geom.archOffsetY * 0.7) * scaleY;
      d += ` Q ${xEnd} ${papillaY.toFixed(1)}, ${xMid.toFixed(1)} ${peakY.toFixed(1)} Q ${it.x} ${papillaY.toFixed(1)}, ${(it.x - 1).toFixed(1)} ${papillaY.toFixed(1)}`;
    }
    d += ` L 0 ${baseY - edgeY} Z`;
    return d;
  }, [layout, isUpper, toothHeight, scaleY]);

  // Continuous orthodontic archwire spans between leftmost and rightmost bracketed teeth
  const orthoSpan = useMemo(() => {
    const bracketed = layout.items.filter((it) => value[it.fdi]?.status === 'ORTHO_BRACKET');
    if (bracketed.length < 2) return null;
    const first = bracketed[0]!;
    const last = bracketed[bracketed.length - 1]!;
    const y = isUpper ? 71 * scaleY : toothHeight - 71 * scaleY;
    return { x1: first.x + first.w / 2, x2: last.x + last.w / 2, y };
  }, [layout, value, isUpper, toothHeight, scaleY]);

  return (
    <div className="flex flex-col items-center">
      {/* Lower arch puts FDI numbers & Occlusal Rosettes ABOVE the teeth (closest to occlusal plane) */}
      {!isUpper && (
        <div
          className="relative flex items-center"
          style={{ width: `${layout.totalWidth}px`, height: '42px' }}
        >
          {layout.items.map((it) => {
            const entry = value[it.fdi];
            const status = entry?.status ?? 'HEALTHY';
            const selected = selectedFdi === it.fdi;
            return (
              <div
                key={it.fdi}
                onClick={() => onToothClick(it.fdi)}
                style={{ left: `${it.x}px`, width: `${it.w}px` }}
                className="absolute top-0 flex cursor-pointer flex-col items-center justify-center gap-0.5"
              >
                <span
                  className={`rounded px-1 font-mono text-[10px] font-bold leading-tight transition-colors ${
                    selected
                      ? 'bg-sky-600 text-white'
                      : status !== 'HEALTHY'
                        ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {it.fdi}
                </span>
                <OcclusalRosette
                  surfaces={entry?.surfaces ?? []}
                  status={status}
                  size={isPediatric ? 18 : 20}
                  interactive={!readOnly}
                  onToggleSurface={(surf) => onSurfaceToggle(it.fdi, surf)}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Continuous Anatomical Dental Arch SVG */}
      <svg
        width={layout.totalWidth}
        height={toothHeight}
        viewBox={`0 0 ${layout.totalWidth} ${toothHeight}`}
        className="overflow-visible select-none"
      >
        <defs>
          {/* Soft realistic alveolar bone / gingival tissue backdrop */}
          <linearGradient id={`${uid}-gum-${isUpper ? 'u' : 'l'}`} x1="0" y1={isUpper ? '0' : '1'} x2="0" y2={isUpper ? '1' : '0'}>
            <stop offset="0%" stopColor="#D97383" stopOpacity="0.42" />
            <stop offset="68%" stopColor="#EB96A4" stopOpacity="0.58" />
            <stop offset="92%" stopColor="#F5B2BD" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#E17D8E" stopOpacity="0.52" />
          </linearGradient>

          {/* Realistic 3D Pearlescent Enamel Gradient */}
          <radialGradient id={`${uid}-enamel-healthy`} cx="36%" cy="34%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="48%" stopColor="#FDFBF4" />
            <stop offset="82%" stopColor="#EFE9D8" />
            <stop offset="100%" stopColor="#DCD3BE" />
          </radialGradient>

          {/* Warm Dentin / Cementum Root Gradient */}
          <linearGradient id={`${uid}-root-dentin`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EFE3CE" />
            <stop offset="55%" stopColor="#DFCCA9" />
            <stop offset="100%" stopColor="#CEB68E" />
          </linearGradient>

          {/* Polished Metallic Gold Crown Gradient */}
          <linearGradient id={`${uid}-crown-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="35%" stopColor="#FACC15" />
            <stop offset="75%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>

          {/* Machined Titanium Implant Screw Gradient */}
          <linearGradient id={`${uid}-titanium-screw`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#64748B" />
            <stop offset="35%" stopColor="#E2E8F0" />
            <stop offset="65%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          {/* Subtle natural drop shadow under crowns */}
          <filter id={`${uid}-tooth-shadow`} x="-15%" y="-10%" width="130%" height="125%">
            <feDropShadow dx="0" dy={isUpper ? '1.8' : '-1.8'} stdDeviation="1.4" floodColor="#1E293B" floodOpacity="0.18" />
          </filter>
        </defs>

        {/* Translucent alveolar bone / root-zone backdrop behind roots */}
        <rect
          x="0"
          y={isUpper ? 0 : toothHeight - alveolarHeight}
          width={layout.totalWidth}
          height={alveolarHeight}
          rx="14"
          fill={isUpper ? `url(#${uid}-gum-u)` : `url(#${uid}-gum-l)`}
          opacity="0.32"
        />

        {/* Subtle dental midline guide */}
        <line
          x1={layout.midlineX}
          y1="4"
          x2={layout.midlineX}
          y2={toothHeight - 4}
          stroke="#0284C7"
          strokeOpacity="0.3"
          strokeDasharray="3 3"
          strokeWidth="1.2"
        />

        {/* Layer 1: Roots (visible cleanly through translucent gingiva like a radiographic/anatomical hybrid!) */}
        {layout.items.map((it) => {
          const entry = value[it.fdi];
          const status = entry?.status ?? 'HEALTHY';
          const scaleX = it.w / 60;
          const scaleY = toothHeight / 105;
          const yShift = isUpper ? it.geom.archOffsetY : -it.geom.archOffsetY;
          const isMissing = status === 'MISSING';

          const innerTransform = `${it.isLeft ? 'translate(60,0) scale(-1,1)' : ''} ${isUpper ? '' : 'translate(0,105) scale(1,-1)'}`;

          return (
            <g
              key={`root-${it.fdi}`}
              transform={`translate(${it.x}, ${yShift}) scale(${scaleX}, ${scaleY})`}
              className="cursor-pointer"
              onClick={() => onToothClick(it.fdi)}
            >
              <g transform={innerTransform}>
                {status === 'IMPLANT' ? (
                  <g>
                    <path
                      d="M 21 10 C 21 6, 39 6, 39 10 L 36.5 46 L 23.5 46 Z"
                      fill={`url(#${uid}-titanium-screw)`}
                      stroke="#334155"
                      strokeWidth="1.4"
                    />
                    {/* Machined helical implant threads */}
                    <path
                      d="M 20.5 16 L 39.5 18.5 M 21 23 L 39 25.5 M 21.8 30 L 38.2 32.5 M 22.5 37 L 37.5 39.5"
                      stroke="#1E293B"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    {/* Titanium healing abutment collar */}
                    <rect x="22" y="43" width="16" height="6" rx="1.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
                  </g>
                ) : (
                  <>
                    <path
                      d={it.geom.rootPath}
                      fill={isMissing ? 'transparent' : `url(#${uid}-root-dentin)`}
                      stroke={isMissing ? '#94A3B8' : '#B09B7A'}
                      strokeWidth={isMissing ? '1.6' : '1.4'}
                      strokeDasharray={isMissing ? '3 3' : undefined}
                      opacity={isMissing ? 0.35 : 0.92}
                    />
                    {status === 'RCT' && (
                      <g stroke="#7C3AED" strokeWidth="2.8" strokeLinecap="round" fill="none">
                        {it.geom.canalPaths.map((cp, idx) => (
                          <path key={idx} d={cp} />
                        ))}
                      </g>
                    )}
                  </>
                )}
              </g>
            </g>
          );
        })}

        {/* Layer 2: Scalloped Translucent Pink Gingiva hugging cervical margins */}
        <path
          d={gingivaPath}
          fill={isUpper ? `url(#${uid}-gum-u)` : `url(#${uid}-gum-l)`}
          stroke="#DB7B8C"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          className="pointer-events-none"
        />

        {/* Layer 3: Sculpted Anatomical Crowns + Clipped Clinical Condition Overlays */}
        {layout.items.map((it) => {
          const entry = value[it.fdi];
          const status = entry?.status ?? 'HEALTHY';
          const selected = selectedFdi === it.fdi;
          const scaleX = it.w / 60;
          const scaleY = toothHeight / 105;
          const yShift = isUpper ? it.geom.archOffsetY : -it.geom.archOffsetY;
          const isMissing = status === 'MISSING';
          const clipId = `${uid}-crown-clip-${it.fdi}`;

          const innerTransform = `${it.isLeft ? 'translate(60,0) scale(-1,1)' : ''} ${isUpper ? '' : 'translate(0,105) scale(1,-1)'}`;

          const crownFill =
            status === 'CROWN'
              ? `url(#${uid}-crown-gold)`
              : isMissing
                ? 'transparent'
                : `url(#${uid}-enamel-healthy)`;

          const crownStroke = selected
            ? '#0284C7'
            : status === 'CROWN'
              ? '#B45309'
              : status === 'IMPLANT'
                ? '#059669'
                : status === 'EXTRACTION_NEEDED'
                  ? '#E11D48'
                  : status === 'CARIES'
                    ? '#DC2626'
                    : status === 'RCT'
                      ? '#7C3AED'
                      : isMissing
                        ? '#94A3B8'
                        : '#A89D8A';

          return (
            <g
              key={`crown-${it.fdi}`}
              transform={`translate(${it.x}, ${yShift}) scale(${scaleX}, ${scaleY})`}
              className="cursor-pointer transition-opacity hover:opacity-95"
              onClick={() => onToothClick(it.fdi)}
              filter={!isMissing ? `url(#${uid}-tooth-shadow)` : undefined}
            >
              <title>
                {`${t('FDI {n}', { n: it.fdi })} · ${it.geom.label} · ${t(TOOTH_STATUS_META[status].label)}${
                  entry?.surfaces?.length ? ` (${entry.surfaces.join('')})` : ''
                }`}
              </title>

              {/* Soft selection glow behind selected tooth */}
              {selected && (
                <rect
                  x="1"
                  y="2"
                  width="58"
                  height="101"
                  rx="10"
                  fill="#0EA5E9"
                  fillOpacity="0.13"
                  stroke="#0284C7"
                  strokeWidth="2.2"
                />
              )}

              <g transform={innerTransform}>
                <defs>
                  <clipPath id={clipId}>
                    <path d={it.geom.crownPath} />
                  </clipPath>
                </defs>

                {/* Base 3D Enamel Crown */}
                <path
                  d={it.geom.crownPath}
                  fill={crownFill}
                  stroke={crownStroke}
                  strokeWidth={selected ? '2.5' : status === 'HEALTHY' ? '1.5' : '2'}
                  strokeDasharray={isMissing ? '3.5 3' : undefined}
                  opacity={isMissing ? 0.35 : 1}
                />

                {/* Clipped realistic anatomical shading & clinical conditions inside crown */}
                {!isMissing && (
                  <g clipPath={`url(#${clipId})`}>
                    {/* Subtle cervical neck shadow for 3D depth */}
                    <rect x="0" y="42" width="60" height="12" fill="#C4B498" opacity={status === 'CROWN' ? '0.2' : '0.28'} />

                    {/* Subtle incisal/occlusal translucency edge */}
                    <rect x="0" y="88" width="60" height="14" fill="#CBD5E1" opacity={status === 'CROWN' ? '0.08' : '0.22'} />

                    {/* Anatomical developmental lobes / occlusal cusp grooves */}
                    <path
                      d={it.geom.contourPath}
                      fill="none"
                      stroke={status === 'CROWN' ? '#92400E' : '#BFB49F'}
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      opacity="0.6"
                    />

                    {/* Natural glossy specular enamel shine */}
                    <path
                      d={it.geom.glossPath}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="3.4"
                      strokeLinecap="round"
                      opacity={status === 'CROWN' ? '0.68' : '0.88'}
                    />

                    {/* Caries / Decay organic lesion */}
                    {status === 'CARIES' && (
                      <g>
                        <path
                          d="M 19 63 C 17 57, 27 54, 35 58 C 43 61, 44 72, 37 78 C 30 83, 18 80, 17 72 C 16 68, 19 66, 19 63 Z"
                          fill="#991B1B"
                          opacity="0.82"
                        />
                        <ellipse cx="29" cy="68" rx="6" ry="5" fill="#450A0A" opacity="0.65" />
                      </g>
                    )}

                    {/* Composite Filling / Restoration inlay */}
                    {status === 'FILLED' && (
                      <path
                        d="M 17 65 Q 30 56 43 65 Q 44 78 30 82 Q 16 78 17 65 Z"
                        fill="#3B82F6"
                        stroke="#1D4ED8"
                        strokeWidth="1.5"
                        opacity="0.76"
                      />
                    )}

                    {/* RCT coronal pulp chamber fill */}
                    {status === 'RCT' && (
                      <ellipse cx="30" cy="59" rx="6.5" ry="5" fill="#7C3AED" opacity="0.75" />
                    )}

                    {/* Extraction advised subtle red tint */}
                    {status === 'EXTRACTION_NEEDED' && (
                      <rect x="0" y="42" width="60" height="62" fill="#E11D48" opacity="0.16" />
                    )}
                  </g>
                )}

                {/* Cervical CEJ collar */}
                {!isMissing && (
                  <path
                    d={it.geom.cejPath}
                    fill="none"
                    stroke={status === 'CROWN' ? '#92400E' : '#C8B8A2'}
                    strokeWidth="1.2"
                    opacity="0.8"
                  />
                )}

                {/* Orthodontic Twin Metal Bracket */}
                {status === 'ORTHO_BRACKET' && (
                  <g>
                    <rect x="20" y="63" width="20" height="15" rx="3" fill="#E2E8F0" stroke="#0E7490" strokeWidth="1.8" />
                    <line x1="20" y1="70.5" x2="40" y2="70.5" stroke="#0891B2" strokeWidth="2.2" />
                    <circle cx="24" cy="66.5" r="1.6" fill="#0891B2" />
                    <circle cx="36" cy="66.5" r="1.6" fill="#0891B2" />
                    <circle cx="24" cy="74.5" r="1.6" fill="#0891B2" />
                    <circle cx="36" cy="74.5" r="1.6" fill="#0891B2" />
                  </g>
                )}

                {/* Extraction Advised Bold Crimson Surgical Cross */}
                {status === 'EXTRACTION_NEEDED' && (
                  <path
                    d="M 14 52 L 46 88 M 46 52 L 14 88"
                    stroke="#E11D48"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                )}
              </g>
            </g>
          );
        })}

        {/* Layer 4: Continuous Stainless Steel Ortho Archwire across bracketed teeth */}
        {orthoSpan && (
          <line
            x1={orthoSpan.x1}
            y1={orthoSpan.y}
            x2={orthoSpan.x2}
            y2={orthoSpan.y}
            stroke="#0E7490"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="pointer-events-none"
          />
        )}
      </svg>

      {/* Upper arch puts Occlusal Rosettes & FDI numbers BELOW the teeth (closest to occlusal plane) */}
      {isUpper && (
        <div
          className="relative flex items-center"
          style={{ width: `${layout.totalWidth}px`, height: '42px' }}
        >
          {layout.items.map((it) => {
            const entry = value[it.fdi];
            const status = entry?.status ?? 'HEALTHY';
            const selected = selectedFdi === it.fdi;
            return (
              <div
                key={it.fdi}
                onClick={() => onToothClick(it.fdi)}
                style={{ left: `${it.x}px`, width: `${it.w}px` }}
                className="absolute top-0.5 flex cursor-pointer flex-col items-center justify-center gap-0.5"
              >
                <OcclusalRosette
                  surfaces={entry?.surfaces ?? []}
                  status={status}
                  size={isPediatric ? 18 : 20}
                  interactive={!readOnly}
                  onToggleSurface={(surf) => onSurfaceToggle(it.fdi, surf)}
                />
                <span
                  className={`rounded px-1 font-mono text-[10px] font-bold leading-tight transition-colors ${
                    selected
                      ? 'bg-sky-600 text-white'
                      : status !== 'HEALTHY'
                        ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {it.fdi}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Full-Arch Anatomical Adult (32-tooth) + Pediatric Primary (20-tooth) + Mixed FDI Odontogram Chart
 * with Scalloped Gingiva, Proportional Distally-Curved Teeth, Direct Clickable Occlusal Rosettes,
 * Quick Paint-Brush Mode, DMFT Counters & 1-Click Treatment Plan Drafting.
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
  const selectedGeom = useMemo(() => getToothGeometry(selectedFdi), [selectedFdi]);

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

  const handleSurfaceToggle = (fdi: string, surf: string) => {
    setSelectedFdi(fdi);
    if (readOnly) return;
    const base: ToothChartEntry = value[fdi] ?? { fdi, status: 'HEALTHY', surfaces: [], notes: '' };
    const exists = base.surfaces.includes(surf);
    const nextSurfaces = exists ? base.surfaces.filter((s) => s !== surf) : [...base.surfaces, surf];
    applyToothUpdate(fdi, {
      surfaces: nextSurfaces,
      status: base.status === 'HEALTHY' && brushStatus && brushStatus !== 'HEALTHY' ? brushStatus : base.status,
    });
  };

  const chartedEntries = Object.values(value).sort((a, b) => a.fdi.localeCompare(b.fdi));

  const showAdult = dentition === 'adult' || dentition === 'mixed';
  const showPed = dentition === 'pediatric' || dentition === 'mixed';

  return (
    <div className="space-y-4">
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

      {/* Full-Arch Clinical Odontogram Canvas */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-gradient-to-b from-slate-50 via-white to-slate-50 p-4 shadow-inner dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
        <div className="mx-auto flex min-w-[780px] flex-col items-center space-y-2.5">
          {showAdult && (
            <DentalArchBand
              rightIds={UPPER_RIGHT_ADULT}
              leftIds={UPPER_LEFT_ADULT}
              isUpper={true}
              isPediatric={false}
              value={value}
              selectedFdi={selectedFdi}
              uid={`${uid}-ua`}
              readOnly={readOnly}
              onToothClick={handleToothClick}
              onSurfaceToggle={handleSurfaceToggle}
            />
          )}

          {showPed && (
            <DentalArchBand
              rightIds={UPPER_RIGHT_PED}
              leftIds={UPPER_LEFT_PED}
              isUpper={true}
              isPediatric={true}
              value={value}
              selectedFdi={selectedFdi}
              uid={`${uid}-up`}
              readOnly={readOnly}
              onToothClick={handleToothClick}
              onSurfaceToggle={handleSurfaceToggle}
            />
          )}

          {/* Occlusal Plane Axis */}
          <div className="flex w-full max-w-[780px] items-center justify-between border-y border-dashed border-border/80 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-muted">
            <span>{showPed && !showAdult ? t('Patient Right (Q5 / Q8)') : t('Patient Right (Q1 / Q4)')}</span>
            <span className="text-sky-700 dark:text-sky-300">{t('Occlusal Plane · Midline')}</span>
            <span>{showPed && !showAdult ? t('Patient Left (Q6 / Q7)') : t('Patient Left (Q2 / Q3)')}</span>
          </div>

          {showPed && (
            <DentalArchBand
              rightIds={LOWER_RIGHT_PED}
              leftIds={LOWER_LEFT_PED}
              isUpper={false}
              isPediatric={true}
              value={value}
              selectedFdi={selectedFdi}
              uid={`${uid}-lp`}
              readOnly={readOnly}
              onToothClick={handleToothClick}
              onSurfaceToggle={handleSurfaceToggle}
            />
          )}

          {showAdult && (
            <DentalArchBand
              rightIds={LOWER_RIGHT_ADULT}
              leftIds={LOWER_LEFT_ADULT}
              isUpper={false}
              isPediatric={false}
              value={value}
              selectedFdi={selectedFdi}
              uid={`${uid}-la`}
              readOnly={readOnly}
              onToothClick={handleToothClick}
              onSurfaceToggle={handleSurfaceToggle}
            />
          )}
        </div>
      </div>

      {/* Selected Tooth Anatomical Inspector */}
      {!readOnly && (
        <div className="space-y-3 rounded-xl border border-sky-500/30 bg-sky-500/[0.04] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-sky-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {t('FDI #{n}', { n: selectedFdi })}
              </span>
              <span className="text-sm font-bold text-foreground">{selectedGeom.label}</span>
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
              <OcclusalRosette
                surfaces={activeEntry.surfaces}
                status={activeEntry.status}
                size={76}
                interactive={true}
                onToggleSurface={(surf) => handleSurfaceToggle(selectedFdi, surf)}
              />
              <div className="space-y-1 text-[11px] text-muted">
                <div className="font-bold uppercase tracking-wide text-foreground">{t('Occlusal Surfaces')}</div>
                <div>{t('Tap rosette directly on any tooth or here (M·O·D·B·L)')}</div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {SURFACES.map((surf) => {
                    const active = activeEntry.surfaces.includes(surf);
                    return (
                      <button
                        key={surf}
                        type="button"
                        onClick={() => handleSurfaceToggle(selectedFdi, surf)}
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
            <button key={item.fdi} type="button" onClick={() => setSelectedFdi(item.fdi)} className="text-left">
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
