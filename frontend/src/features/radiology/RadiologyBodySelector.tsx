import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import anteriorImg from '@/assets/physio-body-anterior.webp';
import type { RadiologyProcedure } from './types';

export interface RadiologyBodyRegion {
  id: string;
  label: string;
  hint: string;
  x: number; // percentage on silhouette
  y: number;
  keywords: string[];
}

export const RADIOLOGY_BODY_REGIONS: RadiologyBodyRegion[] = [
  {
    id: 'HEAD',
    label: 'Head & Neck',
    hint: 'Brain, Skull, PNS, Thyroid',
    x: 50,
    y: 10,
    keywords: ['head', 'brain', 'skull', 'pns', 'sinus', 'orbit', 'neck', 'thyroid', 'carotid', 'dental', 'opg', 'mandible'],
  },
  {
    id: 'CHEST',
    label: 'Chest / Thorax',
    hint: 'Chest PA, HRCT, Breast',
    x: 50,
    y: 26,
    keywords: ['chest', 'thorax', 'lung', 'cxr', 'hrct', 'breast', 'mamm', 'rib', 'cardiac', 'echo'],
  },
  {
    id: 'ABDOMEN',
    label: 'Abdomen',
    hint: 'USG Whole/Upper Abd, CT Abd',
    x: 50,
    y: 41,
    keywords: ['abdomen', 'abd', 'liver', 'gall', 'hepat', 'pancrea', 'spleen', 'upper abd', 'whole abd', 'erect abd'],
  },
  {
    id: 'PELVIS',
    label: 'Pelvis / KUB / OB',
    hint: 'KUB, Pelvis, Obstetric USG',
    x: 50,
    y: 52,
    keywords: ['pelvis', 'kub', 'kidney', 'prostate', 'obs', 'obstetric', 'anc', 'fetal', 'tvs', 'scrot', 'uterus', 'hip'],
  },
  {
    id: 'SPINE',
    label: 'Spine',
    hint: 'Cervical, Thoracic, LS Spine',
    x: 50,
    y: 34,
    keywords: ['spine', 'cervical', 'lumbar', 'lumbosacral', 'thoracic', 'dorsal', 'sacrum', 'coccyx', 'ls '],
  },
  {
    id: 'EXTREMITIES',
    label: 'Extremities',
    hint: 'Shoulder, Hand, Knee, Ankle',
    x: 24,
    y: 46,
    keywords: ['hand', 'wrist', 'elbow', 'shoulder', 'humerus', 'forearm', 'finger', 'knee', 'ankle', 'foot', 'femur', 'tibia', 'leg', 'arm', 'joint', 'doppler', 'limb', 'extrem'],
  },
];

export function matchesRadiologyRegion(proc: RadiologyProcedure, regionId: string | null): boolean {
  if (!regionId) return true;
  const reg = RADIOLOGY_BODY_REGIONS.find((r) => r.id === regionId);
  if (!reg) return true;
  const hay = `${proc.bodyPart ?? ''} ${proc.name ?? ''} ${proc.code ?? ''}`.toLowerCase();
  return reg.keywords.some((kw) => hay.includes(kw));
}

export function RadiologyBodySelector({
  procedures,
  selectedRegion,
  onSelectRegion,
}: {
  procedures: RadiologyProcedure[];
  selectedRegion: string | null;
  onSelectRegion: (regionId: string | null) => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          Filter Exam by Body Region
        </span>
        {selectedRegion && (
          <button
            type="button"
            onClick={() => onSelectRegion(null)}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-3 w-3" />
            Show all ({procedures.length})
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* Compact Interactive Silhouette */}
        <div className="relative mx-auto w-[108px] shrink-0 overflow-hidden rounded-lg border border-border bg-slate-950/90 sm:mx-0">
          <img
            src={anteriorImg}
            alt="Radiology anatomical region selector"
            className="block w-full h-auto opacity-90 pointer-events-none select-none"
            draggable={false}
          />
          {RADIOLOGY_BODY_REGIONS.map((reg) => {
            const active = selectedRegion === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                aria-pressed={active}
                title={`${reg.label} (${reg.hint})`}
                onClick={() => onSelectRegion(active ? null : reg.id)}
                style={{ left: `${reg.x}%`, top: `${reg.y}%` }}
                className={cn(
                  'absolute -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 transition-all cursor-pointer',
                  active
                    ? 'scale-125 border-white bg-primary ring-2 ring-primary/50'
                    : 'border-white/80 bg-slate-700/80 hover:scale-115 hover:bg-primary/80',
                )}
              />
            );
          })}
        </div>

        {/* Region Filter Cards */}
        <div className="grid flex-1 grid-cols-2 gap-1.5 sm:grid-cols-3">
          {RADIOLOGY_BODY_REGIONS.map((reg) => {
            const active = selectedRegion === reg.id;
            const matchCount = procedures.filter((p) => matchesRadiologyRegion(p, reg.id)).length;
            return (
              <button
                key={reg.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectRegion(active ? null : reg.id)}
                className={cn(
                  'flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/30'
                    : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground',
                )}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-foreground">{reg.label}</span>
                  <span className="rounded bg-surface-muted px-1 py-0.2 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                    {matchCount}
                  </span>
                </div>
                <span className="mt-0.5 text-[10px] leading-tight text-muted line-clamp-1">{reg.hint}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
