import { useState } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

export type PainLevel = 1 | 2 | 3; // 1 = Mild, 2 = Moderate, 3 = Severe

export interface BodyPainPoint {
  id: string;
  label: string;
  level: PainLevel;
}

interface Hotspot {
  id: string;
  label: string;
  view: 'front' | 'back';
  cx: number;
  cy: number;
}

/**
 * Coordinates mapped to a 200x420 anatomical viewBox (centerline x = 100).
 * Clinical orientation:
 *  - Anterior (Front): Patient's Right = viewer's Left (x < 100); Patient's Left = viewer's Right (x > 100).
 *  - Posterior (Back): Patient's Left  = viewer's Left (x < 100); Patient's Right = viewer's Right (x > 100).
 */
const HOTSPOTS: Hotspot[] = [
  // Anterior (Front)
  { id: 'FACE_TMJ', label: 'Face / TMJ', view: 'front', cx: 100, cy: 40 },
  { id: 'NECK_ANT', label: 'Cervical (Front)', view: 'front', cx: 100, cy: 70 },
  { id: 'CHEST_ANT', label: 'Chest / Sternum', view: 'front', cx: 100, cy: 112 },
  { id: 'R_SHOULDER', label: 'Right Shoulder', view: 'front', cx: 59, cy: 92 },
  { id: 'L_SHOULDER', label: 'Left Shoulder', view: 'front', cx: 141, cy: 92 },
  { id: 'R_ELBOW', label: 'Right Elbow', view: 'front', cx: 51, cy: 149 },
  { id: 'L_ELBOW', label: 'Left Elbow', view: 'front', cx: 149, cy: 149 },
  { id: 'R_WRIST', label: 'Right Wrist / Hand', view: 'front', cx: 42, cy: 202 },
  { id: 'L_WRIST', label: 'Left Wrist / Hand', view: 'front', cx: 158, cy: 202 },
  { id: 'R_HIP', label: 'Right Hip / Groin', view: 'front', cx: 74, cy: 202 },
  { id: 'L_HIP', label: 'Left Hip / Groin', view: 'front', cx: 126, cy: 202 },
  { id: 'R_KNEE', label: 'Right Knee', view: 'front', cx: 81, cy: 296 },
  { id: 'L_KNEE', label: 'Left Knee', view: 'front', cx: 119, cy: 296 },
  { id: 'R_ANKLE', label: 'Right Ankle / Foot', view: 'front', cx: 82, cy: 382 },
  { id: 'L_ANKLE', label: 'Left Ankle / Foot', view: 'front', cx: 118, cy: 382 },

  // Posterior (Back)
  { id: 'CERVICAL', label: 'Cervical Spine', view: 'back', cx: 100, cy: 69 },
  { id: 'UPPER_BACK', label: 'Thoracic / Upper Back', view: 'back', cx: 100, cy: 114 },
  { id: 'L_SCAPULA', label: 'Left Scapula', view: 'back', cx: 81, cy: 110 },
  { id: 'R_SCAPULA', label: 'Right Scapula', view: 'back', cx: 119, cy: 110 },
  { id: 'LUMBAR', label: 'Lumbar Spine (Lower Back)', view: 'back', cx: 100, cy: 164 },
  { id: 'SI_JOINT', label: 'SI Joint / Sacrum', view: 'back', cx: 100, cy: 198 },
  { id: 'L_SCIATIC', label: 'Left Sciatic / Hamstring', view: 'back', cx: 80, cy: 248 },
  { id: 'R_SCIATIC', label: 'Right Sciatic / Hamstring', view: 'back', cx: 120, cy: 248 },
  { id: 'L_CALF', label: 'Left Calf / Achilles', view: 'back', cx: 81, cy: 334 },
  { id: 'R_CALF', label: 'Right Calf / Achilles', view: 'back', cx: 119, cy: 334 },
];

