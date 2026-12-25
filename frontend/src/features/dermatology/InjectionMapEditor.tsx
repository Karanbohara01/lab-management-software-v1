import { useMemo, useState } from 'react';
import { RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/i18n';
import type { InjectionPoint } from './types';

export type AnatomyView = 'face' | 'scalp' | 'body';

const ZONES_BY_VIEW: Record<AnatomyView, string[]> = {
  face: [
    'Glabella',
    'Forehead',
    "Crow's Feet",
    'Cheek',
    'Nasolabial',
    'Lips',
    'Chin',
    'Jawline',
    'Scalp',
    'Neck / Other',
  ],
  scalp: [
    'Frontal Hairline',
    'Left Temple',
    'Right Temple',
    'Mid-Scalp',
    'Vertex / Crown',
    'Occipital Donor',
    'Parietal Left',
    'Parietal Right',
  ],
  body: [
    'Neck / Collar',
    'Chest / Upper Torso',
    'Abdomen',
    'Left Arm / Underarm',
    'Right Arm / Underarm',
    'Upper Back',
    'Lower Back',
    'Bikini / Groin',
    'Left Leg',
    'Right Leg',
  ],
};

function guessZone(view: AnatomyView, x: number, y: number): string {
  if (view === 'scalp') {
    if (y < 26) return x < 38 ? 'Left Temple' : x > 62 ? 'Right Temple' : 'Frontal Hairline';
    if (y < 52) return x < 30 ? 'Parietal Left' : x > 70 ? 'Parietal Right' : 'Mid-Scalp';
    if (y < 76) return 'Vertex / Crown';
    return 'Occipital Donor';
  }
  if (view === 'body') {
    if (y < 20) return 'Neck / Collar';
    if (y < 36) return x < 32 ? 'Left Arm / Underarm' : x > 68 ? 'Right Arm / Underarm' : 'Chest / Upper Torso';
    if (y < 52) return x < 30 ? 'Left Arm / Underarm' : x > 70 ? 'Right Arm / Underarm' : 'Abdomen';
    if (y < 64) return 'Bikini / Groin';
    return x < 50 ? 'Left Leg' : 'Right Leg';
  }
  // face
  if (y < 22) return 'Scalp';
  if (y < 36) return 'Forehead';
  if (y < 46 && x >= 40 && x <= 60) return 'Glabella';
  if (y < 52 && (x < 35 || x > 65)) return "Crow's Feet";
  if (y < 64 && (x < 38 || x > 62)) return 'Cheek';
  if (y >= 55 && y < 70 && x >= 38 && x <= 62) return 'Nasolabial';
  if (y >= 68 && y < 78 && x >= 40 && x <= 60) return 'Lips';
  if (y >= 78 && y < 90 && x >= 42 && x <= 58) return 'Chin';
  if (y >= 72 && y < 90) return 'Jawline';
  return 'Neck / Other';
}

const BOTOX_PATTERNS: {
  id: string;
  label: string;
  view: AnatomyView;
  points: Omit<InjectionPoint, 'id'>[];
}[] = [
  {
    id: 'glabella_20u',
    label: 'Glabella (20U · 5-pt)',
    view: 'face',
    points: [
      { x: 50, y: 39, zone: 'Glabella', units: '4U', product: 'Procerus', view: 'face' },
      { x: 43, y: 37, zone: 'Glabella', units: '4U', product: 'Medial Corrugator L', view: 'face' },
      { x: 57, y: 37, zone: 'Glabella', units: '4U', product: 'Medial Corrugator R', view: 'face' },
      { x: 38, y: 35, zone: 'Glabella', units: '4U', product: 'Lateral Corrugator L', view: 'face' },
      { x: 62, y: 35, zone: 'Glabella', units: '4U', product: 'Lateral Corrugator R', view: 'face' },
    ],
  },
  {
    id: 'forehead_12u',
    label: 'Forehead (12U · 6-pt)',
    view: 'face',
    points: [
      { x: 36, y: 28, zone: 'Forehead', units: '2U', product: 'Frontalis', view: 'face' },
      { x: 45, y: 27, zone: 'Forehead', units: '2U', product: 'Frontalis', view: 'face' },
      { x: 55, y: 27, zone: 'Forehead', units: '2U', product: 'Frontalis', view: 'face' },
      { x: 64, y: 28, zone: 'Forehead', units: '2U', product: 'Frontalis', view: 'face' },
      { x: 42, y: 31, zone: 'Forehead', units: '2U', product: 'Frontalis', view: 'face' },
      { x: 58, y: 31, zone: 'Forehead', units: '2U', product: 'Frontalis', view: 'face' },
    ],
  },
  {
    id: 'crows_12u',
    label: "Crow's Feet (12U · 6-pt)",
    view: 'face',
    points: [
      { x: 27, y: 41, zone: "Crow's Feet", units: '2U', product: 'Orbicularis L', view: 'face' },
      { x: 26, y: 44, zone: "Crow's Feet", units: '2U', product: 'Orbicularis L', view: 'face' },
      { x: 28, y: 47, zone: "Crow's Feet", units: '2U', product: 'Orbicularis L', view: 'face' },
      { x: 73, y: 41, zone: "Crow's Feet", units: '2U', product: 'Orbicularis R', view: 'face' },
      { x: 74, y: 44, zone: "Crow's Feet", units: '2U', product: 'Orbicularis R', view: 'face' },
      { x: 72, y: 47, zone: "Crow's Feet", units: '2U', product: 'Orbicularis R', view: 'face' },
    ],
  },
  {
    id: 'prp_scalp_grid',
    label: 'Hair PRP Grid (6 mL · 6-pt)',
    view: 'scalp',
    points: [
      { x: 50, y: 20, zone: 'Frontal Hairline', units: '1 ml', product: 'Autologous PRP 4mm', view: 'scalp' },
      { x: 34, y: 24, zone: 'Left Temple', units: '1 ml', product: 'Autologous PRP 4mm', view: 'scalp' },
      { x: 66, y: 24, zone: 'Right Temple', units: '1 ml', product: 'Autologous PRP 4mm', view: 'scalp' },
      { x: 50, y: 40, zone: 'Mid-Scalp', units: '1 ml', product: 'Autologous PRP 4mm', view: 'scalp' },
      { x: 42, y: 60, zone: 'Vertex / Crown', units: '1 ml', product: 'Autologous PRP 4mm', view: 'scalp' },
      { x: 58, y: 60, zone: 'Vertex / Crown', units: '1 ml', product: 'Autologous PRP 4mm', view: 'scalp' },
    ],
  },
];

export function parseInjectionMap(raw: string | null | undefined): InjectionPoint[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Sums total Botox/Toxin units ("4U", "2.5 u") and dermal filler / PRP volumes ("0.5ml", "1 mL")
 * across all mapped sites for quick dosing verification.
 */
export function summarizeInjectionTotals(points: InjectionPoint[]): {
  totalUnits: number;
  totalMl: number;
  siteCount: number;
} {
  let totalUnits = 0;
  let totalMl = 0;
  for (const pt of points) {
    const raw = (pt.units || '').trim();
    const uMatch = raw.match(/(\d+(?:\.\d+)?)\s*u\b/i);
    if (uMatch && uMatch[1]) {
      totalUnits += Number.parseFloat(uMatch[1]);
    }
    const mlMatch = raw.match(/(\d+(?:\.\d+)?)\s*m?l\b/i);
    if (mlMatch && mlMatch[1] && /ml/i.test(raw)) {
      totalMl += Number.parseFloat(mlMatch[1]);
    }
  }
  return {
    totalUnits: Math.round(totalUnits * 10) / 10,
    totalMl: Math.round(totalMl * 100) / 100,
    siteCount: points.length,
  };
}

interface InjectionMapEditorProps {
  value: InjectionPoint[];
  onChange: (next: InjectionPoint[]) => void;
}

/**
 * Multi-view interactive anatomical Face / Scalp (PRP & Grafts) / Body diagram
 * with 1-click Botox & PRP patterns and live Unit/mL total auto-calculation.
 */
export function InjectionMapEditor({ value, onChange }: InjectionMapEditorProps) {
  const t = useT();
  const [view, setView] = useState<AnatomyView>(() => value[0]?.view ?? 'face');

  const viewPoints = useMemo(
    () => value.filter((pt) => (pt.view ?? 'face') === view),
    [value, view],
  );

  const totals = useMemo(() => summarizeInjectionTotals(value), [value]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const pt: InjectionPoint = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      zone: guessZone(view, x, y),
      units: view === 'scalp' ? '1 ml' : view === 'body' ? 'Area' : '4U',
      product: '',
      view,
    };
    onChange([...value, pt]);
  };

  const applyPattern = (patternId: string) => {
    const pattern = BOTOX_PATTERNS.find((p) => p.id === patternId);
    if (!pattern) return;
    setView(pattern.view);
    const stamped: InjectionPoint[] = pattern.points.map((pt, i) => ({
      ...pt,
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
    }));
    onChange([...value, ...stamped]);
  };

  const updatePoint = (id: string, patch: Partial<InjectionPoint>) => {
    onChange(value.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePoint = (id: string) => {
    onChange(value.filter((p) => p.id !== id));
  };

  const activeZones = ZONES_BY_VIEW[view];

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/30 p-3">
      {/* Top Toolbar: Anatomy View Switcher + Live Unit/mL Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {(
            [
              { id: 'face', label: t('Face (Botox/Filler)') },
              { id: 'scalp', label: t('Scalp (PRP/Hair)') },
              { id: 'body', label: t('Body (Laser/Lesion)') },
            ] as const
          ).map((item) => {
            const count = value.filter((pt) => (pt.view ?? 'face') === item.id).length;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  view === item.id ? 'bg-rose-600 text-white shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                {item.label}
                {count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {totals.siteCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-full bg-surface px-2 py-0.5 text-foreground border border-border">
              {totals.siteCount} {t('sites')}
            </span>
            {totals.totalUnits > 0 && (
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-rose-700 dark:text-rose-300">
                {totals.totalUnits}U
              </span>
            )}
            {totals.totalMl > 0 && (
              <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-indigo-700 dark:text-indigo-300">
                {totals.totalMl} ml
              </span>
            )}
          </div>
        )}
      </div>

      {/* 1-Click Standard Pattern Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted">
          <Sparkles className="h-3 w-3 text-rose-500" aria-hidden />
          {t('Quick Patterns')}:
        </span>
        {BOTOX_PATTERNS.map((pat) => (
          <button
            key={pat.id}
            type="button"
            onClick={() => applyPattern(pat.id)}
            className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-foreground hover:border-rose-400 hover:bg-rose-500/5"
          >
            + {pat.label}
          </button>
        ))}
      </div>

      <div className="grid min-w-0 gap-4 md:grid-cols-[230px_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            {t('Click Diagram to Mark Site')}
          </div>
          <div className="relative mx-auto w-[220px] select-none rounded-xl border border-border bg-gradient-to-b from-slate-50 to-slate-100/80 p-2 shadow-inner dark:from-slate-900 dark:to-slate-950">
            <svg viewBox="0 0 240 280" className="h-[250px] w-full cursor-crosshair" onClick={handleSvgClick}>
              <defs>
                <radialGradient id="dermSkinGrad" cx="50%" cy="42%" r="58%">
                  <stop offset="0%" stopColor="#fff8f3" />
                  <stop offset="65%" stopColor="#f8e8dc" />
                  <stop offset="100%" stopColor="#ebd2c0" />
                </radialGradient>
                <linearGradient id="dermNeckGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e8ccba" />
                  <stop offset="45%" stopColor="#f5e2d5" />
                  <stop offset="100%" stopColor="#ebd2c0" />
                </linearGradient>
                <linearGradient id="dermHairGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#475569" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#64748b" stopOpacity="0.08" />
                </linearGradient>
                <radialGradient id="dermCheekShade" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#e11d48" stopOpacity="0.09" />
                  <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
                </radialGradient>
                <filter id="pinShadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#0f172a" floodOpacity="0.3" />
                </filter>
              </defs>

              {view === 'face' && (
                <>
                  <line x1="120" y1="12" x2="120" y2="270" stroke="#cbd5e1" strokeOpacity="0.45" strokeDasharray="2 3" strokeWidth="0.8" />
                  <line x1="28" y1="122" x2="212" y2="122" stroke="#cbd5e1" strokeOpacity="0.35" strokeDasharray="2 3" strokeWidth="0.8" />
                  <path d="M 88 210 C 86 232, 76 248, 46 268 L 194 268 C 164 248, 154 232, 152 210 Z" fill="url(#dermNeckGrad)" stroke="#b89f8d" strokeWidth="1.2" />
                  <path d="M 85 216 Q 98 242 108 264" fill="none" stroke="#c9ae9b" strokeWidth="1" opacity="0.7" />
                  <path d="M 155 216 Q 142 242 132 264" fill="none" stroke="#c9ae9b" strokeWidth="1" opacity="0.7" />
                  <path d="M 56 112 C 46 110, 44 128, 48 140 C 51 148, 56 150, 60 144" fill="#f3dccb" stroke="#b89f8d" strokeWidth="1.3" />
                  <path d="M 184 112 C 194 110, 196 128, 192 140 C 189 148, 184 150, 180 144" fill="#f3dccb" stroke="#b89f8d" strokeWidth="1.3" />
                  <path
                    d="M 56 108 C 53 52, 82 20, 120 20 C 158 20, 187 52, 184 108 C 184 145, 174 179, 156 203 C 143 220, 132 230, 120 231 C 108 230, 97 220, 84 203 C 66 179, 56 145, 56 108 Z"
                    fill="url(#dermSkinGrad)"
                    stroke="#a88e7b"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M 58 98 C 58 50, 85 20, 120 20 C 155 20, 182 50, 182 98 C 170 72, 147 62, 120 62 C 93 62, 70 72, 58 98 Z"
                    fill="url(#dermHairGrad)"
                    stroke="#94a3b8"
                    strokeDasharray="3 2.5"
                    strokeWidth="1.1"
                  />
                  <ellipse cx="82" cy="148" rx="18" ry="12" fill="url(#dermCheekShade)" />
                  <ellipse cx="158" cy="148" rx="18" ry="12" fill="url(#dermCheekShade)" />
                  <path d="M 86 78 Q 120 75 154 78" fill="none" stroke="#cbd5e1" strokeDasharray="2 2.5" strokeWidth="0.9" />
                  <path d="M 82 88 Q 120 85 158 88" fill="none" stroke="#cbd5e1" strokeDasharray="2 2.5" strokeWidth="0.9" />
                  <path d="M 73 108 Q 92 98 111 106 Q 94 102 73 108 Z" fill="#64748b" opacity="0.75" />
                  <path d="M 167 108 Q 148 98 129 106 Q 146 102 167 108 Z" fill="#64748b" opacity="0.75" />
                  <g>
                    <path d="M 78 122 Q 93 114 107 122 Q 93 129 78 122 Z" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
                    <circle cx="92.5" cy="121.8" r="4.2" fill="#475569" />
                    <circle cx="92.5" cy="121.8" r="2" fill="#0f172a" />
                    <path d="M 133 122 Q 147 114 162 122 Q 147 129 133 122 Z" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
                    <circle cx="147.5" cy="121.8" r="4.2" fill="#475569" />
                    <circle cx="147.5" cy="121.8" r="2" fill="#0f172a" />
                  </g>
                  <path d="M 116 118 Q 115 138 112 151 Q 108 156 112 159 Q 120 163 128 159 Q 132 156 128 151 Q 125 138 124 118" fill="none" stroke="#b89f8d" strokeWidth="1.2" strokeLinecap="round" />
                  <path d="M 106 157 Q 95 170 91 186" fill="none" stroke="#c9ae9b" strokeDasharray="2.5 2" strokeWidth="1" />
                  <path d="M 134 157 Q 145 170 149 186" fill="none" stroke="#c9ae9b" strokeDasharray="2.5 2" strokeWidth="1" />
                  <path d="M 98 184 Q 109 177 116 180 Q 120 182 124 180 Q 131 177 142 184 Q 120 187 98 184 Z" fill="#df9a9a" stroke="#a86d6d" strokeWidth="1.1" />
                  <path d="M 98 184 Q 120 187 142 184 Q 131 196 120 196 Q 109 196 98 184 Z" fill="#ebb1b1" stroke="#a86d6d" strokeWidth="1.1" />
                </>
              )}

              {view === 'scalp' && (
                <>
                  {/* Nose indicator at top (anterior/frontal) */}
                  <path d="M 112 24 L 120 12 L 128 24 Z" fill="#f3dccb" stroke="#b89f8d" strokeWidth="1.1" />
                  <text x="120" y="10" textAnchor="middle" fontSize="8" fill="#64748b" fontWeight="700">FRONTAL</text>
                  {/* Ears */}
                  <ellipse cx="44" cy="142" rx="7" ry="18" fill="#f3dccb" stroke="#b89f8d" strokeWidth="1.2" />
                  <ellipse cx="196" cy="142" rx="7" ry="18" fill="#f3dccb" stroke="#b89f8d" strokeWidth="1.2" />
                  {/* Top-of-head oval */}
                  <ellipse cx="120" cy="142" rx="72" ry="104" fill="url(#dermSkinGrad)" stroke="#a88e7b" strokeWidth="1.6" />
                  {/* Anatomical scalp zones: Frontal, Mid-Scalp, Vertex/Crown, Occipital */}
                  <path d="M 55 96 Q 120 74 185 96" fill="none" stroke="#94a3b8" strokeDasharray="3 2.5" strokeWidth="1.1" />
                  <path d="M 49 148 Q 120 138 191 148" fill="none" stroke="#94a3b8" strokeDasharray="3 2.5" strokeWidth="1.1" />
                  <path d="M 58 200 Q 120 212 182 200" fill="none" stroke="#94a3b8" strokeDasharray="3 2.5" strokeWidth="1.1" />
                  <line x1="120" y1="38" x2="120" y2="246" stroke="#cbd5e1" strokeDasharray="2 3" strokeWidth="0.9" />
                  {/* Crown swirl circle */}
                  <circle cx="120" cy="174" r="24" fill="url(#dermCheekShade)" stroke="#cbd5e1" strokeDasharray="2 2" strokeWidth="0.9" />
                  <text x="120" y="68" textAnchor="middle" fontSize="8.5" fill="#64748b" fontWeight="600">HAIRLINE / TEMPLES</text>
                  <text x="120" y="122" textAnchor="middle" fontSize="8.5" fill="#64748b" fontWeight="600">MID-SCALP</text>
                  <text x="120" y="177" textAnchor="middle" fontSize="8.5" fill="#64748b" fontWeight="600">CROWN / VERTEX</text>
                  <text x="120" y="228" textAnchor="middle" fontSize="8" fill="#64748b" fontWeight="600">OCCIPITAL DONOR</text>
                </>
              )}

              {view === 'body' && (
                <>
                  {/* Head & Neck */}
                  <circle cx="120" cy="28" r="16" fill="url(#dermSkinGrad)" stroke="#a88e7b" strokeWidth="1.3" />
                  <rect x="112" y="44" width="16" height="12" fill="url(#dermNeckGrad)" stroke="#b89f8d" strokeWidth="1" />
                  {/* Torso */}
                  <path
                    d="M 78 60 Q 120 52 162 60 L 154 156 Q 120 164 86 156 Z"
                    fill="url(#dermSkinGrad)"
                    stroke="#a88e7b"
                    strokeWidth="1.4"
                  />
                  {/* Arms */}
                  <path d="M 78 62 L 46 138 L 60 144 L 84 86 Z" fill="url(#dermSkinGrad)" stroke="#a88e7b" strokeWidth="1.2" />
                  <path d="M 162 62 L 194 138 L 180 144 L 156 86 Z" fill="url(#dermSkinGrad)" stroke="#a88e7b" strokeWidth="1.2" />
                  {/* Legs */}
                  <path d="M 88 156 L 82 264 L 106 264 L 116 168 Z" fill="url(#dermSkinGrad)" stroke="#a88e7b" strokeWidth="1.3" />
                  <path d="M 152 156 L 158 264 L 134 264 L 124 168 Z" fill="url(#dermSkinGrad)" stroke="#a88e7b" strokeWidth="1.3" />
                  {/* Clinical region guides */}
                  <line x1="82" y1="104" x2="158" y2="104" stroke="#cbd5e1" strokeDasharray="2 2.5" strokeWidth="0.9" />
                  <line x1="120" y1="56" x2="120" y2="160" stroke="#cbd5e1" strokeDasharray="2 2.5" strokeWidth="0.8" />
                  <text x="120" y="86" textAnchor="middle" fontSize="8" fill="#64748b" fontWeight="600">CHEST / BACK</text>
                  <text x="120" y="132" textAnchor="middle" fontSize="8" fill="#64748b" fontWeight="600">ABDOMEN</text>
                  <text x="95" y="216" textAnchor="middle" fontSize="8" fill="#64748b" fontWeight="600">L LEG</text>
                  <text x="145" y="216" textAnchor="middle" fontSize="8" fill="#64748b" fontWeight="600">R LEG</text>
                </>
              )}

              {/* Injection / lesion markers for active view */}
              {viewPoints.map((pt) => {
                const globalIdx = value.findIndex((p) => p.id === pt.id);
                return (
                  <g key={pt.id} transform={`translate(${(pt.x / 100) * 240}, ${(pt.y / 100) * 280})`} filter="url(#pinShadow)">
                    <circle r="9.5" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
                    <text textAnchor="middle" dy="3.5" fill="#ffffff" fontSize="9.5" fontWeight="700">
                      {globalIdx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          {value.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])} className="w-full">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              {t('Clear All Sites ({n})', { n: value.length })}
            </Button>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            {t('Marked Injection / Treatment Sites ({n})', { n: value.length })}
          </div>
          {value.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted">
              {t('Click anywhere on the Face, Scalp, or Body diagram (or tap a Quick Pattern above) to plot Botox units, dermal filler ml, Hair PRP micro-bolus, or body laser zones.')}
            </div>
          ) : (
            <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border">
              {value.map((pt, idx) => {
                const ptView = pt.view ?? 'face';
                const zoneList = ZONES_BY_VIEW[ptView] ?? activeZones;
                const zonesWithCurrent = zoneList.includes(pt.zone) ? zoneList : [pt.zone, ...zoneList];
                return (
                  <div
                    key={pt.id}
                    className="grid min-w-0 grid-cols-[22px_minmax(0,1fr)_68px_26px] sm:grid-cols-[22px_minmax(0,1fr)_72px_minmax(0,1fr)_26px] items-center gap-1.5 rounded-lg border border-border bg-surface p-1.5 text-xs"
                  >
                    <span
                      onClick={() => setView(ptView)}
                      title={`View: ${ptView}`}
                      className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white"
                    >
                      {idx + 1}
                    </span>
                    <select
                      value={pt.zone}
                      onChange={(e) => updatePoint(pt.id, { zone: e.target.value })}
                      className="min-w-0 w-full rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
                    >
                      {zonesWithCurrent.map((z) => (
                        <option key={z} value={z}>
                          {t(z)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={pt.units}
                      onChange={(e) => updatePoint(pt.id, { units: e.target.value })}
                      placeholder="4U / 0.5ml"
                      className="min-w-0 w-full rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
                    />
                    <input
                      type="text"
                      value={pt.product ?? ''}
                      onChange={(e) => updatePoint(pt.id, { product: e.target.value })}
                      placeholder={t('Product / depth')}
                      className="col-span-3 sm:col-span-1 min-w-0 w-full rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => removePoint(pt.id)}
                      className="col-start-4 row-start-1 sm:col-start-5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title={t('Remove site')}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
