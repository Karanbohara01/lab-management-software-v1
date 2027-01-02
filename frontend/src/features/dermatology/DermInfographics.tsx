import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { FitzpatrickOption } from './dermPresets';

export const FITZPATRICK_PORTRAITS: Record<string, string> = {
  TYPE_I: '/derm-infographics/fitz-1.jpg',
  TYPE_II: '/derm-infographics/fitz-2.jpg',
  TYPE_III: '/derm-infographics/fitz-3.jpg',
  TYPE_IV: '/derm-infographics/fitz-4.jpg',
  TYPE_V: '/derm-infographics/fitz-5.jpg',
  TYPE_VI: '/derm-infographics/fitz-6.jpg',
};

export interface ScalpStageOption {
  id: string;
  label: string;
  sublabel: string;
  graftEstimate: string;
  gender: 'male' | 'female';
  kind: 'normal' | 'nw2' | 'nw3' | 'nw4' | 'nw56' | 'lw1' | 'lw2';
}

export const SCALP_STAGES: ScalpStageOption[] = [
  { id: 'Normal scalp', label: 'Normal', sublabel: 'Full density', graftEstimate: '0 grafts', gender: 'male', kind: 'normal' },
  { id: 'Norwood II', label: 'Norwood II', sublabel: 'Mild temple', graftEstimate: '800–1,200 g', gender: 'male', kind: 'nw2' },
  { id: 'Norwood III', label: 'Norwood III', sublabel: 'Deep temple', graftEstimate: '1,500–2,200 g', gender: 'male', kind: 'nw3' },
  { id: 'Norwood IV', label: 'Norwood IV', sublabel: 'Front + crown', graftEstimate: '2,200–3,000 g', gender: 'male', kind: 'nw4' },
  { id: 'Norwood V–VI', label: 'Norwood V–VI', sublabel: 'Extensive loss', graftEstimate: '3,200–4,500 g', gender: 'male', kind: 'nw56' },
  { id: 'Ludwig I', label: 'Ludwig I', sublabel: 'Mild part line', graftEstimate: '1,000–1,500 g', gender: 'female', kind: 'lw1' },
  { id: 'Ludwig II', label: 'Ludwig II', sublabel: 'Diffuse crown', graftEstimate: '1,800–2,600 g', gender: 'female', kind: 'lw2' },
];

/**
 * Splits a comma-separated clinical field, toggles `item` on/off (case-insensitive match),
 * and rejoins cleanly without duplicate entries or trailing commas.
 */
export function toggleCsvValue(current: string, item: string): string {
  const tokens = current
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const idx = tokens.findIndex((s) => s.toLowerCase() === item.toLowerCase());
  if (idx >= 0) {
    tokens.splice(idx, 1);
  } else {
    tokens.push(item);
  }
  return tokens.join(', ');
}

export function hasCsvValue(current: string, item: string): boolean {
  return current
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .includes(item.toLowerCase());
}

/**
 * Realistic clinical face-portrait selector for Fitzpatrick Skin Phototypes I–VI.
 * Clicking an already-selected card unselects it cleanly.
 */
