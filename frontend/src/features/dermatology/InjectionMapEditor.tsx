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
    <div className="grid gap-4 rounded-xl border border-border bg-surface-muted/30 p-3 md:grid-cols-[210px_1fr]">
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {t('Click Diagram to Mark Site')}
        </div>
        <div className="relative mx-auto w-[200px] select-none rounded-lg border border-border bg-white p-2 shadow-inner dark:bg-slate-950">
          <svg
            viewBox="0 0 240 280"
            className="h-[230px] w-full cursor-crosshair"
            onClick={handleSvgClick}
          >
            {/* Scalp / Head outline */}
            <path
              d="M 55 110 C 52 55, 80 22, 120 22 C 160 22, 188 55, 185 110 C 185 168, 165 224, 120 232 C 75 224, 55 168, 55 110 Z"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="2"
            />
            {/* Neck */}
            <path
              d="M 88 220 L 82 272 M 152 220 L 158 272"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="1.6"
            />
            {/* Hairline / Forehead guide */}
            <path
              d="M 63 82 Q 120 58 177 82"
              fill="none"
              stroke="#e2e8f0"
              strokeDasharray="3 3"
              strokeWidth="1.4"
            />
            {/* Eyebrows & Eyes */}
            <path d="M 76 106 Q 94 98 110 105" fill="none" stroke="#94a3b8" strokeWidth="1.8" />
            <path d="M 130 105 Q 146 98 164 106" fill="none" stroke="#94a3b8" strokeWidth="1.8" />
            <ellipse cx="94" cy="120" rx="13" ry="6" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
            <ellipse cx="146" cy="120" rx="13" ry="6" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
            {/* Nose */}
            <path d="M 120 112 L 116 154 Q 120 160 124 154 Z" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
            {/* Cheekbones / Nasolabial guides */}
            <path d="M 103 160 Q 94 176 92 190" fill="none" stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1.3" />
            <path d="M 137 160 Q 146 176 148 190" fill="none" stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1.3" />
            {/* Lips */}
            <path d="M 99 184 Q 120 178 141 184 Q 120 198 99 184 Z" fill="none" stroke="#94a3b8" strokeWidth="1.5" />

            {/* Injection markers */}
            {value.map((pt, idx) => (
              <g key={pt.id} transform={`translate(${(pt.x / 100) * 240}, ${(pt.y / 100) * 280})`}>
                <circle r="9" fill="#e11d48" stroke="#ffffff" strokeWidth="1.8" />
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

      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {t('Marked Injection / Treatment Sites ({n})', { n: value.length })}
        </div>
        {value.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted">
            {t('Click anywhere on the face/scalp contour on the left to plot Botox units, dermal filler ml, or PRP micro-bolus sites.')}
          </div>
        ) : (
          <div className="max-h-[240px] space-y-2 overflow-y-auto pr-1">
            {value.map((pt, idx) => (
              <div
                key={pt.id}
                className="grid grid-cols-[24px_1fr_80px_1fr_28px] items-center gap-1.5 rounded-lg border border-border bg-surface p-1.5 text-xs"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {idx + 1}
                </span>
                <select
                  value={pt.zone}
                  onChange={(e) => updatePoint(pt.id, { zone: e.target.value })}
                  className="rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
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
                  className="rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
                />
                <input
                  type="text"
                  value={pt.product ?? ''}
                  onChange={(e) => updatePoint(pt.id, { product: e.target.value })}
                  placeholder={t('Product / depth')}
                  className="rounded border border-input bg-surface px-1.5 py-1 text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() => removePoint(pt.id)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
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
