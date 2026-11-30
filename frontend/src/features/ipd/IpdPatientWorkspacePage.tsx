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
import { ipdApi } from './api';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import type {
  IpdAdmissionDetail,
  RecordVitalsRequest,
  CreateClinicalNoteRequest,
  ScheduleMedicationRequest,
  AddChargeRequest,
  NoteType,
  MedicationRoute,
  ChargeType,
} from './types';

type WorkspaceTab = 'VITALS' | 'SOAP_ROUNDS' | 'MAR' | 'FOLIO';

export function IpdPatientWorkspacePage() {
  const { admissionId } = useParams<{ admissionId: string }>();
  const navigate = useNavigate();
  const t = useT();

  const [admission, setAdmission] = useState<IpdAdmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('VITALS');

  // Modals
  const [wristbandData, setWristbandData] = useState<WristbandData | null>(null);
  const [isVitalsModalOpen, setIsVitalsModalOpen] = useState(false);
  const [isSoapModalOpen, setIsSoapModalOpen] = useState(false);
  const [isMarModalOpen, setIsMarModalOpen] = useState(false);
  const [isChargeModalOpen, setIsChargeModalOpen] = useState(false);

  // Vitals Form State
  const [vitalsForm, setVitalsForm] = useState<RecordVitalsRequest>({
    temperatureCelsius: 37.0,
    heartRate: 78,
    respiratoryRate: 18,
    bloodPressureSystolic: 120,
    bloodPressureDiastolic: 80,
    oxygenSaturation: 98,
    bloodGlucoseMgDl: 110,
    consciousnessGcs: 15,
    painScore: 2,
    intakeFluidMl: 500,
    outputUrineMl: 400,
    notes: '',
  });

  // SOAP Note Form State
  const [soapForm, setSoapForm] = useState<CreateClinicalNoteRequest>({
    noteType: 'DOCTOR_ROUND',
    authorRole: 'Attending Physician',
    subjective: '',
    objective: '',
    assessment: '',
    plan: '',
    isCritical: false,
  });

  // MAR Form State
  const [marForm, setMarForm] = useState<ScheduleMedicationRequest>({
    medicationName: '',
    dosage: '',
    route: 'IV',
    frequency: 'BD',
    instructions: '',
  });

  // Charge Form State
  const [chargeForm, setChargeForm] = useState<AddChargeRequest>({
    chargeType: 'PROCEDURE',
    itemDescription: '',
    quantity: 1,
    unitPrice: 500,
  });

  const loadAdmission = async () => {
    if (!admissionId) return;
    try {
      setLoading(true);
      const data = await ipdApi.admissions.get(Number(admissionId));
      setAdmission(data);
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
      await ipdApi.vitals.record(admission.id, vitalsForm);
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
      await ipdApi.notes.create(admission.id, soapForm);
      setIsSoapModalOpen(false);
      setSoapForm({
        noteType: 'DOCTOR_ROUND',
        authorRole: 'Attending Physician',
        subjective: '',
        objective: '',
        assessment: '',
        plan: '',
        isCritical: false,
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
        dosage: '',
        route: 'IV',
        frequency: 'BD',
        instructions: '',
      });
      await loadAdmission();
      alert('Medication scheduled in MAR!');
    } catch (err) {
      console.error(err);
      alert('Failed to schedule medication.');
    }
  };

  const handleAdministerMed = async (marId: number, status: 'GIVEN' | 'WITHHELD' | 'REFUSED') => {
    try {
      await ipdApi.medications.administer(marId, { status });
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
        chargeType: 'PROCEDURE',
        itemDescription: '',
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
      patientCode: admission.patientCode,
      ipdNumber: admission.ipdNumber,
      gender: admission.gender,
      age: admission.age,
      bloodGroup: admission.bloodGroup,
      wardName: admission.wardName,
      bedNumber: admission.bedNumber,
      doctorName: admission.attendingDoctorName,
      admittedAt: admission.admittedAt,
    });
  };

  if (loading || !admission) {
    return (
      <div className="min-h-screen bg-neutral-50/50 flex items-center justify-center">
        <div className="text-center text-sm text-neutral-500">
          <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          {t('Loading Inpatient Clinical Workstation...')}
        </div>
      </div>
    );
  }

  // Calculate Total I/O for last 24h
  const totalIntake = admission.vitals.reduce((acc, v) => acc + (v.intakeFluidMl || 0), 0);
  const totalOutput = admission.vitals.reduce((acc, v) => acc + (v.outputUrineMl || 0) + (v.drainOutputMl || 0), 0);
  const netFluidBalance = totalIntake - totalOutput;

  return (
    <div className="min-h-screen bg-neutral-50/50 flex flex-col">
      {/* Top Breadcrumb & Action Header */}
      <div className="bg-white border-b border-neutral-200 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/app/ipd')}
            className="p-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 transition-colors cursor-pointer"
            title={t('Back to Bed Census')}
          >
            <FaArrowLeft className="text-sm" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold text-neutral-900 uppercase">
                {admission.patientName}
              </h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-teal-100 text-teal-800">
                {admission.ipdNumber}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white">
                {admission.triageCategory}
              </span>
            </div>
            <p className="text-xs text-neutral-500 font-medium mt-0.5">
              MRN: {admission.patientCode} • {admission.age}Y / {admission.gender} • Blood:{' '}
              <strong className="text-rose-700">{admission.bloodGroup || 'O+'}</strong> • Stay:{' '}
              <strong className="text-neutral-800">{admission.lengthOfStayDays} Days</strong>
            </p>
          </div>
        </div>

        {/* Quick Station Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={openWristband}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
          >
            <FaPrint className="text-xs text-neutral-500" />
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
              {admission.provisionalDiagnosis || 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Emergency Contact
            </span>
            <span className="text-sm font-medium text-white">
              {admission.emergencyContactName} ({admission.emergencyContactPhone || 'N/A'})
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              Net Running Folio
            </span>
            <span className="text-sm font-black text-amber-300 font-mono">
              NPR {admission.netBalance.toLocaleString()} Due
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">
              24h Fluid Balance
            </span>
            <span className="text-sm font-bold text-white flex items-center gap-1">
              <FaDroplet className="text-teal-400 text-xs" />
              {netFluidBalance > 0 ? `+${netFluidBalance}` : netFluidBalance} mL
            </span>
          </div>
        </div>
      </div>

      {/* Main Workstation Navigation Tabs */}
      <div className="bg-white border-b border-neutral-200 px-4 lg:px-6 flex items-center gap-2 overflow-x-auto py-2">
        <button
          onClick={() => setActiveTab('VITALS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'VITALS'
              ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100'
          }`}
        >
          <FaHeartPulse className={activeTab === 'VITALS' ? 'text-teal-600' : 'text-neutral-400'} />
          {t('Nursing Vitals & Intake/Output')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-200 text-neutral-700">
            {admission.vitals.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('SOAP_ROUNDS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'SOAP_ROUNDS'
              ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100'
          }`}
        >
          <FaNotesMedical className={activeTab === 'SOAP_ROUNDS' ? 'text-teal-600' : 'text-neutral-400'} />
          {t('Clinical Rounds & SOAP Notes')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-200 text-neutral-700">
            {admission.notes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('MAR')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'MAR'
              ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100'
          }`}
        >
          <FaPills className={activeTab === 'MAR' ? 'text-teal-600' : 'text-neutral-400'} />
          {t('Medication Administration (MAR)')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-200 text-neutral-700">
            {admission.mars.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('FOLIO')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'FOLIO'
              ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100'
          }`}
        >
          <FaFileInvoiceDollar className={activeTab === 'FOLIO' ? 'text-teal-600' : 'text-neutral-400'} />
          {t('Inpatient Billing Folio')}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-200 text-neutral-700">
            {admission.charges.length}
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
                <h3 className="text-sm font-bold text-neutral-900">
                  {t('Vitals Observations & 24h Fluid Balance')}
                </h3>
                <p className="text-xs text-neutral-500">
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

            {admission.vitals.length === 0 ? (
              <div className="p-12 bg-white rounded-2xl border border-neutral-200 text-center text-neutral-500">
                <FaHeartPulse className="text-3xl text-neutral-300 mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No vitals logged yet for this admission.')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {admission.vitals.map((v) => (
                  <div
                    key={v.id}
                    className={`bg-white rounded-xl border p-4 shadow-xs space-y-3 ${
                      v.isAbnormal ? 'border-rose-400 bg-rose-50/20' : 'border-neutral-200'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                        <FaClock className="text-[10px]" />
                        <span>{new Date(v.recordedAt).toLocaleString()}</span>
                      </div>
                      {v.isAbnormal ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-800 flex items-center gap-1">
                          <FaTriangleExclamation /> Abnormal Alert
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Stable
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                        <span className="text-[10px] text-neutral-500 block">Temp</span>
                        <strong className="text-sm font-bold text-neutral-900">
                          {v.temperatureCelsius ?? '--'} °C
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                        <span className="text-[10px] text-neutral-500 block">Heart Rate</span>
                        <strong className="text-sm font-bold text-neutral-900">
                          {v.heartRate ?? '--'} bpm
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                        <span className="text-[10px] text-neutral-500 block">SpO₂</span>
                        <strong className="text-sm font-bold text-teal-700">
                          {v.oxygenSaturation ?? '--'} %
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                        <span className="text-[10px] text-neutral-500 block">BP (Sys/Dia)</span>
                        <strong className="text-sm font-bold text-neutral-900">
                          {v.bloodPressureSystolic ?? '--'} / {v.bloodPressureDiastolic ?? '--'}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                        <span className="text-[10px] text-neutral-500 block">Resp. Rate</span>
                        <strong className="text-sm font-bold text-neutral-900">
                          {v.respiratoryRate ?? '--'} /min
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                        <span className="text-[10px] text-neutral-500 block">Blood Sugar</span>
                        <strong className="text-sm font-bold text-neutral-900">
                          {v.bloodGlucoseMgDl ?? '--'} mg/dL
                        </strong>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-sky-50/50 border border-sky-100 text-[11px] flex items-center justify-between">
                      <span>
                        Intake: <strong>{v.intakeFluidMl ?? 0} mL</strong>
                      </span>
                      <span>
                        Urine Output: <strong>{v.outputUrineMl ?? 0} mL</strong>
                      </span>
                      <span>
                        Pain: <strong>{v.painScore ?? 0}/10</strong>
                      </span>
                    </div>

                    {v.notes && (
                      <p className="text-[11px] text-neutral-600 italic">"{v.notes}"</p>
                    )}

                    <div className="text-[10px] text-neutral-400 text-right">
                      Logged by: <strong className="text-neutral-600">{v.recordedBy}</strong>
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
                <h3 className="text-sm font-bold text-neutral-900">
                  {t('Clinical Rounds & Progress Notes (SOAP)')}
                </h3>
                <p className="text-xs text-neutral-500">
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

            {admission.notes.length === 0 ? (
              <div className="p-12 bg-white rounded-2xl border border-neutral-200 text-center text-neutral-500">
                <FaNotesMedical className="text-3xl text-neutral-300 mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No clinical notes logged yet.')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {admission.notes.map((note) => (
                  <div
                    key={note.id}
                    className={`bg-white rounded-2xl border p-5 shadow-xs space-y-4 ${
                      note.isCritical ? 'border-rose-400 bg-rose-50/20' : 'border-neutral-200'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-teal-100 text-teal-800">
                          {note.noteType}
                        </span>
                        <span className="text-xs font-bold text-neutral-800">
                          {note.authorName} ({note.authorRole})
                        </span>
                        {note.isCritical && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white">
                            CRITICAL
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-neutral-500 font-mono">
                        {new Date(note.recordedAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-800 block mb-1">
                          (S) Subjective
                        </span>
                        <p className="text-neutral-800 whitespace-pre-line">
                          {note.subjective || 'No complaints elicited.'}
                        </p>
                      </div>

                      <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-800 block mb-1">
                          (O) Objective
                        </span>
                        <p className="text-neutral-800 whitespace-pre-line">
                          {note.objective || 'Vitals reviewed, examination unremarkable.'}
                        </p>
                      </div>

                      <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-800 block mb-1">
                          (A) Assessment
                        </span>
                        <p className="text-neutral-800 whitespace-pre-line">
                          {note.assessment || 'Progressing favorably.'}
                        </p>
                      </div>

                      <div className="p-3 bg-teal-50/50 rounded-xl border border-teal-200">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-900 block mb-1">
                          (P) Plan
                        </span>
                        <p className="text-neutral-900 whitespace-pre-line font-medium">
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
                <h3 className="text-sm font-bold text-neutral-900">
                  {t('Electronic Medication Administration Record (eMAR)')}
                </h3>
                <p className="text-xs text-neutral-500">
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

            {admission.mars.length === 0 ? (
              <div className="p-12 bg-white rounded-2xl border border-neutral-200 text-center text-neutral-500">
                <FaPills className="text-3xl text-neutral-300 mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No medications scheduled in MAR.')}</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">{t('Medication & Dosage')}</th>
                      <th className="py-3 px-3">{t('Route')}</th>
                      <th className="py-3 px-3">{t('Frequency')}</th>
                      <th className="py-3 px-3">{t('Scheduled Time')}</th>
                      <th className="py-3 px-3">{t('Status')}</th>
                      <th className="py-3 px-3">{t('Administered By / Time')}</th>
                      <th className="py-3 px-4 text-right">{t('Nurse Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {admission.mars.map((mar) => (
                      <tr key={mar.id} className="hover:bg-neutral-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-bold text-neutral-900 block uppercase">
                            {mar.medicationName}
                          </span>
                          <span className="text-[11px] text-neutral-500">{mar.dosage}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-black text-[10px] bg-neutral-100 text-neutral-800">
                            {mar.route}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-neutral-700">{mar.frequency}</td>
                        <td className="py-3 px-3 font-mono text-neutral-800">
                          {new Date(mar.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              mar.status === 'GIVEN'
                                ? 'bg-emerald-100 text-emerald-800'
                                : mar.status === 'SCHEDULED'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {mar.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-neutral-600 text-[11px]">
                          {mar.administeredBy ? (
                            <span>
                              {mar.administeredBy} at{' '}
                              {mar.administeredTime
                                ? new Date(mar.administeredTime).toLocaleTimeString()
                                : ''}
                            </span>
                          ) : (
                            <span className="text-neutral-400">Pending dose</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {mar.status === 'SCHEDULED' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleAdministerMed(mar.id, 'GIVEN')}
                                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs cursor-pointer flex items-center gap-1"
                              >
                                <FaCheck /> {t('Give')}
                              </button>
                              <button
                                onClick={() => handleAdministerMed(mar.id, 'WITHHELD')}
                                className="px-2 py-1 rounded-md bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-medium text-[11px] cursor-pointer"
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
                <h3 className="text-sm font-bold text-neutral-900">
                  {t('Inpatient Financial Ledger & Running Folio')}
                </h3>
                <p className="text-xs text-neutral-500">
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

            {/* Financial Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
                <span className="text-[11px] uppercase font-bold text-neutral-500 block">Total Incurred Charges</span>
                <span className="text-xl font-black text-neutral-900 font-mono mt-1 block">
                  NPR {admission.totalCharges.toLocaleString()}
                </span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-xs">
                <span className="text-[11px] uppercase font-bold text-emerald-700 block">Advance Deposit / Paid</span>
                <span className="text-xl font-black text-emerald-900 font-mono mt-1 block">
                  NPR {admission.totalPaid.toLocaleString()}
                </span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-rose-200 bg-rose-50/20 shadow-xs">
                <span className="text-[11px] uppercase font-bold text-rose-700 block">Net Running Due</span>
                <span className="text-xl font-black text-rose-900 font-mono mt-1 block">
                  NPR {admission.netBalance.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Folio Items Table */}
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">{t('Date')}</th>
                    <th className="py-3 px-3">{t('Charge Category')}</th>
                    <th className="py-3 px-4">{t('Item Description')}</th>
                    <th className="py-3 px-3 text-center">{t('Qty')}</th>
                    <th className="py-3 px-3 text-right">{t('Unit Rate (NPR)')}</th>
                    <th className="py-3 px-4 text-right">{t('Total Amount (NPR)')}</th>
                    <th className="py-3 px-3 text-center">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-mono">
                  {admission.charges.map((c) => (
                    <tr key={c.id} className="hover:bg-neutral-50/80">
                      <td className="py-3 px-4 text-neutral-600 font-sans">
                        {new Date(c.chargeDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-3 font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-100 text-neutral-800">
                          {c.chargeType}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-sans font-medium text-neutral-900">
                        {c.itemDescription}
                      </td>
                      <td className="py-3 px-3 text-center text-neutral-700">{c.quantity}</td>
                      <td className="py-3 px-3 text-right text-neutral-700">{c.unitPrice.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-bold text-neutral-900">
                        {c.totalAmount.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-center font-sans">
                        {c.isPaid ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Settled
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            Unpaid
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
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-neutral-200 my-8">
            <h3 className="text-base font-bold text-neutral-900 mb-4 pb-2 border-b border-neutral-200">
              {t('Record Vitals & Fluid Intake/Output')}
            </h3>

            <form onSubmit={handleRecordVitals} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Temperature (°C)')}</label>
                  <input
                    type="number"
                    step="0.1"
                    value={vitalsForm.temperatureCelsius || ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureCelsius: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Heart Rate (bpm)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.heartRate || ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, heartRate: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('SpO₂ (%)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.oxygenSaturation || ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, oxygenSaturation: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('BP Systolic (mmHg)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.bloodPressureSystolic || ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureSystolic: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('BP Diastolic (mmHg)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.bloodPressureDiastolic || ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureDiastolic: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Resp. Rate (/min)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.respiratoryRate || ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, respiratoryRate: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Intake Fluid (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.intakeFluidMl || 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, intakeFluidMl: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Urine Output (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.outputUrineMl || 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, outputUrineMl: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Pain Score (0-10)')}</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={vitalsForm.painScore || 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, painScore: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsVitalsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 text-neutral-700 font-semibold cursor-pointer"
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
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-neutral-200 my-8">
            <h3 className="text-base font-bold text-neutral-900 mb-4 pb-2 border-b border-neutral-200">
              {t('Doctor Rounds & SOAP Progress Note')}
            </h3>

            <form onSubmit={handleAddSoap} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Note Category')}</label>
                  <select
                    value={soapForm.noteType}
                    onChange={(e) => setSoapForm({ ...soapForm, noteType: e.target.value as NoteType })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                  >
                    <option value="DOCTOR_ROUND">{t('Doctor Morning/Evening Round')}</option>
                    <option value="CONSULTATION">{t('Specialist Consultation')}</option>
                    <option value="POST_OP">{t('Post-Operative Progress')}</option>
                    <option value="CRITICAL_EVENT">{t('Critical Clinical Event')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Author Role')}</label>
                  <input
                    type="text"
                    value={soapForm.authorRole}
                    onChange={(e) => setSoapForm({ ...soapForm, authorRole: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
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
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div>
                <label className="block font-bold text-teal-800 mb-1">{t('(O) Objective Findings')}</label>
                <textarea
                  rows={2}
                  placeholder="Abdomen soft, non-tender, dressing clean and dry, chest clear bilaterally..."
                  value={soapForm.objective || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, objective: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div>
                <label className="block font-bold text-teal-800 mb-1">{t('(A) Clinical Assessment')}</label>
                <textarea
                  rows={2}
                  placeholder="Post-op Day 2 status satisfactory, resolving inflammation..."
                  value={soapForm.assessment || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, assessment: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div>
                <label className="block font-bold text-teal-900 mb-1">{t('(P) Management Plan')}</label>
                <textarea
                  rows={2}
                  placeholder="Step down IV antibiotics to oral, encourage ambulation, plan discharge in 48h..."
                  value={soapForm.plan || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, plan: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsSoapModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 text-neutral-700 font-semibold cursor-pointer"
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200">
            <h3 className="text-base font-bold text-neutral-900 mb-4 pb-2 border-b border-neutral-200">
              {t('Schedule Inpatient Medication (eMAR)')}
            </h3>

            <form onSubmit={handleScheduleMar} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Medication Name')} *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Inj. Ceftriaxone / Tab. Paracetamol"
                  value={marForm.medicationName}
                  onChange={(e) => setMarForm({ ...marForm, medicationName: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Dosage')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1g / 500mg"
                    value={marForm.dosage}
                    onChange={(e) => setMarForm({ ...marForm, dosage: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Route')}</label>
                  <select
                    value={marForm.route}
                    onChange={(e) => setMarForm({ ...marForm, route: e.target.value as MedicationRoute })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                  >
                    <option value="IV">IV (Intravenous)</option>
                    <option value="IM">IM (Intramuscular)</option>
                    <option value="ORAL">Oral</option>
                    <option value="SC">SC (Subcutaneous)</option>
                    <option value="INHALATION">Inhalation / Nebulizer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Frequency')}</label>
                <input
                  type="text"
                  placeholder="e.g. BD (Twice daily) / STAT"
                  value={marForm.frequency}
                  onChange={(e) => setMarForm({ ...marForm, frequency: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsMarModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 text-neutral-700 font-semibold cursor-pointer"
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200">
            <h3 className="text-base font-bold text-neutral-900 mb-4 pb-2 border-b border-neutral-200">
              {t('Add Item to Inpatient Folio')}
            </h3>

            <form onSubmit={handleAddCharge} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Charge Type')}</label>
                <select
                  value={chargeForm.chargeType}
                  onChange={(e) => setChargeForm({ ...chargeForm, chargeType: e.target.value as ChargeType })}
                  className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                >
                  <option value="PROCEDURE">Procedure / Surgery</option>
                  <option value="DOCTOR_VISIT">Doctor Consultation Visit</option>
                  <option value="NURSING_FEE">Nursing Care Fee</option>
                  <option value="MEDICATION">Inpatient Medication</option>
                  <option value="OTHER">Other Hospital Services</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Item Description')} *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Daily Consultant ICU Visit / Dressing Change"
                  value={chargeForm.itemDescription}
                  onChange={(e) => setChargeForm({ ...chargeForm, itemDescription: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Quantity')}</label>
                  <input
                    type="number"
                    min="1"
                    value={chargeForm.quantity}
                    onChange={(e) => setChargeForm({ ...chargeForm, quantity: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Unit Price (NPR)')}</label>
                  <input
                    type="number"
                    min="0"
                    value={chargeForm.unitPrice}
                    onChange={(e) => setChargeForm({ ...chargeForm, unitPrice: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsChargeModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 text-neutral-700 font-semibold cursor-pointer"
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
