import { ShieldAlert } from 'lucide-react';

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

const HOTSPOTS: Hotspot[] = [
  // Anterior (Front)
  { id: 'FACE_TMJ', label: 'Face / TMJ', view: 'front', cx: 60, cy: 26 },
  { id: 'NECK_ANT', label: 'Cervical (Front)', view: 'front', cx: 60, cy: 42 },
  { id: 'R_SHOULDER', label: 'Right Shoulder', view: 'front', cx: 36, cy: 56 },
  { id: 'L_SHOULDER', label: 'Left Shoulder', view: 'front', cx: 84, cy: 56 },
  { id: 'R_ELBOW', label: 'Right Elbow', view: 'front', cx: 28, cy: 90 },
  { id: 'L_ELBOW', label: 'Left Elbow', view: 'front', cx: 92, cy: 90 },
  { id: 'R_WRIST', label: 'Right Wrist / Hand', view: 'front', cx: 22, cy: 120 },
  { id: 'L_WRIST', label: 'Left Wrist / Hand', view: 'front', cx: 98, cy: 120 },
  { id: 'R_HIP', label: 'Right Hip', view: 'front', cx: 46, cy: 118 },
  { id: 'L_HIP', label: 'Left Hip', view: 'front', cx: 74, cy: 118 },
  { id: 'R_KNEE', label: 'Right Knee', view: 'front', cx: 48, cy: 164 },
  { id: 'L_KNEE', label: 'Left Knee', view: 'front', cx: 72, cy: 164 },
  { id: 'R_ANKLE', label: 'Right Ankle / Foot', view: 'front', cx: 48, cy: 210 },
  { id: 'L_ANKLE', label: 'Left Ankle / Foot', view: 'front', cx: 72, cy: 210 },

  // Posterior (Back)
  { id: 'CERVICAL', label: 'Cervical Spine', view: 'back', cx: 60, cy: 42 },
  { id: 'UPPER_BACK', label: 'Thoracic / Upper Back', view: 'back', cx: 60, cy: 70 },
  { id: 'LUMBAR', label: 'Lumbar Spine (Lower Back)', view: 'back', cx: 60, cy: 102 },
  { id: 'SI_JOINT', label: 'SI Joint / Gluteal', view: 'back', cx: 60, cy: 122 },
  { id: 'R_SCIATIC', label: 'Right Sciatic / Hamstring', view: 'back', cx: 72, cy: 148 },
  { id: 'L_SCIATIC', label: 'Left Sciatic / Hamstring', view: 'back', cx: 48, cy: 148 },
  { id: 'R_CALF', label: 'Right Calf / Achilles', view: 'back', cx: 72, cy: 186 },
  { id: 'L_CALF', label: 'Left Calf / Achilles', view: 'back', cx: 48, cy: 186 },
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

function levelColor(level: PainLevel | undefined): { fill: string; stroke: string } {
  if (level === 3) return { fill: '#ef4444', stroke: '#991b1b' };
  if (level === 2) return { fill: '#f59e0b', stroke: '#92400e' };
  if (level === 1) return { fill: '#22c55e', stroke: '#166534' };
  return { fill: 'rgba(148,163,184,0.28)', stroke: 'rgba(148,163,184,0.65)' };
}

function BodyOutline({ view, selectedMap, onToggle }: {
  view: 'front' | 'back';
  selectedMap: Map<string, PainLevel>;
  onToggle: (spot: Hotspot) => void;
}) {
  const spots = HOTSPOTS.filter((h) => h.view === view);
  return (
    <div className="flex flex-col items-center">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        {view === 'front' ? 'Anterior (Front)' : 'Posterior (Back)'}
      </div>
      <svg viewBox="0 0 120 232" className="h-56 w-32 select-none">
        {/* Clean anatomical silhouette */}
        <g fill="none" stroke="currentColor" strokeWidth="1.5" className="text-border">
          <circle cx="60" cy="22" r="13" />
          <path d="M54 35 L54 44 L36 50 L24 90 L18 122 L26 124 L34 92 L42 66 L44 114 L42 164 L44 214 L54 214 L56 164 L60 128 L64 164 L66 214 L76 214 L78 164 L76 114 L78 66 L86 92 L94 124 L102 122 L96 90 L84 50 L66 44 L66 35" />
          {view === 'back' && (
            <line x1="60" y1="42" x2="60" y2="118" strokeDasharray="2.5 2.5" className="text-muted/60" />
          )}
        </g>

        {spots.map((s) => {
          const lvl = selectedMap.get(s.id);
          const { fill, stroke } = levelColor(lvl);
          return (
            <g
              key={s.id}
              onClick={() => onToggle(s)}
              className="cursor-pointer"
            >
              <title>{`${s.label}${lvl ? ` (Level ${lvl}/3)` : ' — click to mark pain'}`}</title>
              <circle
                cx={s.cx}
                cy={s.cy}
                r={lvl ? 6.5 : 4.8}
                fill={fill}
                stroke={stroke}
                strokeWidth={lvl ? 1.8 : 1.2}
              />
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

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Interactive Body Pain Map
        </span>
        <div className="flex items-center gap-2 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />Mild</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />Mod</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" />Severe</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-surface-muted/25 p-3">
        <BodyOutline view="front" selectedMap={selectedMap} onToggle={handleToggle} />
        <BodyOutline view="back" selectedMap={selectedMap} onToggle={handleToggle} />
      </div>

      {points.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {points.map((p) => (
            <span
              key={p.id}
              onClick={() => onChange(points.filter((x) => x.id !== p.id))}
              title="Click to remove"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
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
      ) : (
        <p className="text-[11px] text-muted">
          Tap any joint or spine point to mark pain (cycles Moderate → Severe → Mild → Clear).
        </p>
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
