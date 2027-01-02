import { cn } from '@/lib/cn';

export interface ScalpStageOption {
  id: string;
  label: string;
  sublabel: string;
  graftEstimate: string;
  kind: 'normal' | 'nw2' | 'nw3' | 'nw4' | 'nw56' | 'lw1' | 'lw2';
}

export const SCALP_STAGES: ScalpStageOption[] = [
  { id: 'Normal scalp', label: 'Normal', sublabel: 'Full density', graftEstimate: '0 grafts', kind: 'normal' },
  { id: 'Norwood II', label: 'Norwood II', sublabel: 'Mild temple', graftEstimate: '800–1,200 g', kind: 'nw2' },
  { id: 'Norwood III', label: 'Norwood III', sublabel: 'Deep temple', graftEstimate: '1,500–2,200 g', kind: 'nw3' },
  { id: 'Norwood IV', label: 'Norwood IV', sublabel: 'Front + crown', graftEstimate: '2,200–3,000 g', kind: 'nw4' },
  { id: 'Norwood V–VI', label: 'Norwood V–VI', sublabel: 'Extensive loss', graftEstimate: '3,200–4,500 g', kind: 'nw56' },
  { id: 'Ludwig I', label: 'Ludwig I', sublabel: 'Mild part line', graftEstimate: '1,000–1,500 g', kind: 'lw1' },
  { id: 'Ludwig II', label: 'Ludwig II', sublabel: 'Diffuse crown', graftEstimate: '1,800–2,600 g', kind: 'lw2' },
];

function ScalpDiagram({ kind, active }: { kind: ScalpStageOption['kind']; active: boolean }) {
  const hair = active ? '#0f172a' : '#475569';
  const skin = '#f1d5c2';
  return (
    <svg viewBox="0 0 48 56" className="h-12 w-10 shrink-0" aria-hidden="true">
      {/* Head outline */}
      <ellipse cx="24" cy="28" rx="17" ry="22" fill={skin} stroke="#94a3b8" strokeWidth="1.2" />
      {/* Base hair silhouette */}
      <ellipse cx="24" cy="28" rx="15.5" ry="20.5" fill={hair} />
      {/* Hair loss zones */}
      {kind === 'nw2' && (
        <>
          <path d="M12 12 Q16 17 18 11 Z" fill={skin} />
          <path d="M36 12 Q32 17 30 11 Z" fill={skin} />
        </>
      )}
      {kind === 'nw3' && (
        <>
          <path d="M10 14 Q15 24 20 12 Z" fill={skin} />
          <path d="M38 14 Q33 24 28 12 Z" fill={skin} />
        </>
      )}
      {kind === 'nw4' && (
        <>
          <path d="M9 15 Q16 26 24 16 Q32 26 39 15 Q32 8 24 8 Q16 8 9 15 Z" fill={skin} />
          <ellipse cx="24" cy="36" rx="6" ry="5.5" fill={skin} />
        </>
      )}
      {kind === 'nw56' && (
        <ellipse cx="24" cy="24" rx="11.5" ry="15.5" fill={skin} />
      )}
      {kind === 'lw1' && (
        <ellipse cx="24" cy="24" rx="2.2" ry="9" fill={skin} />
      )}
      {kind === 'lw2' && (
        <ellipse cx="24" cy="25" rx="6" ry="10.5" fill={skin} opacity="0.88" />
      )}
      {/* Face nose tick at bottom for orientation */}
      <path d="M21 49.5 L24 53 L27 49.5" fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function NorwoodLudwigPicker({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (stage: ScalpStageOption) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
      {SCALP_STAGES.map((stage) => {
        const active = value.toLowerCase().includes(stage.id.toLowerCase());
        return (
          <button
            key={stage.id}
            type="button"
            onClick={() => onSelect(stage)}
            className={cn(
              'flex flex-col items-center rounded-lg border px-1.5 py-2 text-center transition-colors',
              active
                ? 'border-primary bg-primary/5 text-foreground'
                : 'border-border bg-surface hover:border-primary/40 text-muted',
            )}
          >
            <ScalpDiagram kind={stage.kind} active={active} />
            <span className="mt-1 text-[10px] font-semibold leading-tight text-foreground">{stage.label}</span>
            <span className="text-[9px] leading-tight text-muted">{stage.sublabel}</span>
            <span className="mt-0.5 font-mono text-[9px] text-primary tabular-nums">{stage.graftEstimate}</span>
          </button>
        );
      })}
    </div>
  );
}
