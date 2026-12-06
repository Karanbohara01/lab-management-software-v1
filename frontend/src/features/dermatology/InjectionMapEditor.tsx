import { Trash2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/i18n';
import type { InjectionPoint } from './types';

const ANATOMICAL_ZONES = [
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
];

function guessZone(x: number, y: number): string {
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

export function parseInjectionMap(raw: string | null | undefined): InjectionPoint[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface InjectionMapEditorProps {
  value: InjectionPoint[];
  onChange: (next: InjectionPoint[]) => void;
}

/**
 * Interactive anatomical face & scalp diagram for aesthetic/Botox/filler/PRP unit mapping.
 */
export function InjectionMapEditor({ value, onChange }: InjectionMapEditorProps) {
  const t = useT();
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const pt: InjectionPoint = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      zone: guessZone(x, y),
      units: '4U',
      product: '',
    };
    onChange([...value, pt]);
  };

  const updatePoint = (id: string, patch: Partial<InjectionPoint>) => {
    onChange(value.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePoint = (id: string) => {
    onChange(value.filter((p) => p.id !== id));
  };

  return (
    <div className="grid min-w-0 gap-4 rounded-xl border border-border bg-surface-muted/30 p-3 md:grid-cols-[230px_minmax(0,1fr)]">
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {t('Click Diagram to Mark Site')}
        </div>
        <div className="relative mx-auto w-[220px] select-none rounded-xl border border-border bg-gradient-to-b from-slate-50 to-slate-100/80 p-2 shadow-inner dark:from-slate-900 dark:to-slate-950">
          <svg
            viewBox="0 0 240 280"
            className="h-[250px] w-full cursor-crosshair"
            onClick={handleSvgClick}
          >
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

            {/* Subtle anatomical proportion grid */}
            <line x1="120" y1="12" x2="120" y2="270" stroke="#cbd5e1" strokeOpacity="0.45" strokeDasharray="2 3" strokeWidth="0.8" />
            <line x1="28" y1="122" x2="212" y2="122" stroke="#cbd5e1" strokeOpacity="0.35" strokeDasharray="2 3" strokeWidth="0.8" />

            {/* Neck & upper shoulders */}
            <path
              d="M 88 210 C 86 232, 76 248, 46 268 L 194 268 C 164 248, 154 232, 152 210 Z"
              fill="url(#dermNeckGrad)"
              stroke="#b89f8d"
              strokeWidth="1.2"
            />
            {/* SCM neck muscle guides */}
            <path d="M 85 216 Q 98 242 108 264" fill="none" stroke="#c9ae9b" strokeWidth="1" opacity="0.7" />
            <path d="M 155 216 Q 142 242 132 264" fill="none" stroke="#c9ae9b" strokeWidth="1" opacity="0.7" />

            {/* Ears */}
            <path
              d="M 56 112 C 46 110, 44 128, 48 140 C 51 148, 56 150, 60 144"
              fill="#f3dccb"
              stroke="#b89f8d"
              strokeWidth="1.3"
            />
            <path d="M 52 120 C 49 124, 50 134, 54 138" fill="none" stroke="#c4a692" strokeWidth="1" />
            <path
              d="M 184 112 C 194 110, 196 128, 192 140 C 189 148, 184 150, 180 144"
              fill="#f3dccb"
              stroke="#b89f8d"
              strokeWidth="1.3"
            />
            <path d="M 188 120 C 191 124, 190 134, 186 138" fill="none" stroke="#c4a692" strokeWidth="1" />

            {/* Sculpted Head / Face / Jawline */}
            <path
              d="M 56 108 C 53 52, 82 20, 120 20 C 158 20, 187 52, 184 108 C 184 145, 174 179, 156 203 C 143 220, 132 230, 120 231 C 108 230, 97 220, 84 203 C 66 179, 56 145, 56 108 Z"
              fill="url(#dermSkinGrad)"
              stroke="#a88e7b"
              strokeWidth="1.6"
            />

            {/* Scalp / Hairline contour for PRP & Forehead */}
            <path
              d="M 58 98 C 58 50, 85 20, 120 20 C 155 20, 182 50, 182 98 C 170 72, 147 62, 120 62 C 93 62, 70 72, 58 98 Z"
              fill="url(#dermHairGrad)"
              stroke="#94a3b8"
              strokeDasharray="3 2.5"
              strokeWidth="1.1"
            />

            {/* Soft cheekbone / malar shading */}
            <ellipse cx="82" cy="148" rx="18" ry="12" fill="url(#dermCheekShade)" />
            <ellipse cx="158" cy="148" rx="18" ry="12" fill="url(#dermCheekShade)" />

            {/* Forehead & Glabella aesthetic guide lines */}
            <path d="M 86 78 Q 120 75 154 78" fill="none" stroke="#cbd5e1" strokeDasharray="2 2.5" strokeWidth="0.9" />
            <path d="M 82 88 Q 120 85 158 88" fill="none" stroke="#cbd5e1" strokeDasharray="2 2.5" strokeWidth="0.9" />
            <path d="M 115 99 L 116 109 M 125 99 L 124 109" fill="none" stroke="#cbd5e1" strokeWidth="0.9" />

            {/* Sculpted Eyebrows */}
            <path d="M 73 108 Q 92 98 111 106 Q 94 102 73 108 Z" fill="#64748b" opacity="0.75" />
            <path d="M 167 108 Q 148 98 129 106 Q 146 102 167 108 Z" fill="#64748b" opacity="0.75" />

            {/* Eyelid creases */}
            <path d="M 77 116 Q 93 109 108 117" fill="none" stroke="#b89f8d" strokeWidth="0.9" />
            <path d="M 132 117 Q 147 109 163 116" fill="none" stroke="#b89f8d" strokeWidth="0.9" />

            {/* Realistic Almond Eyes + Iris + Pupil */}
            <g>
              <path d="M 78 122 Q 93 114 107 122 Q 93 129 78 122 Z" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
              <circle cx="92.5" cy="121.8" r="4.2" fill="#475569" />
              <circle cx="92.5" cy="121.8" r="2" fill="#0f172a" />
              <circle cx="93.8" cy="120.5" r="0.9" fill="#ffffff" />

              <path d="M 133 122 Q 147 114 162 122 Q 147 129 133 122 Z" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
              <circle cx="147.5" cy="121.8" r="4.2" fill="#475569" />
              <circle cx="147.5" cy="121.8" r="2" fill="#0f172a" />
              <circle cx="148.8" cy="120.5" r="0.9" fill="#ffffff" />
            </g>

            {/* Crow's feet subtle guides */}
            <path d="M 72 120 L 64 117 M 72 123 L 64 124 M 72 126 L 66 129" fill="none" stroke="#cbd5e1" strokeWidth="0.8" />
            <path d="M 168 120 L 176 117 M 168 123 L 176 124 M 168 126 L 174 129" fill="none" stroke="#cbd5e1" strokeWidth="0.8" />

            {/* Sculpted Nose bridge, tip & alar wings */}
            <path d="M 116 118 Q 115 138 112 151 Q 108 156 112 159 Q 120 163 128 159 Q 132 156 128 151 Q 125 138 124 118" fill="none" stroke="#b89f8d" strokeWidth="1.2" strokeLinecap="round" />
            <ellipse cx="115" cy="157" rx="2.2" ry="1.2" fill="#9c806e" opacity="0.65" />
            <ellipse cx="125" cy="157" rx="2.2" ry="1.2" fill="#9c806e" opacity="0.65" />

            {/* Nasolabial & Marionette clinical guides */}
            <path d="M 106 157 Q 95 170 91 186" fill="none" stroke="#c9ae9b" strokeDasharray="2.5 2" strokeWidth="1" />
            <path d="M 134 157 Q 145 170 149 186" fill="none" stroke="#c9ae9b" strokeDasharray="2.5 2" strokeWidth="1" />
            <path d="M 96 189 Q 94 202 96 212" fill="none" stroke="#d6bfb0" strokeDasharray="2 2.5" strokeWidth="0.9" />
            <path d="M 144 189 Q 146 202 144 212" fill="none" stroke="#d6bfb0" strokeDasharray="2 2.5" strokeWidth="0.9" />

            {/* Realistic Lips with Cupid's bow */}
            <path
              d="M 98 184 Q 109 177 116 180 Q 120 182 124 180 Q 131 177 142 184 Q 120 187 98 184 Z"
              fill="#df9a9a"
              stroke="#a86d6d"
              strokeWidth="1.1"
            />
            <path
              d="M 98 184 Q 120 187 142 184 Q 131 196 120 196 Q 109 196 98 184 Z"
              fill="#ebb1b1"
              stroke="#a86d6d"
              strokeWidth="1.1"
            />

            {/* Chin / Mentalis contour */}
            <path d="M 110 212 Q 120 216 130 212" fill="none" stroke="#c9ae9b" strokeWidth="1" />

            {/* Injection markers */}
            {value.map((pt, idx) => (
              <g key={pt.id} transform={`translate(${(pt.x / 100) * 240}, ${(pt.y / 100) * 280})`} filter="url(#pinShadow)">
                <circle r="9.5" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
                <text
                  textAnchor="middle"
                  dy="3.5"
                  fill="#ffffff"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  {idx + 1}
                </text>
              </g>
            ))}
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
            {t('Click anywhere on the face/scalp contour on the left to plot Botox units, dermal filler ml, or PRP micro-bolus sites.')}
          </div>
        ) : (
          <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border">
            {value.map((pt, idx) => (
              <div
                key={pt.id}
                className="grid min-w-0 grid-cols-[22px_minmax(0,1fr)_68px_26px] sm:grid-cols-[22px_minmax(0,1fr)_72px_minmax(0,1fr)_26px] items-center gap-1.5 rounded-lg border border-border bg-surface p-1.5 text-xs"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {idx + 1}
                </span>
                <select
                  value={pt.zone}
                  onChange={(e) => updatePoint(pt.id, { zone: e.target.value })}
                  className="min-w-0 w-full rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
                >
                  {ANATOMICAL_ZONES.map((z) => (
                    <option key={z} value={z}>{t(z)}</option>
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
