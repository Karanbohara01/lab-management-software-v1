import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FaHeartPulse,
  FaNotesMedical,
  FaPills,
  FaFileInvoiceDollar,
  FaArrowLeft,
  FaPrint,
  FaFileWaveform,
  FaPlus,
  FaCircleCheck,
  FaTriangleExclamation,
  FaClock,
  FaDroplet,
  FaCheck,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { ipdApi } from './api';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import type {
  IpdAdmission,
  IpdVitalSign,
  IpdClinicalNote,
  IpdMedicationAdmin,
  IpdCharge,
  VitalSignRequest,
  ClinicalNoteRequest,
  MedicationAdminRequest,
  ChargeRequest,
  NoteType,
  MedicationRoute,
  MedicationFrequency,
  ChargeType,
} from './types';

type WorkspaceTab = 'VITALS' | 'SOAP_ROUNDS' | 'MAR' | 'FOLIO';

export function IpdPatientWorkspacePage() {
  const { admissionId } = useParams<{ admissionId: string }>();
  const navigate = useNavigate();
  const t = useT();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || 'Staff';

  const [admission, setAdmission] = useState<IpdAdmission | null>(null);
  const [vitals, setVitals] = useState<IpdVitalSign[]>([]);
  const [notes, setNotes] = useState<IpdClinicalNote[]>([]);
  const [medications, setMedications] = useState<IpdMedicationAdmin[]>([]);
  const [charges, setCharges] = useState<IpdCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('VITALS');

  // Modals
  const [wristbandData, setWristbandData] = useState<WristbandData | null>(null);
  const [isVitalsModalOpen, setIsVitalsModalOpen] = useState(false);
  const [isSoapModalOpen, setIsSoapModalOpen] = useState(false);
  const [isMarModalOpen, setIsMarModalOpen] = useState(false);
  const [isChargeModalOpen, setIsChargeModalOpen] = useState(false);

  // Vitals Form State
  const [vitalsForm, setVitalsForm] = useState<VitalSignRequest>({
    temperatureC: 37.0,
    pulseBpm: 78,
    respiratoryRate: 18,
    bpSystolic: 120,
    bpDiastolic: 80,
    spo2Percent: 98,
    bloodGlucoseMgdl: 110,
    gcsScore: 15,
    painScore: 2,
    ivIntakeMl: 500,
    oralIntakeMl: 200,
    urineOutputMl: 400,
    drainOutputMl: 0,
    recordedBy: currentUserName,
  });

  // SOAP Note Form State
  const [soapForm, setSoapForm] = useState<ClinicalNoteRequest>({
    noteType: 'DOCTOR_ROUND',
    doctorName: currentUserName,
    subjective: '',
    objective: '',
    assessment: '',
    plan: '',
    isConfidential: false,
  });

  // MAR Form State
  const [marForm, setMarForm] = useState<MedicationAdminRequest>({
    medicationName: '',
    dose: '',
    route: 'IV_BOLUS',
    frequency: 'BD',
    notes: '',
  });

  // Charge Form State
  const [chargeForm, setChargeForm] = useState<ChargeRequest>({
    chargeType: 'PROCEDURE_EQUIPMENT',
    description: '',
    quantity: 1,
    unitPrice: 500,
  });

  const loadAdmission = async () => {
    if (!admissionId) return;
    const id = Number(admissionId);
    try {
      setLoading(true);
      const [admData, vitalsData, notesData, medsData, chargesData] = await Promise.all([
        ipdApi.admissions.get(id),
        ipdApi.vitals.list(id),
        ipdApi.notes.list(id),
        ipdApi.medications.list(id),
        ipdApi.charges.list(id),
      ]);
      setAdmission(admData);
      setVitals(vitalsData);
      setNotes(notesData);
      setMedications(medsData);
      setCharges(chargesData);
    } catch (err) {
      console.error('Failed to load admission detail:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmission();
  }, [admissionId]);

  // Handlers
  const handleRecordVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.vitals.record(admission.id, { ...vitalsForm, recordedBy: vitalsForm.recordedBy || currentUserName });
      setIsVitalsModalOpen(false);
      await loadAdmission();
      alert('Vitals and I/O recorded successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to record vitals.');
    }
  };

  const handleAddSoap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.notes.create(admission.id, { ...soapForm, doctorName: soapForm.doctorName || currentUserName });
      setIsSoapModalOpen(false);
      setSoapForm({
        noteType: 'DOCTOR_ROUND',
        doctorName: currentUserName,
        subjective: '',
        objective: '',
        assessment: '',
        plan: '',
        isConfidential: false,
      });
      await loadAdmission();
      alert('Clinical progress note saved!');
    } catch (err) {
      console.error(err);
      alert('Failed to save clinical note.');
    }
  };

  const handleScheduleMar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.medications.schedule(admission.id, marForm);
      setIsMarModalOpen(false);
      setMarForm({
        medicationName: '',
        dose: '',
        route: 'IV_BOLUS',
        frequency: 'BD',
        notes: '',
      });
      await loadAdmission();
      alert('Medication scheduled in MAR!');
    } catch (err) {
      console.error(err);
      alert('Failed to schedule medication.');
    }
  };

  const handleAdministerMed = async (mar: IpdMedicationAdmin, status: 'GIVEN' | 'WITHHELD' | 'REFUSED') => {
    try {
      await ipdApi.medications.administer(mar.id, {
        medicationName: mar.medicationName,
        dose: mar.dose,
        route: mar.route,
        frequency: mar.frequency,
        status,
        administeredBy: currentUserName,
        administeredTime: new Date().toISOString(),
      });
      await loadAdmission();
    } catch (err) {
      console.error(err);
      alert('Failed to update administration status.');
    }
  };

  const handleAddCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.charges.add(admission.id, chargeForm);
      setIsChargeModalOpen(false);
      setChargeForm({
        chargeType: 'PROCEDURE_EQUIPMENT',
        description: '',
        quantity: 1,
        unitPrice: 500,
      });
      await loadAdmission();
      alert('Charge item added to inpatient folio!');
    } catch (err) {
      console.error(err);
      alert('Failed to add charge.');
    }
  };

  const openWristband = () => {
    if (!admission) return;
    setWristbandData({
      patientName: admission.patientName,
      patientMrn: admission.patientMrn || 'N/A',
      admissionNumber: admission.admissionNumber,
      ageGender: admission.patientAgeGender || 'N/A',
      wardName: admission.wardName,
      bedNumber: admission.bedNumber,
      doctorName: admission.attendingDoctorName,
      admittedAt: admission.admissionDate,
    });
  };

  if (loading || !admission) {
    return (
      <div className="min-h-screen bg-surface-muted/60 flex items-center justify-center">
        <div className="text-center text-sm text-muted-foreground">
          <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          {t('Loading Inpatient Clinical Workstation...')}
        </div>
      </div>
    );
  }

  const totalIntake = vitals.reduce((acc, v) => acc + (v.ivIntakeMl || 0) + (v.oralIntakeMl || 0), 0);
  const totalOutput = vitals.reduce((acc, v) => acc + (v.urineOutputMl || 0) + (v.drainOutputMl || 0), 0);
  const netFluidBalance = totalIntake - totalOutput;
  const netBalance = admission.runningChargesTotal - admission.initialDepositAmount;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Breadcrumb & Action Header */}
      <div className="bg-surface border-b border-border px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/app/ipd')}
            className="p-2 rounded-lg bg-surface-muted hover:bg-surface-muted/80 text-muted-foreground transition-colors cursor-pointer"
            title={t('Back to Bed Census')}
          >
            <FaArrowLeft className="text-sm" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold text-foreground uppercase">
                {admission.patientName}
              </h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-teal-500/15 text-teal-700 dark:text-teal-300">
                {admission.admissionNumber}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-black text-white ${
                  admission.triageLevel === 'CRITICAL'
                    ? 'bg-rose-600'
                    : admission.triageLevel === 'URGENT'
                    ? 'bg-amber-500'
                    : 'bg-emerald-600'
                }`}
              >
                {admission.triageLevel}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-medium mt-0.5">
              MRN: {admission.patientMrn || 'N/A'} • {admission.patientAgeGender || 'N/A'} • Stay:{' '}
              <strong className="text-foreground">{admission.losDays} Days</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={openWristband}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground/90 cursor-pointer"
          >
            <FaPrint className="text-xs text-muted-foreground" />
            {t('Wristband')}
          </button>
          <button
            onClick={() => navigate('/app/ipd/discharge')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <FaFileWaveform className="text-xs" />
            {t('Discharge Clearance')}
          </button>
        </div>
      </div>

      {/* Patient Vital Stats & Allocation Banner */}
      <div className="bg-teal-900 text-white px-4 lg:px-6 py-4 shadow-inner">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Assigned Ward & Bed
            </span>
            <span className="text-sm font-extrabold text-white">
              {admission.wardName} - {admission.bedNumber}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Attending Consultant
            </span>
            <span className="text-sm font-bold text-white">
              {admission.attendingDoctorName || 'Not Assigned'}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Admission Diagnosis
            </span>
            <span className="text-sm font-medium text-teal-100 truncate block">
              {admission.admittingDiagnosis || 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Emergency Contact
            </span>
            <span className="text-sm font-medium text-white">
              {admission.emergencyContactName || 'N/A'} ({admission.emergencyContactPhone || 'N/A'})
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Net Running Folio
            </span>
            <span className="text-sm font-black text-amber-300 font-mono">
              NPR {netBalance.toLocaleString()} {netBalance > 0 ? 'Due' : 'Credit'}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Fluid Balance
            </span>
            <span className="text-sm font-bold text-white flex items-center gap-1">
              <FaDroplet className="text-teal-400 text-xs" />
              {netFluidBalance > 0 ? `+${netFluidBalance}` : netFluidBalance} mL
            </span>
          </div>
        </div>
      </div>

      {/* Main Workstation Navigation Tabs */}
      <div className="bg-surface border-b border-border px-4 lg:px-6 flex items-center gap-2 overflow-x-auto py-2">
        <button
          onClick={() => setActiveTab('VITALS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'VITALS'
              ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
              : 'text-muted-foreground hover:bg-surface-muted'
          }`}
        >
          <FaHeartPulse className={activeTab === 'VITALS' ? 'text-teal-600' : 'text-muted'} />
          {t('Nursing Vitals & Intake/Output')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-muted text-foreground/90">
            {vitals.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('SOAP_ROUNDS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'SOAP_ROUNDS'
              ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
              : 'text-muted-foreground hover:bg-surface-muted'
          }`}
        >
          <FaNotesMedical className={activeTab === 'SOAP_ROUNDS' ? 'text-teal-600' : 'text-muted'} />
          {t('Clinical Rounds & SOAP Notes')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-muted text-foreground/90">
            {notes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('MAR')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'MAR'
              ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
              : 'text-muted-foreground hover:bg-surface-muted'
          }`}
        >
          <FaPills className={activeTab === 'MAR' ? 'text-teal-600' : 'text-muted'} />
          {t('Medication Administration (MAR)')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-muted text-foreground/90">
            {medications.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('FOLIO')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'FOLIO'
              ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
              : 'text-muted-foreground hover:bg-surface-muted'
          }`}
        >
          <FaFileInvoiceDollar className={activeTab === 'FOLIO' ? 'text-teal-600' : 'text-muted'} />
          {t('Inpatient Billing Folio')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-muted text-foreground/90">
            {charges.length}
          </span>
        </button>
      </div>

      {/* Main Workspace Body */}
      <main className="flex-1 p-4 lg:p-6">
        {/* TAB 1: VITALS & INTAKE / OUTPUT */}
        {activeTab === 'VITALS' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {t('Vitals Observations & Fluid Balance')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('Temperature, Pulse, Blood Pressure, SpO2, Blood Glucose & Intake/Output')}
                </p>
              </div>
              <button
                onClick={() => setIsVitalsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <FaPlus />
                {t('Record Vitals & Fluids')}
              </button>
            </div>

            {vitals.length === 0 ? (
              <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
                <FaHeartPulse className="text-3xl text-border mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No vitals logged yet for this admission.')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {vitals.map((v) => (
                  <div
                    key={v.id}
                    className={`bg-surface rounded-xl border p-4 shadow-xs space-y-3 ${
                      v.isAbnormal ? 'border-rose-400 bg-rose-50/20' : 'border-border'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-border/70 pb-2">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <FaClock className="text-[10px]" />
                        <span>{new Date(v.recordedAt).toLocaleString()}</span>
                      </div>
                      {v.isAbnormal ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-500/15 text-rose-700 dark:text-rose-300 flex items-center gap-1">
                          <FaTriangleExclamation /> Abnormal Alert
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Stable
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Temp</span>
                        <strong className="text-sm font-bold text-foreground">
                          {v.temperatureC ?? '--'} °C
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Heart Rate</span>
                        <strong className="text-sm font-bold text-foreground">
                          {v.pulseBpm ?? '--'} bpm
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">SpO₂</span>
                        <strong className="text-sm font-bold text-teal-700">
                          {v.spo2Percent ?? '--'} %
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">BP (Sys/Dia)</span>
                        <strong className="text-sm font-bold text-foreground">
                          {v.bpSystolic ?? '--'} / {v.bpDiastolic ?? '--'}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Resp. Rate</span>
                        <strong className="text-sm font-bold text-foreground">
                          {v.respiratoryRate ?? '--'} /min
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Blood Sugar</span>
                        <strong className="text-sm font-bold text-foreground">
                          {v.bloodGlucoseMgdl ?? '--'} mg/dL
                        </strong>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-[11px] flex items-center justify-between">
                      <span>
                        Intake: <strong>{(v.ivIntakeMl ?? 0) + (v.oralIntakeMl ?? 0)} mL</strong>
                      </span>
                      <span>
                        Urine: <strong>{v.urineOutputMl ?? 0} mL</strong>
                      </span>
                      <span>
                        GCS: <strong>{v.gcsScore ?? 15}</strong> • Pain: <strong>{v.painScore ?? 0}/10</strong>
                      </span>
                    </div>

                    <div className="text-[10px] text-muted text-right">
                      Logged by: <strong className="text-muted-foreground">{v.recordedBy}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CLINICAL ROUNDS & SOAP NOTES */}
        {activeTab === 'SOAP_ROUNDS' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {t('Clinical Rounds & Progress Notes (SOAP)')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('Subjective, Objective, Assessment, Plan documentation by attending medical staff')}
                </p>
              </div>
              <button
                onClick={() => setIsSoapModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <FaPlus />
                {t('Add Doctor Round Note')}
              </button>
            </div>

            {notes.length === 0 ? (
              <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
                <FaNotesMedical className="text-3xl text-border mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No clinical notes logged yet.')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {notes.map((note) => (
                  <div
                    key={note.id}
                    className={`bg-surface rounded-2xl border p-5 shadow-xs space-y-4 ${
                      note.isConfidential ? 'border-amber-400 bg-amber-50/20' : 'border-border'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-border/70 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-teal-500/15 text-teal-700 dark:text-teal-300">
                          {note.noteType.replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs font-bold text-foreground">{note.doctorName}</span>
                        {note.isConfidential && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-600 text-white">
                            CONFIDENTIAL
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground font-mono">
                        {new Date(note.recordedAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3 bg-surface-muted rounded-xl border border-border">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-800 block mb-1">
                          (S) Subjective
                        </span>
                        <p className="text-foreground whitespace-pre-line">
                          {note.subjective || 'No complaints elicited.'}
                        </p>
                      </div>

                      <div className="p-3 bg-surface-muted rounded-xl border border-border">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-800 block mb-1">
                          (O) Objective
                        </span>
                        <p className="text-foreground whitespace-pre-line">
                          {note.objective || 'Vitals reviewed, examination unremarkable.'}
                        </p>
                      </div>

                      <div className="p-3 bg-surface-muted rounded-xl border border-border">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-800 block mb-1">
                          (A) Assessment
                        </span>
                        <p className="text-foreground whitespace-pre-line">
                          {note.assessment || 'Progressing favorably.'}
                        </p>
                      </div>

                      <div className="p-3 bg-teal-500/10 rounded-xl border border-teal-500/30">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                          (P) Plan
                        </span>
                        <p className="text-foreground whitespace-pre-line font-medium">
                          {note.plan || 'Continue current management.'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MEDICATION ADMINISTRATION RECORD (MAR) */}
        {activeTab === 'MAR' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {t('Electronic Medication Administration Record (eMAR)')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('Scheduled intravenous, intramuscular and oral doses for bedside nurse verification')}
                </p>
              </div>
              <button
                onClick={() => setIsMarModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <FaPlus />
                {t('Schedule Medication')}
              </button>
            </div>

            {medications.length === 0 ? (
              <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
                <FaPills className="text-3xl text-border mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No medications scheduled in MAR.')}</p>
              </div>
            ) : (
              <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">{t('Medication & Dose')}</th>
                      <th className="py-3 px-3">{t('Route')}</th>
                      <th className="py-3 px-3">{t('Frequency')}</th>
                      <th className="py-3 px-3">{t('Scheduled Time')}</th>
                      <th className="py-3 px-3">{t('Status')}</th>
                      <th className="py-3 px-3">{t('Administered By / Time')}</th>
                      <th className="py-3 px-4 text-right">{t('Nurse Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {medications.map((mar) => (
                      <tr key={mar.id} className="hover:bg-surface-muted/80 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-bold text-foreground block uppercase">
                            {mar.medicationName}
                          </span>
                          <span className="text-[11px] text-muted-foreground">{mar.dose}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-black text-[10px] bg-surface-muted text-foreground">
                            {mar.route.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-foreground/90">{mar.frequency}</td>
                        <td className="py-3 px-3 font-mono text-foreground">
                          {mar.scheduledTime
                            ? new Date(mar.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '--'}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              mar.status === 'GIVEN'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : mar.status === 'SCHEDULED'
                                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {mar.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-[11px]">
                          {mar.administeredBy ? (
                            <span>
                              {mar.administeredBy} at{' '}
                              {mar.administeredTime ? new Date(mar.administeredTime).toLocaleTimeString() : ''}
                            </span>
                          ) : (
                            <span className="text-muted">Pending dose</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {mar.status === 'SCHEDULED' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleAdministerMed(mar, 'GIVEN')}
                                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs cursor-pointer flex items-center gap-1"
                              >
                                <FaCheck /> {t('Give')}
                              </button>
                              <button
                                onClick={() => handleAdministerMed(mar, 'WITHHELD')}
                                className="px-2 py-1 rounded-md bg-surface-muted hover:bg-surface-muted/80 text-foreground/90 font-medium text-[11px] cursor-pointer"
                              >
                                {t('Withhold')}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-semibold flex items-center justify-end gap-1">
                              <FaCircleCheck /> Logged
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: INPATIENT FOLIO BILLING LEDGER */}
        {activeTab === 'FOLIO' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {t('Inpatient Financial Ledger & Running Folio')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('Bed tariff, nursing care, doctor consultation visits, procedures vs advance deposits')}
                </p>
              </div>
              <button
                onClick={() => setIsChargeModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <FaPlus />
                {t('Add Charge Item')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-surface p-4 rounded-xl border border-border shadow-xs">
                <span className="text-[11px] uppercase font-bold text-muted-foreground block">Total Incurred Charges</span>
                <span className="text-xl font-black text-foreground font-mono mt-1 block">
                  NPR {admission.runningChargesTotal.toLocaleString()}
                </span>
              </div>
              <div className="bg-surface p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/25 shadow-xs">
                <span className="text-[11px] uppercase font-bold text-emerald-700 block">Initial Advance Deposit</span>
                <span className="text-xl font-black text-emerald-700 dark:text-emerald-300 font-mono mt-1 block">
                  NPR {admission.initialDepositAmount.toLocaleString()}
                </span>
              </div>
              <div className="bg-surface p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/25 shadow-xs">
                <span className="text-[11px] uppercase font-bold text-rose-700 block">Net Running Balance</span>
                <span className="text-xl font-black text-rose-700 dark:text-rose-300 font-mono mt-1 block">
                  NPR {netBalance.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">{t('Date')}</th>
                    <th className="py-3 px-3">{t('Charge Category')}</th>
                    <th className="py-3 px-4">{t('Description')}</th>
                    <th className="py-3 px-3 text-center">{t('Qty')}</th>
                    <th className="py-3 px-3 text-right">{t('Unit Rate (NPR)')}</th>
                    <th className="py-3 px-4 text-right">{t('Total Amount (NPR)')}</th>
                    <th className="py-3 px-3 text-center">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 font-mono">
                  {charges.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-muted/80">
                      <td className="py-3 px-4 text-muted-foreground font-sans">
                        {new Date(c.chargeDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-3 font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-muted text-foreground">
                          {c.chargeType.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-sans font-medium text-foreground">{c.description}</td>
                      <td className="py-3 px-3 text-center text-foreground/90">{c.quantity}</td>
                      <td className="py-3 px-3 text-right text-foreground/90">{c.unitPrice.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-bold text-foreground">
                        {c.totalAmount.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-center font-sans">
                        {c.isBilled ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            Billed
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Open
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* RECORD VITALS MODAL */}
      {isVitalsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-surface rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-border my-8">
            <h3 className="text-base font-bold text-foreground mb-4 pb-2 border-b border-border">
              {t('Record Vitals & Fluid Intake/Output')}
            </h3>

            <form onSubmit={handleRecordVitals} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Temperature (°C)')}</label>
                  <input
                    type="number"
                    step="0.1"
                    value={vitalsForm.temperatureC ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Pulse (bpm)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.pulseBpm ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, pulseBpm: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('SpO₂ (%)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.spo2Percent ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, spo2Percent: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('BP Systolic (mmHg)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.bpSystolic ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bpSystolic: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('BP Diastolic (mmHg)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.bpDiastolic ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bpDiastolic: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Resp. Rate (/min)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.respiratoryRate ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, respiratoryRate: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-surface-muted rounded-xl border border-border">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('IV Intake (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.ivIntakeMl ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, ivIntakeMl: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Oral Intake (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.oralIntakeMl ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, oralIntakeMl: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Urine Output (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.urineOutputMl ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, urineOutputMl: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Pain (0-10)')}</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={vitalsForm.painScore ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, painScore: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsVitalsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Save Vitals')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD SOAP NOTE MODAL */}
      {isSoapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-surface rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-border my-8">
            <h3 className="text-base font-bold text-foreground mb-4 pb-2 border-b border-border">
              {t('Doctor Rounds & SOAP Progress Note')}
            </h3>

            <form onSubmit={handleAddSoap} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Note Category')}</label>
                  <select
                    value={soapForm.noteType}
                    onChange={(e) => setSoapForm({ ...soapForm, noteType: e.target.value as NoteType })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground font-semibold focus:outline-none focus:border-teal-500"
                  >
                    <option value="DOCTOR_ROUND">{t('Doctor Round')}</option>
                    <option value="CONSULTANT_REVIEW">{t('Consultant Review')}</option>
                    <option value="NURSE_NOTE">{t('Nurse Note')}</option>
                    <option value="ANESTHESIA_NOTE">{t('Anesthesia Note')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Clinician Name')} *</label>
                  <input
                    type="text"
                    required
                    value={soapForm.doctorName}
                    onChange={(e) => setSoapForm({ ...soapForm, doctorName: e.target.value })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-teal-800 mb-1">{t('(S) Subjective Symptoms')}</label>
                <textarea
                  rows={2}
                  placeholder="Patient feels better, pain reduced to 2/10, tolerated oral liquids..."
                  value={soapForm.subjective || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, subjective: e.target.value })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-teal-800 mb-1">{t('(O) Objective Findings')}</label>
                <textarea
                  rows={2}
                  placeholder="Abdomen soft, non-tender, dressing clean and dry, chest clear bilaterally..."
                  value={soapForm.objective || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, objective: e.target.value })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-teal-800 mb-1">{t('(A) Clinical Assessment')} *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Post-op Day 2 status satisfactory, resolving inflammation..."
                  value={soapForm.assessment}
                  onChange={(e) => setSoapForm({ ...soapForm, assessment: e.target.value })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(P) Management Plan')} *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Step down IV antibiotics to oral, encourage ambulation, plan discharge in 48h..."
                  value={soapForm.plan}
                  onChange={(e) => setSoapForm({ ...soapForm, plan: e.target.value })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsSoapModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Save Note')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE MAR MODAL */}
      {isMarModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-surface rounded-2xl max-w-md w-full p-6 shadow-2xl border border-border">
            <h3 className="text-base font-bold text-foreground mb-4 pb-2 border-b border-border">
              {t('Schedule Inpatient Medication (eMAR)')}
            </h3>

            <form onSubmit={handleScheduleMar} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Medication Name')} *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Inj. Ceftriaxone / Tab. Paracetamol"
                  value={marForm.medicationName}
                  onChange={(e) => setMarForm({ ...marForm, medicationName: e.target.value })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Dose')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1g / 500mg"
                    value={marForm.dose}
                    onChange={(e) => setMarForm({ ...marForm, dose: e.target.value })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Route')}</label>
                  <select
                    value={marForm.route}
                    onChange={(e) => setMarForm({ ...marForm, route: e.target.value as MedicationRoute })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground font-semibold focus:outline-none focus:border-teal-500"
                  >
                    <option value="IV_BOLUS">IV Bolus</option>
                    <option value="IV_INFUSION">IV Infusion</option>
                    <option value="ORAL">Oral</option>
                    <option value="IM">IM</option>
                    <option value="SC">SC</option>
                    <option value="NEBULIZATION">Nebulization</option>
                    <option value="TOPICAL">Topical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Frequency')}</label>
                <select
                  value={marForm.frequency}
                  onChange={(e) => setMarForm({ ...marForm, frequency: e.target.value as MedicationFrequency })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground font-semibold focus:outline-none focus:border-teal-500"
                >
                  <option value="OD">OD (Once Daily)</option>
                  <option value="BD">BD (Twice Daily)</option>
                  <option value="TDS">TDS (Three Times Daily)</option>
                  <option value="QID">QID (Four Times Daily)</option>
                  <option value="SOS">SOS (As Needed)</option>
                  <option value="STAT">STAT (Immediate)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsMarModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Schedule Dose')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD CHARGE MODAL */}
      {isChargeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-surface rounded-2xl max-w-md w-full p-6 shadow-2xl border border-border">
            <h3 className="text-base font-bold text-foreground mb-4 pb-2 border-b border-border">
              {t('Add Item to Inpatient Folio')}
            </h3>

            <form onSubmit={handleAddCharge} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Charge Type')}</label>
                <select
                  value={chargeForm.chargeType}
                  onChange={(e) => setChargeForm({ ...chargeForm, chargeType: e.target.value as ChargeType })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground font-semibold focus:outline-none focus:border-teal-500"
                >
                  <option value="BED_CHARGE">Bed Charge</option>
                  <option value="NURSING_CARE">Nursing Care</option>
                  <option value="DOCTOR_VISIT">Doctor Visit</option>
                  <option value="OXYGEN_THERAPY">Oxygen Therapy</option>
                  <option value="PROCEDURE_EQUIPMENT">Procedure / Equipment</option>
                  <option value="MEDICATION">Medication</option>
                  <option value="LAB_TEST">Lab Test</option>
                  <option value="RADIOLOGY_SCAN">Radiology Scan</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Description')} *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Daily Consultant ICU Visit / Dressing Change"
                  value={chargeForm.description}
                  onChange={(e) => setChargeForm({ ...chargeForm, description: e.target.value })}
                  className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Quantity')}</label>
                  <input
                    type="number"
                    min="1"
                    value={chargeForm.quantity ?? 1}
                    onChange={(e) => setChargeForm({ ...chargeForm, quantity: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Unit Price (NPR)')}</label>
                  <input
                    type="number"
                    min="0"
                    value={chargeForm.unitPrice}
                    onChange={(e) => setChargeForm({ ...chargeForm, unitPrice: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsChargeModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Add to Bill')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WRISTBAND PRINT MODAL */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
    </div>
  );
}
