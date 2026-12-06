import { forwardRef } from 'react';
import { useT } from '@/i18n';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { PrintPortal } from '@/components/ui/PrintPortal';
import type { RadiologyReport, RadiologyOrder, RadiologyStudy } from './types';

interface RadiologyReportPrintProps {
  report: RadiologyReport;
  order?: RadiologyOrder;
  study?: RadiologyStudy;
}

/**
 * The printed radiology report. The masthead is the shared {@link PrintLetterhead}, fed by the
 * same branding store the sidebar reads — so the report never calls the SETTINGS_READ-guarded
 * laboratory endpoint and never falls back to an invented hospital name. A clinic that prints on
 * pre-printed stationery (`printReportLetterhead` off) gets the clinic block left blank.
 */
export const RadiologyReportPrint = forwardRef<HTMLDivElement, RadiologyReportPrintProps>(
  ({ report, order, study }, ref) => {
    const t = useT();
    const { branding } = usePrintBranding();
    const preprinted = branding ? !branding.printReportLetterhead : false;

    const statusTitle: Record<RadiologyReport['status'], string> = {
      DRAFT: t('DRAFT REPORT'),
      PRELIMINARY: t('PRELIMINARY REPORT'),
      FINAL: t('OFFICIAL REPORT'),
      ADDENDUM: t('ADDENDUM REPORT'),
    };

    const patientName = order?.patientName || study?.patientName || t('Patient Name');
    const patientMrn = order?.patientMrn || study?.patientMrn || t('N/A');
    const patientAgeGender = order?.patientAgeGender || study?.patientAgeGender || t('N/A');
    const doctorName = order?.referringDoctorName || t('Self / Hospital OPD');
    const modality = study?.modalityCode || order?.items?.[0]?.modalityCode || t('RADIOLOGY');
    const bodyPart = study?.bodyPart || t('EXAMINATION');
    const accessionNo = study?.accessionNumber || (order ? `ACC-${order.orderNumber.replace('RAD-', '')}` : 'ACC-RAD');
    const studyDate = study?.studyDate
      ? new Date(study.studyDate).toLocaleDateString()
      : new Date().toLocaleDateString();
    const verifiedAt = report.verifiedAt ? new Date(report.verifiedAt).toLocaleString() : new Date().toLocaleString();

    return (
      <PrintPortal>
        <div
          id="radiology-report-print"
          ref={ref}
          className="bg-white text-black p-6 max-w-[210mm] mx-auto font-sans leading-relaxed text-sm"
        >
          {/* Clinic letterhead + report title band */}
          <PrintLetterhead
            preprinted={preprinted}
            documentTitle={statusTitle[report.status]}
            documentSubtitle={`${t('Report #')}: ${report.reportNumber}`}
            className="mb-1"
          />
          <p className="text-xs text-neutral-700 font-semibold tracking-wide uppercase mb-4">
            {t('Department of Radiodiagnosis & Medical Imaging')}
          </p>

          {/* Patient & Exam Demographics Box */}
          <div className="border border-neutral-300 rounded-lg p-3 mb-6 bg-neutral-50/50 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 gap-x-4">
              <div>
                <span className="text-neutral-500 font-medium block">{t('Patient Name')}</span>
                <span className="font-bold text-neutral-900 text-sm">{patientName}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">{t('MRN / Hospital ID')}</span>
                <span className="font-bold text-neutral-900">{patientMrn}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">{t('Age / Gender')}</span>
                <span className="font-semibold text-neutral-900">{patientAgeGender}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">{t('Exam Date')}</span>
                <span className="font-semibold text-neutral-900">{studyDate}</span>
              </div>

              <div>
                <span className="text-neutral-500 font-medium block">{t('Modality & Body Part')}</span>
                <span className="font-bold text-neutral-900">
                  {modality} - {bodyPart}
                </span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">{t('Accession #')}</span>
                <span className="font-mono font-semibold text-neutral-900">{accessionNo}</span>
              </div>
              <div className="col-span-2">
                <span className="text-neutral-500 font-medium block">{t('Referring Clinician')}</span>
                <span className="font-semibold text-neutral-900">{doctorName}</span>
              </div>
            </div>
          </div>

          {/* Clinical History & Technique */}
          {report.clinicalHistory && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                {t('Clinical Indication / History')}
              </h3>
              <p className="text-neutral-800 text-xs leading-normal">{report.clinicalHistory}</p>
            </div>
          )}

          {report.technique && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                {t('Technique & Protocol')}
              </h3>
              <p className="text-neutral-800 text-xs leading-normal">{report.technique}</p>
            </div>
          )}

          {/* Detailed Findings */}
          <div className="mb-5">
            <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-2">
              {t('Findings')}
            </h3>
            <div className="text-neutral-900 text-xs leading-relaxed whitespace-pre-line font-serif">
              {report.findings || t('Pending radiologist dictation.')}
            </div>
          </div>

          {/* Diagnostic Impression */}
          <div className="mb-4 p-3 bg-neutral-100 rounded-lg border-l-4 border-neutral-900">
            <h3 className="text-xs font-black uppercase tracking-wider text-neutral-900 mb-1.5">
              {t('Impression')}
            </h3>
            <div className="text-neutral-950 font-bold text-xs leading-relaxed whitespace-pre-line">
              {report.impression || t('Impression pending.')}
            </div>
            {report.biRadsScore && (
              <div className="mt-2 text-xs font-semibold text-neutral-800">
                {t('Assessment')}: <span className="font-bold text-neutral-950 underline">{report.biRadsScore}</span>
              </div>
            )}
          </div>

          {/* Recommendations */}
          {report.recommendations && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                {t('Recommendations')}
              </h3>
              <p className="text-neutral-800 text-xs leading-normal whitespace-pre-line">{report.recommendations}</p>
            </div>
          )}

          {/* Critical Value Alert Banner if applicable */}
          {report.isCritical && (
            <div className="mb-4 p-2.5 border-2 border-red-600 bg-red-50 text-red-900 text-xs font-bold rounded">
              {t('CRITICAL RADIOLOGY FINDING NOTIFICATION')}:
              <span className="font-normal block mt-0.5">
                {t('Findings verbally communicated to {recipient} on {when}.', {
                  recipient: report.criticalNotifiedTo || t('Referring Clinician'),
                  when: report.criticalNotifiedAt ? new Date(report.criticalNotifiedAt).toLocaleString() : t('exam completion'),
                })}
              </span>
            </div>
          )}

          {/* Radiologist Sign-off Block */}
          <div className="mt-10 pt-4 border-t-2 border-neutral-300 flex items-end justify-between text-xs">
            <div className="text-neutral-500 text-[10px] space-y-0.5">
              <div>{t('Verified at')}: {verifiedAt}</div>
              <div>
                {t('Report Status')}: {report.status} •{' '}
                {branding?.name
                  ? t('Electronically signed via {clinic} RIS', { clinic: branding.name })
                  : t('Electronically signed via RIS')}
              </div>
              <div>{t('This document is an expert medical opinion subject to clinical correlation.')}</div>
            </div>

            <div className="text-right">
              <div className="font-serif italic text-base text-neutral-800 mb-1">
                {report.radiologistName}
              </div>
              <div className="font-bold text-neutral-900">{report.radiologistName}</div>
              <div className="text-[11px] text-neutral-600">{t('Consultant Radiologist')}</div>
              {report.radiologistNmcNo && (
                <div className="text-[11px] font-mono text-neutral-700">{t('NMC Reg. No')}: {report.radiologistNmcNo}</div>
              )}
            </div>
          </div>

          {branding?.reportFooter && (
            <p className="mt-4 pt-2 border-t border-neutral-200 text-[10px] text-neutral-500 whitespace-pre-line">
              {branding.reportFooter}
            </p>
          )}
        </div>
      </PrintPortal>
    );
  }
);

RadiologyReportPrint.displayName = 'RadiologyReportPrint';
