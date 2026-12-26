import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useT } from '@/i18n';
import type { IpdAdmission, IpdDischargeSummary } from './types';

interface IpdDischargeSummaryPrintProps {
  admission: IpdAdmission | null;
  summary: IpdDischargeSummary | null;
  onClose: () => void;
}

function formatDischargeType(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Formal A4 medico-legal Inpatient Discharge Summary.
 * Styled as an authentic teaching-hospital clinical record: crisp demographic grid table,
 * hairline-ruled editorial sections on pure white paper, formal Rx medication block,
 * ink-safe advisory split, and physician + patient acknowledgment signatures.
 */
export function IpdDischargeSummaryPrint({ admission, summary, onClose }: IpdDischargeSummaryPrintProps) {
  const t = useT();
  const { branding } = usePrintBranding();

  useEffect(() => {
    if (!admission || !summary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [admission, summary, onClose]);

  if (!admission || !summary) return null;

  const stayDays = Math.max(1, admission.losDays);
  const stayLabel = stayDays === 1 ? t('1 Day') : t('{days} Days', { days: stayDays });

  const summarySheet = (
    <div className="bg-white px-6 py-7 sm:px-10 sm:py-9 text-slate-900 text-[11.5px] leading-[1.55] border border-slate-200 shadow-sm print:border-0 print:shadow-none print:p-0">
      {/* Hospital Letterhead */}
      <PrintLetterhead
        documentTitle={t('Discharge Summary')}
        documentSubtitle={t('Ref: {number} · Printed: {when}', {
          number: summary.dischargeNumber,
          when: new Date().toLocaleString(),
        })}
        className="mb-3"
      />

      {/* Department & Record Identifier Hairline */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-4 border-b border-slate-300 text-[10.5px] text-slate-600">
        <span className="font-medium tracking-wide uppercase">
          {t('Department of Inpatient Services')}
        </span>
        <span className="font-mono font-semibold text-slate-800">
          {summary.dischargeNumber}
        </span>
      </div>

      {/* Formal Ruled Patient & Admission Demographics Table */}
      <table className="w-full border-collapse border border-slate-300 mb-5 text-[11px]">
        <tbody>
          <tr className="border-b border-slate-300">
            <th className="w-[17%] bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Patient Name')}
            </th>
            <td className="w-[33%] px-2.5 py-1.5 font-bold text-slate-950 uppercase border-r border-slate-300">
              {admission.patientName}
            </td>
            <th className="w-[17%] bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('IPD No. / MRN')}
            </th>
            <td className="w-[33%] px-2.5 py-1.5 font-mono font-semibold text-slate-900">
              {admission.admissionNumber}
              {admission.patientMrn ? ` / ${admission.patientMrn}` : ''}
            </td>
          </tr>

          <tr className="border-b border-slate-300">
            <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Age / Gender')}
            </th>
            <td className="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-300">
              {admission.patientAgeGender || t('N/A')}
            </td>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Ward & Bed')}
            </th>
            <td className="px-2.5 py-1.5 font-medium text-slate-900">
              {admission.wardName} — {admission.bedNumber}
            </td>
          </tr>

          <tr className="border-b border-slate-300">
            <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Admitted On')}
            </th>
            <td className="px-2.5 py-1.5 font-medium text-slate-900 tabular-nums border-r border-slate-300">
              {new Date(admission.admissionDate).toLocaleDateString()}
            </td>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Discharged On')}
            </th>
            <td className="px-2.5 py-1.5 font-medium text-slate-900 tabular-nums">
              {summary.dischargeDate ? new Date(summary.dischargeDate).toLocaleDateString() : new Date().toLocaleDateString()}
            </td>
          </tr>

          <tr className={admission.allergies ? 'border-b border-slate-300' : undefined}>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Stay / Outcome')}
            </th>
            <td className="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-300">
              {stayLabel} · {formatDischargeType(summary.dischargeType)}
            </td>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-300">
              {t('Consultant')}
            </th>
            <td className="px-2.5 py-1.5 font-semibold text-slate-950">
              {admission.attendingDoctorName || t('Attending Physician')}
            </td>
          </tr>

          {admission.allergies && (
            <tr>
              <th className="bg-slate-50 px-2.5 py-1.5 text-left text-[9.5px] font-bold uppercase tracking-wider text-red-800 border-r border-slate-300">
                {t('Known Allergies')}
              </th>
              <td colSpan={3} className="px-2.5 py-1.5 font-bold text-red-800">
                {admission.allergies}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Editorial Clinical Record Body — Pure White Paper + Crisp Hairline Dividers */}
      <div className="space-y-4">
        {/* 1. Final Diagnosis */}
        <section className="pb-3.5 border-b border-slate-200">
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
              1. {t('Final Diagnosis')}
            </h4>
            {summary.icd10Code && (
              <span className="text-[10px] font-mono font-semibold text-slate-700">
                ICD-10: {summary.icd10Code}
              </span>
            )}
          </div>
          <p className="text-[13px] font-bold text-slate-950">
            {summary.finalDiagnosis || admission.admittingDiagnosis || t('Pending final diagnosis')}
          </p>
        </section>

        {/* 2. Clinical Summary */}
        {summary.clinicalSummary && (
          <section className="pb-3.5 border-b border-slate-200">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-1">
              2. {t('Clinical Summary & Presentation')}
            </h4>
            <p className="whitespace-pre-line text-slate-800">{summary.clinicalSummary}</p>
          </section>
        )}

        {/* 3. Hospital Course & Procedures */}
        {(summary.hospitalCourse || summary.proceduresPerformed) && (
          <section className="pb-3.5 border-b border-slate-200 space-y-2.5">
            {summary.hospitalCourse && (
              <div>
                <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-1">
                  3. {t('Hospital Course & Clinical Management')}
                </h4>
                <p className="whitespace-pre-line text-slate-800">{summary.hospitalCourse}</p>
              </div>
            )}
            {summary.proceduresPerformed && (
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 block mb-0.5">
                  {t('Procedures / Interventions Performed')}
                </span>
                <p className="whitespace-pre-line text-slate-800">{summary.proceduresPerformed}</p>
              </div>
            )}
          </section>
        )}

        {/* Investigations Summary (only if documented) */}
        {(summary.labInvestigationsSummary || summary.radiologySummary) && (
          <section className="pb-3.5 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {summary.labInvestigationsSummary && (
              <div>
                <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-1">
                  {t('Laboratory Investigations')}
                </h4>
                <p className="whitespace-pre-line text-slate-800">{summary.labInvestigationsSummary}</p>
              </div>
            )}
            {summary.radiologySummary && (
              <div>
                <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-1">
                  {t('Radiology & Imaging')}
                </h4>
                <p className="whitespace-pre-line text-slate-800">{summary.radiologySummary}</p>
              </div>
            )}
          </section>
        )}

        {/* 4. Condition at Discharge & Diet */}
        <section className="pb-3.5 border-b border-slate-200">
          <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-1">
            4. {t('Condition at Discharge')}
          </h4>
          <p className="text-slate-800">{summary.conditionAtDischarge || t('Not recorded')}</p>
          {admission.dietOrder && (
            <p className="mt-1 text-slate-700">
              <strong className="font-semibold text-slate-900">{t('Diet Advice')}:</strong> {admission.dietOrder}
            </p>
          )}
        </section>

        {/* 5. Formal Rx Take-Home Medications Block */}
        <section className="pb-3.5 border-b border-slate-200">
          <div className="flex items-baseline gap-2 mb-1.5">
            <span className="font-serif italic text-base font-bold text-slate-900 leading-none">Rx</span>
            <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
              5. {t('Discharge Medications (Take-Home Regimen)')}
            </h4>
          </div>
          <div className="border-l-2 border-slate-800 pl-3.5 py-1 whitespace-pre-line font-mono text-[11px] text-slate-900">
            {summary.dischargeMedications?.trim() || t('No take-home medications prescribed.')}
          </div>
        </section>

        {/* 6. Follow-Up & Emergency Warning Signs — Crisp Ink-Safe 2-Column Split */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-0.5">
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-1">
              6. {t('Follow-Up Instructions')}
            </h4>
            <p className="whitespace-pre-line text-slate-800">
              {summary.followUpInstructions?.trim() || t('Follow up in Outpatient Department as advised.')}
            </p>
          </div>

          <div className="sm:border-l sm:border-slate-200 sm:pl-5">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-red-800 mb-1">
              {t('Emergency Warning Signs')}
            </h4>
            <p className="whitespace-pre-line text-slate-800">
              {summary.warningSigns?.trim() ||
                t('Return to Emergency immediately for high fever, chest pain, shortness of breath, bleeding, or worsening symptoms.')}
            </p>
          </div>
        </section>
      </div>

      {/* Formal Medico-Legal Signature & Acknowledgment Footer */}
      <div className="mt-10 pt-4 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-3 gap-6 text-[10px]">
        <div>
          <div className="h-10 border-b border-slate-400 mb-1.5" />
          <p className="font-bold text-slate-900 uppercase tracking-wide">{t('Prepared / Verified By')}</p>
          <p className="text-slate-600">{summary.verifiedByDoctor || t('Medical Officer')}</p>
        </div>
        <div>
          <div className="h-10 border-b border-slate-400 mb-1.5" />
          <p className="font-bold text-slate-900 uppercase tracking-wide">{t('Attending Consultant')}</p>
          <p className="text-slate-600">{admission.attendingDoctorName || t('Consultant Physician')}</p>
        </div>
        <div>
          <div className="h-10 border-b border-slate-400 mb-1.5" />
          <p className="font-bold text-slate-900 uppercase tracking-wide">{t('Patient / Attendant')}</p>
          <p className="text-slate-500">{t('Summary & medication instructions received')}</p>
        </div>
      </div>

      {/* Quiet Medico-Legal Footer Line */}
      <div className="mt-5 pt-2 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
        <span>{branding?.name || t('Inpatient Medical Record')} · {t('Confidential Clinical Document')}</span>
        <span className="font-mono">{summary.dischargeNumber}</span>
      </div>
    </div>
  );

  return (
    <>
      <div
        data-print-hide
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-2 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-surface text-foreground rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border bg-surface">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground truncate">
                {t('Discharge Summary')} — {summary.dischargeNumber}
              </h3>
              <p className="text-[11px] text-muted-foreground hidden sm:block">
                {t('A4 Hospital Clinical Record · Ready for print or PDF export')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-lg shadow-xs cursor-pointer transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                {t('Print A4')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                aria-label={t('Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-100 dark:bg-slate-900/60">
            <div className="max-w-[210mm] mx-auto">{summarySheet}</div>
          </div>
        </div>
      </div>

      <PrintPortal>
        <div id="ipd-discharge-summary-print" className="max-w-[210mm] mx-auto">
          {summarySheet}
        </div>
      </PrintPortal>
    </>
  );
}
