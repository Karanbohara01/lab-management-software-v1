import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Eraser, PenTool, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export type OutcomeScaleKey = 'ODI' | 'WOMAC' | 'SPADI' | 'NDI';

interface ScaleDefinition {
  key: OutcomeScaleKey;
  shortName: string;
  fullName: string;
  regionHint: string;
  maxPerItem: number;
  questions: string[];
  interpret: (pct: number) => string;
}

export const OUTCOME_SCALES: ScaleDefinition[] = [
  {
    key: 'ODI',
    shortName: 'ODI (Back)',
    fullName: 'Oswestry Disability Index (Lumbar / Sciatica)',
    regionHint: 'Lower Back / Lumbar / Sciatica',
    maxPerItem: 5,
    questions: [
      'Pain intensity (0 = No pain, 5 = Worst imaginable)',
      'Lifting objects (0 = Heavy weights OK, 5 = Cannot lift anything)',
      'Walking distance (0 = Unlimited, 5 = Bed-bound / unable)',
      'Sitting tolerance (0 = Any chair indefinitely, 5 = Cannot sit)',
      'Standing & sleeping (0 = Normal, 5 = Severely disturbed)',
    ],
    interpret: (pct) => {
      if (pct <= 20) return `${pct}% — Minimal Disability`;
      if (pct <= 40) return `${pct}% — Moderate Disability`;
      if (pct <= 60) return `${pct}% — Severe Disability`;
      if (pct <= 80) return `${pct}% — Crippling Back Pain`;
      return `${pct}% — Bed-Bound / Extreme Disability`;
    },
  },
  {
    key: 'WOMAC',
    shortName: 'WOMAC (Knee/Hip)',
    fullName: 'WOMAC Osteoarthritis Index (Knee / Hip)',
    regionHint: 'Knee / Hip Osteoarthritis',
    maxPerItem: 4,
    questions: [
      'Pain walking on flat surface (0 = None, 4 = Extreme)',
      'Pain climbing / descending stairs (0 = None, 4 = Extreme)',
      'Morning joint stiffness (0 = None, 4 = Extreme)',
      'Difficulty rising from sitting (0 = None, 4 = Extreme)',
      'Difficulty squatting / bending to floor (0 = None, 4 = Extreme)',
    ],
    interpret: (pct) => {
      if (pct <= 25) return `${pct}% — Mild OA Functional Impact`;
      if (pct <= 50) return `${pct}% — Moderate OA Impact`;
      if (pct <= 75) return `${pct}% — Severe OA Limitation`;
      return `${pct}% — Extreme OA Disability`;
    },
  },
  {
    key: 'SPADI',
    shortName: 'SPADI (Shoulder)',
    fullName: 'Shoulder Pain & Disability Index',
    regionHint: 'Frozen Shoulder / Rotator Cuff',
    maxPerItem: 10,
    questions: [
      'Pain at its worst (0 = No pain, 10 = Worst pain)',
      'Pain lying on affected side (0 = None, 10 = Worst)',
      'Reaching for object on high shelf (0 = No difficulty, 10 = Unable)',
      'Washing back / tucking shirt behind back (0 = Easy, 10 = Unable)',
      'Combing hair / overhead dressing (0 = Easy, 10 = Unable)',
    ],
    interpret: (pct) => {
      if (pct <= 25) return `${pct}% — Mild Shoulder Impairment`;
      if (pct <= 50) return `${pct}% — Moderate Shoulder Limitation`;
      if (pct <= 75) return `${pct}% — Severe Shoulder Disability`;
      return `${pct}% — Profound Shoulder Restriction`;
    },
  },
  {
    key: 'NDI',
    shortName: 'NDI (Neck)',
    fullName: 'Neck Disability Index (Cervical Spine)',
    regionHint: 'Cervical Spondylosis / Neck Pain',
    maxPerItem: 5,
    questions: [
      'Neck pain intensity (0 = None, 5 = Worst imaginable)',
      'Reading / phone / computer use (0 = Unlimited, 5 = Unable)',
      'Headaches associated with neck (0 = None, 5 = Constant severe)',
      'Sleeping with pillow (0 = Undisturbed, 5 = Unable to sleep)',
      'Work & driving / turning neck (0 = Normal, 5 = Unable)',
    ],
    interpret: (pct) => {
      if (pct <= 16) return `${pct}% — Minimal Neck Disability`;
      if (pct <= 36) return `${pct}% — Moderate Neck Disability`;
      if (pct <= 56) return `${pct}% — Severe Neck Disability`;
      return `${pct}% — Complete Neck Disability`;
    },
  },
];

