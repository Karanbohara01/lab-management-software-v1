import { useEffect, useState } from 'react';
import { FaHospital, FaNotesMedical, FaTriangleExclamation, FaCalendarCheck } from 'react-icons/fa6';
import { settingsApi, type LaboratoryProfile } from '@/features/settings/api';
import { PrintPortal } from '@/components/ui/PrintPortal';
import type { IpdAdmission, IpdDischargeSummary } from './types';

interface IpdDischargeSummaryPrintProps {
  admission: IpdAdmission | null;
  summary: IpdDischargeSummary | null;
  onClose: () => void;
}

export function IpdDischargeSummaryPrint({ admission, summary, onClose }: IpdDischargeSummaryPrintProps) {
  const [profile, setProfile] = useState<LaboratoryProfile | null>(null);

  useEffect(() => {
    settingsApi
      .getLaboratory()
      .then(setProfile)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!admission || !summary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [admission, summary, onClose]);

  if (!admission || !summary) return null;

  const hospitalName = profile?.name || 'HOSPITAL & CLINICAL CENTER';
  const addressParts = [profile?.addressLine, profile?.city].filter(Boolean).join(', ');
  const contactParts = [
    profile?.phone ? `Tel: ${profile.phone}` : null,
    profile?.email ? `Email: ${profile.email}` : null,
    profile?.panNumber ? `PAN: ${profile.panNumber}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const summarySheet = (
    <div className="bg-white p-4 sm:p-8 rounded-xl border border-neutral-200 text-neutral-900 text-xs leading-relaxed shadow-xs print:border-0 print:rounded-none print:shadow-none print:p-0">
      {/* Dynamic Hospital Header */}
            <div className="border-b-2 border-teal-700 pb-4 mb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {profile?.logoDataUri ? (
                  <img
                    src={profile.logoDataUri}
                    alt={hospitalName}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-contain border border-neutral-200 bg-white p-1 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center text-2xl font-bold shrink-0">
                    <FaHospital />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="text-base sm:text-xl font-black uppercase tracking-wide text-teal-900 break-words">
                    {hospitalName}
                  </h1>
                  <p className="text-[11px] font-semibold text-neutral-600">
                    Department of Inpatient Services &amp; Critical Care Medicine
                  </p>
                  {(addressParts || contactParts) && (
                    <p className="text-[10px] text-neutral-500 break-words">
                      {[addressParts, contactParts].filter(Boolean).join(' • ')}
                    </p>
                  )}
                </div>
              </div>
              <div className="sm:text-right shrink-0">
                <span className="inline-block px-3 py-1 bg-teal-50 border border-teal-600 text-teal-900 font-extrabold text-xs uppercase tracking-wider rounded">
                  DISCHARGE SUMMARY
                </span>
                <p className="text-[10px] text-neutral-500 mt-1 font-mono">
                  Ref: {summary.dischargeNumber}
                </p>
                <p className="text-[10px] text-neutral-500 font-mono">
                  Printed: {new Date().toLocaleString()}
                </p>
              </div>
            </div>

            {/* Patient Meta Matrix Box */}
            <div className="bg-neutral-50 border border-neutral-300 rounded-lg p-3 sm:p-3.5 mb-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-y-2.5 gap-x-4 text-[11px]">
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Patient Full Name</span>
              <span className="font-extrabold text-neutral-950 uppercase">{admission.patientName}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">IPD Number / MRN</span>
              <span className="font-bold text-neutral-900">
                {admission.admissionNumber} / {admission.patientMrn || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Age / Gender</span>
              <span className="font-bold text-neutral-900">{admission.patientAgeGender || 'N/A'}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Ward &amp; Bed</span>
              <span className="font-bold text-neutral-900">
                {admission.wardName} - {admission.bedNumber}
              </span>
            </div>

            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Date of Admission</span>
              <span className="font-semibold text-neutral-900">
                {new Date(admission.admissionDate).toLocaleDateString()}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Date of Discharge</span>
              <span className="font-semibold text-neutral-900">
                {summary.dischargeDate ? new Date(summary.dischargeDate).toLocaleDateString() : 'Today'}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Length of Stay / Type</span>
              <span className="font-semibold text-neutral-900">
                {admission.losDays} Days ({summary.dischargeType.replace(/_/g, ' ')})
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Attending Consultant</span>
              <span className="font-bold text-teal-900">{admission.attendingDoctorName || 'Attending Physician'}</span>
            </div>
          </div>

          {admission.allergies && (
            <div className="mb-4 px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-[11px]">
              <strong>KNOWN ALLERGIES:</strong> {admission.allergies}
            </div>
          )}

          {/* Diagnosis Section */}
          <div className="space-y-4 mb-5">
            <div className="border border-neutral-200 rounded-lg p-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-800 border-b border-neutral-200 pb-1 mb-1.5 flex items-center gap-1.5">
                <FaNotesMedical /> Final Diagnosis
              </h4>
              <p className="font-bold text-sm text-neutral-950">
                {summary.finalDiagnosis || admission.admittingDiagnosis || 'Clinical diagnosis pending final summary'}
              </p>
              {summary.icd10Code && (
                <p className="text-[11px] text-neutral-600 mt-1">
                  <strong>ICD-10 Code:</strong> {summary.icd10Code}
                </p>
              )}
              {summary.clinicalSummary && (
                <p className="text-[11px] text-neutral-700 mt-1.5 whitespace-pre-line">
                  <strong>Clinical Summary:</strong> {summary.clinicalSummary}
                </p>
              )}
            </div>

            {summary.hospitalCourse && (
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                  Hospital Course &amp; Clinical Treatment
                </h4>
                <p className="whitespace-pre-line text-neutral-800 text-[11px]">{summary.hospitalCourse}</p>
              </div>
            )}

            {summary.proceduresPerformed && (
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                  Procedures / Surgical Interventions Performed
                </h4>
                <p className="whitespace-pre-line text-neutral-800 text-[11px]">{summary.proceduresPerformed}</p>
              </div>
            )}

            <div className="border border-neutral-300 rounded-lg p-3 bg-neutral-50/50">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 border-b border-neutral-200 pb-1 mb-1.5">
                Discharge Medications &amp; Regimen
              </h4>
              <div className="whitespace-pre-line font-mono text-[11px] text-neutral-900 p-2 bg-white rounded border border-neutral-200">
                {summary.dischargeMedications || 'Continue home medications as advised.'}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 mb-1">
                  Condition at Discharge
                </h4>
                <p className="text-[11px] text-neutral-700">
                  {summary.conditionAtDischarge || 'Hemodynamically stable, afebrile, ambulatory.'}
                </p>
                {admission.dietOrder && (
                  <p className="text-[11px] text-neutral-700 mt-1">
                    <strong>Diet Order:</strong> {admission.dietOrder}
                  </p>
                )}
              </div>

              <div className="border border-red-200 bg-red-50/40 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-red-800 mb-1 flex items-center gap-1.5">
                  <FaTriangleExclamation /> Warning Signs / Red Flags
                </h4>
                <p className="text-[11px] text-red-900 font-medium">
                  {summary.warningSigns ||
                    'Seek immediate emergency medical attention in case of high persistent fever, chest pain, sudden breathlessness, severe wound pain, or active bleeding.'}
                </p>
              </div>
            </div>

            <div className="border border-teal-200 bg-teal-50/30 rounded-lg p-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 flex items-center gap-1.5 mb-1">
                  <FaCalendarCheck /> Follow-up Instructions
                </h4>
                <p className="text-[11px] text-neutral-800">
                  {summary.followUpInstructions || 'Review in OPD with laboratory reports.'}
                </p>
              </div>
              <div className="sm:text-right shrink-0">
                <span className="text-[9px] uppercase font-bold text-neutral-500 block">Discharge No.</span>
                <span className="text-xs font-black text-teal-900 font-mono">{summary.dischargeNumber}</span>
              </div>
            </div>
          </div>

          {/* Footer & Signatures */}
          <div className="pt-8 border-t border-neutral-300 mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-4 text-center text-[10px]">
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1" />
              <p className="font-bold text-neutral-900">Verified By Physician</p>
              <p className="text-neutral-500">{summary.verifiedByDoctor || 'Doctor'}</p>
            </div>
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1" />
              <p className="font-bold text-neutral-900">Attending Consultant</p>
              <p className="text-neutral-500">{admission.attendingDoctorName || 'Consultant Physician'}</p>
            </div>
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1" />
              <p className="font-bold text-neutral-900">Medical Administration</p>
              <p className="text-neutral-500">{hospitalName}</p>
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
                Official Inpatient Discharge Card
              </h3>
              <p className="text-xs text-muted-foreground hidden sm:block">
                A4 Hospital Letterhead Clinical Summary &amp; Prescription
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => window.print()}
                className="px-3.5 sm:px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
              >
                Print Discharge Card
              </button>
              <button
                onClick={onClose}
                className="px-3 py-2 bg-surface-muted hover:bg-surface-muted/80 text-foreground text-xs font-medium rounded-lg cursor-pointer"
              >
                Close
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
