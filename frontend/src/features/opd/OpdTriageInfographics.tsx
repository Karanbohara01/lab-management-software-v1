import { cn } from '@/lib/cn';

interface PainFaceOption {
  score: number;
  label: string;
  accent: string;
  faceTone: string;
  stroke: string;
  mouthPath: string;
  brows?: 'neutral' | 'worried' | 'cry';
  tears?: boolean;
}

const WONG_BAKER_FACES: PainFaceOption[] = [
  {
    score: 0,
    label: 'No Hurt',
    accent: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    faceTone: '#fef3c7',
    stroke: '#059669',
    mouthPath: 'M14 27 Q22 33 30 27',
    brows: 'neutral',
  },
  {
    score: 2,
    label: 'Hurts Little Bit',
    accent: 'border-lime-500/60 bg-lime-500/10 text-lime-700 dark:text-lime-300',
    faceTone: '#fef3c7',
    stroke: '#65a30d',
    mouthPath: 'M15 28 Q22 31 29 28',
    brows: 'neutral',
  },
  {
    score: 4,
    label: 'Hurts Little More',
    accent: 'border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    faceTone: '#fde68a',
    stroke: '#d97706',
    mouthPath: 'M15 29 L29 29',
    brows: 'neutral',
  },
  {
    score: 6,
    label: 'Hurts Even More',
    accent: 'border-orange-500/60 bg-orange-500/10 text-orange-800 dark:text-orange-300',
    faceTone: '#fed7aa',
    stroke: '#ea580c',
    mouthPath: 'M15 31 Q22 26 29 31',
    brows: 'worried',
  },
  {
    score: 8,
    label: 'Hurts Whole Lot',
    accent: 'border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    faceTone: '#fecdd3',
    stroke: '#e11d48',
    mouthPath: 'M14 32 Q22 24 30 32',
    brows: 'worried',
  },
  {
    score: 10,
    label: 'Hurts Worst',
    accent: 'border-red-600/70 bg-red-600/12 text-red-700 dark:text-red-300',
    faceTone: '#fecaca',
    stroke: '#dc2626',
    mouthPath: 'M14 33 Q22 24 30 33',
    brows: 'cry',
    tears: true,
  },
];

