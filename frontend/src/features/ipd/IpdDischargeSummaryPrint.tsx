import { FaHospital, FaNotesMedical, FaTriangleExclamation, FaCalendarCheck } from 'react-icons/fa6';
import type { IpdAdmissionDetail } from './types';

interface IpdDischargeSummaryPrintProps {
  admission: IpdAdmissionDetail | null;
  onClose: () => void;
}

export function IpdDischargeSummaryPrint({ admission, onClose }: IpdDischargeSummaryPrintProps) {
  if (!admission || !admission.dischargeSummary) return null;

  const summary = admission.dischargeSummary;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-neutral-200 my-8">
        {/* Modal Action Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-neutral-200" data-print-hide>
          <div>
            <h3 className="text-base font-bold text-neutral-900">Official Inpatient Discharge Card</h3>
            <p className="text-xs text-neutral-500">A4 Hospital Letterhead Clinical Summary & Prescription</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Print Discharge Card
            </button>
            <button
              onClick={onClose}
              className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Printable Letterhead Section */}
        <div
          id="ipd-discharge-summary-print"
          className="bg-white p-8 mt-4 rounded-xl border border-neutral-200 text-neutral-900 text-xs leading-relaxed"
          style={{ minHeight: '1050px' }}
        >
          {/* Hospital Header */}
          <div className="border-b-2 border-teal-700 pb-4 mb-4 flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center text-2xl font-bold">
                <FaHospital />
              </div>
              <div>
                <h1 className="text-xl font-black uppercase tracking-wide text-teal-900">
                  PROCARE HOSPITAL & RESEARCH CENTER
                </h1>
                <p className="text-[11px] font-semibold text-neutral-600">
                  Department of Inpatient Services & Critical Care Medicine
                </p>
                <p className="text-[10px] text-neutral-500">
                  Kathmandu, Nepal • Emergency: 102 / +977-1-4500000 • Email: inpatient@procare.org.np
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block px-3 py-1 bg-teal-50 border border-teal-600 text-teal-900 font-extrabold text-xs uppercase tracking-wider rounded">
                DISCHARGE CARD
              </span>
              <p className="text-[10px] text-neutral-500 mt-1 font-mono">
                Printed: {new Date().toLocaleString()}
              </p>
            </div>
          </div>

          {/* Patient Meta Matrix Box */}
          <div className="bg-neutral-50 border border-neutral-300 rounded-lg p-3.5 mb-5 grid grid-cols-2 md:grid-cols-4 gap-y-2 gap-x-4 text-[11px]">
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Patient Full Name</span>
              <span className="font-extrabold text-neutral-950 uppercase">{admission.patientName}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">IPD Number / MRN</span>
              <span className="font-bold text-neutral-900">{admission.ipdNumber} / {admission.patientCode}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Age / Gender / Blood</span>
              <span className="font-bold text-neutral-900">
                {admission.age}Y / {admission.gender} {admission.bloodGroup ? `(${admission.bloodGroup})` : ''}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Ward & Bed</span>
              <span className="font-bold text-neutral-900">{admission.wardName} - {admission.bedNumber}</span>
            </div>

            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Date of Admission</span>
              <span className="font-semibold text-neutral-900">{new Date(admission.admittedAt).toLocaleDateString()}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Date of Discharge</span>
              <span className="font-semibold text-neutral-900">
                {summary.dischargedAt ? new Date(summary.dischargedAt).toLocaleDateString() : 'Today'}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Length of Stay</span>
              <span className="font-semibold text-neutral-900">{admission.lengthOfStayDays} Days</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Attending Consultant</span>
              <span className="font-bold text-teal-900">{admission.attendingDoctorName || 'Dr. Attending'}</span>
            </div>
          </div>

          {/* Diagnosis Section */}
          <div className="space-y-4 mb-5">
            <div className="border border-neutral-200 rounded-lg p-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-800 border-b border-neutral-200 pb-1 mb-1.5 flex items-center gap-1.5">
                <FaNotesMedical /> Final Diagnosis
              </h4>
              <p className="font-bold text-sm text-neutral-950">
                {summary.finalDiagnosis || admission.provisionalDiagnosis || 'Clinical diagnosis pending final summary'}
              </p>
              {summary.secondaryDiagnosis && (
                <p className="text-[11px] text-neutral-600 mt-1">
                  <strong>Co-morbidities / Secondary Diagnosis:</strong> {summary.secondaryDiagnosis}
                </p>
              )}
            </div>

            {/* Hospital Course */}
            {summary.hospitalCourse && (
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                  Hospital Course & Clinical Treatment
                </h4>
                <p className="whitespace-pre-line text-neutral-800 text-[11px]">
                  {summary.hospitalCourse}
                </p>
              </div>
            )}

            {/* Procedures Performed */}
            {summary.proceduresPerformed && (
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 pb-1 mb-1.5">
                  Procedures / Surgical Interventions Performed
                </h4>
                <p className="whitespace-pre-line text-neutral-800 text-[11px]">
                  {summary.proceduresPerformed}
                </p>
              </div>
            )}

            {/* Discharge Medications */}
            <div className="border border-neutral-300 rounded-lg p-3 bg-neutral-50/50">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 border-b border-neutral-200 pb-1 mb-1.5">
                Discharge Medications & Regimen
              </h4>
              <div className="whitespace-pre-line font-mono text-[11px] text-neutral-900 p-2 bg-white rounded border border-neutral-200">
                {summary.dischargeMedications || 'Continue home medications as advised.'}
              </div>
            </div>

            {/* Advice & Restrictions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="border border-neutral-200 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 mb-1">
                  Dietary & Lifestyle Advice
                </h4>
                <p className="text-[11px] text-neutral-700">
                  {summary.dietaryAdvice || 'Normal diet, adequate hydration unless contraindicated.'}
                </p>
                {summary.activityRestrictions && (
                  <p className="text-[11px] text-neutral-700 mt-1.5">
                    <strong>Activity Restrictions:</strong> {summary.activityRestrictions}
                  </p>
                )}
              </div>

              <div className="border border-red-200 bg-red-50/40 rounded-lg p-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-red-800 mb-1 flex items-center gap-1.5">
                  <FaTriangleExclamation /> Warning Signs / Red Flags
                </h4>
                <p className="text-[11px] text-red-900 font-medium">
                  {summary.emergencyRedFlags ||
                    'Seek immediate emergency medical attention in case of high persistent fever, chest pain, sudden breathlessness, severe wound pain, or active bleeding.'}
                </p>
              </div>
            </div>

            {/* Follow-up Advice */}
            <div className="border border-teal-200 bg-teal-50/30 rounded-lg p-3 flex items-start justify-between">
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 flex items-center gap-1.5 mb-1">
                  <FaCalendarCheck /> Follow-up Appointment
                </h4>
                <p className="text-[11px] text-neutral-800">
                  {summary.followUpInstructions || 'Review in OPD with laboratory reports.'}
                </p>
              </div>
              {summary.followUpDate && (
                <div className="text-right">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Scheduled Date</span>
                  <span className="text-sm font-black text-teal-900">
                    {new Date(summary.followUpDate).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Footer & Signatures */}
          <div className="pt-8 border-t border-neutral-300 mt-8 grid grid-cols-3 gap-4 text-center text-[10px]">
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1"></div>
              <p className="font-bold text-neutral-900">Resident / Medical Officer</p>
              <p className="text-neutral-500">Prepared by: {summary.preparedBy || 'Doctor'}</p>
            </div>
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1"></div>
              <p className="font-bold text-neutral-900">Attending Consultant</p>
              <p className="text-neutral-500">{admission.attendingDoctorName || 'Consultant Physician'}</p>
            </div>
            <div>
              <div className="h-10 border-b border-neutral-400 mb-1"></div>
              <p className="font-bold text-neutral-900">Medical Director / Superintendent</p>
              <p className="text-neutral-500">Procare Hospital Administration</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
