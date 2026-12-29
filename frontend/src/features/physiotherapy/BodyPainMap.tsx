import { useState } from 'react';
import { ShieldAlert, Plus, Minus, Crosshair, Trash2, Zap, User } from 'lucide-react';
import anteriorBodyImg from '../../assets/physio-body-anterior.webp';
import posteriorBodyImg from '../../assets/physio-body-posterior.webp';

export type PainLevel = 1 | 2 | 3; // 1 = Mild, 2 = Moderate, 3 = Severe

export interface BodyPainPoint {
  id: string;
  label: string;
  level: PainLevel;
}

interface Hotspot {
  id: string;
  label: string;
  shortLabel: string;
  view: 'front' | 'back';
  /** Percentage coordinates (0–100) calibrated directly to the 364x740 3D anatomical renders */
  x: number;
  y: number;
}

const HOTSPOTS: Hotspot[] = [
  // Anterior (Front) — viewer's Left = Patient's Right; viewer's Right = Patient's Left
  { id: 'FACE_TMJ', label: 'Face / TMJ', shortLabel: 'Face / TMJ', view: 'front', x: 50, y: 10.5 },
  { id: 'NECK_ANT', label: 'Cervical (Front)', shortLabel: 'Neck', view: 'front', x: 50, y: 17.5 },
  { id: 'CHEST_ANT', label: 'Chest / Sternum', shortLabel: 'Chest', view: 'front', x: 50, y: 25.0 },
  { id: 'R_SHOULDER', label: 'Right Shoulder', shortLabel: 'R. Shoulder', view: 'front', x: 28, y: 22.0 },
  { id: 'L_SHOULDER', label: 'Left Shoulder', shortLabel: 'L. Shoulder', view: 'front', x: 72, y: 22.0 },
  { id: 'R_ELBOW', label: 'Right Elbow', shortLabel: 'R. Elbow', view: 'front', x: 24, y: 36.0 },
  { id: 'L_ELBOW', label: 'Left Elbow', shortLabel: 'L. Elbow', view: 'front', x: 76, y: 36.0 },
  { id: 'R_WRIST', label: 'Right Wrist / Hand', shortLabel: 'R. Wrist', view: 'front', x: 17.5, y: 48.5 },
  { id: 'L_WRIST', label: 'Left Wrist / Hand', shortLabel: 'L. Wrist', view: 'front', x: 82.5, y: 48.5 },
  { id: 'R_HIP', label: 'Right Hip / Groin', shortLabel: 'R. Hip', view: 'front', x: 37, y: 48.0 },
  { id: 'L_HIP', label: 'Left Hip / Groin', shortLabel: 'L. Hip', view: 'front', x: 63, y: 48.0 },
  { id: 'R_KNEE', label: 'Right Knee', shortLabel: 'R. Knee', view: 'front', x: 39.5, y: 70.0 },
  { id: 'L_KNEE', label: 'Left Knee', shortLabel: 'L. Knee', view: 'front', x: 60.5, y: 70.0 },
  { id: 'R_ANKLE', label: 'Right Ankle / Foot', shortLabel: 'R. Ankle', view: 'front', x: 39.5, y: 91.0 },
  { id: 'L_ANKLE', label: 'Left Ankle / Foot', shortLabel: 'L. Ankle', view: 'front', x: 60.5, y: 91.0 },

  // Posterior (Back) — viewer's Left = Patient's Left; viewer's Right = Patient's Right
  { id: 'CERVICAL', label: 'Cervical Spine', shortLabel: 'Cervical', view: 'back', x: 50, y: 17.0 },
  { id: 'UPPER_BACK', label: 'Thoracic / Upper Back', shortLabel: 'Upper Back', view: 'back', x: 50, y: 25.5 },
  { id: 'L_SCAPULA', label: 'Left Scapula', shortLabel: 'L. Scapula', view: 'back', x: 38, y: 25.0 },
  { id: 'R_SCAPULA', label: 'Right Scapula', shortLabel: 'R. Scapula', view: 'back', x: 62, y: 25.0 },
  { id: 'LUMBAR', label: 'Lumbar Spine (Lower Back)', shortLabel: 'Lumbar', view: 'back', x: 50, y: 39.0 },
  { id: 'SI_JOINT', label: 'SI Joint / Sacrum', shortLabel: 'SI Joint', view: 'back', x: 50, y: 46.5 },
  { id: 'L_SCIATIC', label: 'Left Sciatic / Hamstring', shortLabel: 'L. Sciatic', view: 'back', x: 39.5, y: 58.0 },
  { id: 'R_SCIATIC', label: 'Right Sciatic / Hamstring', shortLabel: 'R. Sciatic', view: 'back', x: 60.5, y: 58.0 },
  { id: 'L_CALF', label: 'Left Calf / Achilles', shortLabel: 'L. Calf', view: 'back', x: 39, y: 77.5 },
  { id: 'R_CALF', label: 'Right Calf / Achilles', shortLabel: 'R. Calf', view: 'back', x: 61, y: 77.5 },
];