function PainFaceSvg({ face }: { face: PainFaceOption }) {
  return (
    <svg viewBox="0 0 44 44" className="h-9 w-9 shrink-0" aria-hidden="true">
      <circle cx="22" cy="22" r="19" fill={face.faceTone} stroke={face.stroke} strokeWidth="2" />
      {/* Brows */}
      {face.brows === 'worried' && (
        <>
          <path d="M12 15 L18 13" stroke={face.stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M32 15 L26 13" stroke={face.stroke} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {face.brows === 'cry' && (
        <>
          <path d="M11 16 L18 12" stroke={face.stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M33 16 L26 12" stroke={face.stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {/* Eyes */}
      <circle cx="16" cy="19" r="2" fill={face.stroke} />
      <circle cx="28" cy="19" r="2" fill={face.stroke} />
      {/* Tears for 10 */}
      {face.tears && (
        <>
          <path d="M14 23 C13 25, 13 27, 14.5 27 C16 27, 16 25, 14 23 Z" fill="#38bdf8" />
          <path d="M30 23 C29 25, 29 27, 30.5 27 C32 27, 32 25, 30 23 Z" fill="#38bdf8" />
        </>
      )}
      {/* Mouth */}
      <path d={face.mouthPath} fill="none" stroke={face.stroke} strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Wong-Baker FACES Pain Rating Scale (0–10) with click-to-unselect back to 0
 * plus compact 0–10 numeric buttons for odd-number scores.
 */
export function WongBakerPainScale({
  value,
  onChange,
}: {
  value: number;
  onChange: (score: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {WONG_BAKER_FACES.map((face) => {
          const active = value === face.score;
          return (
            <button
              key={face.score}
              type="button"
              aria-pressed={active}
              title={active && face.score > 0 ? 'Click again to reset to 0' : `${face.score} — ${face.label}`}
              onClick={() => onChange(active && face.score > 0 ? 0 : face.score)}
              className={cn(
                'flex flex-col items-center rounded-xl border px-1.5 py-2 text-center transition-all cursor-pointer',
                active
                  ? cn(face.accent, 'ring-1 ring-current/30')
                  : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground',
              )}
            >
              <PainFaceSvg face={face} />
              <span className="mt-1 font-mono text-xs font-bold tabular-nums">{face.score}</span>
              <span className="text-[10px] leading-tight">{face.label}</span>
            </button>
          );
        })}
      </div>

      {/* Fine-grained 0–10 selector for odd intermediate values */}
      <div className="grid grid-cols-6 gap-1 sm:grid-cols-11">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
          const active = value === n;
          const activeStyle =
            n >= 7
              ? 'border-rose-500 bg-rose-500 text-white'
              : n >= 4
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-emerald-600 bg-emerald-600 text-white';
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(active && n > 0 ? 0 : n)}
              aria-pressed={active}
              className={cn(
                'h-7 rounded-md border text-[11px] font-semibold tabular-nums transition-colors cursor-pointer',
                active
                  ? activeStyle
                  : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground',
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Live WHO BMI visual bar (Underweight <18.5 · Normal 18.5–24.9 · Overweight 25–29.9 · Obese >=30).
 */
export function BmiVisualGauge({ bmi }: { bmi: number | null }) {
  if (bmi == null || !Number.isFinite(bmi) || bmi <= 0) return null;
  // Scale spans BMI 14..40
  const pct = Math.max(2, Math.min(98, ((bmi - 14) / (40 - 14)) * 100));
  return (
    <div className="mt-3 space-y-1.5 border-t border-border/70 pt-2.5">
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-muted flex">
        <div className="h-full bg-sky-400/80" style={{ width: '17.3%' }} title="Underweight (<18.5)" />
        <div className="h-full bg-emerald-500/85" style={{ width: '25%' }} title="Normal (18.5–24.9)" />
        <div className="h-full bg-amber-400/90" style={{ width: '19.2%' }} title="Overweight (25–29.9)" />
        <div className="h-full bg-rose-500/85 flex-1" title="Obese (>=30)" />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-white bg-foreground shadow-sm transition-all duration-300"
          style={{ left: `${pct}%` }}
          aria-hidden
        />
      </div>
      <div className="flex justify-between text-[10px] text-muted tabular-nums">
        <span>Under &lt;18.5</span>
        <span>Normal 18.5–24.9</span>
        <span>Over 25–29.9</span>
        <span>Obese ≥30</span>
      </div>
    </div>
  );
}

/**
 * Live clinical BP stage + SpO2 oxygenation visual bar strip.
 */
export function BpSpo2VisualStrip({
  systolic,
  diastolic,
  spo2,
}: {
  systolic: number | null;
  diastolic: number | null;
  spo2: number | null;
}) {
  const hasBp = systolic != null && systolic > 0 && diastolic != null && diastolic > 0;
  const hasSpo2 = spo2 != null && spo2 > 0;
  if (!hasBp && !hasSpo2) return null;

  let bpLabel = 'Normal';
  let bpTone = 'text-emerald-600 dark:text-emerald-400';
  let bpPct = 35;
  if (hasBp) {
    if (systolic! < 90 || diastolic! < 60) {
      bpLabel = 'Hypotensive';
      bpTone = 'text-sky-600 dark:text-sky-400';
      bpPct = 10;
    } else if (systolic! >= 180 || diastolic! >= 120) {
      bpLabel = 'Hypertensive Crisis';
      bpTone = 'text-rose-600 dark:text-rose-400';
      bpPct = 96;
    } else if (systolic! >= 140 || diastolic! >= 90) {
      bpLabel = 'Stage 2 HTN';
      bpTone = 'text-rose-600 dark:text-rose-400';
      bpPct = 80;
    } else if (systolic! >= 130 || diastolic! >= 80) {
      bpLabel = 'Stage 1 HTN';
      bpTone = 'text-amber-600 dark:text-amber-400';
      bpPct = 62;
    } else if (systolic! >= 120 && diastolic! < 80) {
      bpLabel = 'Elevated';
      bpTone = 'text-amber-600 dark:text-amber-400';
      bpPct = 48;
    } else {
      bpLabel = 'Normal';
      bpTone = 'text-emerald-600 dark:text-emerald-400';
      bpPct = 30;
    }
  }

  const spo2Pct = hasSpo2 ? Math.max(2, Math.min(98, ((spo2! - 80) / 20) * 100)) : 0;
  const spo2Label = !hasSpo2
    ? ''
    : spo2! < 90
      ? 'Critical Hypoxemia'
      : spo2! < 95
        ? 'Borderline Low'
        : 'Normal Oxygenation';
  const spo2Tone = !hasSpo2
    ? ''
    : spo2! < 90
      ? 'text-rose-600 dark:text-rose-400'
      : spo2! < 95
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-emerald-600 dark:text-emerald-400';

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-border bg-surface-muted/25 p-3">
      {hasBp && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-foreground tabular-nums">
              BP {systolic}/{diastolic} mmHg
            </span>
            <span className={cn('font-semibold', bpTone)}>{bpLabel}</span>
          </div>
          <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div className="h-full bg-sky-400/80" style={{ width: '18%' }} />
            <div className="h-full bg-emerald-500/85" style={{ width: '25%' }} />
            <div className="h-full bg-amber-400/90" style={{ width: '27%' }} />
            <div className="h-full bg-rose-500/85 flex-1" />
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full border-2 border-white bg-foreground shadow-xs transition-all duration-300"
              style={{ left: `${bpPct}%` }}
              aria-hidden
            />
          </div>
        </div>
      )}

      {hasSpo2 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-foreground tabular-nums">SpO2 {spo2}%</span>
            <span className={cn('font-semibold', spo2Tone)}>{spo2Label}</span>
          </div>
          <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div className="h-full bg-rose-500/85" style={{ width: '50%' }} />
            <div className="h-full bg-amber-400/90" style={{ width: '25%' }} />
            <div className="h-full bg-emerald-500/85 flex-1" />
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full border-2 border-white bg-foreground shadow-xs transition-all duration-300"
              style={{ left: `${spo2Pct}%` }}
              aria-hidden
            />
          </div>
        </div>
      )}
    </div>
  );
}
