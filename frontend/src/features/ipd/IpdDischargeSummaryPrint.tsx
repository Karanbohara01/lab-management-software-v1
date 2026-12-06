import { useEffect } from 'react';
import { FaNotesMedical, FaTriangleExclamation, FaCalendarCheck } from 'react-icons/fa6';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useT } from '@/i18n';
import type { IpdAdmission, IpdDischargeSummary } from './types';

interface IpdDischargeSummaryPrintProps {
  admission: IpdAdmission | null;
  summary: IpdDischargeSummary | null;
  onClose: () => void;
}

/**
 * The A4 discharge card. The clinic masthead comes from the shared {@link PrintLetterhead} (the
 * signed-in clinic's own branding) rather than a direct fetch of the laboratory profile, which
 * needs `SETTINGS_READ` and fails for a nurse printing a discharge card at the bedside.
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

  const summarySheet = (
    <div className="bg-white p-4 sm:p-8 rounded-xl border border-neutral-200 text-neutral-900 text-xs leading-relaxed shadow-xs print:border-0 print:rounded-none print:shadow-none print:p-0">
      <PrintLetterhead
        documentTitle={t('Discharge Summary')}
        documentSubtitle={t('Ref: {number} • Printed: {when}', { number: summary.dischargeNumber, when: new Date().toLocaleString() })}
        className="mb-4"
      />
      <p className="-mt-3 mb-4 text-[11px] font-semibold text-neutral-600">
        {t('Department of Inpatient Services & Critical Care Medicine')}
      </p>

            {/* Patient Meta Matrix Box */}
            <div className="bg-neutral-50 border border-neutral-300 rounded-lg p-3 sm:p-3.5 mb-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-y-2.5 gap-x-4 text-[11px]">
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Patient Full Name')}</span>
              <span className="font-extrabold text-neutral-950 uppercase">{admission.patientName}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('IPD Number / MRN')}</span>
              <span className="font-bold text-neutral-900">
                {admission.admissionNumber} / {admission.patientMrn || t('N/A')}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Age / Gender')}</span>
              <span className="font-bold text-neutral-900">{admission.patientAgeGender || t('N/A')}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Ward & Bed')}</span>
              <span className="font-bold text-neutral-900">
                {admission.wardName} - {admission.bedNumber}
              </span>
            </div>

            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Date of Admission')}</span>
              <span className="font-semibold text-neutral-900">
                {new Date(admission.admissionDate).toLocaleDateString()}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Date of Discharge')}</span>
              <span className="font-semibold text-neutral-900">
                {summary.dischargeDate ? new Date(summary.dischargeDate).toLocaleDateString() : t('Today')}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Length of Stay / Type')}</span>
              <span className="font-semibold text-neutral-900">
                {t('{days} Days ({type})', { days: admission.losDays, type: summary.dischargeType.replace(/_/g, ' ') })}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">{t('Attending Consultant')}</span>
              <span className="font-bold text-teal-900">{admission.attendingDoctorName || t('Attending Physician')}</span>
            </div>
          </div>

          {admission.allergies && (
            <div className="mb-4 px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-[11px]">
              <strong>{t('KNOWN ALLERGIES:')}</strong> {admission.allergies}
            </div>
          )}

          {/* Diagnosis Section */}
          <div className="space-y-4 mb-5">
            <div className="border border-neutral-200 rounded-lg p-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-800 border-b border-neutral-200 pb-1 mb-1.5 flex items-center gap-1.5">
                <FaNotesMedical /> {t('Final Diagnosis')}
              </h4>
              <p className="font-bold text-sm text-neutral-950">
                {summary.finalDiagnosis || admission.admittingDiagnosis || t('Clinical diagnosis pending final summary')}
              </p>
              {summary.icd10Code && (
                <p className="text-[11px] text-neutral-600 mt-1">
                  <strong>{t('ICD-10 Code:')}</strong> {summary.icd10Code}
                </p>
              )}
              {summary.clinicalSummary && (
                <p className="text-[11px] text-neutral-700 mt-1.5 whitespace-pre-line">
                  <strong>{t('Clinical Summary:')}</strong> {summary.clinicalSummary}
                </p>
              )}
            </div>

            {summary.hospitalCourse && (
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                  {t('Hospital Course & Clinical Treatment')}
                </h4>
                <p className="whitespace-pre-line text-neutral-800 text-[11px]">{summary.hospitalCourse}</p>
              </div>
            )}

            {summary.proceduresPerformed && (
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                  {t('Procedures / Surgical Interventions Performed')}
                </h4>
                <p className="whitespace-pre-line text-neutral-800 text-[11px]">{summary.proceduresPerformed}</p>
              </div>
            )}

            <div className="border border-neutral-300 rounded-lg p-3 bg-neutral-50/50">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 border-b border-neutral-200 pb-1 mb-1.5">
                {t('Discharge Medications & Regimen')}
              </h4>
              <div className="whitespace-pre-line font-mono text-[11px] text-neutral-900 p-2 bg-white rounded border border-neutral-200">
                {summary.dischargeMedications || t('Continue home medications as advised.')}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 mb-1">
                  {t('Condition at Discharge')}
                </h4>
                <p className="text-[11px] text-neutral-700">
                  {summary.conditionAtDischarge || t('Hemodynamically stable, afebrile, ambulatory.')}
                </p>
                {admission.dietOrder && (
                  <p className="text-[11px] text-neutral-700 mt-1">
                    <strong>{t('Diet Order:')}</strong> {admission.dietOrder}
                  </p>
                )}
              </div>

              <div className="border border-red-200 bg-red-50/40 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-red-800 mb-1 flex items-center gap-1.5">
                  <FaTriangleExclamation /> {t('Warning Signs / Red Flags')}
                </h4>
                <p className="text-[11px] text-red-900 font-medium">
                  {summary.warningSigns ||
                    t(
                      'Seek immediate emergency medical attention in case of high persistent fever, chest pain, sudden breathlessness, severe wound pain, or active bleeding.',
                    )}
                </p>
              </div>
            </div>

            <div className="border border-teal-200 bg-teal-50/30 rounded-lg p-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 flex items-center gap-1.5 mb-1">
                  <FaCalendarCheck /> {t('Follow-up Instructions')}
                </h4>
                <p className="text-[11px] text-neutral-800">
                  {summary.followUpInstructions || t('Review in OPD with laboratory reports.')}
                </p>
              </div>
              <div className="sm:text-right shrink-0">
                <span className="text-[9px] uppercase font-bold text-neutral-500 block">{t('Discharge No.')}</span>
                <span className="text-xs font-black text-teal-900 font-mono">{summary.dischargeNumber}</span>
              </div>
            </div>
          </div>

          {/* Footer & Signatures */}
          <div className="pt-8 border-t border-neutral-300 mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-4 text-center text-[10px]">
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1" />
              <p className="font-bold text-neutral-900">{t('Verified By Physician')}</p>
              <p className="text-neutral-500">{summary.verifiedByDoctor || t('Doctor')}</p>
            </div>
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1" />
              <p className="font-bold text-neutral-900">{t('Attending Consultant')}</p>
              <p className="text-neutral-500">{admission.attendingDoctorName || t('Consultant Physician')}</p>
            </div>
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1" />
              <p className="font-bold text-neutral-900">{t('Medical Administration')}</p>
              <p className="text-neutral-500">{branding?.name}</p>
            </div>
          </div>
    </div>
  );

  return (
    <>
      <div
        data-print-hide
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-surface text-foreground rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-border bg-surface">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-foreground truncate">
                {t('Official Inpatient Discharge Card')}
              </h3>
              <p className="text-xs text-muted-foreground hidden sm:block">
                {t('A4 Hospital Letterhead Clinical Summary & Prescription')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => window.print()}
                className="px-3.5 sm:px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
              >
                {t('Print Discharge Card')}
              </button>
              <button
                onClick={onClose}
                className="px-3 py-2 bg-surface-muted hover:bg-surface-muted/80 text-foreground text-xs font-medium rounded-lg cursor-pointer"
              >
                {t('Close')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-surface-muted/40">
            {summarySheet}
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
