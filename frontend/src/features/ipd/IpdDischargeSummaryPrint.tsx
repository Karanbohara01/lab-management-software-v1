import { useEffect, useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { Code128Barcode } from '@/components/print/ReportCodes';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { adToBs } from '@/lib/nepaliDate';
import { useT } from '@/i18n';
import type { IpdAdmission, IpdDischargeSummary } from './types';

interface IpdDischargeSummaryPrintProps {
  admission: IpdAdmission | null;
  summary: IpdDischargeSummary | null;
  onClose: () => void;
}

const HOSPITAL_TZ = 'Asia/Kathmandu';

function formatDischargeType(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDualDate(iso?: string | null): string {
  const target = iso ? new Date(iso) : new Date();
  if (Number.isNaN(target.getTime())) return '—';
  const ad = target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: HOSPITAL_TZ,
  });
  const bs = adToBs(target);
  return bs ? `${ad} (${bs.formatted})` : ad;
}

function formatDualDateTime(iso?: string | null): string {
  const target = iso ? new Date(iso) : new Date();
  if (Number.isNaN(target.getTime())) return '—';
  const ad = target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: HOSPITAL_TZ,
  });
  const bs = adToBs(target);
  return bs ? `${ad} (${bs.formatted} BS)` : ad;
}

