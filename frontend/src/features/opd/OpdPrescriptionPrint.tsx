import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useQuery } from '@/hooks/useQuery';
import { settingsApi } from '@/features/settings/api';
import { Printer } from 'lucide-react';
import { FlatRxPadIcon } from './OpdFlatIcons';
import type { OpdVisitDetail } from './types';

function PrescriptionSheet({
  detail,
  clinicName,
}: {
  detail: OpdVisitDetail;
  clinicName: string;
}) {
  const { visit, vitals, consultation, linkedOrders } = detail;
  const latestVital = vitals[0] ?? visit.latestVital;
  const rxOrders = linkedOrders.filter((l) => l.orderType === 'PHARMACY_RX');
  const labOrders = linkedOrders.filter((l) => l.orderType === 'LAB');
  const radOrders = linkedOrders.filter((l) => l.orderType === 'RADIOLOGY');

  return (
    <div className="mx-auto max-w-[780px] rounded-lg border border-slate-300 bg-white p-7 text-slate-900 shadow-sm print:max-w-none print:border-0 print:p-6 print:shadow-none">
      {/* Letterhead */}
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
        <div>
          <h2 className="text-xl font-black tracking-tight text-slate-900 uppercase">{clinicName}</h2>
          <p className="text-xs font-semibold text-slate-600">
            Outpatient Department (OPD) — Clinical Consultation & E-Prescription Record
          </p>
        </div>
        <div className="text-right text-xs">
          <p className="font-mono font-bold text-slate-900">{visit.visitNumber}</p>
          <p className="text-slate-600">Token: <strong>{visit.tokenDisplay}</strong></p>
          <p className="text-slate-600">Date: {visit.visitDate}</p>
        </div>
      </div>

      {/* Patient & Doctor Strip */}
      <div className="mt-4 grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <div className="space-y-1">
          <p><span className="text-slate-500">Patient Name:</span> <strong className="text-sm">{visit.patientName}</strong></p>
          <p><span className="text-slate-500">MRN / Age-Sex:</span> {visit.patientMrn || 'WALK-IN'} {visit.patientAgeGender ? `· ${visit.patientAgeGender}` : ''}</p>
          {visit.patientPhone && <p><span className="text-slate-500">Phone:</span> {visit.patientPhone}</p>}
        </div>
        <div className="space-y-1 text-right">
          <p><span className="text-slate-500">Consultant:</span> <strong>{visit.doctorName}</strong></p>
          {visit.doctorNmc && <p><span className="text-slate-500">NMC Reg. No:</span> {visit.doctorNmc}</p>}
          <p><span className="text-slate-500">Department:</span> {visit.departmentName || 'General Medicine'} ({visit.roomNumber || 'OPD'})</p>
        </div>
      </div>

      {/* Vitals Bar */}
      {latestVital && (
        <div className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="font-bold uppercase tracking-wider text-slate-500">Vitals:</span>
            {latestVital.bpSystolic != null && (
              <span>BP: <strong>{latestVital.bpSystolic}/{latestVital.bpDiastolic ?? '--'}</strong> mmHg</span>
            )}
            {latestVital.pulseBpm != null && <span>Pulse: <strong>{latestVital.pulseBpm}</strong> bpm</span>}
            {latestVital.temperatureC != null && <span>Temp: <strong>{latestVital.temperatureC}</strong> °C</span>}
            {latestVital.spo2Percent != null && <span>SpO₂: <strong>{latestVital.spo2Percent}%</strong></span>}
            {latestVital.weightKg != null && <span>Wt: <strong>{latestVital.weightKg}</strong> kg</span>}
            {latestVital.bmi != null && <span>BMI: <strong>{latestVital.bmi}</strong></span>}
            {latestVital.allergies && (
              <span className="text-rose-700 font-semibold">Allergies: {latestVital.allergies}</span>
            )}
          </div>
        </div>
      )}

      {/* Clinical Assessment */}
      <div className="mt-4 grid grid-cols-1 gap-3 text-xs">
        {(consultation?.chiefComplaint || visit.chiefComplaint) && (
          <div>
            <p className="font-bold uppercase tracking-wider text-slate-500">Chief Complaint</p>
            <p className="mt-0.5 text-slate-900">{consultation?.chiefComplaint || visit.chiefComplaint}</p>
          </div>
        )}
        {consultation?.physicalExamination && (
          <div>
            <p className="font-bold uppercase tracking-wider text-slate-500">Clinical Examination</p>
            <p className="mt-0.5 whitespace-pre-wrap text-slate-800">{consultation.physicalExamination}</p>
          </div>
        )}
        {(consultation?.finalDiagnosis || consultation?.provisionalDiagnosis) && (
          <div className="rounded-md border border-slate-300 bg-slate-50 p-2.5">
            <p className="font-bold uppercase tracking-wider text-slate-500">Diagnosis</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {consultation.finalDiagnosis || consultation.provisionalDiagnosis}
              {consultation.icd10Code && (
                <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  ICD-10: {consultation.icd10Code}
                </span>
              )}
            </p>
          </div>
        )}
      </div>

      {/* Rx & Plan */}
      <div className="mt-5 border-t border-slate-300 pt-4">
        <div className="flex items-center gap-2">
          <span className="text-xl font-black italic text-slate-900">Rx</span>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Medications & Treatment Plan
          </span>
        </div>

        {rxOrders.length > 0 && (
          <div className="mt-2 space-y-2">
            {rxOrders.map((rx) => (
              <div key={rx.id} className="rounded border border-slate-200 p-2.5 text-xs">
                <div className="flex items-center justify-between font-mono font-bold text-slate-800">
                  <span>Prescription #{rx.targetReference}</span>
                  <span>Dispense at Pharmacy</span>
                </div>
                {rx.summary && <p className="mt-1 text-slate-900 font-medium">{rx.summary}</p>}
              </div>
            ))}
          </div>
        )}

        {consultation?.clinicalPlan && (
          <div className="mt-3 text-xs">
            <p className="font-bold uppercase tracking-wider text-slate-500">Clinical Instructions & Treatment</p>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-900">{consultation.clinicalPlan}</p>
          </div>
        )}

        {(labOrders.length > 0 || radOrders.length > 0) && (
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            {labOrders.length > 0 && (
              <div className="rounded border border-slate-200 p-2.5">
                <p className="font-bold uppercase tracking-wider text-slate-500">Ordered Lab Investigations</p>
                <ul className="mt-1 space-y-1">
                  {labOrders.map((o) => (
                    <li key={o.id}>
                      <strong>{o.targetReference}</strong>: {o.summary}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {radOrders.length > 0 && (
              <div className="rounded border border-slate-200 p-2.5">
                <p className="font-bold uppercase tracking-wider text-slate-500">Ordered Radiology / Scans</p>
                <ul className="mt-1 space-y-1">
                  {radOrders.map((o) => (
                    <li key={o.id}>
                      <strong>{o.targetReference}</strong>: {o.summary}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {consultation?.dietAndLifestyleAdvice && (
          <div className="mt-3 text-xs">
            <p className="font-bold uppercase tracking-wider text-slate-500">Diet & Lifestyle Advice</p>
            <p className="mt-0.5 whitespace-pre-wrap text-slate-800">{consultation.dietAndLifestyleAdvice}</p>
          </div>
        )}
      </div>

      {/* Footer / Follow-up / Signature */}
      <div className="mt-8 flex items-end justify-between border-t border-slate-300 pt-4 text-xs">
        <div>
          {(consultation?.followUpDate || visit.followUpDate) && (
            <p className="font-semibold text-slate-900">
              Next Follow-Up: {consultation?.followUpDate || visit.followUpDate}
            </p>
          )}
          {consultation?.followUpNotes && <p className="text-slate-600">{consultation.followUpNotes}</p>}
        </div>
        <div className="text-right">
          <div className="h-8 border-b border-slate-400 w-48 ml-auto" />
          <p className="mt-1 font-bold text-slate-900">{visit.doctorName}</p>
          {visit.doctorNmc && <p className="text-[11px] text-slate-600">NMC No: {visit.doctorNmc}</p>}
        </div>
      </div>
    </div>
  );
}

export function OpdPrescriptionPrint({
  detail,
  open,
  onClose,
}: {
  detail: OpdVisitDetail | null;
  open: boolean;
  onClose: () => void;
}) {
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  if (!detail) return null;

  const clinicName = branding?.name || 'Everest Medical Center & Hospital';

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="OPD Consultation & Prescription Pad"
        size="lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              Print Prescription / Summary
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted">
            <FlatRxPadIcon className="h-5 w-5 shrink-0" />
            <span>Formatted for A4 hospital letterhead printing.</span>
          </div>
          <PrescriptionSheet detail={detail} clinicName={clinicName} />
        </div>
      </Modal>

      {open && (
        <PrintPortal>
          <PrescriptionSheet detail={detail} clinicName={clinicName} />
        </PrintPortal>
      )}
    </>
  );
}
