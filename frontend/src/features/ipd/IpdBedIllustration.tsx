import { useId } from 'react';
import type { BedStatus, BedType, TriageLevel } from './types';
import { cn } from '@/lib/cn';

export interface IpdBedIllustrationProps {
  status: BedStatus;
  bedType: BedType;
  triageLevel?: TriageLevel;
  size?: 'card' | 'compact';
  className?: string;
}

/**
 * Architectural clinical hospital bed SVG.
 * Renders real hospital bed anatomy (headwall, headboard/footboard, contoured mattress,
 * pillow, side safety rails, contextual ICU monitor / O2 port) with unmistakable
 * visual differentiation for Vacant, Occupied (Routine / Urgent / Critical),
 * Cleaning/Turnover, and Reserved states.
 */
export function IpdBedIllustration({
  status,
  bedType,
  triageLevel = 'ROUTINE',
  size = 'card',
  className,
}: IpdBedIllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const isOccupied = status === 'OCCUPIED';
  const isVacant = status === 'VACANT';
  const isReserved = status === 'RESERVED';
  const isCleaning = status === 'CLEANING_MAINTENANCE';

  const isCritical = isOccupied && triageLevel === 'CRITICAL';
  const isUrgent = isOccupied && triageLevel === 'URGENT';
  const isIcu = bedType === 'ICU_VENTILATOR';
  const hasOxygen = bedType === 'OXYGEN_ATTACHED' || isIcu;
  const isFowlerOrElectric = bedType === 'FOWLER' || bedType === 'ELECTRIC_CABIN' || isIcu;

  // Tailored clinical palette (monochrome-first, semantic accents only where clinically meaningful)
  const blanketFill = isCritical
    ? '#be123c' // Clinical crimson for critical acuity
    : isUrgent
    ? '#b45309' // Warm clinical amber
    : isOccupied
    ? '#1e3a5f' // Calm executive hospital navy
    : isReserved
    ? '#0284c7' // Clean sky reservation band
    : '#059669'; // Fresh emerald folded foot-throw for clean vacant bed

  const blanketFoldFill = isCritical
    ? '#fda4af'
    : isUrgent
    ? '#fcd34d'
    : isOccupied
    ? '#93c5fd'
    : isReserved
    ? '#bae6fd'
    : '#a7f3d0';

  const railStroke = isOccupied || isIcu ? '#64748b' : '#94a3b8';
  const ecgColor = isCritical ? '#fb7185' : isUrgent ? '#fbbf24' : '#34d399';

  return (
    <svg
      viewBox="0 0 184 94"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn(
        'select-none shrink-0',
        size === 'compact' ? 'h-11 w-[86px]' : 'h-[68px] w-[134px]',
        className,
      )}
    >
      <defs>
        <linearGradient id={`mattress-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1f5f9" />
        </linearGradient>
        <linearGradient id={`frame-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <filter id={`shadow-${uid}`} x="-6%" y="-6%" width="112%" height="122%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#0f172a" floodOpacity="0.08" />
        </filter>
      </defs>

      {/* Subtle Architectural Floor Bay Shadow */}
      <rect x="20" y="21" width="144" height="58" rx="10" fill="#0f172a" fillOpacity="0.04" />

      {/* Wall Headwall Conduit Strip (Left) */}
      <rect x="6" y="18" width="5" height="60" rx="2.5" fill="#cbd5e1" fillOpacity="0.65" />
      {hasOxygen && (
        <>
          {/* O2 green gas outlet & vacuum yellow outlet */}
          <circle cx="8.5" cy="30" r="2" fill="#10b981" />
          <circle cx="8.5" cy="37" r="1.8" fill="#f59e0b" />
        </>
      )}

      {/* Bedside Vital Monitor (Top-Left for ICU / Critical / Oxygen beds) */}
      {(isIcu || isCritical) && (
        <g>
          {/* Mounting arm */}
          <path d="M11 22 H21" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
          {/* Monitor housing */}
          <rect x="19" y="5" width="32" height="16" rx="3" fill="#0f172a" stroke="#475569" strokeWidth="1" />
          {/* Live ECG / pleth waveform */}
          <path
            d={
              isOccupied
                ? 'M22 13.5 H26 L28 9.5 L30.5 17 L33 11.5 L35 13.5 H41 L43 10.5 L45 15 L47 13.5 H49'
                : 'M22 13.5 H48'
            }
            stroke={isOccupied ? ecgColor : '#475569'}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {isOccupied && (
            <circle cx="47.5" cy="8.5" r="1.3" fill={ecgColor} />
          )}
        </g>
      )}

      {/* IV Drip Stand Dot (Bottom-Left for ICU / Occupied) */}
      {(isIcu || (isOccupied && hasOxygen)) && (
        <g>
          <circle cx="24" cy="84" r="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="24" cy="84" r="1.4" fill="#0ea5e9" />
        </g>
      )}

      {/* Caster Wheels (4 subtle corners) */}
      <rect x="27" y="17" width="8" height="3.5" rx="1.5" fill="#64748b" />
      <rect x="148" y="17" width="8" height="3.5" rx="1.5" fill="#64748b" />
      <rect x="27" y="75.5" width="8" height="3.5" rx="1.5" fill="#64748b" />
      <rect x="148" y="75.5" width="8" height="3.5" rx="1.5" fill="#64748b" />

      {/* Main Bed Platform & Mattress */}
      <g filter={`url(#shadow-${uid})`}>
        {/* Steel Chassis Frame */}
        <rect
          x="19"
          y="22"
          width="145"
          height="52"
          rx="8"
          fill={`url(#frame-${uid})`}
        />

        {/* Sculpted Headboard (Left) */}
        <rect x="16" y="21" width="9" height="54" rx="4" fill="#334155" stroke="#1e293b" strokeWidth="1" />
        <rect x="18.5" y="27" width="3.5" height="42" rx="1.75" fill="#64748b" fillOpacity="0.45" />

        {/* Sculpted Footboard (Right) */}
        <rect x="159" y="23" width="7" height="50" rx="3.5" fill="#475569" stroke="#334155" strokeWidth="1" />

        {/* Contoured Medical Mattress */}
        <rect
          x="26"
          y="25"
          width="132"
          height="46"
          rx="5.5"
          fill={`url(#mattress-${uid})`}
          stroke="#cbd5e1"
          strokeWidth="1"
        />

        {/* Fowler / Electric Articulation Seam */}
        {isFowlerOrElectric && !isOccupied && (
          <line
            x1="68"
            y1="26"
            x2="68"
            y2="70"
            stroke="#cbd5e1"
            strokeWidth="0.9"
            strokeDasharray="2.5 2.5"
          />
        )}

        {/* Plump Hospital Pillow */}
        <rect
          x="31"
          y="30"
          width="24"
          height="36"
          rx="6"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth="1.1"
        />
        <path
          d="M36 35 C38 43, 38 53, 36 61"
          stroke="#e2e8f0"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* === STATE 1: VACANT (Freshly made white bed + crisp folded emerald foot-throw) === */}
        {isVacant && (
          <g>
            {/* Fresh crisp sheet crease */}
            <line x1="62" y1="26" x2="62" y2="70" stroke="#e2e8f0" strokeWidth="1" />
            {/* Folded hospital blanket neatly placed at the foot */}
            <rect x="114" y="25.5" width="43.5" height="45" rx="4.5" fill={blanketFill} fillOpacity="0.14" />
            <rect x="114" y="25.5" width="7" height="45" fill={blanketFill} fillOpacity="0.88" />
            <rect x="121" y="25.5" width="3" height="45" fill={blanketFoldFill} />
            {/* Clean check emblem subtle on mattress */}
            <circle cx="88" cy="48" r="7.5" fill="#10b981" fillOpacity="0.12" />
            <path
              d="M84.8 48.2 L87 50.4 L91.4 45.8"
              stroke="#059669"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* === STATE 2: OCCUPIED (Patient resting under tailored clinical blanket) === */}
        {isOccupied && (
          <g>
            {/* Subtle patient head resting comfortably on pillow */}
            <circle cx="44" cy="48" r="8.5" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1" />
            {/* Draped hospital blanket covering torso & legs */}
            <path
              d="M58 26 H153 C155.5 26 157.5 28 157.5 30.5 V65.5 C157.5 68 155.5 70 153 70 H58 C55.5 70 54 68 54 65.5 V30.5 C54 28 55.5 26 58 26 Z"
              fill={blanketFill}
              fillOpacity="0.9"
            />
            {/* Crisp white/tinted top sheet turn-down collar */}
            <rect x="54" y="26" width="9" height="44" rx="2" fill={blanketFoldFill} fillOpacity="0.92" />
            {/* Soft contour folds on blanket */}
            <path
              d="M72 36 C96 34, 122 36, 148 35"
              stroke="#ffffff"
              strokeOpacity="0.22"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M72 60 C96 62, 122 60, 148 61"
              stroke="#ffffff"
              strokeOpacity="0.18"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* === STATE 3: CLEANING / MAINTENANCE (Folded-back sheet corner + amber turnover cue) === */}
        {isCleaning && (
          <g>
            {/* Sanitization diagonal mattress pattern */}
            <rect x="60" y="26" width="97" height="44" rx="4" fill="#fef3c7" fillOpacity="0.45" />
            {/* Turned-back sheet triangle */}
            <path d="M110 26 L157 26 L157 62 Z" fill="#f59e0b" fillOpacity="0.22" />
            <path d="M110 26 L110 62 L157 62 Z" fill="#ffffff" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1" />
            {/* Amber turnover dot */}
            <circle cx="85" cy="48" r="7.5" fill="#f59e0b" fillOpacity="0.18" />
            <path
              d="M82 48 H88 M85 45 V51"
              stroke="#d97706"
              strokeWidth="1.6"
              strokeLinecap="round"
              transform="rotate(45 85 48)"
            />
          </g>
        )}

        {/* === STATE 4: RESERVED (Crisp white bed with sky-blue reservation ribbon) === */}
        {isReserved && (
          <g>
            <rect x="92" y="25.5" width="22" height="45" fill={blanketFill} fillOpacity="0.18" />
            <rect x="98" y="25.5" width="10" height="45" fill={blanketFill} fillOpacity="0.82" />
            <rect x="108" y="25.5" width="2.5" height="45" fill={blanketFoldFill} />
          </g>
        )}
      </g>

      {/* Collapsible Side Safety Rails (Top & Bottom) */}
      <g stroke={railStroke} strokeLinecap="round">
        {/* Top rail segments */}
        <line x1="34" y1="20.5" x2="82" y2="20.5" strokeWidth={isOccupied || isIcu ? '2.4' : '1.6'} />
        <line x1="94" y1="20.5" x2="146" y2="20.5" strokeWidth={isOccupied || isIcu ? '2.4' : '1.6'} />
        {/* Bottom rail segments */}
        <line x1="34" y1="75.5" x2="82" y2="75.5" strokeWidth={isOccupied || isIcu ? '2.4' : '1.6'} />
        <line x1="94" y1="75.5" x2="146" y2="75.5" strokeWidth={isOccupied || isIcu ? '2.4' : '1.6'} />
      </g>
    </svg>
  );
}