const QUICK_ACCESS_IDS = ['LUMBAR', 'NECK_ANT', 'R_KNEE', 'R_SHOULDER'];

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

function levelStyle(level: PainLevel) {
  if (level === 3) {
    return {
      label: 'Severe',
      core: '#ff3b30',
      mid: 'rgba(239, 68, 68, 0.72)',
      outer: 'rgba(239, 68, 68, 0)',
      ring: '#fca5a5',
      chip: 'border-red-500/50 bg-red-500/12 text-red-300',
      dot: 'bg-red-500',
    };
  }
  if (level === 2) {
    return {
      label: 'Moderate',
      core: '#ff9f0a',
      mid: 'rgba(245, 158, 11, 0.72)',
      outer: 'rgba(245, 158, 11, 0)',
      ring: '#fde68a',
      chip: 'border-amber-500/50 bg-amber-500/12 text-amber-300',
      dot: 'bg-amber-400',
    };
  }
  return {
    label: 'Mild',
    core: '#30d158',
    mid: 'rgba(34, 197, 94, 0.72)',
    outer: 'rgba(34, 197, 94, 0)',
    ring: '#bbf7d0',
    chip: 'border-emerald-500/50 bg-emerald-500/12 text-emerald-300',
    dot: 'bg-emerald-400',
  };
}

