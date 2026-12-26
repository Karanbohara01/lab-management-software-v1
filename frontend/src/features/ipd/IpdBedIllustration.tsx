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
 * Sculpted 3/4 perspective (2.5D) modern hospital bed illustration.
 * Clean enterprise product-illustration style: soft lighting gradients, beveled headboard/footboard,
 * plush contoured mattress & pillow, draped linen with realistic side-wall depth, brushed-steel
 * side safety rails, rolling casters, bedside cabinet, and contextual ICU monitor + IV stand.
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
  const showMonitor = isIcu || isCritical || isUrgent;
  const showIvPole = isIcu || isCritical || (isOccupied && hasOxygen);

  // Tailored clinical textile gradients (deep, refined, never neon)
  const duvetTop = isCritical
    ? '#e11d48'
    : isUrgent
    ? '#d97706'
    : isOccupied
    ? '#2563eb'
    : isReserved
    ? '#0284c7'
    : '#059669';

  const duvetMid = isCritical
    ? '#be123c'
    : isUrgent
    ? '#b45309'
    : isOccupied
    ? '#1d4ed8'
    : isReserved
    ? '#0369a1'
    : '#047857';

  const duvetSide = isCritical
    ? '#9f1239'
    : isUrgent
    ? '#92400e'
    : isOccupied
    ? '#1e3a8a'
    : isReserved
    ? '#075985'
    : '#065f46';

  const ecgStroke = isCritical ? '#fb7185' : isUrgent ? '#fbbf24' : '#34d399';

  return (
    <svg
      viewBox="0 0 240 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn(
        'select-none shrink-0',
        size === 'compact' ? 'h-[58px] w-[106px]' : 'h-[92px] w-[168px]',
        className,
      )}
    >
      <defs>
        {/* Soft ambient floor shadow */}
        <radialGradient id={`floor-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0f172a" stopOpacity="0.18" />
          <stop offset="68%" stopColor="#0f172a" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>

        {/* Brushed medical steel / slate frame */}
        <linearGradient id={`steel-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>

        {/* Modern hospital headboard wood-slate / titanium */}
        <linearGradient id={`headboard-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>

        {/* Crisp medical mattress top & side wall */}
        <linearGradient id={`mattressTop-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1f5f9" />
        </linearGradient>
        <linearGradient id={`mattressSide-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>

        {/* Sculpted pillow */}
        <linearGradient id={`pillow-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#dbe4ef" />
        </linearGradient>

        {/* Draped hospital duvet / runner */}
        <linearGradient id={`duvet-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={duvetTop} />
          <stop offset="100%" stopColor={duvetMid} />
        </linearGradient>

        {/* Monitor dark glass */}
        <linearGradient id={`screen-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>

        {/* Bedside cabinet */}
        <linearGradient id={`cabinet-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </linearGradient>
      </defs>

      {/* === 1. AMBIENT FLOOR SHADOW === */}
      <ellipse cx="122" cy="112" rx="92" ry="15" fill={`url(#floor-${uid})`} />

      {/* === 2. SUBTLE ARCHITECTURAL HEADWALL PANEL (BACK-LEFT) === */}
      <g opacity="0.9">
        <path
          d="M14 48 L92 14 L92 50 L14 84 Z"
          fill="#f1f5f9"
          stroke="#cbd5e1"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Recessed medical gas & power rail */}
        <path d="M22 57 L84 30" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" opacity="0.45" />
        {/* Medical gas outlets (O2 green, Air yellow, Vacuum blue) */}
        <circle cx="34" cy="51.5" r="2.3" fill={hasOxygen ? '#10b981' : '#94a3b8'} />
        <circle cx="43" cy="47.5" r="2" fill={hasOxygen ? '#f59e0b' : '#cbd5e1'} />
        <circle cx="52" cy="43.5" r="2" fill="#38bdf8" opacity={hasOxygen ? 0.9 : 0.4} />
      </g>

      {/* === 3. BEDSIDE NIGHTSTAND CABINET (BACK-LEFT CORNER) === */}
      <g>
        {/* Top surface */}
        <path d="M100 32 L124 22 L139 29 L115 39 Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" strokeLinejoin="round" />
        {/* Front face */}
        <path d="M115 39 L139 29 L139 58 L115 68 Z" fill={`url(#cabinet-${uid})`} stroke="#cbd5e1" strokeWidth="1" strokeLinejoin="round" />
        {/* Drawer line + handle */}
        <path d="M117 50 L137 41.5" stroke="#cbd5e1" strokeWidth="1" />
        <path d="M124 42.5 L130 40" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
        {/* Left face */}
        <path d="M100 32 L115 39 L115 68 L100 61 Z" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" strokeLinejoin="round" />
      </g>

      {/* === 4. CONTEXTUAL BEDSIDE ICU VITAL MONITOR (ON CABINET / WALL ARM) === */}
      {showMonitor && (
        <g>
          {/* Stand neck */}
          <path d="M119 29 V22" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
          {/* Monitor bezel */}
          <rect
            x="101"
            y="3"
            width="40"
            height="22"
            rx="4"
            fill={`url(#screen-${uid})`}
            stroke="#475569"
            strokeWidth="1.2"
          />
          {/* Subtle glass reflection */}
          <path d="M103 5 H122 L115 11 H103 Z" fill="#ffffff" fillOpacity="0.06" />
          {/* ECG waveform */}
          <path
            d={
              isOccupied
                ? 'M105 14 H111 L113.5 8.5 L116.5 19 L119.5 11.5 L122 14 H129 L131 11 L133.5 16 L136 14 H138'
                : 'M105 14 H137'
            }
            stroke={isOccupied ? ecgStroke : '#475569'}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Status LED */}
          <circle cx="136.5" cy="7.5" r="1.6" fill={isOccupied ? ecgStroke : '#64748b'} />
        </g>
      )}

      {/* === 5. SLEEK IV POLE WITH FLUID BAG (ICU / CRITICAL / OXYGEN OCCUPIED) === */}
      {showIvPole && (
        <g>
          {/* Vertical stainless pole */}
          <line x1="154" y1="12" x2="154" y2="66" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
          {/* Top hook crossbar */}
          <path d="M148 13 Q154 10 160 13" stroke="#64748b" strokeWidth="1.6" strokeLinecap="round" />
          {/* Translucent saline IV bag */}
          <rect x="156.5" y="15" width="7.5" height="12" rx="2.5" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1" />
          <rect x="157.5" y="20" width="5.5" height="6" rx="1.5" fill="#38bdf8" fillOpacity="0.55" />
          {/* Drip line */}
          <path d="M160 27 C160 36, 152 42, 146 47" stroke="#7dd3fc" strokeWidth="0.9" strokeDasharray="2 1.5" />
        </g>
      )}

      {/* === 6. UNDERCARRIAGE, LIFT COLUMNS & ROLLING HOSPITAL CASTERS === */}
      <g>
        {/* Lower steel scissor chassis */}
        <path d="M60 92 L124 66 L190 92 L126 118 Z" fill="#334155" fillOpacity="0.16" />
        {/* 4 Legs + Rolling Dual-Wheel Casters */}
        {[
          { x: 46, y: 94 },
          { x: 118, y: 116 },
          { x: 196, y: 88 },
          { x: 124, y: 69 },
        ].map((wheel, idx) => (
          <g key={idx}>
            <line x1={wheel.x} y1={wheel.y - 10} x2={wheel.x} y2={wheel.y} stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx={wheel.x} cy={wheel.y + 1.5} r="4" fill="#1e293b" />
            <circle cx={wheel.x} cy={wheel.y + 1.5} r="1.6" fill="#94a3b8" />
          </g>
        ))}
      </g>

      {/* === 7. SCULPTED HEADBOARD (LEFT-BACK 3/4 ANGLE) === */}
      <g>
        <path
          d="M34 62 C34 56 37 52 42 50 L96 28 C101 26 105 29 105 35 V66 L34 94 Z"
          fill={`url(#headboard-${uid})`}
          stroke="#1e293b"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Brushed accent inlay on headboard */}
        <path
          d="M42 56 L96 34"
          stroke="#94a3b8"
          strokeOpacity="0.4"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* === 8. BED DECK & 3D CONTOURED MATTRESS === */}
      <g>
        {/* Steel bed deck trim */}
        <path
          d="M38 82 L106 54 L204 82 L136 112 Z"
          fill="#475569"
          stroke="#334155"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Deck front-left depth */}
        <path d="M38 82 L136 112 V117 L38 87 Z" fill="#334155" />
        {/* Deck front-right depth */}
        <path d="M136 112 L204 82 V87 L136 117 Z" fill="#1e293b" />

        {/* Mattress Left-Front Side Wall */}
        <path
          d="M42 70 L136 99 V110 L42 81 Z"
          fill={`url(#mattressSide-${uid})`}
          stroke="#cbd5e1"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* Mattress Right-Front Side Wall */}
        <path
          d="M136 99 L200 71 V82 L136 110 Z"
          fill="#cbd5e1"
          stroke="#94a3b8"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* Mattress Crisp Top Surface */}
        <path
          d="M42 70 L106 43 L200 71 L136 99 Z"
          fill={`url(#mattressTop-${uid})`}
          stroke="#cbd5e1"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>

      {/* === 9. SCULPTED 3D HOSPITAL PILLOW === */}
      <g>
        <path
          d="M54 67 C52 63 56 58 63 55 L92 43 C99 40 106 42 110 46 L114 52 C116 56 112 61 105 64 L76 76 C69 79 60 77 56 72 Z"
          fill={`url(#pillow-${uid})`}
          stroke="#cbd5e1"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Pillow soft highlight crease */}
        <path
          d="M65 60 Q85 52 103 48"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.9"
        />
      </g>

      {/* === 10. STATE-SPECIFIC LINENS, PATIENT CONTOUR & BLANKETS === */}
      {/* STATE A: VACANT (Fresh crisp white sheet + sculpted emerald folded runner at the foot) */}
      {isVacant && (
        <g>
          {/* Crisp folded sheet line */}
          <path d="M84 82 L147 55" stroke="#e2e8f0" strokeWidth="1.2" />
          {/* Folded hospital runner across foot third (top surface) */}
          <path
            d="M110 91 L173 63 L199 71 L136 99 Z"
            fill={`url(#duvet-${uid})`}
          />
          {/* Runner cascading down front-left edge */}
          <path
            d="M110 91 L136 99 V111 L110 103 Z"
            fill={duvetSide}
          />
          {/* Runner cascading down front-right edge */}
          <path
            d="M136 99 L199 71 V83 L136 111 Z"
            fill={duvetMid}
          />
          {/* Crisp white piping trim on runner */}
          <path d="M113 90 L175 63.5" stroke="#a7f3d0" strokeWidth="2.2" strokeLinecap="round" />
          {/* Subtle sanitized emerald check seal on crisp white sheet */}
          <circle cx="114" cy="70" r="8" fill="#10b981" fillOpacity="0.14" />
          <path
            d="M110.5 70.2 L113 72.8 L117.8 67.6"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* STATE B: OCCUPIED (Resting patient silhouette + tailored draped duvet cascading over mattress) */}
      {isOccupied && (
        <g>
          {/* Calm resting patient head on pillow */}
          <ellipse cx="86" cy="57" rx="10" ry="7.5" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1" />
          <ellipse cx="84" cy="55.5" rx="4" ry="2.5" fill="#e2e8f0" opacity="0.7" />

          {/* Crisp white turned-down top sheet cuff */}
          <path
            d="M78 78 C96 68 118 59 138 52 L146 55 C126 62 104 71 86 81 Z"
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth="0.9"
          />

          {/* Sculpted 3D draped hospital duvet covering torso & legs */}
          <path
            d="M84 80 C104 70 124 60 144 54 L200 71 L136 99 Z"
            fill={`url(#duvet-${uid})`}
          />
          {/* Subtle volume highlight along duvet ridge */}
          <path
            d="M104 79 C125 71 146 65 170 67"
            stroke="#ffffff"
            strokeOpacity="0.24"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Duvet draping over front-left side */}
          <path
            d="M84 80 L136 99 V111 L84 93 Z"
            fill={duvetSide}
          />
          {/* Duvet draping over front-right side */}
          <path
            d="M136 99 L200 71 V83 L136 111 Z"
            fill={duvetMid}
          />
        </g>
      )}

      {/* STATE C: CLEANING / TURNOVER (Turned-back diagonal linen + amber sanitization cue) */}
      {isCleaning && (
        <g>
          {/* Sanitization stripe accent across exposed mattress */}
          <path d="M84 83 L148 56 L198 71 L136 99 Z" fill="#fef3c7" fillOpacity="0.65" />
          {/* Turned-back corner fold of white linen */}
          <path
            d="M126 65 L196 71 L136 99 Z"
            fill="#ffffff"
            stroke="#f59e0b"
            strokeOpacity="0.55"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M126 65 L144 79 L196 71 Z"
            fill="#f59e0b"
            fillOpacity="0.22"
          />
          {/* Amber turnover emblem */}
          <circle cx="115" cy="75" r="8" fill="#f59e0b" fillOpacity="0.2" />
          <path
            d="M111.5 75 H118.5 M115 71.5 V78.5"
            stroke="#d97706"
            strokeWidth="1.8"
            strokeLinecap="round"
            transform="rotate(45 115 75)"
          />
        </g>
      )}

      {/* STATE D: RESERVED (Clean white bed with sky-blue reservation ribbon across center) */}
      {isReserved && (
        <g>
          <path d="M98 87 L161 60 L178 65 L115 92 Z" fill={`url(#duvet-${uid})`} />
          <path d="M98 87 L115 92 V104 L98 99 Z" fill={duvetSide} />
          <path d="M101 86 L163 59.5" stroke="#bae6fd" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {/* === 11. BRUSHED-STEEL COLLAPSIBLE SIDE SAFETY RAIL (FRONT-LEFT) === */}
      <g>
        {isOccupied || isIcu ? (
          /* Raised protective side rail with sleek vertical balusters */
          <g stroke={`url(#steel-${uid})`} strokeLinecap="round">
            <path d="M58 68 L112 85" strokeWidth="2.8" />
            <path d="M58 76 L112 93" strokeWidth="1.8" />
            <line x1="66" y1="71" x2="66" y2="83" strokeWidth="2" />
            <line x1="85" y1="77" x2="85" y2="89" strokeWidth="2" />
            <line x1="104" y1="83" x2="104" y2="95" strokeWidth="2" />
          </g>
        ) : (
          /* Lowered flush side rail on vacant / cleaning bed */
          <g stroke="#94a3b8" strokeLinecap="round" opacity="0.75">
            <path d="M58 84 L112 101" strokeWidth="2.2" />
            <line x1="68" y1="87" x2="68" y2="92" strokeWidth="1.8" />
            <line x1="102" y1="98" x2="102" y2="103" strokeWidth="1.8" />
          </g>
        )}
      </g>

      {/* === 12. SCULPTED FOOTBOARD (FRONT-RIGHT) === */}
      <g>
        <path
          d="M135 97 C135 93 138 90 142 88 L198 64 C202 62 206 65 206 69 V86 L135 117 Z"
          fill={`url(#headboard-${uid})`}
          stroke="#1e293b"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Footboard brushed aluminum top grip rail */}
        <path
          d="M142 93 L199 68.5"
          stroke="#cbd5e1"
          strokeOpacity="0.45"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