export const CONTRAINDICATIONS = [
  { key: 'PACEMAKER', label: 'Cardiac Pacemaker', warning: 'STRICTLY AVOID SWD, IFT, TENS & UST near chest' },
  { key: 'METAL_IMPLANT', label: 'Metal Implant / Plate', warning: 'AVOID SWD & continuous UST over implant site' },
  { key: 'PREGNANCY', label: 'Pregnancy', warning: 'AVOID SWD, UST, IFT & Traction over abdomen/lumbar' },
  { key: 'DVT', label: 'Suspected DVT', warning: 'AVOID Massage, Heat, SWD & Vigorous Mobilization' },
  { key: 'OPEN_WOUND', label: 'Open Wound / Infection', warning: 'AVOID Wax Bath, MHT & Electrodes over open skin' },
  { key: 'SENSORY_LOSS', label: 'Sensory Loss / Neuropathy', warning: 'CAUTION with Heat (MHT/Wax/IRR/SWD) — burn risk' },
  { key: 'MALIGNANCY', label: 'Active Malignancy', warning: 'AVOID Deep Heat (UST/SWD/Laser) over tumor area' },
] as const;

export function parsePainMap(raw: string | null | undefined): BodyPainPoint[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function parseContraindications(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function levelMeta(level: PainLevel | undefined): {
  fill: string;
  stroke: string;
  glowId: string;
  label: string;
} {
  if (level === 3) return { fill: '#ef4444', stroke: '#fecaca', glowId: 'painGlowSevere', label: 'Severe' };
  if (level === 2) return { fill: '#f59e0b', stroke: '#fef3c7', glowId: 'painGlowMod', label: 'Moderate' };
  if (level === 1) return { fill: '#10b981', stroke: '#d1fae5', glowId: 'painGlowMild', label: 'Mild' };
  return { fill: 'rgba(148,163,184,0.22)', stroke: 'rgba(148,163,184,0.6)', glowId: '', label: 'Unmarked' };
}

/** Smooth bilaterally-symmetrical human anatomical silhouette (viewBox 0 0 200 420, center x=100). */
const BODY_SILHOUETTE_PATH = [
  // Start at right neck base, trace right side down to right foot
  'M 109 56',
  'C 109 64, 111 69, 118 73', // right neck -> trapezius
  'C 129 78, 141 80, 147 90', // right deltoid shoulder cap
  'C 152 99, 152 115, 151 129', // outer right upper arm
  'C 151 138, 153 145, 155 152', // outer right elbow
  'C 158 164, 160 179, 161 196', // outer right forearm -> wrist
  'C 165 203, 171 212, 171 223', // outer right hand / fingers
  'C 171 229, 166 232, 162 229', // fingertips
  'C 159 227, 156 221, 154 214', // palm -> thumb
  'C 152 216, 149 214, 150 208', // thumb tip
  'C 151 203, 152 199, 152 195', // inner right wrist
  'C 149 180, 145 166, 142 152', // inner right forearm
  'C 140 144, 138 134, 136 121', // inner right bicep
  'C 135 116, 133 113, 132 115', // right axilla (armpit)
  'C 131 129, 129 144, 126 158', // right ribcage -> waist
  'C 125 165, 128 175, 132 186', // waist -> iliac crest
  'C 136 197, 137 210, 136 226', // right hip / trochanter
  'C 135 247, 131 271, 127 291', // outer right thigh
  'C 126 298, 126 305, 128 313', // outer right knee
  'C 131 325, 130 342, 126 359', // outer right calf (gastrocnemius)
  'C 124 369, 122 377, 123 383', // outer right ankle
  'C 126 391, 132 399, 131 404', // outer right foot
  'C 129 408, 117 408, 112 405', // right toes
  'C 109 402, 110 393, 112 383', // inner right foot / malleolus
  'C 113 372, 111 356, 110 339', // inner right calf
  'C 109 324, 111 310, 112 298', // inner right knee
  'C 112 281, 108 256, 104 230', // inner right thigh
  'C 103 224, 101 222, 100 222', // perineum / center
  // Mirror left side symmetrically back up to left neck base
  'C 99 222, 97 224, 96 230',
  'C 92 256, 88 281, 88 298', // inner left knee
  'C 89 310, 91 324, 90 339', // inner left calf
  'C 89 356, 87 372, 88 383', // inner left ankle
  'C 90 393, 91 402, 88 405', // left toes
  'C 83 408, 71 408, 69 404', // outer left foot
  'C 68 399, 74 391, 77 383', // outer left ankle
  'C 78 377, 76 369, 74 359', // outer left calf
  'C 70 342, 69 325, 72 313', // outer left knee
  'C 74 305, 74 298, 73 291', // outer left thigh
  'C 69 271, 65 247, 64 226', // left hip
  'C 63 210, 64 197, 68 186', // left iliac crest
  'C 72 175, 75 165, 74 158', // left waist
  'C 71 144, 69 129, 68 115', // left axilla
  'C 67 113, 65 116, 64 121', // inner left bicep
  'C 62 134, 60 144, 58 152', // inner left forearm
  'C 55 166, 51 180, 48 195', // inner left wrist
  'C 48 199, 49 203, 50 208', // left thumb
  'C 51 214, 48 216, 46 214', // palm
  'C 44 221, 41 227, 38 229', // fingertips
  'C 34 232, 29 229, 29 223', // outer left hand
  'C 29 212, 35 203, 39 196', // outer left wrist
  'C 40 179, 42 164, 45 152', // outer left forearm
  'C 47 145, 49 138, 49 129', // outer left elbow
  'C 48 115, 48 99, 53 90', // left deltoid
  'C 59 80, 71 78, 82 73', // left trapezius
  'C 89 69, 91 64, 91 56', // left neck
  'Z',
].join(' ');

const HEAD_PATH =
  'M 100 13 C 112 13, 118 22, 117 35 C 117 44, 114 52, 108 58 C 105 61, 102 62, 100 62 C 98 62, 95 61, 92 58 C 86 52, 83 44, 83 35 C 82 22, 88 13, 100 13 Z';

function BodyOutline({
  view,
  selectedMap,
  hoveredId,
  onHover,
  onToggle,
}: {
  view: 'front' | 'back';
  selectedMap: Map<string, PainLevel>;
  hoveredId: string | null;
  onHover: (spot: Hotspot | null) => void;
  onToggle: (spot: Hotspot) => void;
}) {
  const spots = HOTSPOTS.filter((h) => h.view === view);
  const gradId = `anatBodyGrad-${view}`;
  const headGradId = `anatHeadGrad-${view}`;

  return (
    <div className="flex flex-col items-center">
      <div className="mb-1 flex w-full items-center justify-between px-1.5">
        <span className="rounded bg-surface-muted/80 px-1 py-0.5 font-mono text-[9px] font-bold text-muted">
          {view === 'front' ? 'R' : 'L'}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
          {view === 'front' ? 'Anterior (Front)' : 'Posterior (Back)'}
        </span>
        <span className="rounded bg-surface-muted/80 px-1 py-0.5 font-mono text-[9px] font-bold text-muted">
          {view === 'front' ? 'L' : 'R'}
        </span>
      </div>

      <svg
        viewBox="0 0 200 420"
        className="h-[268px] w-full max-w-[152px] select-none overflow-visible"
        role="img"
        aria-label={view === 'front' ? 'Anterior body pain map' : 'Posterior body pain map'}
      >
        <defs>
          {/* Sculptural medical shading gradients */}
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0.25">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
            <stop offset="48%" stopColor="currentColor" stopOpacity="0.06" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.18" />
          </linearGradient>
          <radialGradient id={headGradId} cx="42%" cy="35%" r="65%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.07" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.18" />
          </radialGradient>

          {/* Thermal clinical pain heatmap radial blooms */}
          <radialGradient id="painGlowSevere" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#ef4444" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="painGlowMod" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.58" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="painGlowMild" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#10b981" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle clinical vertical axis */}
        <line
          x1="100"
          y1="8"
          x2="100"
          y2="412"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="3 4"
          strokeWidth="0.8"
          className="text-muted"
        />

        {/* Anatomical Silhouette (Head + Ears + Body) */}
        <g className="text-slate-400 dark:text-slate-400">
          {/* Subtle ears */}
          <path
            d="M 83 32 C 79.5 33, 79.5 42, 83 44 M 117 32 C 120.5 33, 120.5 42, 117 44"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          {/* Main Body */}
          <path
            d={BODY_SILHOUETTE_PATH}
            fill={`url(#${gradId})`}
            stroke="currentColor"
            strokeOpacity="0.52"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          {/* Cranium & Jaw */}
          <path
            d={HEAD_PATH}
            fill={`url(#${headGradId})`}
            stroke="currentColor"
            strokeOpacity="0.56"
            strokeWidth="1.45"
          />
        </g>

        {/* Internal Clinical Anatomical Landmarks */}
        {view === 'front' ? (
          <g
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            className="text-slate-400 dark:text-slate-400"
            strokeOpacity="0.28"
            strokeWidth="1"
          >
            {/* Sternocleidomastoid V */}
            <path d="M 92 60 Q 97 71, 100 81 Q 103 71, 108 60" />
            {/* Clavicles (collarbones) */}
            <path d="M 100 82 C 91 80, 79 81, 66 86" strokeOpacity="0.38" strokeWidth="1.15" />
            <path d="M 100 82 C 109 80, 121 81, 134 86" strokeOpacity="0.38" strokeWidth="1.15" />
            {/* Sternum & Pectoralis major contours */}
            <line x1="100" y1="84" x2="100" y2="124" strokeOpacity="0.25" />
            <path d="M 70 113 C 77 121, 91 122, 99 117" />
            <path d="M 130 113 C 123 121, 109 122, 101 117" />
            {/* Costal ribcage arch */}
            <path d="M 77 132 C 84 126, 93 123, 100 124 C 107 123, 116 126, 123 132" strokeOpacity="0.22" />
            {/* Linea alba & subtle abdominal definition + umbilicus */}
            <line x1="100" y1="128" x2="100" y2="171" strokeOpacity="0.18" />
            <path d="M 88 142 Q 100 145, 112 142 M 88 158 Q 100 161, 112 158" strokeOpacity="0.16" />
            <circle cx="100" cy="175" r="1.4" fill="currentColor" fillOpacity="0.35" stroke="none" />
            {/* Iliac crest / Inguinal pelvic V */}
            <path d="M 71 190 Q 85 206, 100 215 Q 115 206, 129 190" strokeOpacity="0.3" />
            {/* Deltoid-bicep grooves & elbow creases */}
            <path d="M 65 102 Q 62 110, 65 117 M 135 102 Q 138 110, 135 117" strokeOpacity="0.22" />
            <path d="M 49 149 Q 54 152, 59 149 M 141 149 Q 146 152, 151 149" strokeOpacity="0.26" />
            {/* Quadriceps muscle lines */}
            <path d="M 77 230 C 79 250, 80 268, 82 284 M 123 230 C 121 250, 120 268, 118 284" strokeOpacity="0.22" />
            {/* Patellae (kneecaps) */}
            <ellipse cx="81" cy="296" rx="5.2" ry="6.2" strokeOpacity="0.34" />
            <ellipse cx="119" cy="296" rx="5.2" ry="6.2" strokeOpacity="0.34" />
            {/* Tibial crests & ankle malleoli */}
            <path d="M 82 308 L 83 368 M 118 308 L 117 368" strokeOpacity="0.18" />
            <path d="M 77 382 Q 82 385, 87 382 M 113 382 Q 118 385, 123 382" strokeOpacity="0.26" />
          </g>
        ) : (
          <g
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            className="text-slate-400 dark:text-slate-400"
            strokeOpacity="0.28"
            strokeWidth="1"
          >
            {/* Occipital skull ridge */}
            <path d="M 87 49 Q 100 54, 113 49" strokeOpacity="0.3" />
            {/* Segmented Vertebral Spine (C2–L5) */}
            <line x1="100" y1="60" x2="100" y2="196" strokeOpacity="0.42" strokeWidth="1.2" />
            {[66, 74, 83, 92, 101, 110, 119, 128, 137, 146, 155, 164, 173, 182].map((y) => (
              <line key={y} x1="96.8" y1={y} x2="103.2" y2={y} strokeOpacity="0.32" strokeWidth="0.9" />
            ))}
            {/* Sacrum triangle & PSIS dimples */}
            <path d="M 91 190 L 109 190 L 100 207 Z" strokeOpacity="0.28" />
            <circle cx="91" cy="191" r="1.4" fill="currentColor" fillOpacity="0.34" stroke="none" />
            <circle cx="109" cy="191" r="1.4" fill="currentColor" fillOpacity="0.34" stroke="none" />
            {/* Left & Right Scapulae (Shoulder Blades) */}
            <path
              d="M 73 95 C 79 92, 89 94, 92 100 L 89 126 C 85 130, 77 127, 74 119 Z"
              strokeOpacity="0.34"
            />
            <path
              d="M 127 95 C 121 92, 111 94, 108 100 L 111 126 C 115 130, 123 127, 126 119 Z"
              strokeOpacity="0.34"
            />
            {/* Latissimus & lumbar paraspinal contours */}
            <path d="M 72 128 Q 84 152, 91 182 M 128 128 Q 116 152, 109 182" strokeOpacity="0.2" />
            {/* Gluteal folds */}
            <path d="M 67 224 C 76 234, 90 234, 99 224" strokeOpacity="0.36" strokeWidth="1.15" />
            <path d="M 133 224 C 124 234, 110 234, 101 224" strokeOpacity="0.36" strokeWidth="1.15" />
            {/* Hamstring midline & popliteal (back-of-knee) creases */}
            <path d="M 80 238 L 81 288 M 120 238 L 119 288" strokeOpacity="0.18" />
            <path d="M 74 297 Q 81 301, 88 297 M 112 297 Q 119 301, 126 297" strokeOpacity="0.34" />
            {/* Gastrocnemius calf twin heads & Achilles tendons */}
            <path d="M 75 328 Q 81 344, 82 356 Q 85 344, 87 328" strokeOpacity="0.26" />
            <path d="M 113 328 Q 115 344, 118 356 Q 121 344, 125 328" strokeOpacity="0.26" />
            <line x1="82" y1="358" x2="82" y2="394" strokeOpacity="0.34" strokeWidth="1.2" />
            <line x1="118" y1="358" x2="118" y2="394" strokeOpacity="0.34" strokeWidth="1.2" />
          </g>
        )}

        {/* Layer 1: Radial Thermal Pain Heatmap Blooms (rendered beneath interactive pins) */}
        {spots.map((s) => {
          const lvl = selectedMap.get(s.id);
          if (!lvl) return null;
          const { glowId } = levelMeta(lvl);
          const glowR = lvl === 3 ? 25 : lvl === 2 ? 20 : 16;
          return (
            <circle
              key={`glow-${s.id}`}
              cx={s.cx}
              cy={s.cy}
              r={glowR}
              fill={`url(#${glowId})`}
              className="pointer-events-none"
            />
          );
        })}

        {/* Layer 2: Interactive Anatomical Hotspots */}
        {spots.map((s) => {
          const lvl = selectedMap.get(s.id);
          const isHovered = hoveredId === s.id;
          const meta = levelMeta(lvl);
          const r = lvl ? (isHovered ? 9.5 : 8.2) : isHovered ? 6.8 : 4.8;

          return (
            <g
              key={s.id}
              onClick={() => onToggle(s)}
              onMouseEnter={() => onHover(s)}
              onMouseLeave={() => onHover(null)}
              className="cursor-pointer"
            >
              <title>{`${s.label}${lvl ? ` (${meta.label} ${lvl}/3)` : ' — click to mark pain'}`}</title>

              {/* Generous invisible hit area for effortless clicking */}
              <circle cx={s.cx} cy={s.cy} r={13} fill="transparent" />

              {/* Subtle pulse ring on Severe pain points */}
              {lvl === 3 && (
                <circle
                  cx={s.cx}
                  cy={s.cy}
                  r={12.5}
                  fill="none"
                  stroke="#ef4444"
                  strokeOpacity="0.48"
                  strokeWidth="1.2"
                  className="animate-pulse"
                />
              )}

              {/* Hover focus ring */}
              {isHovered && (
                <circle
                  cx={s.cx}
                  cy={s.cy}
                  r={r + 3.2}
                  fill="none"
                  stroke={lvl ? meta.fill : '#60a5fa'}
                  strokeOpacity="0.7"
                  strokeWidth="1.2"
                />
              )}

              {/* Main hotspot marker */}
              <circle
                cx={s.cx}
                cy={s.cy}
                r={r}
                fill={lvl ? meta.fill : isHovered ? 'rgba(59,130,246,0.38)' : meta.fill}
                stroke={lvl ? meta.stroke : isHovered ? '#60a5fa' : meta.stroke}
                strokeWidth={lvl ? 1.8 : 1.15}
                style={{ transition: 'r 120ms ease, fill 120ms ease' }}
              />

              {/* Severity numeral inside active pins */}
              {lvl && (
                <text
                  x={s.cx}
                  y={s.cy + 3.1}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="9"
                  fontWeight="700"
                  className="pointer-events-none select-none font-mono"
                >
                  {lvl}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function BodyPainMap({
  points,
  onChange,
}: {
  points: BodyPainPoint[];
  onChange: (next: BodyPainPoint[]) => void;
}) {
  const [hoveredSpot, setHoveredSpot] = useState<Hotspot | null>(null);

  const selectedMap = new Map<string, PainLevel>();
  for (const p of points) selectedMap.set(p.id, p.level);

  const handleToggle = (spot: Hotspot) => {
    const cur = selectedMap.get(spot.id);
    if (!cur) {
      onChange([...points, { id: spot.id, label: spot.label, level: 2 }]);
    } else if (cur === 2) {
      onChange(points.map((p) => (p.id === spot.id ? { ...p, level: 3 } : p)));
    } else if (cur === 3) {
      onChange(points.map((p) => (p.id === spot.id ? { ...p, level: 1 } : p)));
    } else {
      onChange(points.filter((p) => p.id !== spot.id));
    }
  };

  const hoveredLevel = hoveredSpot ? selectedMap.get(hoveredSpot.id) : undefined;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Interactive Body Pain Map
        </span>
        <div className="flex items-center gap-2 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Mild (1)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Mod (2)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Severe (3)
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-border/70 bg-gradient-to-b from-surface-muted/35 to-surface-muted/15 p-3">
        <div className="grid grid-cols-2 gap-2">
          <BodyOutline
            view="front"
            selectedMap={selectedMap}
            hoveredId={hoveredSpot?.id ?? null}
            onHover={setHoveredSpot}
            onToggle={handleToggle}
          />
          <BodyOutline
            view="back"
            selectedMap={selectedMap}
            hoveredId={hoveredSpot?.id ?? null}
            onHover={setHoveredSpot}
            onToggle={handleToggle}
          />
        </div>

        {/* Live anatomical hover readout bar */}
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[10.5px]">
          {hoveredSpot ? (
            <div className="flex items-center gap-1.5 text-foreground font-medium truncate">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: hoveredLevel ? levelMeta(hoveredLevel).fill : '#60a5fa' }}
              />
              <span className="truncate">{hoveredSpot.label}</span>
              <span className="text-muted font-normal">
                ·{' '}
                {hoveredLevel === 2
                  ? 'Moderate (click → Severe)'
                  : hoveredLevel === 3
                    ? 'Severe (click → Mild)'
                    : hoveredLevel === 1
                      ? 'Mild (click → Clear)'
                      : 'Click to mark'}
              </span>
            </div>
          ) : (
            <span className="text-muted">
              Hover any joint or spine segment · Click cycles Mod → Severe → Mild → Clear
            </span>
          )}

          {points.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted hover:bg-surface-muted hover:text-foreground transition-colors"
              title="Clear all pain markers"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {points.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {points.map((p) => (
            <span
              key={p.id}
              onClick={() => onChange(points.filter((x) => x.id !== p.id))}
              title="Click to remove"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-opacity hover:opacity-80 ${
                p.level === 3
                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                  : p.level === 2
                    ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {p.label} · {p.level === 3 ? 'Severe' : p.level === 2 ? 'Moderate' : 'Mild'} ×
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContraindicationBanner({ items }: { items: string[] }) {
  if (!items || items.length === 0) return null;
  const matched = CONTRAINDICATIONS.filter((c) => items.includes(c.key));
  if (matched.length === 0) return null;

  return (
    <div className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs space-y-1">
      <div className="flex items-center gap-1.5 font-bold text-danger">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        ELECTROTHERAPY SAFETY CONTRAINDICATION ALERT
      </div>
      <ul className="list-disc pl-5 space-y-0.5 text-foreground">
        {matched.map((m) => (
          <li key={m.key}>
            <strong>{m.label}:</strong> {m.warning}
          </li>
        ))}
      </ul>
    </div>
  );
}