function AnatomyFigure({
  view,
  selectedMap,
  activeSpotId,
  hoveredSpotId,
  showGuides,
  dimmed,
  onHover,
  onClickSpot,
}: {
  view: 'front' | 'back';
  selectedMap: Map<string, PainLevel>;
  activeSpotId: string | null;
  hoveredSpotId: string | null;
  showGuides: boolean;
  dimmed: boolean;
  onHover: (spot: Hotspot | null) => void;
  onClickSpot: (spot: Hotspot) => void;
}) {
  const spots = HOTSPOTS.filter((h) => h.view === view);
  const imgSrc = view === 'front' ? anteriorBodyImg : posteriorBodyImg;

  return (
    <div
      className={`relative mx-auto flex flex-col items-center transition-opacity duration-200 ${
        dimmed ? 'opacity-65 hover:opacity-100' : 'opacity-100'
      }`}
    >
      {/* Subtle clinical R / L orientation cues */}
      <div className="pointer-events-none absolute top-1 left-0 right-0 z-10 flex justify-between px-1 text-[9px] font-bold tracking-wider text-sky-300/45">
        <span>{view === 'front' ? 'R' : 'L'}</span>
        <span>{view === 'front' ? 'L' : 'R'}</span>
      </div>

      {/* Exact aspect-ratio stage matching 364x740 3D anatomy renders */}
      <div className="relative aspect-[364/740] h-[272px] select-none">
        {/* Faint concentric radar/HUD halo behind torso like high-end clinical viewer */}
        <div
          className="pointer-events-none absolute inset-x-[-14%] top-[10%] aspect-square rounded-full border border-sky-400/[0.06]"
          style={{
            background:
              'radial-gradient(circle, rgba(56,189,248,0.08) 0%, rgba(14,165,233,0.02) 55%, transparent 72%)',
          }}
        />
        <div className="pointer-events-none absolute inset-x-[-4%] top-[15%] aspect-square rounded-full border border-sky-400/[0.07]" />

        <img
          src={imgSrc}
          alt={view === 'front' ? 'Anterior 3D anatomical body model' : 'Posterior 3D anatomical body model'}
          draggable={false}
          className="pointer-events-none relative z-[1] h-full w-full object-contain drop-shadow-[0_0_16px_rgba(37,99,235,0.28)]"
        />

        {/* Interactive glowing hotspots layer */}
        <div className="absolute inset-0 z-[2]">
          {spots.map((spot) => {
            const level = selectedMap.get(spot.id);
            const isHovered = hoveredSpotId === spot.id;
            const isSelected = activeSpotId === spot.id;
            const style = level ? levelStyle(level) : null;

            return (
              <button
                key={spot.id}
                type="button"
                onClick={() => onClickSpot(spot)}
                onMouseEnter={() => onHover(spot)}
                onMouseLeave={() => onHover(null)}
                title={`${spot.label}${style ? ` · ${style.label} (click to cycle)` : ' — click to mark pain'}`}
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded-full focus:outline-none"
              >
                {/* Luminous thermal pain bloom on active spots */}
                {style && (
                  <span
                    className={`pointer-events-none absolute rounded-full ${
                      level === 3 ? 'h-9 w-9 animate-pulse' : level === 2 ? 'h-8 w-8' : 'h-7 w-7'
                    }`}
                    style={{
                      background: `radial-gradient(circle, ${style.core} 0%, ${style.mid} 40%, ${style.outer} 74%)`,
                    }}
                  />
                )}

                {/* Active hotspot core / subtle hover guide pin */}
                {style ? (
                  <span
                    className="relative flex h-3.5 w-3.5 items-center justify-center rounded-full border shadow-sm transition-transform group-hover:scale-125"
                    style={{
                      backgroundColor: style.core,
                      borderColor: isSelected ? '#ffffff' : style.ring,
                      boxShadow: `0 0 12px ${style.core}`,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-white/90" />
                  </span>
                ) : (
                  <span
                    className={`relative rounded-full border transition-all duration-150 ${
                      isHovered
                        ? 'h-3.5 w-3.5 border-sky-300 bg-sky-400/55 shadow-[0_0_10px_rgba(56,189,248,0.85)]'
                        : showGuides
                          ? 'h-2 w-2 border-sky-300/45 bg-sky-400/20'
                          : 'h-1.5 w-1.5 border-sky-300/20 bg-sky-400/10'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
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
  const [focusView, setFocusView] = useState<'both' | 'front' | 'back'>('both');
  const [zoom, setZoom] = useState<number>(1);
  const [activeId, setActiveId] = useState<string | null>(points[0]?.id ?? null);
  const [hoveredSpot, setHoveredSpot] = useState<Hotspot | null>(null);
  const [stageHovered, setStageHovered] = useState(false);

  const selectedMap = new Map<string, PainLevel>();
  for (const p of points) selectedMap.set(p.id, p.level);

  const effectiveActiveId =
    (activeId && selectedMap.has(activeId) ? activeId : points[points.length - 1]?.id) ?? null;
  const activePoint = effectiveActiveId ? points.find((p) => p.id === effectiveActiveId) ?? null : null;

  const handleClickSpot = (spot: Hotspot) => {
    const cur = selectedMap.get(spot.id);
    setActiveId(spot.id);
    if (!cur) {
      onChange([...points, { id: spot.id, label: spot.label, level: 2 }]);
    } else if (cur === 2) {
      onChange(points.map((p) => (p.id === spot.id ? { ...p, level: 3 } : p)));
    } else if (cur === 3) {
      onChange(points.map((p) => (p.id === spot.id ? { ...p, level: 1 } : p)));
    } else {
      onChange(points.filter((p) => p.id !== spot.id));
      setActiveId(null);
    }
  };

  const handleChangeSeverity = (id: string, nextLevel: PainLevel) => {
    onChange(points.map((p) => (p.id === id ? { ...p, level: nextLevel } : p)));
  };

  const handleQuickToggle = (spotId: string) => {
    const spot = HOTSPOTS.find((h) => h.id === spotId);
    if (!spot) return;
    if (selectedMap.has(spotId)) {
      setActiveId(spotId);
    } else {
      setActiveId(spotId);
      onChange([...points, { id: spot.id, label: spot.label, level: 2 }]);
    }
  };

  const handleViewPill = (view: 'front' | 'back') => {
    setFocusView((prev) => (prev === view ? 'both' : view));
  };

  const activeStyle = activePoint ? levelStyle(activePoint.level) : null;

  return (
    <div className="rounded-2xl border border-slate-700/60 bg-[#0b1324] p-3.5 text-slate-100 shadow-inner">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/15 text-sky-400">
            <User className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold tracking-tight text-white">Interactive Body Pain Map</div>
            <div className="text-[10.5px] text-slate-400">Click on the body parts to mark pain</div>
          </div>
        </div>
        <div className="flex items-center gap-2 pt-0.5 text-[10px] font-medium text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
            Mild
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
            Mod
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_6px_#ef4444]" />
            Severe
          </span>
        </div>
      </div>

      {/* Anterior / Posterior view selector pills */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleViewPill('front')}
          className={`flex items-center justify-center gap-1.5 rounded-full border py-1.5 text-[11px] font-semibold transition-all ${
            focusView === 'front' || focusView === 'both'
              ? 'border-blue-400/60 bg-gradient-to-r from-blue-600 to-sky-600 text-white shadow-[0_0_16px_rgba(37,99,235,0.35)]'
              : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
          }`}
        >
          Anterior (Front)
        </button>
        <button
          type="button"
          onClick={() => handleViewPill('back')}
          className={`flex items-center justify-center gap-1.5 rounded-full border py-1.5 text-[11px] font-semibold transition-all ${
            focusView === 'back'
              ? 'border-blue-400/60 bg-gradient-to-r from-blue-600 to-sky-600 text-white shadow-[0_0_16px_rgba(37,99,235,0.35)]'
              : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
          }`}
        >
          Posterior (Back)
        </button>
      </div>

      {/* 3D Holographic Anatomical Stage */}
      <div
        onMouseEnter={() => setStageHovered(true)}
        onMouseLeave={() => setStageHovered(false)}
        className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-800/90 bg-gradient-to-b from-[#070d1b] via-[#0a1326] to-[#070d1a] px-2 py-2.5"
      >
        {/* Left floating zoom / reset control rail */}
        <div className="absolute left-2 top-3 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            title="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
            className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/85 text-slate-300 hover:border-sky-500/60 hover:text-white"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.9, Number((z - 0.15).toFixed(2))))}
            className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/85 text-slate-300 hover:border-sky-500/60 hover:text-white"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Reset view & zoom"
            onClick={() => {
              setZoom(1);
              setFocusView('both');
            }}
            className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/85 text-slate-300 hover:border-sky-500/60 hover:text-white"
          >
            <Crosshair className="h-3 w-3" />
          </button>
        </div>

        {/* Live floating anatomical hover pill */}
        {hoveredSpot && (
          <div className="pointer-events-none absolute right-2 top-2 z-20 rounded-full border border-sky-500/40 bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-medium text-sky-200 shadow-lg backdrop-blur">
            {hoveredSpot.label}
            {selectedMap.has(hoveredSpot.id)
              ? ` · ${levelStyle(selectedMap.get(hoveredSpot.id)!).label}`
              : ' · Tap to mark'}
          </div>
        )}

        <div
          className={`grid items-center justify-items-center gap-1 transition-transform duration-200 ${
            focusView === 'both' ? 'grid-cols-2 pl-5' : 'grid-cols-1'
          }`}
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          {(focusView === 'both' || focusView === 'front') && (
            <AnatomyFigure
              view="front"
              selectedMap={selectedMap}
              activeSpotId={effectiveActiveId}
              hoveredSpotId={hoveredSpot?.id ?? null}
              showGuides={stageHovered}
              dimmed={false}
              onHover={setHoveredSpot}
              onClickSpot={handleClickSpot}
            />
          )}
          {(focusView === 'both' || focusView === 'back') && (
            <AnatomyFigure
              view="back"
              selectedMap={selectedMap}
              activeSpotId={effectiveActiveId}
              hoveredSpotId={hoveredSpot?.id ?? null}
              showGuides={stageHovered}
              dimmed={false}
              onHover={setHoveredSpot}
              onClickSpot={handleClickSpot}
            />
          )}
        </div>
      </div>

      {/* Selected Pain Area Control Bar */}
      <div className="mt-2.5 rounded-xl border border-slate-800 bg-[#0d172b] p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-400">
            <Zap className="h-3 w-3" />
            Selected Pain Area
          </span>
          {points.length > 0 && (
            <span className="text-[10px] text-slate-400">
              {points.length} {points.length === 1 ? 'zone' : 'zones'} marked
            </span>
          )}
        </div>

        {activePoint && activeStyle ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-white">
                {activePoint.label}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] text-slate-400">Severity:</span>
                <select
                  value={activePoint.level}
                  onChange={(e) => handleChangeSeverity(activePoint.id, Number(e.target.value) as PainLevel)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold focus:outline-none ${
                    activePoint.level === 3
                      ? 'border-red-500/60 bg-red-950/70 text-red-200'
                      : activePoint.level === 2
                        ? 'border-amber-500/60 bg-amber-950/70 text-amber-200'
                        : 'border-emerald-500/60 bg-emerald-950/70 text-emerald-200'
                  }`}
                >
                  <option value={1}>Mild (1/3)</option>
                  <option value={2}>Moderate (2/3)</option>
                  <option value={3}>Severe (3/3)</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onChange([]);
                setActiveId(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2 py-1 text-[10.5px] font-medium text-slate-300 hover:border-rose-500/50 hover:text-rose-300 transition-colors"
            >
              <Trash2 className="h-3 w-3" />
              Clear Selection
            </button>
          </div>
        ) : (
          <div className="text-[11px] text-slate-400">
            Click any joint or spine region on the 3D body above to record pain location &amp; severity.
          </div>
        )}

        {/* Quick Access / Marked Zones Row */}
        <div className="mt-2.5 border-t border-slate-800/90 pt-2">
          <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold text-slate-400">
            <Zap className="h-2.5 w-2.5 text-sky-400" />
            {points.length > 0 ? 'Marked Areas (click to select · × to remove)' : 'Quick Access Regions'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {points.length > 0
              ? points.map((p) => {
                  const st = levelStyle(p.level);
                  const isActive = p.id === effectiveActiveId;
                  return (
                    <span
                      key={p.id}
                      onClick={() => setActiveId(p.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition-all ${st.chip} ${
                        isActive ? 'ring-1 ring-white/50' : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rotate-45 ${st.dot}`} />
                      {p.label}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onChange(points.filter((x) => x.id !== p.id));
                        }}
                        className="ml-0.5 opacity-70 hover:opacity-100"
                        title="Remove pain point"
                      >
                        ×
                      </button>
                    </span>
                  );
                })
              : QUICK_ACCESS_IDS.map((id) => {
                  const spot = HOTSPOTS.find((h) => h.id === id)!;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleQuickToggle(id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-2.5 py-0.5 text-[10.5px] font-medium text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors"
                    >
                      <span className="h-1.5 w-1.5 rotate-45 bg-sky-400/70" />
                      {spot.shortLabel}
                    </button>
                  );
                })}
          </div>
        </div>
      </div>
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
