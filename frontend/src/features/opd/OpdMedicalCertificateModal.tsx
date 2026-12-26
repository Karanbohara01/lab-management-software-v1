import { useState } from 'react';
import { Award, FileCheck2, Printer, Send } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print';
import { useBranding } from '@/hooks/useBranding';
import { printThenClear } from '@/lib/print';
import type { OpdConsultation, OpdVisit, OpdVital } from './types';

type CertType = 'SICK_LEAVE' | 'FITNESS' | 'REFERRAL';

interface Props {
  open: boolean;
  onClose: () => void;
  visit: OpdVisit;
  consultation: OpdConsultation | null;
  latestVital: OpdVital | null;
}

export function OpdMedicalCertificateModal({ open, onClose, visit, consultation, latestVital }: Props) {
  const { branding } = useBranding();
  const [certType, setCertType] = useState<CertType>('SICK_LEAVE');
  const today = new Date().toISOString().slice(0, 10);
  const [restFrom, setRestFrom] = useState(today);
  const [restDays, setRestDays] = useState('3');
  const [fitnessPurpose, setFitnessPurpose] = useState('Employment / Official Duty');
  const [referredTo, setReferredTo] = useState(consultation?.referredToDepartment || 'Specialist Consultant');
  const [referralReason, setReferralReason] = useState(
    consultation?.clinicalPlan || 'Further specialist evaluation and management',
  );
  const [printing, setPrinting] = useState(false);

  const orgName = branding?.name || 'Hospital & Diagnostic Center';
  const diag =
    consultation?.finalDiagnosis ||
    consultation?.provisionalDiagnosis ||
    visit.chiefComplaint ||
    'Clinical medical evaluation';

  const restToDate = (() => {
    const d = new Date(`${restFrom}T00:00:00`);
    const days = Math.max(1, Number(restDays || 1));
    d.setDate(d.getDate() + days - 1);
    return d.toISOString().slice(0, 10);
  })();

  const renderSheet = () => {
    if (certType === 'SICK_LEAVE') {
      return (
        <div className="p-8 bg-white text-black text-sm space-y-5 leading-relaxed">
          <PrintLetterhead
            variant="full"
            documentTitle="MEDICAL / SICK LEAVE CERTIFICATE"
            documentSubtitle={`Ref: OPD/MC/${visit.visitNumber} · Date: ${today}`}
          />
          <p className="text-center font-bold uppercase tracking-wider underline">TO WHOM IT MAY CONCERN</p>
          <p>
            This is to certify that <strong>{visit.patientName}</strong>
            {visit.patientAgeGender ? ` (${visit.patientAgeGender})` : ''}
            {visit.patientMrn ? `, MRN ${visit.patientMrn}` : ''} was examined at the Outpatient Department of{' '}
            <strong>{orgName}</strong> on <strong>{visit.visitDate}</strong> (Visit #{visit.visitNumber}).
          </p>
          <div className="rounded border border-gray-300 p-4 text-xs space-y-1.5">
            <div><strong>Clinical Assessment / Diagnosis:</strong> {diag}{consultation?.icd10Code ? ` (ICD-10: ${consultation.icd10Code})` : ''}</div>
            <div>
              <strong>Recommended Medical Rest:</strong> <strong>{restDays} day(s)</strong>, from{' '}
              <span className="font-mono font-bold">{restFrom}</span> to{' '}
              <span className="font-mono font-bold">{restToDate}</span> (inclusive).
            </div>
          </div>
          <p>
            In my clinical opinion, the patient requires complete rest during the above period for full recovery
            and is advised to abstain from work/academic duties until cleared.
          </p>
          <div className="pt-12 flex justify-end text-xs">
            <div className="w-64 border-t border-gray-700 pt-1.5">
              <div className="font-bold">{visit.doctorName}</div>
              <div>{visit.departmentName || 'General Medicine'}</div>
              {visit.doctorNmc && <div>NMC Reg. No.: {visit.doctorNmc}</div>}
              <div className="text-gray-600">{orgName}</div>
            </div>
          </div>
        </div>
      );
    }

    if (certType === 'FITNESS') {
      return (
        <div className="p-8 bg-white text-black text-sm space-y-5 leading-relaxed">
          <PrintLetterhead
            variant="full"
            documentTitle="MEDICAL FITNESS CERTIFICATE"
            documentSubtitle={`Ref: OPD/FIT/${visit.visitNumber} · Date: ${today}`}
          />
          <p className="text-center font-bold uppercase tracking-wider underline">CERTIFICATE OF PHYSICAL &amp; MENTAL FITNESS</p>
          <p>
            I hereby certify that I have personally examined <strong>{visit.patientName}</strong>
            {visit.patientAgeGender ? ` (${visit.patientAgeGender})` : ''}
            {visit.patientMrn ? `, MRN ${visit.patientMrn}` : ''} on <strong>{today}</strong> for the purpose of{' '}
            <strong>{fitnessPurpose}</strong>.
          </p>
          {latestVital && (
            <div className="grid grid-cols-3 gap-2 rounded border border-gray-300 p-3 text-xs">
              <div><strong>BP:</strong> {latestVital.bpSystolic ?? '—'}/{latestVital.bpDiastolic ?? '—'} mmHg</div>
              <div><strong>Pulse:</strong> {latestVital.pulseBpm ?? '—'} bpm</div>
              <div><strong>SpO₂:</strong> {latestVital.spo2Percent ?? '—'}%</div>
              <div><strong>Temp:</strong> {latestVital.temperatureC ?? '—'} °C</div>
              <div><strong>Weight:</strong> {latestVital.weightKg ?? '—'} kg</div>
              <div><strong>BMI:</strong> {latestVital.bmi ?? '—'}</div>
            </div>
          )}
          <p>
            On clinical examination, there is no evidence of any communicable disease, physical infirmity, or
            medical condition that would impair their ability to perform <strong>{fitnessPurpose}</strong>.
            The candidate is declared <strong>MEDICALLY FIT</strong>.
          </p>
          <div className="pt-12 flex justify-between text-xs">
            <div className="w-56 border-t border-gray-700 pt-1.5">
              <div className="font-semibold">Signature of Candidate</div>
              <div className="text-gray-600">{visit.patientName}</div>
            </div>
            <div className="w-64 border-t border-gray-700 pt-1.5">
              <div className="font-bold">{visit.doctorName}</div>
              <div>{visit.departmentName || 'General Medicine'}</div>
              {visit.doctorNmc && <div>NMC Reg. No.: {visit.doctorNmc}</div>}
              <div className="text-gray-600">{orgName}</div>
            </div>
          </div>
        </div>
      );
    }

    // REFERRAL LETTER
    return (
      <div className="p-8 bg-white text-black text-sm space-y-4 leading-relaxed">
        <PrintLetterhead
          variant="full"
          documentTitle="SPECIALIST REFERRAL LETTER"
          documentSubtitle={`Ref: OPD/REF/${visit.visitNumber} · Date: ${today}`}
        />
        <div className="text-xs space-y-0.5">
          <div><strong>To:</strong> {referredTo}</div>
          <div><strong>Patient:</strong> {visit.patientName} ({visit.patientAgeGender || '—'}) · MRN: {visit.patientMrn || '—'}</div>
          <div><strong>Date of Examination:</strong> {visit.visitDate}</div>
        </div>
        <p>Dear Doctor,</p>
        <p>
          Thank you for seeing <strong>{visit.patientName}</strong>, whom I am referring to you for further
          specialist evaluation and management.
        </p>
        <div className="rounded border border-gray-300 p-3.5 text-xs space-y-1.5">
          <div><strong>Chief Complaint:</strong> {consultation?.chiefComplaint || visit.chiefComplaint || '—'}</div>
          <div><strong>Provisional / Final Diagnosis:</strong> {diag}{consultation?.icd10Code ? ` (${consultation.icd10Code})` : ''}</div>
          {latestVital && (
            <div>
              <strong>Vitals:</strong> BP {latestVital.bpSystolic ?? '—'}/{latestVital.bpDiastolic ?? '—'} · HR{' '}
              {latestVital.pulseBpm ?? '—'} · SpO₂ {latestVital.spo2Percent ?? '—'}% · Temp {latestVital.temperatureC ?? '—'}°C
              {latestVital.allergies ? ` · Allergies: ${latestVital.allergies}` : ''}
            </div>
          )}
          <div><strong>Reason for Referral / Plan:</strong> {referralReason}</div>
        </div>
        <p>Kindly evaluate and advise on further management. Your feedback will be greatly appreciated.</p>
        <div className="pt-10 flex justify-end text-xs">
          <div className="w-64 border-t border-gray-700 pt-1.5">
            <div className="font-bold">{visit.doctorName}</div>
            <div>{visit.departmentName || 'Outpatient Department'}</div>
            {visit.doctorNmc && <div>NMC Reg. No.: {visit.doctorNmc}</div>}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={`OPD Medical Certificates · ${visit.patientName}`} size="xl">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface-muted/40 p-1">
              {[
                { key: 'SICK_LEAVE' as const, label: 'Sick Leave Certificate', icon: FileCheck2 },
                { key: 'FITNESS' as const, label: 'Medical Fitness', icon: Award },
                { key: 'REFERRAL' as const, label: 'Specialist Referral', icon: Send },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setCertType(t.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      certType === t.key ? 'bg-foreground text-surface shadow-sm' : 'text-muted hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
            <Button
              size="sm"
              onClick={() => {
                setPrinting(true);
                printThenClear(() => setPrinting(false));
              }}
            >
              <Printer className="h-3.5 w-3.5" /> Print A4 Certificate
            </Button>
          </div>

          {certType === 'SICK_LEAVE' && (
            <div className="grid grid-cols-2 gap-2">
              <Input label="Rest From Date" type="date" value={restFrom} onChange={(e) => setRestFrom(e.target.value)} />
              <Input label="Recommended Rest Days" type="number" min="1" max="90" value={restDays} onChange={(e) => setRestDays(e.target.value)} />
            </div>
          )}
          {certType === 'FITNESS' && (
            <Input
              label="Purpose of Fitness Certificate"
              value={fitnessPurpose}
              onChange={(e) => setFitnessPurpose(e.target.value)}
            />
          )}
          {certType === 'REFERRAL' && (
            <div className="grid grid-cols-2 gap-2">
              <Input label="Referred To (Department / Specialist)" value={referredTo} onChange={(e) => setReferredTo(e.target.value)} />
              <Input label="Reason for Referral" value={referralReason} onChange={(e) => setReferralReason(e.target.value)} />
            </div>
          )}

          <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-border shadow-inner">
            {renderSheet()}
          </div>
        </div>
      </Modal>
      {printing && <PrintPortal>{renderSheet()}</PrintPortal>}
    </>
  );
}