function parseMedicationLines(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Authoritative A4 Inpatient Discharge Summary aligned with the hospital's flagship
 * clinical report print system (PrintLetterhead, Code128Barcode, AD+BS dual dates,
 * brand-accented section bars, structured Rx table, and bottom-anchored signatures).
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

  const medLines = useMemo(
    () => parseMedicationLines(summary?.dischargeMedications),
    [summary?.dischargeMedications],
  );

  if (!admission || !summary) return null;

  const stayDays = Math.max(1, admission.losDays);
  const stayLabel = stayDays === 1 ? t('1 Day') : t('{days} Days', { days: stayDays });

  const summarySheet = (
    <div className="bg-white px-7 py-6 sm:px-9 sm:py-7 text-slate-900 text-[12px] leading-[1.55] border border-slate-200 shadow-sm flex flex-col justify-between print:border-0 print:shadow-none print:p-0">
      {/* === TOP + BODY CONTENT === */}
      <div>
        <PrintLetterhead
          documentTitle={t('Discharge Summary')}
          documentSubtitle={`${t('Inpatient Services')} · ${formatDualDateTime(summary.dischargeDate || new Date().toISOString())}`}
          className="mb-3.5"
        />

        {/* Patient Demographics + Right-Aligned Code-128 Barcode Block */}
        <div className="mb-4 rounded border border-slate-300 bg-slate-50/40 overflow-hidden">
          <div className="flex flex-col sm:flex-row items-stretch">
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 px-3 py-2.5 text-[11px]">
              <div className="flex gap-1.5 min-w-0">
                <span className="w-[66px] shrink-0 font-semibold text-slate-500">{t('Patient')}</span>
                <span className="font-bold text-slate-950 uppercase truncate">{admission.patientName}</span>
              </div>
              <div className="flex gap-1.5 min-w-0">
                <span className="w-[68px] shrink-0 font-semibold text-slate-500">{t('Consultant')}</span>
                <span className="font-semibold text-slate-950 truncate">
                  {admission.attendingDoctorName || t('Attending Physician')}
                </span>
              </div>

              <div className="flex gap-1.5 min-w-0">
                <span className="w-[66px] shrink-0 font-semibold text-slate-500">{t('MRN / IPD')}</span>
                <span className="font-mono font-semibold text-slate-900 whitespace-nowrap">
                  {admission.patientMrn ? `${admission.patientMrn} / ` : ''}
                  {admission.admissionNumber}
                </span>
              </div>
              <div className="flex gap-1.5 min-w-0">
                <span className="w-[68px] shrink-0 font-semibold text-slate-500">{t('Ward & Bed')}</span>
                <span className="font-medium text-slate-900 truncate">
                  {admission.wardName} — {admission.bedNumber}
                </span>
              </div>

              <div className="flex gap-1.5 min-w-0">
                <span className="w-[66px] shrink-0 font-semibold text-slate-500">{t('Age / Sex')}</span>
                <span className="font-medium text-slate-900 whitespace-nowrap">{admission.patientAgeGender || t('N/A')}</span>
              </div>
              <div className="flex gap-1.5 min-w-0">
                <span className="w-[68px] shrink-0 font-semibold text-slate-500">{t('Stay / Type')}</span>
                <span className="font-medium text-slate-900 truncate">
                  {stayLabel} · {formatDischargeType(summary.dischargeType)}
                </span>
              </div>

              <div className="flex gap-1.5 min-w-0">
                <span className="w-[66px] shrink-0 font-semibold text-slate-500">{t('Admitted')}</span>
                <span className="text-slate-900 tabular-nums whitespace-nowrap">{formatDualDate(admission.admissionDate)}</span>
              </div>
              <div className="flex gap-1.5 min-w-0">
                <span className="w-[68px] shrink-0 font-semibold text-slate-500">{t('Discharged')}</span>
                <span className="text-slate-900 tabular-nums whitespace-nowrap">
                  {formatDualDate(summary.dischargeDate || new Date().toISOString())}
                </span>
              </div>
            </div>

            {/* Right-aligned Official Barcode (responsive, zero clipping) */}
            <div className="sm:w-[178px] shrink-0 border-t sm:border-t-0 sm:border-l border-slate-300 bg-white px-2.5 py-2 flex flex-col items-center justify-center">
              <Code128Barcode
                value={summary.dischargeNumber}
                label={admission.admissionNumber}
                height={32}
              />
            </div>
          </div>

          {/* Clinical Safety & Diet Strip */}
          <div className="border-t border-slate-300 bg-white px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div>
              <span className="font-semibold text-slate-500 mr-1.5">{t('Allergies')}:</span>
              {admission.allergies ? (
                <span className="font-bold text-red-800 uppercase">{admission.allergies}</span>
              ) : (
                <span className="font-medium text-slate-800">{t('No Known Drug Allergies (NKDA)')}</span>
              )}
            </div>
            <div className="flex items-center gap-4 text-slate-700">
              <span>
                <strong className="font-semibold text-slate-500">{t('Diet')}:</strong>{' '}
                <strong className="font-medium text-slate-900">{admission.dietOrder || t('Regular Diet')}</strong>
              </span>
              <span>
                <strong className="font-semibold text-slate-500">{t('Code')}:</strong>{' '}
                <strong className="font-medium text-slate-900">
                  {(admission.codeStatus || 'FULL_CODE').replace(/_/g, ' ')}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* === CLINICAL SECTIONS (Matching Flagship Brand-Bar Hierarchy) === */}
        <div className="space-y-4">
          {/* 1. FINAL DIAGNOSIS */}
          <section className="break-inside-avoid">
            <div className="flex items-center justify-between border-l-4 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] px-3 py-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
                {t('Final Diagnosis')}
              </h4>
              {summary.icd10Code && (
                <span className="font-mono text-[10.5px] font-semibold text-[hsl(var(--brand-900))]">
                  ICD-10: {summary.icd10Code}
                </span>
              )}
            </div>
            <p className="px-1 pt-2 text-[13.5px] font-bold text-slate-950">
              {summary.finalDiagnosis || admission.admittingDiagnosis || t('Pending final diagnosis')}
            </p>
          </section>

          {/* 2. CLINICAL SUMMARY & HOSPITAL COURSE */}
          <section className="break-inside-avoid">
            <div className="border-l-4 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] px-3 py-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
                {t('Clinical Summary & Hospital Course')}
              </h4>
            </div>
            <div className="px-1 pt-2 space-y-2.5 text-[12px] text-slate-800">
              {summary.clinicalSummary && (
                <div>
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 block">
                    {t('Presenting Summary')}
                  </span>
                  <p className="whitespace-pre-line text-slate-900 mt-0.5">{summary.clinicalSummary}</p>
                </div>
              )}

              {summary.hospitalCourse && (
                <div>
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 block">
                    {t('Hospital Course & Treatment')}
                  </span>
                  <p className="whitespace-pre-line text-slate-900 mt-0.5">{summary.hospitalCourse}</p>
                </div>
              )}

              {summary.proceduresPerformed && (
                <div>
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 block">
                    {t('Procedures / Interventions Performed')}
                  </span>
                  <p className="whitespace-pre-line text-slate-900 mt-0.5">{summary.proceduresPerformed}</p>
                </div>
              )}

              {(summary.labInvestigationsSummary || summary.radiologySummary) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-200">
                  {summary.labInvestigationsSummary && (
                    <div>
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 block">
                        {t('Key Laboratory Findings')}
                      </span>
                      <p className="whitespace-pre-line text-slate-900 mt-0.5">{summary.labInvestigationsSummary}</p>
                    </div>
                  )}
                  {summary.radiologySummary && (
                    <div>
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 block">
                        {t('Radiology & Imaging')}
                      </span>
                      <p className="whitespace-pre-line text-slate-900 mt-0.5">{summary.radiologySummary}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 3. CONDITION AT DISCHARGE */}
          <section className="break-inside-avoid">
            <div className="border-l-4 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] px-3 py-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
                {t('Condition at Discharge')}
              </h4>
            </div>
            <p className="px-1 pt-2 text-[12px] text-slate-900 whitespace-pre-line">
              {summary.conditionAtDischarge || t('Not recorded')}
            </p>
          </section>

          {/* 4. DISCHARGE MEDICATIONS — FORMAL RX TABLE */}
          <section className="break-inside-avoid">
            <div className="flex items-center justify-between border-l-4 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] px-3 py-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
                {t('Discharge Medications (Take-Home Regimen)')}
              </h4>
              <span className="font-serif italic text-sm font-bold text-[hsl(var(--brand-900))] leading-none">Rx</span>
            </div>

            <div className="mt-2">
              {medLines.length > 0 ? (
                <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-50 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      <th className="w-10 px-2.5 py-1.5 text-center border-r border-slate-300">#</th>
                      <th className="px-3 py-1.5">{t('Medication, Dosage, Route & Duration')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {medLines.map((line, idx) => (
                      <tr key={idx}>
                        <td className="px-2.5 py-1.5 text-center font-mono text-slate-500 border-r border-slate-300">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-1.5 font-medium text-slate-900">{line}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="border border-slate-200 px-3 py-2 text-[11.5px] italic text-slate-500">
                  {t('No take-home medications prescribed at discharge.')}
                </div>
              )}
            </div>
          </section>

          {/* 5. FOLLOW-UP & EMERGENCY WARNING SIGNS — STRUCTURED 2-COLUMN CLINICAL TABLE */}
          <section className="break-inside-avoid">
            <table className="w-full table-fixed border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-50 text-left text-[10px] font-bold uppercase tracking-wider">
                  <th className="w-1/2 px-3 py-1.5 text-[hsl(var(--brand-900))] border-r border-slate-300">
                    {t('Follow-Up & Diet Instructions')}
                  </th>
                  <th className="w-1/2 px-3 py-1.5 text-red-800">
                    {t('Emergency Warning Signs (Return Immediately)')}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-3 py-2.5 align-top text-slate-900 border-r border-slate-300 whitespace-pre-line">
                    {summary.followUpInstructions?.trim() || t('Review in Outpatient Department as advised.')}
                  </td>
                  <td className="px-3 py-2.5 align-top text-slate-900 whitespace-pre-line">
                    {summary.warningSigns?.trim() ||
                      t('Seek immediate Emergency care for high fever, severe pain, chest pain, shortness of breath, bleeding, or sudden deterioration.')}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      </div>

      {/* === CLOSING & MEDICO-LEGAL SIGNATURES (Fits cleanly on single A4 sheet) === */}
      <footer className="mt-7 pt-3 break-inside-avoid">
        <div className="mb-5 flex items-center gap-3 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          <div className="h-px flex-1 bg-slate-300" />
          <span>*** {t('End of Discharge Summary')} ***</span>
          <div className="h-px flex-1 bg-slate-300" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-[10.5px]">
          <div>
            <div className="mx-auto max-w-[175px] h-10 border-b border-slate-500 mb-1.5" />
            <p className="font-bold text-slate-950">{summary.verifiedByDoctor || t('Medical Officer')}</p>
            <p className="text-[10px] text-slate-600">{t('Prepared & Verified By')}</p>
          </div>
          <div>
            <div className="mx-auto max-w-[175px] h-10 border-b border-slate-500 mb-1.5" />
            <p className="font-bold text-slate-950">{admission.attendingDoctorName || t('Attending Consultant')}</p>
            <p className="text-[10px] text-slate-600">{t('Attending Consultant')}</p>
          </div>
          <div>
            <div className="mx-auto max-w-[175px] h-10 border-b border-slate-500 mb-1.5" />
            <p className="font-bold text-slate-950">{t('Patient / Attendant')}</p>
            <p className="text-[10px] text-slate-500">{t('Summary & Rx explained and received')}</p>
          </div>
        </div>

        <div className="mt-5 pt-2 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-slate-500">
          <span>
            {branding?.name || t('Hospital Medical Record')} · {t('Official Inpatient Discharge Summary · Confidential Medical Record')}
          </span>
          <span className="font-mono">
            {summary.dischargeNumber} · {admission.patientName}
            {admission.patientMrn ? ` · ${admission.patientMrn}` : ''}
          </span>
        </div>
      </footer>
    </div>
  );

  return (
    <>
      <style>{'@media print { @page { size: A4 portrait; margin: 10mm; } }'}</style>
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
                {t('A4 Official Hospital Clinical Record · Print or Save as PDF')}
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
