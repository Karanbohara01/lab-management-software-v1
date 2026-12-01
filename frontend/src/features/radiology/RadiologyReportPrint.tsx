import { forwardRef, useEffect, useState } from 'react';
import { settingsApi, type LaboratoryProfile } from '@/features/settings/api';
import { PrintPortal } from '@/components/ui/PrintPortal';
import type { RadiologyReport, RadiologyOrder, RadiologyStudy } from './types';

interface RadiologyReportPrintProps {
  report: RadiologyReport;
  order?: RadiologyOrder;
  study?: RadiologyStudy;
}

export const RadiologyReportPrint = forwardRef<HTMLDivElement, RadiologyReportPrintProps>(
  ({ report, order, study }, ref) => {
    const [profile, setProfile] = useState<LaboratoryProfile | null>(null);

    useEffect(() => {
      settingsApi
        .getLaboratory()
        .then(setProfile)
        .catch(() => undefined);
    }, []);

    const hospitalName = profile?.name || 'HOSPITAL & DIAGNOSTIC CENTER';
    const addressLine = [profile?.addressLine, profile?.city].filter(Boolean).join(', ');
    const contactLine = [
      profile?.phone ? `Phone: ${profile.phone}` : null,
      profile?.email ? `Email: ${profile.email}` : null,
      profile?.panNumber ? `PAN: ${profile.panNumber}` : null,
    ]
      .filter(Boolean)
      .join(' • ');

    const patientName = order?.patientName || study?.patientName || 'Patient Name';
    const patientMrn = order?.patientMrn || study?.patientMrn || 'N/A';
    const patientAgeGender = order?.patientAgeGender || study?.patientAgeGender || 'N/A';
    const doctorName = order?.referringDoctorName || 'Self / Hospital OPD';
    const modality = study?.modalityCode || order?.items?.[0]?.modalityCode || 'RADIOLOGY';
    const bodyPart = study?.bodyPart || 'EXAMINATION';
    const accessionNo = study?.accessionNumber || (order ? `ACC-${order.orderNumber.replace('RAD-', '')}` : 'ACC-RAD');
    const studyDate = study?.studyDate
      ? new Date(study.studyDate).toLocaleDateString()
      : new Date().toLocaleDateString();

    return (
      <PrintPortal>
        <div
          id="radiology-report-print"
          ref={ref}
          className="bg-white text-black p-6 max-w-[210mm] mx-auto font-sans leading-relaxed text-sm"
        >
          {/* Hospital Letterhead Header */}
          <div className="border-b-2 border-neutral-900 pb-4 mb-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                {profile?.logoDataUri && (
                  <img
                    src={profile.logoDataUri}
                    alt={hospitalName}
                    className="w-12 h-12 rounded-lg object-contain border border-neutral-200 bg-white p-0.5 shrink-0"
                  />
                )}
                <div>
                  <h1 className="text-xl font-black tracking-tight uppercase text-neutral-900">
                    {hospitalName}
                  </h1>
                  <p className="text-xs text-neutral-700 font-semibold tracking-wide">
                    DEPARTMENT OF RADIODIAGNOSIS &amp; MEDICAL IMAGING
                  </p>
                  {(addressLine || contactLine) && (
                    <p className="text-[11px] text-neutral-600">
                      {[addressLine, contactLine].filter(Boolean).join(' • ')}
                    </p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block px-2.5 py-1 text-xs font-black uppercase tracking-wider bg-neutral-900 text-white rounded">
                  {report.status === 'FINAL' ? 'OFFICIAL REPORT' : `${report.status} REPORT`}
                </span>
                <div className="text-[11px] font-mono mt-1 font-bold">Report #: {report.reportNumber}</div>
              </div>
            </div>
          </div>

          {/* Patient & Exam Demographics Box */}
          <div className="border border-neutral-300 rounded-lg p-3 mb-6 bg-neutral-50/50 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 gap-x-4">
              <div>
                <span className="text-neutral-500 font-medium block">Patient Name</span>
                <span className="font-bold text-neutral-900 text-sm">{patientName}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">MRN / Hospital ID</span>
                <span className="font-bold text-neutral-900">{patientMrn}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">Age / Gender</span>
                <span className="font-semibold text-neutral-900">{patientAgeGender}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">Exam Date</span>
                <span className="font-semibold text-neutral-900">{studyDate}</span>
              </div>

              <div>
                <span className="text-neutral-500 font-medium block">Modality &amp; Body Part</span>
                <span className="font-bold text-neutral-900">
                  {modality} - {bodyPart}
                </span>
              </div>
              <div>
                <span className="text-neutral-500 font-medium block">Accession #</span>
                <span className="font-mono font-semibold text-neutral-900">{accessionNo}</span>
              </div>
              <div className="col-span-2">
                <span className="text-neutral-500 font-medium block">Referring Clinician</span>
                <span className="font-semibold text-neutral-900">{doctorName}</span>
              </div>
            </div>
          </div>

          {/* Clinical History & Technique */}
          {report.clinicalHistory && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                Clinical Indication / History
              </h3>
              <p className="text-neutral-800 text-xs leading-normal">{report.clinicalHistory}</p>
            </div>
          )}

          {report.technique && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                Technique &amp; Protocol
              </h3>
              <p className="text-neutral-800 text-xs leading-normal">{report.technique}</p>
            </div>
          )}

          {/* Detailed Findings */}
          <div className="mb-5">
            <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-2">
              Findings
            </h3>
            <div className="text-neutral-900 text-xs leading-relaxed whitespace-pre-line font-serif">
              {report.findings || 'Pending radiologist dictation.'}
            </div>
          </div>

          {/* Diagnostic Impression */}
          <div className="mb-4 p-3 bg-neutral-100 rounded-lg border-l-4 border-neutral-900">
            <h3 className="text-xs font-black uppercase tracking-wider text-neutral-900 mb-1.5">
              Impression
            </h3>
            <div className="text-neutral-950 font-bold text-xs leading-relaxed whitespace-pre-line">
              {report.impression || 'Impression pending.'}
            </div>
            {report.biRadsScore && (
              <div className="mt-2 text-xs font-semibold text-neutral-800">
                Assessment: <span className="font-bold text-neutral-950 underline">{report.biRadsScore}</span>
              </div>
            )}
          </div>

          {/* Recommendations */}
          {report.recommendations && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                Recommendations
              </h3>
              <p className="text-neutral-800 text-xs leading-normal whitespace-pre-line">{report.recommendations}</p>
            </div>
          )}

          {/* Critical Value Alert Banner if applicable */}
          {report.isCritical && (
            <div className="mb-4 p-2.5 border-2 border-red-600 bg-red-50 text-red-900 text-xs font-bold rounded">
              CRITICAL RADIOLOGY FINDING NOTIFICATION:
              <span className="font-normal block mt-0.5">
                Findings verbally communicated to {report.criticalNotifiedTo || 'Referring Clinician'} on{' '}
                {report.criticalNotifiedAt ? new Date(report.criticalNotifiedAt).toLocaleString() : 'exam completion'}.
              </span>
            </div>
          )}

          {/* Radiologist Sign-off Block */}
          <div className="mt-10 pt-4 border-t-2 border-neutral-300 flex items-end justify-between text-xs">
            <div className="text-neutral-500 text-[10px] space-y-0.5">
              <div>
                Verified at: {report.verifiedAt ? new Date(report.verifiedAt).toLocaleString() : new Date().toLocaleString()}
              </div>
              <div>
                Report Status: {report.status} • Electronically signed via {hospitalName} RIS
              </div>
              <div>This document is an expert medical opinion subject to clinical correlation.</div>
            </div>

            <div className="text-right">
              <div className="font-serif italic text-base text-neutral-800 mb-1">
                {report.radiologistName}
              </div>
              <div className="font-bold text-neutral-900">{report.radiologistName}</div>
              <div className="text-[11px] text-neutral-600">Consultant Radiologist</div>
              {report.radiologistNmcNo && (
                <div className="text-[11px] font-mono text-neutral-700">NMC Reg. No: {report.radiologistNmcNo}</div>
              )}
            </div>
          </div>
        </div>
      </PrintPortal>
    );
  }
);