export function FitzpatrickFacePicker({
  options,
  value,
  onChange,
  compact = false,
}: {
  options: FitzpatrickOption[];
  value: string;
  onChange: (next: string) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'grid gap-2',
        compact ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
      )}
    >
      {options.map((f) => {
        const selected = value === f.value;
        const portrait = FITZPATRICK_PORTRAITS[f.value];
        return (
          <button
            key={f.value}
            type="button"
            aria-pressed={selected}
            title={selected ? `${f.label} — click to unselect` : `${f.label} — ${f.description}`}
            onClick={() => onChange(selected ? '' : f.value)}
            className={cn(
              'group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all',
              selected
                ? 'border-primary bg-primary/8 ring-2 ring-primary/35'
                : 'border-border bg-surface hover:border-primary/45',
            )}
          >
            <div className={cn('relative w-full overflow-hidden bg-surface-muted', compact ? 'aspect-square' : 'aspect-[4/3.6]')}>
              {portrait ? (
                <img
                  src={portrait}
                  alt={`Fitzpatrick Type ${f.shortLabel}`}
                  loading="lazy"
                  className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="h-full w-full" style={{ backgroundColor: f.swatch }} />
              )}
              {selected && (
                <span
                  className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm"
                  aria-hidden
                >
                  <Check className="h-3 w-3 group-hover:hidden" />
                  <X className="hidden h-3 w-3 group-hover:block" />
                </span>
              )}
              <span
                className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/60"
                  style={{ backgroundColor: f.swatch }}
                />
                Type {f.shortLabel}
              </span>
            </div>
            {!compact && (
              <div className="flex-1 p-2">
                <span className="block text-[10px] leading-snug text-muted">{f.description}</span>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Refined anatomical clinical face + hairline/scalp illustration for Norwood & Ludwig grading.
 * Renders a realistic shaded human face (male for Norwood, female for Ludwig) with clear
 * forehead hairline recession and subtle crown thinning indicators.
 */
function ClinicalScalpFace({ kind, gender, idSuffix }: { kind: ScalpStageOption['kind']; gender: 'male' | 'female'; idSuffix: string }) {
  const skinGrad = `skin-${idSuffix}`;
  const hairGrad = `hair-${idSuffix}`;
  const crownGrad = `crown-${idSuffix}`;

  const isFemale = gender === 'female';

  return (
    <svg viewBox="0 0 112 112" className="h-24 w-24 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={skinGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8c3a8" />
          <stop offset="55%" stopColor="#dfb293" />
          <stop offset="100%" stopColor="#cda080" />
        </linearGradient>
        <linearGradient id={hairGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="50%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <radialGradient id={crownGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e5be9f" stopOpacity="0.95" />
          <stop offset="65%" stopColor="#d9ad8c" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#1e293b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft clinical studio backdrop */}
      <rect x="0" y="0" width="112" height="112" rx="12" fill="#e2e8f0" />

      {/* Back hair layer for female Ludwig portraits */}
      {isFemale && (
        <path
          d="M27 42 C24 62, 23 82, 27 104 L85 104 C89 82, 88 62, 85 42 C82 22, 72 13, 56 13 C40 13, 30 22, 27 42 Z"
          fill={`url(#${hairGrad})`}
        />
      )}

      {/* Shoulders & clinical collar */}
      <path d="M22 112 C26 97, 38 92, 56 92 C74 92, 86 97, 90 112 Z" fill="#475569" />
      <path d="M44 92 L56 101 L68 92" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />

      {/* Neck */}
      <path d="M46 79 L46 95 C50 98, 62 98, 66 95 L66 79 Z" fill="#cfa282" />
      <path d="M47 82 Q56 88 65 82" fill="none" stroke="#b98b6c" strokeWidth="1.2" opacity="0.6" />

      {/* Ears */}
      <ellipse cx="32" cy="59" rx="3.8" ry="6.8" fill="#d9ad8c" stroke="#b88a6b" strokeWidth="0.9" />
      <ellipse cx="80" cy="59" rx="3.8" ry="6.8" fill="#d9ad8c" stroke="#b88a6b" strokeWidth="0.9" />

      {/* Head & face silhouette (tilted slightly forward so top hairline & crown are clearly readable) */}
      <path
        d={
          isFemale
            ? 'M33 49 C33 27, 42 16, 56 16 C70 16, 79 27, 79 49 C79 67, 70 84, 56 85 C42 84, 33 67, 33 49 Z'
            : 'M32 48 C32 25, 42 15, 56 15 C70 15, 80 25, 80 48 C80 65, 72 82, 62 85 L50 85 C40 82, 32 65, 32 48 Z'
        }
        fill={`url(#${skinGrad})`}
        stroke="#b88a6b"
        strokeWidth="0.9"
      />

      {/* Facial features — clean medical textbook line art */}
      {/* Eyebrows */}
      <path d="M39 54 Q44.5 51.5 50 53.5" fill="none" stroke="#334155" strokeWidth={isFemale ? '1.3' : '1.9'} strokeLinecap="round" />
      <path d="M62 53.5 Q67.5 51.5 73 54" fill="none" stroke="#334155" strokeWidth={isFemale ? '1.3' : '1.9'} strokeLinecap="round" />

      {/* Eyes */}
      <ellipse cx="44.5" cy="58.5" rx="3.1" ry="1.8" fill="#ffffff" />
      <circle cx="44.5" cy="58.5" r="1.4" fill="#1e293b" />
      <path d="M40.8 58.2 Q44.5 55.6 48.2 58.2" fill="none" stroke="#1e293b" strokeWidth="1.1" strokeLinecap="round" />

      <ellipse cx="67.5" cy="58.5" rx="3.1" ry="1.8" fill="#ffffff" />
      <circle cx="67.5" cy="58.5" r="1.4" fill="#1e293b" />
      <path d="M63.8 58.2 Q67.5 55.6 71.2 58.2" fill="none" stroke="#1e293b" strokeWidth="1.1" strokeLinecap="round" />

      {/* Nose */}
      <path d="M56 56 L54.5 67 Q56 68.5 58 67" fill="none" stroke="#a6795c" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />

      {/* Lips */}
      <path d="M49.5 74.5 Q56 76.8 62.5 74.5" fill="none" stroke="#9f6356" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M50.5 74.5 Q56 72.8 61.5 74.5" fill="none" stroke="#b57467" strokeWidth="1.0" strokeLinecap="round" />

      {/* Hair & Hairline Stage Overlay */}
      {kind === 'normal' && (
        <path
          d="M31 51 C30 34, 34 14, 56 13 C78 14, 82 34, 81 51 C79 44, 77 39, 74 37 C68 35, 62 35, 56 35 C50 35, 44 35, 38 37 C35 39, 33 44, 31 51 Z"
          fill={`url(#${hairGrad})`}
        />
      )}

      {kind === 'nw2' && (
        <path
          d="M31 51 C30 35, 35 14, 56 13 C77 14, 82 35, 81 51 C79 45, 77 41, 74 40 C72 34, 67 31, 63 34 C60 36, 58 37, 56 37 C54 37, 52 36, 49 34 C45 31, 40 34, 38 40 C35 41, 33 45, 31 51 Z"
          fill={`url(#${hairGrad})`}
        />
      )}

      {kind === 'nw3' && (
        <path
          d="M31 52 C30 38, 36 15, 56 14 C76 15, 82 38, 81 52 C79 46, 77 43, 75 42 C75 33, 69 25, 63 32 C60 36, 58 38, 56 38 C54 38, 52 36, 49 32 C43 25, 37 33, 37 42 C35 43, 33 46, 31 52 Z"
          fill={`url(#${hairGrad})`}
        />
      )}

      {kind === 'nw4' && (
        <>
          <path
            d="M31 52 C30 40, 36 16, 56 15 C76 16, 82 40, 81 52 C79 46, 77 43, 75 42 C75 32, 70 23, 63 29 C60 33, 58 35, 56 35 C54 35, 52 33, 49 29 C42 23, 37 32, 37 42 C35 43, 33 46, 31 52 Z"
            fill={`url(#${hairGrad})`}
          />
          {/* Distinct vertex / crown balding patch visible at top */}
          <ellipse cx="56" cy="20" rx="10" ry="4.5" fill={`url(#${crownGrad})`} />
        </>
      )}

      {kind === 'nw56' && (
        <>
          {/* Horseshoe side fringes only — smooth bald top & crown */}
          <path
            d="M31 53 C30 44, 31 35, 35 31 C36 37, 36 44, 34 51 Z"
            fill={`url(#${hairGrad})`}
          />
          <path
            d="M81 53 C82 44, 81 35, 77 31 C76 37, 76 44, 78 51 Z"
            fill={`url(#${hairGrad})`}
          />
          {/* Soft forehead highlight showing smooth scalp */}
          <ellipse cx="56" cy="27" rx="13" ry="6" fill="#f3d5bd" opacity="0.45" />
        </>
      )}

      {kind === 'lw1' && (
        <>
          <path
            d="M29 53 C28 33, 36 14, 56 14 C76 14, 84 33, 83 53 C80 43, 75 36, 68 35 C63 34, 59 35, 56 37 C53 35, 49 34, 44 35 C37 36, 32 43, 29 53 Z"
            fill={`url(#${hairGrad})`}
          />
          {/* Mild widened central part line */}
          <ellipse cx="56" cy="24" rx="2.3" ry="9.5" fill="#e5be9f" opacity="0.95" />
        </>
      )}

      {kind === 'lw2' && (
        <>
          <path
            d="M29 53 C28 33, 36 14, 56 14 C76 14, 84 33, 83 53 C80 43, 75 36, 68 35 C63 34, 59 35, 56 37 C53 35, 49 34, 44 35 C37 36, 32 43, 29 53 Z"
            fill={`url(#${hairGrad})`}
          />
          {/* Broader diffuse central thinning across top crown */}
          <ellipse cx="56" cy="24" rx="7.2" ry="9.5" fill={`url(#${crownGrad})`} />
          <ellipse cx="56" cy="24" rx="4.2" ry="8.5" fill="#e5be9f" opacity="0.72" />
        </>
      )}
    </svg>
  );
}

export function NorwoodLudwigPicker({
  value,
  onToggle,
}: {
  value: string;
  onToggle: (stage: ScalpStageOption) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {SCALP_STAGES.map((stage) => {
        const active = hasCsvValue(value, stage.id);
        return (
          <button
            key={stage.id}
            type="button"
            aria-pressed={active}
            title={active ? `${stage.label} — click to unselect` : `${stage.label} (${stage.graftEstimate})`}
            onClick={() => onToggle(stage)}
            className={cn(
              'group relative flex flex-col items-center rounded-xl border p-2 text-center transition-all',
              active
                ? 'border-primary bg-primary/8 text-foreground ring-2 ring-primary/35'
                : 'border-border bg-surface text-muted hover:border-primary/45',
            )}
          >
            {active && (
              <span
                className="absolute right-1.5 top-1.5 inline-flex h-4.5 w-4.5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs"
                aria-hidden
              >
                <Check className="h-2.5 w-2.5 group-hover:hidden" />
                <X className="hidden h-2.5 w-2.5 group-hover:block" />
              </span>
            )}
            <ClinicalScalpFace kind={stage.kind} gender={stage.gender} idSuffix={stage.kind} />
            <span className="mt-1.5 text-[11px] font-semibold leading-tight text-foreground">{stage.label}</span>
            <span className="text-[10px] leading-tight text-muted">{stage.sublabel}</span>
            <span className="mt-0.5 font-mono text-[10px] font-medium text-primary tabular-nums">{stage.graftEstimate}</span>
          </button>
        );
      })}
    </div>
  );
}

interface FacialZoneDef {
  id: string;
  label: string;
  shortLabel: string;
  region: 'Upper' | 'Mid' | 'Lower';
  shapes: Array<
    | { type: 'path'; d: string }
    | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  >;
}

export const FACIAL_ZONES: FacialZoneDef[] = [
  {
    id: 'Forehead',
    label: 'Forehead',
    shortLabel: 'Forehead',
    region: 'Upper',
    shapes: [{ type: 'path', d: 'M112 88 C116 68, 134 58, 160 58 C186 58, 204 68, 208 88 C196 98, 180 100, 160 100 C140 100, 124 98, 112 88 Z' }],
  },
  {
    id: 'Glabella',
    label: 'Glabella',
    shortLabel: 'Glabella',
    region: 'Upper',
    shapes: [{ type: 'path', d: 'M146 102 L174 102 L170 126 L150 126 Z' }],
  },
  {
    id: 'Temples',
    label: 'Temples',
    shortLabel: 'Temples',
    region: 'Upper',
    shapes: [
      { type: 'ellipse', cx: 99, cy: 112, rx: 12, ry: 18 },
      { type: 'ellipse', cx: 221, cy: 112, rx: 12, ry: 18 },
    ],
  },
  {
    id: 'Periorbital / Under-eye',
    label: 'Periorbital',
    shortLabel: 'Under-eye',
    region: 'Mid',
    shapes: [
      { type: 'ellipse', cx: 126, cy: 144, rx: 18, ry: 9 },
      { type: 'ellipse', cx: 194, cy: 144, rx: 18, ry: 9 },
    ],
  },
  {
    id: 'Nose / Nasal bridge',
    label: 'Nose',
    shortLabel: 'Nose',
    region: 'Mid',
    shapes: [{ type: 'path', d: 'M152 128 L168 128 L174 176 Q160 184 146 176 Z' }],
  },
  {
    id: 'Bilateral malar cheeks',
    label: 'Malar Cheeks',
    shortLabel: 'Cheeks',
    region: 'Mid',
    shapes: [
      { type: 'ellipse', cx: 118, cy: 174, rx: 22, ry: 19 },
      { type: 'ellipse', cx: 202, cy: 174, rx: 22, ry: 19 },
    ],
  },
  {
    id: 'Perioral',
    label: 'Perioral',
    shortLabel: 'Perioral',
    region: 'Lower',
    shapes: [{ type: 'ellipse', cx: 160, cy: 206, rx: 28, ry: 15 }],
  },
  {
    id: 'Chin',
    label: 'Chin',
    shortLabel: 'Chin',
    region: 'Lower',
    shapes: [{ type: 'ellipse', cx: 160, cy: 238, rx: 22, ry: 13 }],
  },
  {
    id: 'Jawline',
    label: 'Jawline',
    shortLabel: 'Jawline',
    region: 'Lower',
    shapes: [
      { type: 'path', d: 'M98 198 C102 220, 114 236, 134 246 L138 232 C122 224, 114 212, 110 196 Z' },
      { type: 'path', d: 'M222 198 C218 220, 206 236, 186 246 L182 232 C198 224, 206 212, 210 196 Z' },
    ],
  },
  {
    id: 'Anterior neck',
    label: 'Neck',
    shortLabel: 'Neck',
    region: 'Lower',
    shapes: [{ type: 'path', d: 'M126 262 Q160 272 194 262 L202 302 Q160 310 118 302 Z' }],
  },
];

const BODY_EXTRA_LOCATIONS = [
  'Full face',
  'Frontal / crown scalp',
  'Upper back & chest',
  'Extensor elbows / knees',
  'Flexural folds',
  'Underarms / body',
];

/**
 * Interactive Dermatology Facial Zone Map overlaid directly onto the clinical Fitzpatrick
 * studio face portrait. Clicking any zone on the face or in the side checklist toggles it on/off.
 */
export function FacialZoneMap({
  value,
  fitzpatrickType,
  onToggleZone,
  onClear,
}: {
  value: string;
  fitzpatrickType?: string;
  onToggleZone: (zoneId: string) => void;
  onClear: () => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const portraitSrc = (fitzpatrickType && FITZPATRICK_PORTRAITS[fitzpatrickType]) || FITZPATRICK_PORTRAITS.TYPE_IV;
  const hoveredZone = FACIAL_ZONES.find((z) => z.id === hoveredId) ?? null;
  const selectedCount = FACIAL_ZONES.filter((z) => hasCsvValue(value, z.id)).length;

  return (
    <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {/* Interactive Face Canvas */}
        <div className="relative mx-auto w-full max-w-[230px] shrink-0 overflow-hidden rounded-xl border border-border bg-surface shadow-xs sm:mx-0">
          <img
            src={portraitSrc}
            alt="Clinical facial zone map"
            className="block aspect-square w-full select-none object-cover object-top"
            draggable={false}
          />
          <svg
            viewBox="0 0 320 320"
            className="absolute inset-0 h-full w-full"
            role="group"
            aria-label="Interactive facial anatomy zones"
          >
            {FACIAL_ZONES.map((zone) => {
              const active = hasCsvValue(value, zone.id);
              const hovered = hoveredId === zone.id;
              const fill = active
                ? 'rgba(59, 130, 246, 0.36)'
                : hovered
                  ? 'rgba(59, 130, 246, 0.22)'
                  : 'rgba(15, 23, 42, 0.04)';
              const stroke = active
                ? '#2563eb'
                : hovered
                  ? '#60a5fa'
                  : 'rgba(255, 255, 255, 0.55)';
              return (
                <g
                  key={zone.id}
                  onClick={() => onToggleZone(zone.id)}
                  onMouseEnter={() => setHoveredId(zone.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === zone.id ? null : prev))}
                  className="cursor-pointer transition-all"
                  role="button"
                  tabIndex={0}
                  aria-label={`${zone.label} (${active ? 'selected, click to remove' : 'click to select'})`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onToggleZone(zone.id);
                    }
                  }}
                >
                  {zone.shapes.map((s, idx) =>
                    s.type === 'path' ? (
                      <path
                        key={idx}
                        d={s.d}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={active ? 2 : 1.2}
                        strokeDasharray={active ? undefined : '3 2'}
                      />
                    ) : (
                      <ellipse
                        key={idx}
                        cx={s.cx}
                        cy={s.cy}
                        rx={s.rx}
                        ry={s.ry}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={active ? 2 : 1.2}
                        strokeDasharray={active ? undefined : '3 2'}
                      />
                    ),
                  )}
                </g>
              );
            })}
          </svg>

          {/* Bottom Live Hover / Selection Readout */}
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between rounded-lg bg-black/70 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-xs">
            <span className="truncate">
              {hoveredZone
                ? `${hasCsvValue(value, hoveredZone.id) ? 'Remove' : 'Select'}: ${hoveredZone.label}`
                : selectedCount > 0
                  ? `${selectedCount} facial zone${selectedCount > 1 ? 's' : ''} marked`
                  : 'Click face zones to mark'}
            </span>
          </div>
        </div>

        {/* Right Side: Clickable Facial Zones + Body Extras */}
        <div className="flex-1 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-foreground">
              Facial Zones {selectedCount > 0 && <span className="text-primary">({selectedCount})</span>}
            </span>
            {value.trim() && (
              <button
                type="button"
                onClick={onClear}
                className="rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted hover:text-foreground transition-colors"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FACIAL_ZONES.map((zone) => {
              const active = hasCsvValue(value, zone.id);
              return (
                <button
                  key={zone.id}
                  type="button"
                  aria-pressed={active}
                  onMouseEnter={() => setHoveredId(zone.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === zone.id ? null : prev))}
                  onClick={() => onToggleZone(zone.id)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary/12 text-primary'
                      : 'border-border bg-surface text-muted hover:border-primary/45 hover:text-foreground',
                  )}
                >
                  <span>{zone.shortLabel}</span>
                  {active && <X className="h-3 w-3" aria-hidden />}
                </button>
              );
            })}
          </div>

          <div className="border-t border-border/70 pt-2">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Other Body Regions
            </div>
            <div className="flex flex-wrap gap-1">
              {BODY_EXTRA_LOCATIONS.map((chip) => {
                const active = hasCsvValue(value, chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleZone(chip)}
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-surface text-muted hover:border-primary/40 hover:text-foreground',
                    )}
                  >
                    {active ? `× ${chip}` : `+ ${chip}`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface IgaAcneGrade {
  grade: number;
  tag: string;
  label: string;
  summary: string;
  guidance: string;
  dots: Array<{ cx: number; cy: number; r: number; kind: 'comedone' | 'papule' | 'nodule' }>;
}

export const IGA_ACNE_GRADES: IgaAcneGrade[] = [
  {
    grade: 0,
    tag: 'IGA 0 (Clear)',
    label: 'Clear',
    summary: 'No inflammatory or non-inflammatory lesions',
    guidance: 'Maintenance gentle cleanser + SPF 50+.',
    dots: [],
  },
  {
    grade: 1,
    tag: 'IGA 1 (Almost Clear)',
    label: 'Almost Clear',
    summary: 'Rare non-inflammatory comedones; ≤1 small papule',
    guidance: 'Topical retinoid (Adapalene 0.1%) at night.',
    dots: [
      { cx: 34, cy: 30, r: 1.8, kind: 'comedone' },
      { cx: 54, cy: 38, r: 1.6, kind: 'comedone' },
    ],
  },
  {
    grade: 2,
    tag: 'IGA 2 (Mild)',
    label: 'Mild',
    summary: 'Several comedones & few papules/pustules; no nodules',
    guidance: 'Adapalene 0.1% + Benzoyl Peroxide 2.5% or Clindamycin.',
    dots: [
      { cx: 28, cy: 26, r: 1.8, kind: 'comedone' },
      { cx: 42, cy: 22, r: 2.3, kind: 'papule' },
      { cx: 56, cy: 30, r: 1.8, kind: 'comedone' },
      { cx: 36, cy: 40, r: 2.4, kind: 'papule' },
      { cx: 50, cy: 44, r: 1.7, kind: 'comedone' },
    ],
  },
  {
    grade: 3,
    tag: 'IGA 3 (Moderate)',
    label: 'Moderate',
    summary: 'Many comedones, multiple papules/pustules; ≤1 small nodule',
    guidance: 'Topical combo + oral Doxycycline 100mg (6–12 wks).',
    dots: [
      { cx: 24, cy: 22, r: 2.3, kind: 'papule' },
      { cx: 36, cy: 19, r: 1.8, kind: 'comedone' },
      { cx: 48, cy: 24, r: 2.6, kind: 'papule' },
      { cx: 60, cy: 20, r: 1.8, kind: 'comedone' },
      { cx: 30, cy: 34, r: 2.5, kind: 'papule' },
      { cx: 45, cy: 36, r: 3.4, kind: 'nodule' },
      { cx: 58, cy: 35, r: 2.4, kind: 'papule' },
      { cx: 38, cy: 46, r: 2.2, kind: 'papule' },
      { cx: 52, cy: 46, r: 1.9, kind: 'comedone' },
    ],
  },
  {
    grade: 4,
    tag: 'IGA 4 (Severe)',
    label: 'Severe',
    summary: 'Widespread papules/pustules + multiple nodules/cysts',
    guidance: 'Evaluate for oral Isotretinoin (baseline LFT + lipids).',
    dots: [
      { cx: 22, cy: 20, r: 2.6, kind: 'papule' },
      { cx: 34, cy: 18, r: 3.6, kind: 'nodule' },
      { cx: 48, cy: 20, r: 2.6, kind: 'papule' },
      { cx: 62, cy: 22, r: 3.5, kind: 'nodule' },
      { cx: 26, cy: 32, r: 3.4, kind: 'nodule' },
      { cx: 40, cy: 30, r: 2.7, kind: 'papule' },
      { cx: 54, cy: 32, r: 3.8, kind: 'nodule' },
      { cx: 24, cy: 44, r: 2.5, kind: 'papule' },
      { cx: 38, cy: 44, r: 3.4, kind: 'nodule' },
      { cx: 50, cy: 45, r: 2.6, kind: 'papule' },
      { cx: 62, cy: 42, r: 2.5, kind: 'papule' },
    ],
  },
];

export function extractIgaGrade(morphologyText: string): number | null {
  const match = morphologyText.match(/IGA\s+([0-4])\s*\([^)]+\)/i);
  return match ? Number(match[1]) : null;
}

export function toggleIgaInText(current: string, grade: IgaAcneGrade): string {
  const existing = extractIgaGrade(current);
  // Strip any existing IGA token cleanly
  const cleaned = current
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && !/^IGA\s+[0-4]\s*\([^)]+\)$/i.test(s));
  if (existing === grade.grade) {
    return cleaned.join(', ');
  }
  cleaned.unshift(grade.tag);
  return cleaned.join(', ');
}

function IgaCheekPreview({ grade }: { grade: IgaAcneGrade }) {
  return (
    <svg viewBox="0 0 84 60" className="h-12 w-full rounded-md border border-black/10" aria-hidden="true">
      <defs>
        <linearGradient id={`iga-skin-${grade.grade}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e8c2a6" />
          <stop offset="100%" stopColor="#d4a37f" />
        </linearGradient>
      </defs>
      <rect width="84" height="60" fill={`url(#iga-skin-${grade.grade})`} />
      {/* Subtle cheek contour arc */}
      <path d="M12 12 Q42 6 72 14" fill="none" stroke="#b98765" strokeWidth="0.9" opacity="0.45" />
      <path d="M14 50 Q42 56 70 48" fill="none" stroke="#b98765" strokeWidth="0.9" opacity="0.35" />
      {grade.dots.map((d, i) => (
        <g key={i}>
          {d.kind === 'nodule' && <circle cx={d.cx} cy={d.cy} r={d.r + 1.8} fill="#be123c" opacity="0.28" />}
          <circle
            cx={d.cx}
            cy={d.cy}
            r={d.r}
            fill={d.kind === 'comedone' ? '#7c5338' : d.kind === 'papule' ? '#dc2626' : '#9f1239'}
            opacity={d.kind === 'comedone' ? 0.75 : 0.9}
          />
          {d.kind === 'papule' && <circle cx={d.cx - 0.4} cy={d.cy - 0.4} r={0.7} fill="#fef3c7" />}
        </g>
      ))}
    </svg>
  );
}

/**
 * Visual Investigator's Global Assessment (IGA 0–4) Acne Severity Picker with click-to-unselect.
 */
export function AcneIgaPicker({
  value,
  onSelect,
  onClear,
}: {
  value: string;
  onSelect: (grade: IgaAcneGrade) => void;
  onClear: () => void;
}) {
  const activeGrade = extractIgaGrade(value);
  const selectedObj = IGA_ACNE_GRADES.find((g) => g.grade === activeGrade) ?? null;

  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          Acne Severity Grading (IGA 0–4)
        </span>
        {activeGrade !== null && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted hover:text-foreground transition-colors"
          >
            Clear IGA
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {IGA_ACNE_GRADES.map((g) => {
          const active = activeGrade === g.grade;
          return (
            <button
              key={g.grade}
              type="button"
              aria-pressed={active}
              title={active ? `IGA ${g.grade} — click to unselect` : `${g.tag}: ${g.summary}`}
              onClick={() => onSelect(g)}
              className={cn(
                'group relative flex flex-col rounded-lg border p-2 text-left transition-all',
                active
                  ? 'border-primary bg-primary/8 ring-2 ring-primary/30'
                  : 'border-border bg-surface hover:border-primary/45',
              )}
            >
              {active && (
                <span
                  className="absolute right-1.5 top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
                  aria-hidden
                >
                  <Check className="h-2.5 w-2.5 group-hover:hidden" />
                  <X className="hidden h-2.5 w-2.5 group-hover:block" />
                </span>
              )}
              <IgaCheekPreview grade={g} />
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-foreground">IGA {g.grade}</span>
                <span className="text-[10px] font-medium text-primary">{g.label}</span>
              </div>
              <span className="mt-0.5 text-[10px] leading-snug text-muted">{g.summary}</span>
            </button>
          );
        })}
      </div>

      {selectedObj && (
        <div className="rounded-lg border border-border bg-surface px-3 py-1.5 text-[11px] text-muted">
          <strong className="text-foreground">{selectedObj.tag}</strong> · {selectedObj.guidance}
        </div>
      )}
    </div>
  );
}