export function parseOutcomeAnswers(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((n) => Number(n) || 0) : [];
  } catch {
    return [];
  }
}

export function OutcomeScorePanel({
  scale,
  answers,
  onChange,
}: {
  scale: OutcomeScaleKey | null;
  answers: number[];
  onChange: (next: {
    scale: OutcomeScaleKey | null;
    score: number | null;
    interpretation: string | null;
    answers: number[];
  }) => void;
}) {
  const activeDef = OUTCOME_SCALES.find((s) => s.key === scale) ?? null;

  const selectScale = (key: OutcomeScaleKey) => {
    const def = OUTCOME_SCALES.find((s) => s.key === key)!;
    const init = def.questions.map(() => Math.round(def.maxPerItem * 0.4));
    const sum = init.reduce((a, b) => a + b, 0);
    const pct = Math.round((sum / (def.questions.length * def.maxPerItem)) * 100);
    onChange({
      scale: key,
      score: pct,
      interpretation: def.interpret(pct),
      answers: init,
    });
  };

  const updateAnswer = (idx: number, val: number) => {
    if (!activeDef) return;
    const nextAns = activeDef.questions.map((_, i) => (i === idx ? val : (answers[i] ?? 0)));
    const sum = nextAns.reduce((a, b) => a + b, 0);
    const pct = Math.round((sum / (activeDef.questions.length * activeDef.maxPerItem)) * 100);
    onChange({
      scale: activeDef.key,
      score: pct,
      interpretation: activeDef.interpret(pct),
      answers: nextAns,
    });
  };

  const computedPct = activeDef
    ? Math.round(
        (activeDef.questions.reduce((acc, _, i) => acc + (answers[i] ?? 0), 0) /
          (activeDef.questions.length * activeDef.maxPerItem)) *
          100,
      )
    : null;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <ClipboardCheck className="h-4 w-4 text-primary" />
            Standardized Outcome Scale
          </div>
          {scale && (
            <button
              type="button"
              onClick={() => onChange({ scale: null, score: null, interpretation: null, answers: [] })}
              className="text-[11px] text-muted hover:text-danger"
            >
              Clear score
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {OUTCOME_SCALES.map((s) => {
            const active = scale === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => selectScale(s.key)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'border-border/80 bg-surface text-foreground hover:border-primary/50'
                }`}
              >
                <div className="text-[11px] font-bold">{s.shortName}</div>
                <div className={`text-[9.5px] truncate ${active ? 'text-primary-foreground/80' : 'text-muted'}`}>
                  {s.regionHint}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activeDef && computedPct != null ? (
        <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
            <div>
              <div className="text-xs font-bold text-foreground">{activeDef.fullName}</div>
              <div className="text-[11px] text-muted">{activeDef.interpret(computedPct)}</div>
            </div>
            <div className="text-right">
              <div
                className={`font-mono text-xl font-bold ${
                  computedPct >= 60 ? 'text-danger' : computedPct >= 35 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                {computedPct}%
              </div>
              <div className="text-[9.5px] uppercase tracking-wider text-muted">Disability Index</div>
            </div>
          </div>

          <div className="space-y-2.5">
            {activeDef.questions.map((q, idx) => {
              const val = answers[idx] ?? 0;
              return (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-foreground/90 font-medium">{idx + 1}. {q}</span>
                    <span className="font-mono font-bold text-primary shrink-0">
                      {val} / {activeDef.maxPerItem}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={activeDef.maxPerItem}
                    step={1}
                    value={val}
                    onChange={(e) => updateAnswer(idx, Number(e.target.value))}
                    className="w-full accent-primary cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border/70 p-6 text-center text-xs text-muted">
          Choose <strong>ODI</strong> (Back), <strong>WOMAC</strong> (Knee), <strong>SPADI</strong> (Shoulder), or <strong>NDI</strong> (Neck) to compute an evidence-based functional disability index (0–100%).
        </div>
      )}
    </div>
  );
}

const DEFAULT_CONSENT_PROCEDURE = 'Electrotherapy & Manual Physiotherapy';

const CONSENT_PROCEDURES = [
  DEFAULT_CONSENT_PROCEDURE,
  'Acupuncture / Dry Needling Therapy',
  'Spinal Traction & Joint Manipulation',
  'Home-Visit Physiotherapy & Neuro Rehab',
];

export function DigitalConsentPad({
  patientName,
  signed,
  procedure,
  signerName,
  signatureData,
  signedAt,
  onChange,
}: {
  patientName: string;
  signed: boolean;
  procedure: string;
  signerName: string;
  signatureData: string | null;
  signedAt?: string | null;
  onChange: (next: {
    signed: boolean;
    procedure: string;
    signerName: string;
    signatureData: string | null;
  }) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(Boolean(signatureData));

  useEffect(() => {
    setHasStroke(Boolean(signatureData));
  }, [signatureData]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onChange({
      signed: true,
      procedure: procedure || DEFAULT_CONSENT_PROCEDURE,
      signerName: signerName || patientName,
      signatureData: dataUrl,
    });
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange({
      signed: false,
      procedure: procedure || DEFAULT_CONSENT_PROCEDURE,
      signerName: signerName || patientName,
      signatureData: null,
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Digital Informed Patient Consent
          </div>
          {signed ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-500">
              <CheckCircle2 className="h-3 w-3" />
              Signed{signedAt ? ` · ${new Date(signedAt).toLocaleDateString()}` : ''}
            </span>
          ) : (
            <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-500">
              Pending Signature
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-muted">Consent Scope / Procedure</label>
            <select
              value={procedure || DEFAULT_CONSENT_PROCEDURE}
              onChange={(e) =>
                onChange({ signed, procedure: e.target.value, signerName: signerName || patientName, signatureData })
              }
              className="h-8 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
            >
              {CONSENT_PROCEDURES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-muted">Patient / Guardian Signer Name</label>
            <Input
              className="h-8 text-xs"
              value={signerName}
              placeholder={patientName}
              onChange={(e) =>
                onChange({
                  signed,
                  procedure: procedure || DEFAULT_CONSENT_PROCEDURE,
                  signerName: e.target.value,
                  signatureData,
                })
              }
            />
          </div>
        </div>

        {/* Bilingual EN/NE clinical consent declaration */}
        <div className="rounded-lg border border-border/60 bg-surface p-2.5 text-[11px] leading-relaxed text-muted">
          <p className="text-foreground/90">
            I hereby consent to <strong>{procedure || DEFAULT_CONSENT_PROCEDURE}</strong>. The benefits, precautions,
            and electrotherapy safety contraindications (pacemaker, metal implant, pregnancy, DVT, sensory loss)
            have been explained to me and I have disclosed all relevant medical conditions.
          </p>
          <p className="mt-1 text-[10.5px]">
            मलाई फिजियोथेरापी उपचारका फाइदा, सावधानी र जोखिमबारे स्पष्ट जानकारी गराइएको छ र म यस उपचारका लागि स्वेच्छाले सहमति जनाउँदछु।
          </p>
        </div>

        {/* Touch & Mouse Signature Pad */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 font-medium text-muted">
              <PenTool className="h-3 w-3 text-primary" />
              Sign below using mouse, touch screen, or stylus
            </span>
            <Button type="button" size="sm" variant="ghost" onClick={clearPad}>
              <Eraser className="h-3.5 w-3.5 mr-1" />
              Clear &amp; Re-sign
            </Button>
          </div>

          {signatureData && !drawingRef.current && (
            <div className="rounded-lg border border-emerald-500/35 bg-white p-2 flex flex-col items-center">
              <img
                src={signatureData}
                alt="Patient consent signature"
                className="max-h-24 w-auto object-contain"
              />
              <span className="mt-1 text-[10px] font-medium text-slate-500">
                Captured Signature · {signerName || patientName}
              </span>
            </div>
          )}

          <div
            className={`relative overflow-hidden rounded-lg border-2 border-dashed ${
              hasStroke ? 'border-emerald-500/50' : 'border-border'
            } bg-white ${signatureData ? 'hidden' : 'block'}`}
          >
            <canvas
              ref={canvasRef}
              width={560}
              height={150}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-32 w-full touch-none cursor-crosshair block"
            />
            {!hasStroke && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                Sign here (Patient / Attendant)
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
