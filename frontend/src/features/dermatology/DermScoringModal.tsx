import { useMemo, useState } from 'react';
import { Calculator, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { useT } from '@/i18n';
import {
  calculateBsa,
  calculateGags,
  calculateIsotretinoin,
  calculateMmasi,
  type BsaInput,
  type GagsInput,
  type MmasiInput,
  type MmasiRegion,
} from './dermScoring';

const GAGS_GRADES = [
  { value: 0, label: '0 · None' },
  { value: 1, label: '1 · Comedones' },
  { value: 2, label: '2 · Papules' },
  { value: 3, label: '3 · Pustules' },
  { value: 4, label: '4 · Nodules' },
];

const MMASI_AREAS = [
  { value: 0, label: '0%' },
  { value: 1, label: '<10%' },
  { value: 2, label: '10–29%' },
  { value: 3, label: '30–49%' },
  { value: 4, label: '50–69%' },
  { value: 5, label: '70–89%' },
  { value: 6, label: '90–100%' },
];

const MMASI_DARKNESS = [
  { value: 0, label: '0 · Absent' },
  { value: 1, label: '1 · Slight' },
  { value: 2, label: '2 · Mild' },
  { value: 3, label: '3 · Marked' },
  { value: 4, label: '4 · Severe' },
];

type ScoringTool = 'gags' | 'mmasi' | 'bsa' | 'iso' | 'itch';

interface DermScoringModalProps {
  open: boolean;
  onClose: () => void;
  onInsertScore: (summaryLine: string) => void;
}

/**
 * Interactive Clinical Dermatology Calculators:
 *  - GAGS (Global Acne Grading System, 0–44)
 *  - mMASI (Modified Melasma Area & Severity Index, 0–24)
 *  - BSA % (Body Surface Area Rule of 9s — Psoriasis / Vitiligo / Eczema)
 *  - Isotretinoin Cumulative Dose (120–150 mg/kg tracker)
 *  - Pruritus / Itch-VAS (0–10)
 */
export function DermScoringModal({ open, onClose, onInsertScore }: DermScoringModalProps) {
  const t = useT();
  const [tool, setTool] = useState<ScoringTool>('gags');

  const [gags, setGags] = useState<GagsInput>({
    forehead: 1,
    rightCheek: 2,
    leftCheek: 2,
    nose: 1,
    chin: 1,
    chestBack: 0,
  });

  const [mmasi, setMmasi] = useState<MmasiInput>({
    forehead: { area: 1, darkness: 2 },
    leftMalar: { area: 2, darkness: 2 },
    rightMalar: { area: 2, darkness: 2 },
    chin: { area: 0, darkness: 0 },
  });

  const [bsa, setBsa] = useState<BsaInput>({
    headNeck: 0,
    anteriorTrunk: 2,
    posteriorTrunk: 0,
    leftArm: 1,
    rightArm: 1,
    leftLeg: 0,
    rightLeg: 0,
    genitalia: 0,
  });

  const [isoWeight, setIsoWeight] = useState('60');
  const [isoDailyMg, setIsoDailyMg] = useState('20');
  const [isoMonths, setIsoMonths] = useState('2');
  const [isoTarget, setIsoTarget] = useState('120');

  const [itchVas, setItchVas] = useState(5);

  const gagsResult = useMemo(() => calculateGags(gags), [gags]);
  const mmasiResult = useMemo(() => calculateMmasi(mmasi), [mmasi]);
  const bsaResult = useMemo(() => calculateBsa(bsa), [bsa]);
  const isoResult = useMemo(
    () =>
      calculateIsotretinoin({
        weightKg: Number(isoWeight) || 60,
        dailyDoseMg: Number(isoDailyMg) || 20,
        monthsCompleted: Number(isoMonths) || 0,
        targetMgPerKg: Number(isoTarget) || 120,
      }),
    [isoWeight, isoDailyMg, isoMonths, isoTarget],
  );

  const itchLabel =
    itchVas === 0 ? 'None' : itchVas <= 3 ? 'Mild' : itchVas <= 6 ? 'Moderate' : itchVas <= 8 ? 'Severe' : 'Very Severe';
  const itchSummary = `Pruritus / Itch-VAS: ${itchVas}/10 (${itchLabel})`;

  const currentSummary =
    tool === 'gags'
      ? gagsResult.summaryLine
      : tool === 'mmasi'
        ? mmasiResult.summaryLine
        : tool === 'bsa'
          ? bsaResult.summaryLine
          : tool === 'iso'
            ? isoResult.summaryLine
            : itchSummary;

  const setRegion = (key: keyof MmasiInput, patch: Partial<MmasiRegion>) => {
    setMmasi((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Clinical Dermatology Calculators')}
      description={t('Objective severity & systemic dosing calculators — inserts directly into Clinical Findings.')}
      icon={<Calculator className="h-4 w-4 text-rose-600" aria-hidden />}
      size="lg"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'gags', label: t('Acne · GAGS') },
              { id: 'mmasi', label: t('Melasma · mMASI') },
              { id: 'bsa', label: t('BSA % (Rule of 9s)') },
              { id: 'iso', label: t('Isotretinoin Dose') },
              { id: 'itch', label: t('Itch-VAS (0–10)') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tool === item.id
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'border border-border bg-surface-muted/60 text-muted hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tool === 'gags' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-rose-500/25 bg-rose-500/5 px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-muted">{t('Global Acne Grading System (GAGS)')}</div>
                <div className="mt-0.5 text-xl font-bold text-foreground">
                  {gagsResult.score} <span className="text-xs font-normal text-muted">/ 44</span>
                </div>
              </div>
              <Badge tone={gagsResult.score >= 31 ? 'danger' : gagsResult.score >= 19 ? 'warning' : 'success'}>
                {gagsResult.severity}
              </Badge>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {(
                [
                  { key: 'forehead', label: 'Forehead (×2)' },
                  { key: 'rightCheek', label: 'Right Cheek (×2)' },
                  { key: 'leftCheek', label: 'Left Cheek (×2)' },
                  { key: 'nose', label: 'Nose (×1)' },
                  { key: 'chin', label: 'Chin (×1)' },
                  { key: 'chestBack', label: 'Chest & Upper Back (×3)' },
                ] as const
              ).map((r) => (
                <div key={r.key} className="rounded-lg border border-border bg-surface p-2.5">
                  <div className="mb-1.5 text-xs font-semibold text-foreground">{t(r.label)}</div>
                  <div className="flex flex-wrap gap-1">
                    {GAGS_GRADES.map((g) => (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => setGags((prev) => ({ ...prev, [r.key]: g.value }))}
                        className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                          gags[r.key] === g.value
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-border bg-surface-muted/50 text-muted hover:text-foreground'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tool === 'mmasi' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-muted">{t('Modified Melasma Area & Severity Index (mMASI)')}</div>
                <div className="mt-0.5 text-xl font-bold text-foreground">
                  {mmasiResult.score.toFixed(1)} <span className="text-xs font-normal text-muted">/ 24.0</span>
                </div>
              </div>
              <Badge tone={mmasiResult.score >= 12 ? 'danger' : mmasiResult.score >= 6 ? 'warning' : 'success'}>
                {mmasiResult.severity}
              </Badge>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  { key: 'forehead', label: 'Forehead (30%)' },
                  { key: 'rightMalar', label: 'Right Malar Cheek (30%)' },
                  { key: 'leftMalar', label: 'Left Malar Cheek (30%)' },
                  { key: 'chin', label: 'Chin (10%)' },
                ] as const
              ).map((r) => (
                <div key={r.key} className="grid gap-2 rounded-lg border border-border bg-surface p-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 text-xs font-semibold text-foreground">{t(r.label)} · {t('Area')}</div>
                    <div className="flex flex-wrap gap-1">
                      {MMASI_AREAS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setRegion(r.key, { area: opt.value })}
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            mmasi[r.key].area === opt.value
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : 'border-border bg-surface-muted/50 text-muted hover:text-foreground'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold text-foreground">{t('Darkness (D)')}</div>
                    <div className="flex flex-wrap gap-1">
                      {MMASI_DARKNESS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setRegion(r.key, { darkness: opt.value })}
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            mmasi[r.key].darkness === opt.value
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-border bg-surface-muted/50 text-muted hover:text-foreground'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tool === 'bsa' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-muted">{t('Body Surface Area (Psoriasis / Vitiligo / Eczema)')}</div>
                <div className="mt-0.5 text-xl font-bold text-foreground">
                  {bsaResult.totalPercent}% <span className="text-xs font-normal text-muted">BSA (1 patient palm ≈ 1%)</span>
                </div>
              </div>
              <Badge tone={bsaResult.totalPercent > 10 ? 'danger' : bsaResult.totalPercent >= 3 ? 'warning' : 'success'}>
                {bsaResult.severity}
              </Badge>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {(
                [
                  { key: 'headNeck', label: 'Head & Neck', max: 9 },
                  { key: 'anteriorTrunk', label: 'Chest & Abdomen', max: 18 },
                  { key: 'posteriorTrunk', label: 'Upper & Lower Back', max: 18 },
                  { key: 'leftArm', label: 'Left Arm', max: 9 },
                  { key: 'rightArm', label: 'Right Arm', max: 9 },
                  { key: 'leftLeg', label: 'Left Leg', max: 18 },
                  { key: 'rightLeg', label: 'Right Leg', max: 18 },
                  { key: 'genitalia', label: 'Perineum / Groin', max: 1 },
                ] as const
              ).map((r) => (
                <div key={r.key} className="rounded-lg border border-border bg-surface p-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-foreground">{t(r.label)}</span>
                    <span className="font-mono text-rose-600">{bsa[r.key]}% / {r.max}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={r.max}
                    step={0.5}
                    value={bsa[r.key]}
                    onChange={(e) => setBsa((prev) => ({ ...prev, [r.key]: Number(e.target.value) }))}
                    className="mt-1.5 w-full accent-rose-600"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {tool === 'iso' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-muted">{t('Isotretinoin Cumulative Dose Progress')}</div>
                  <div className="mt-0.5 text-xl font-bold text-foreground">
                    {isoResult.cumulativeMgPerKg} <span className="text-xs font-normal text-muted">/ {isoTarget} mg/kg</span>
                  </div>
                </div>
                <Badge tone={isoResult.percentComplete >= 100 ? 'success' : 'info'}>
                  {isoResult.percentComplete}% · ~{isoResult.monthsRemaining} mo left
                </Badge>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-rose-600 transition-all"
                  style={{ width: `${isoResult.percentComplete}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
                <span>Daily: <strong className="text-foreground">{isoResult.mgPerKgPerDay} mg/kg/day</strong></span>
                <span>Completed: <strong className="text-foreground">{isoResult.cumulativeMg.toLocaleString()} mg</strong></span>
                <span>Target: <strong className="text-foreground">{isoResult.targetTotalMg.toLocaleString()} mg</strong></span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <Input
                label={t('Weight (kg)')}
                type="number"
                min="25"
                max="150"
                value={isoWeight}
                onChange={(e) => setIsoWeight(e.target.value)}
              />
              <Input
                label={t('Daily Dose (mg)')}
                type="number"
                min="5"
                max="100"
                step="5"
                value={isoDailyMg}
                onChange={(e) => setIsoDailyMg(e.target.value)}
              />
              <Input
                label={t('Months Taken')}
                type="number"
                min="0"
                max="24"
                step="0.5"
                value={isoMonths}
                onChange={(e) => setIsoMonths(e.target.value)}
              />
              <Input
                label={t('Target (mg/kg)')}
                type="number"
                min="100"
                max="150"
                step="10"
                value={isoTarget}
                onChange={(e) => setIsoTarget(e.target.value)}
              />
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
              <strong>{t('Safety Reminder')}:</strong> {t('Check baseline & 6–8 wk LFT + Fasting Lipids · Strict pregnancy prevention (teratogenic) · Avoid ablative lasers / waxing for 6 months.')}
            </div>
          </div>
        )}

        {tool === 'itch' && (
          <div className="space-y-4 rounded-xl border border-border bg-surface-muted/30 p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-muted">{t('Peak Pruritus / Itch Visual Analog Scale')}</div>
                <div className="mt-0.5 text-2xl font-bold text-foreground">
                  {itchVas} <span className="text-xs font-normal text-muted">/ 10 · {itchLabel}</span>
                </div>
              </div>
              <Badge tone={itchVas >= 7 ? 'danger' : itchVas >= 4 ? 'warning' : 'success'}>{itchLabel}</Badge>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={itchVas}
              onChange={(e) => setItchVas(Number(e.target.value))}
              className="w-full accent-rose-600"
            />
            <div className="flex justify-between text-[10px] font-semibold text-muted">
              <span>0 · No itch</span>
              <span>3 · Mild</span>
              <span>6 · Moderate</span>
              <span>10 · Worst imaginable</span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="font-mono text-xs font-semibold text-foreground">{currentSummary}</span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('Cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                onInsertScore(currentSummary);
                onClose();
              }}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {t('Insert into EMR Findings')}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
