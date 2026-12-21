import type { FormEvent } from 'react';
import { FaPills, FaCircleCheck, FaTriangleExclamation, FaPrint } from 'react-icons/fa6';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type { IpdAdmission, IpdDischargeSummary, DischargeSummaryRequest, DischargeType } from '../types';

export interface DischargePanelProps {
  admission: IpdAdmission;
  dischargeSummary: IpdDischargeSummary | null;
  form: DischargeSummaryRequest;
  onChange: (next: DischargeSummaryRequest) => void;
  onSaveSummary: (e: FormEvent) => void;
  isBillSettled: boolean;
  netBalance: number;
  pendingMedsCount: number;
  onSettleBill: () => void;
  onPrintBill: () => void;
  onPrintDischargeCard: () => void;
  onRequestFinalize: () => void;
}

/** TAB 7: the three-step discharge readiness checklist and the discharge summary form. */
export function DischargePanel({
  admission,
  dischargeSummary,
  form,
  onChange,
  onSaveSummary,
  isBillSettled,
  netBalance,
  pendingMedsCount,
  onSettleBill,
  onPrintBill,
  onPrintDischargeCard,
  onRequestFinalize,
}: DischargePanelProps) {
  const t = useT();

  return (
    <div className="space-y-6">
      {/* 3-Step Discharge Readiness Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div
          className={`p-4 rounded-xl border flex items-center justify-between ${
            dischargeSummary
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-amber-500/10 border-amber-500/30'
          }`}
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              {t('Step 1 • Clinical Summary')}
            </span>
            <strong className="text-foreground">
              {dischargeSummary
                ? t('Saved ({number})', { number: dischargeSummary.dischargeNumber })
                : t('Draft Not Saved Yet')}
            </strong>
          </div>
          {dischargeSummary ? (
            <FaCircleCheck className="text-emerald-600 text-lg shrink-0" />
          ) : (
            <FaTriangleExclamation className="text-amber-500 text-lg shrink-0" />
          )}
        </div>

        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-2 ${
            isBillSettled
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-rose-500/10 border-rose-500/30'
          }`}
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              {t('Step 2 • Financial Clearance')}
            </span>
            <strong className="text-foreground">
              {isBillSettled
                ? t('Cleared ({number})', { number: admission.finalBillNumber || t('Settled') })
                : t('Due: NPR {amount}', { amount: netBalance.toLocaleString() })}
            </strong>
          </div>
          {isBillSettled ? (
            <FaCircleCheck className="text-emerald-600 text-lg shrink-0" />
          ) : (
            <button
              type="button"
              onClick={onSettleBill}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
            >
              {t('Pay & Settle')}
            </button>
          )}
        </div>

        <div
          className={`p-4 rounded-xl border flex items-center justify-between ${
            pendingMedsCount === 0
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-sky-500/10 border-sky-500/30'
          }`}
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              {t('Step 3 • eMAR Verification')}
            </span>
            <strong className="text-foreground">
              {pendingMedsCount === 0
                ? t('All Doses Logged')
                : t('{count} Scheduled Dose(s) Remaining', { count: pendingMedsCount })}
            </strong>
          </div>
          <FaPills className="text-teal-600 text-lg shrink-0" />
        </div>
      </div>

      {/* Discharge Summary Form */}
      <div className="bg-surface rounded-2xl border border-border shadow-xs p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-border">
          <div>
            <h3 className="text-sm font-bold text-foreground">{t('Inpatient Discharge Summary & Clearance')}</h3>
            <p className="text-xs text-muted-foreground">
              {t('Complete clinical summary, print A4 discharge card, and release bed right from this chart')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrintBill}
              className="px-3 py-2 rounded-lg border border-input bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <FaPrint /> {t('Print Final Bill')}
            </button>
            <button
              type="button"
              disabled={!dischargeSummary}
              onClick={onPrintDischargeCard}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <FaPrint /> {t('Print A4 Discharge Card')}
            </button>
          </div>
        </div>

        <form onSubmit={onSaveSummary} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Discharge Type')}</label>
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
              <label className="block font-bold text-foreground/90 mb-1">{t('Final Diagnosis')} *</label>
              <input
                type="text"
                required
                value={form.finalDiagnosis}
                onChange={(e) => onChange({ ...form, finalDiagnosis: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('ICD-10 Code')}</label>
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
              <label className="block font-bold text-foreground/90 mb-1">{t('Clinical Summary')} *</label>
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
              <label className="block font-bold text-foreground/90 mb-1">{t('Hospital Course')} *</label>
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
              <label className="block font-bold text-foreground/90 mb-1">{t('Condition at Discharge')} *</label>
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
              <label className="block font-bold text-foreground/90 mb-1">{t('Procedures Performed')}</label>
              <input
                type="text"
                value={form.proceduresPerformed || ''}
                onChange={(e) => onChange({ ...form, proceduresPerformed: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">
              {t('Discharge Medications & Take-Home Regimen')}
            </label>
            <textarea
              rows={3}
              value={form.dischargeMedications || ''}
              onChange={(e) => onChange({ ...form, dischargeMedications: e.target.value })}
              className={`${IPD_TEXTAREA_CLASS} font-mono`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Follow-up Instructions')}</label>
              <input
                type="text"
                placeholder={t('e.g. Review in OPD after 7 days with follow-up reports.')}
                value={form.followUpInstructions || ''}
                onChange={(e) => onChange({ ...form, followUpInstructions: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-rose-600 mb-1">{t('Warning Signs')}</label>
              <input
                type="text"
                placeholder={t('e.g. High fever, worsening pain, breathlessness, bleeding')}
                value={form.warningSigns || ''}
                onChange={(e) => onChange({ ...form, warningSigns: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Verified By Doctor')} *</label>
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
              className="px-5 py-2.5 rounded-lg bg-foreground text-background hover:opacity-90 font-bold text-xs cursor-pointer shadow-sm"
            >
              {t('Save Summary Draft')}
            </button>

            {admission.status === 'ADMITTED' && (
              <button
                type="button"
                onClick={onRequestFinalize}
                className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-sm inline-flex items-center gap-2"
              >
                <FaCircleCheck />
                {t('Finalize Discharge & Release Bed')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
