import type { FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Pill,
  Printer,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type {
  IpdAdmission,
  IpdDischargeSummary,
  IpdMedicationAdmin,
  IpdVitalSign,
  DischargeSummaryRequest,
  DischargeType,
} from '../types';

export interface DischargePanelProps {
  admission: IpdAdmission;
  dischargeSummary: IpdDischargeSummary | null;
  form: DischargeSummaryRequest;
  onChange: (next: DischargeSummaryRequest) => void;
  onSaveSummary: (e: FormEvent) => void;
  isBillSettled: boolean;
  netBalance: number;
  pendingMedsCount: number;
  latestVital?: IpdVitalSign | null;
  medications?: IpdMedicationAdmin[];
  onSettleBill: () => void;
  onPrintBill: () => void;
  onPrintDischargeCard: () => void;
  onRequestFinalize: () => void;
}

/** TAB 7: 4-Gate Enterprise Discharge Readiness Bar, 1-click clinical auto-pull helpers & summary form. */
export function DischargePanel({
  admission,
  dischargeSummary,
  form,
  onChange,
  onSaveSummary,
  isBillSettled,
  netBalance,
  pendingMedsCount,
  latestVital,
  medications = [],
  onSettleBill,
  onPrintBill,
  onPrintDischargeCard,
  onRequestFinalize,
}: DischargePanelProps) {
  const t = useT();

  const clinicalComplete = Boolean(
    form.finalDiagnosis.trim() && form.conditionAtDischarge.trim() && form.verifiedByDoctor.trim(),
  );

  const gates = [
    {
      step: '01',
      label: t('Summary Draft'),
      done: Boolean(dischargeSummary),
      detail: dischargeSummary
        ? t('Saved ({number})', { number: dischargeSummary.dischargeNumber })
        : t('Not saved yet'),
      icon: FileCheck2,
    },
    {
      step: '02',
      label: t('Clinical Sign-off'),
      done: clinicalComplete,
      detail: clinicalComplete ? t('Dx & condition filled') : t('Complete diagnosis & condition'),
      icon: Activity,
    },
    {
      step: '03',
      label: t('eMAR Reconciled'),
      done: pendingMedsCount === 0,
      detail:
        pendingMedsCount === 0
          ? t('0 scheduled doses left')
          : t('{count} dose(s) pending', { count: pendingMedsCount }),
      icon: Pill,
    },
    {
      step: '04',
      label: t('Financial Folio'),
      done: isBillSettled,
      detail: isBillSettled
        ? t('Settled ({number})', { number: admission.finalBillNumber || t('Cleared') })
        : t('Due: NPR {amount}', { amount: netBalance.toLocaleString() }),
      icon: CreditCard,
    },
  ];

  const completedCount = gates.filter((g) => g.done).length;
  const readinessPct = Math.round((completedCount / gates.length) * 100);

  const handlePullVitals = () => {
    if (!latestVital) return;
    const parts = [
      latestVital.bpSystolic != null ? `BP ${latestVital.bpSystolic}/${latestVital.bpDiastolic ?? '—'} mmHg` : null,
      latestVital.pulseBpm != null ? `HR ${latestVital.pulseBpm} bpm` : null,
      latestVital.spo2Percent != null ? `SpO2 ${latestVital.spo2Percent}%` : null,
      latestVital.temperatureC != null ? `Temp ${latestVital.temperatureC}°C` : null,
      latestVital.respiratoryRate != null ? `RR ${latestVital.respiratoryRate}/min` : null,
      `NEWS2 ${latestVital.news2Score}`,
    ].filter(Boolean);
    const vitalsLine = `Latest vitals at discharge: ${parts.join(', ')}.`;
    onChange({
      ...form,
      conditionAtDischarge: form.conditionAtDischarge.trim()
        ? `${form.conditionAtDischarge.trim()} — ${vitalsLine}`
        : vitalsLine,
    });
  };

  const handlePullMedications = () => {
    if (medications.length === 0) return;
    const seen = new Set<string>();
    const uniqueLines: string[] = [];
    for (const m of medications) {
      const key = `${m.medicationName.toLowerCase()}|${m.dose.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      uniqueLines.push(
        `${uniqueLines.length + 1}. ${m.medicationName} ${m.dose} (${m.route.replace(/_/g, ' ')}) — ${m.frequency}`,
      );
    }
    const block = uniqueLines.join('\n');
    onChange({
      ...form,
      dischargeMedications: form.dischargeMedications?.trim()
        ? `${form.dischargeMedications.trim()}\n${block}`
        : block,
    });
  };

  return (
    <div className="space-y-5">
      {/* 4-Gate Enterprise Discharge Readiness Strip */}
      <div className="rounded-xl border border-border bg-surface p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-foreground">{t('4-Gate Discharge Readiness')}</h3>
            <p className="text-[11px] text-muted-foreground">
              {t('{done} of {total} clearance gates complete', { done: completedCount, total: gates.length })}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-28 h-1.5 rounded-full bg-surface-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  readinessPct === 100 ? 'bg-emerald-500' : 'bg-primary',
                )}
                style={{ width: `${readinessPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold tabular-nums text-foreground">{readinessPct}%</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {gates.map((gate) => (
            <div
              key={gate.step}
              className={cn(
                'rounded-lg border border-t-2 bg-surface-muted/30 p-3 flex items-start justify-between gap-2',
                gate.done ? 'border-border border-t-emerald-500' : 'border-border border-t-amber-500',
              )}
            >
              <div className="min-w-0">
                <span className="text-[10px] font-mono text-muted-foreground block">
                  {gate.step} · {gate.label}
                </span>
                <p className="mt-0.5 text-xs font-semibold text-foreground truncate">{gate.detail}</p>
              </div>
              {gate.done ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : gate.step === '04' ? (
                <button
                  type="button"
                  onClick={onSettleBill}
                  className="px-2 py-1 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-[10px] font-semibold shrink-0 cursor-pointer"
                >
                  {t('Settle')}
                </button>
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Discharge Summary Form */}
      <div className="bg-surface rounded-xl border border-border p-5 lg:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-border">
          <div>
            <h3 className="text-sm font-semibold text-foreground">{t('Inpatient Discharge Summary & Clearance')}</h3>
            <p className="text-xs text-muted-foreground">
              {t('Complete clinical summary, print A4 discharge card, and release bed right from this chart')}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onPrintBill}
              className="h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium cursor-pointer inline-flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5 text-muted-foreground" /> {t('Print Final Bill')}
            </button>
            <button
              type="button"
              disabled={!dischargeSummary}
              onClick={onPrintDischargeCard}
              className="h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 disabled:opacity-40 text-primary-foreground text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> {t('Print A4 Discharge Card')}
            </button>
          </div>
        </div>

        <form onSubmit={onSaveSummary} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Discharge Type')}</label>
              <select
                value={form.dischargeType}
                onChange={(e) => onChange({ ...form, dischargeType: e.target.value as DischargeType })}
                className={IPD_SELECT_CLASS}
              >
                <option value="PLANNED_RECOVERY">{t('Planned Recovery')}</option>
                <option value="LAMA">{t('LAMA (Left Against Medical Advice)')}</option>
                <option value="DOR">{t('DOR (Discharged on Request)')}</option>
                <option value="REFERRED_HIGHER_CENTER">{t('Referred to Higher Center')}</option>
                <option value="DEATH">{t('Deceased')}</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Final Diagnosis')} *</label>
              <input
                type="text"
                required
                value={form.finalDiagnosis}
                onChange={(e) => onChange({ ...form, finalDiagnosis: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('ICD-10 Code')}</label>
              <input
                type="text"
                placeholder={t('e.g. K80.00')}
                value={form.icd10Code || ''}
                onChange={(e) => onChange({ ...form, icd10Code: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Clinical Summary')} *</label>
              <textarea
                rows={3}
                required
                placeholder={t('e.g. Patient presented with …')}
                value={form.clinicalSummary}
                onChange={(e) => onChange({ ...form, clinicalSummary: e.target.value })}
                className={IPD_TEXTAREA_CLASS}
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Hospital Course')} *</label>
              <textarea
                rows={3}
                required
                placeholder={t('e.g. Admitted under … Managed with … Recovery course was …')}
                value={form.hospitalCourse}
                onChange={(e) => onChange({ ...form, hospitalCourse: e.target.value })}
                className={IPD_TEXTAREA_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-foreground/90">{t('Condition at Discharge')} *</label>
                {latestVital && (
                  <button
                    type="button"
                    onClick={handlePullVitals}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    {t('Pull latest vitals')}
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                placeholder={t('e.g. Hemodynamically stable, afebrile, ambulatory, tolerating oral diet.')}
                value={form.conditionAtDischarge}
                onChange={(e) => onChange({ ...form, conditionAtDischarge: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Procedures Performed')}</label>
              <input
                type="text"
                value={form.proceduresPerformed || ''}
                onChange={(e) => onChange({ ...form, proceduresPerformed: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-foreground/90">
                {t('Discharge Medications & Take-Home Regimen')}
              </label>
              {medications.length > 0 && (
                <button
                  type="button"
                  onClick={handlePullMedications}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  {t('Pull from eMAR ({count})', { count: medications.length })}
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={form.dischargeMedications || ''}
              onChange={(e) => onChange({ ...form, dischargeMedications: e.target.value })}
              className={`${IPD_TEXTAREA_CLASS} font-mono`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Follow-up Instructions')}</label>
              <input
                type="text"
                placeholder={t('e.g. Review in OPD after 7 days with follow-up reports.')}
                value={form.followUpInstructions || ''}
                onChange={(e) => onChange({ ...form, followUpInstructions: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-semibold text-rose-600 dark:text-rose-400 mb-1">{t('Warning Signs')}</label>
              <input
                type="text"
                placeholder={t('e.g. High fever, worsening pain, breathlessness, bleeding')}
                value={form.warningSigns || ''}
                onChange={(e) => onChange({ ...form, warningSigns: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground/90 mb-1">{t('Verified By Doctor')} *</label>
              <input
                type="text"
                required
                value={form.verifiedByDoctor}
                onChange={(e) => onChange({ ...form, verifiedByDoctor: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
            <button
              type="submit"
              className="h-9 px-5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-semibold text-xs cursor-pointer transition-colors"
            >
              {t('Save Summary Draft')}
            </button>

            {admission.status === 'ADMITTED' && (
              <button
                type="button"
                onClick={onRequestFinalize}
                className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer shadow-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('Finalize Discharge & Release Bed')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
