import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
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
  FaShieldHalved,
  FaUtensils,
  FaMoneyBillWave,
  FaArrowsTurnToDots,
  FaClipboardList,
  FaBan,
  FaPenToSquare,
  FaArrowRightArrowLeft,
  FaCreditCard,
  FaUser,
  FaFlask,
  FaXRay,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ipdApi } from './api';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import { IpdBillPrint } from './IpdBillPrint';
import { IpdDischargeSummaryPrint } from './IpdDischargeSummaryPrint';
import { IpdVitalsTrendChart, getNews2BadgeStyle } from './IpdVitalsTrendChart';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from './ui';
import type {
  IpdAdmission,
  IpdBed,
  IpdVitalSign,
  IpdClinicalNote,
  IpdMedicationAdmin,
  IpdCharge,
  IpdDeposit,
  IpdHandover,
  IpdBedTransfer,
  IpdDischargeSummary,
  VitalSignRequest,
  ClinicalNoteRequest,
  MedicationAdminRequest,
  ChargeRequest,
  DepositRequest,
  SettleBillRequest,
  BedTransferRequest,
  HandoverRequest,
  ClinicalProfileRequest,
  DischargeSummaryRequest,
  NoteType,
  MedicationRoute,
  MedicationFrequency,
  ChargeType,
  PaymentMethod,
  ShiftName,
  CodeStatus,
  DischargeType,
} from './types';

type WorkspaceTab = 'VITALS' | 'SOAP_ROUNDS' | 'MAR' | 'FOLIO' | 'HANDOVER' | 'TRANSFERS' | 'DISCHARGE';
const VALID_TABS: WorkspaceTab[] = ['VITALS', 'SOAP_ROUNDS', 'MAR', 'FOLIO', 'HANDOVER', 'TRANSFERS', 'DISCHARGE'];

function WorkspaceModal({
  title,
  maxWidth = 'max-w-lg',
  onClose,
  children,
}: {
  title: string;
  maxWidth?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`bg-surface rounded-2xl ${maxWidth} w-full max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border bg-surface">
          <h3 className="text-sm sm:text-base font-bold text-foreground truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-foreground text-xs font-semibold px-2 py-1 rounded-md hover:bg-surface-muted cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function IpdPatientWorkspacePage() {
  const { admissionId } = useParams<{ admissionId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || 'Staff';

  const initialTabParam = searchParams.get('tab')?.toUpperCase() as WorkspaceTab | undefined;
  const initialTab: WorkspaceTab =
    initialTabParam && VALID_TABS.includes(initialTabParam) ? initialTabParam : 'VITALS';

  const [admission, setAdmission] = useState<IpdAdmission | null>(null);
  const [vitals, setVitals] = useState<IpdVitalSign[]>([]);
  const [notes, setNotes] = useState<IpdClinicalNote[]>([]);
  const [medications, setMedications] = useState<IpdMedicationAdmin[]>([]);
  const [charges, setCharges] = useState<IpdCharge[]>([]);
  const [deposits, setDeposits] = useState<IpdDeposit[]>([]);
  const [handovers, setHandovers] = useState<IpdHandover[]>([]);
  const [transfers, setTransfers] = useState<IpdBedTransfer[]>([]);
  const [vacantBeds, setVacantBeds] = useState<IpdBed[]>([]);
  const [dischargeSummary, setDischargeSummary] = useState<IpdDischargeSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(initialTab);

  const setActiveTab = (next: WorkspaceTab) => {
    setActiveTabState(next);
    const updated = new URLSearchParams(searchParams);
    updated.set('tab', next);
    setSearchParams(updated, { replace: true });
  };

  useEffect(() => {
    const param = searchParams.get('tab')?.toUpperCase() as WorkspaceTab | undefined;
    if (param && VALID_TABS.includes(param) && param !== activeTab) {
      setActiveTabState(param);
    }
  }, [searchParams]);

  // Modals
  const [wristbandData, setWristbandData] = useState<WristbandData | null>(null);
  const [isBillPrintOpen, setIsBillPrintOpen] = useState(false);
  const [isDischargePrintOpen, setIsDischargePrintOpen] = useState(false);
  const [isVitalsModalOpen, setIsVitalsModalOpen] = useState(false);
  const [isSoapModalOpen, setIsSoapModalOpen] = useState(false);
  const [isMarModalOpen, setIsMarModalOpen] = useState(false);
  const [isChargeModalOpen, setIsChargeModalOpen] = useState(false);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isHandoverModalOpen, setIsHandoverModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isFinalizeDialogOpen, setIsFinalizeDialogOpen] = useState(false);
  const [voidTargetCharge, setVoidTargetCharge] = useState<IpdCharge | null>(null);

  // Forms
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

  const [soapForm, setSoapForm] = useState<ClinicalNoteRequest>({
    noteType: 'DOCTOR_ROUND',
    doctorName: currentUserName,
    subjective: '',
    objective: '',
    assessment: '',
    plan: '',
    isConfidential: false,
  });

  const [marForm, setMarForm] = useState<MedicationAdminRequest>({
    medicationName: '',
    dose: '',
    route: 'IV_BOLUS',
    frequency: 'BD',
    notes: '',
  });

  const [chargeForm, setChargeForm] = useState<ChargeRequest>({
    chargeType: 'PROCEDURE_EQUIPMENT',
    description: '',
    quantity: 1,
    unitPrice: 500,
  });

  const [depositForm, setDepositForm] = useState<DepositRequest>({
    amount: 5000,
    paymentMethod: 'CASH',
    referenceNo: '',
    receivedBy: currentUserName,
    notes: '',
  });

  const [handoverForm, setHandoverForm] = useState<HandoverRequest>({
    shiftName: 'EVENING',
    handedOverBy: currentUserName,
    receivedBy: '',
    situation: '',
    background: '',
    assessment: '',
    recommendation: '',
    pendingTasks: '',
  });

  const [profileForm, setProfileForm] = useState<ClinicalProfileRequest>({
    allergies: '',
    dietOrder: 'Regular Diet',
    codeStatus: 'FULL_CODE',
    insuranceProvider: '',
    insurancePolicyNo: '',
    creditLimit: 0,
  });

  const [settleForm, setSettleForm] = useState<SettleBillRequest>({
    discountAmount: 0,
    discountReason: '',
    paymentAmount: 0,
    paymentMethod: 'CASH',
    referenceNo: '',
    receivedBy: currentUserName,
    notes: '',
  });

  const [transferForm, setTransferForm] = useState<BedTransferRequest>({
    admissionId: 0,
    toWardId: 0,
    toBedId: 0,
    transferReason: '',
    transferredBy: currentUserName,
  });

  const [summaryForm, setSummaryForm] = useState<DischargeSummaryRequest>({
    dischargeType: 'PLANNED_RECOVERY',
    finalDiagnosis: '',
    icd10Code: '',
    clinicalSummary: '',
    hospitalCourse: '',
    proceduresPerformed: '',
    conditionAtDischarge: 'Hemodynamically stable, afebrile, ambulatory, tolerating oral diet.',
    dischargeMedications: '',
    followUpInstructions: 'Review in OPD after 7 days with follow-up reports.',
    warningSigns: 'Seek immediate emergency attention for high fever, severe pain, dyspnea, or bleeding.',
    verifiedByDoctor: currentUserName,
  });

  const loadAdmission = async () => {
    if (!admissionId) return;
    const id = Number(admissionId);
    try {
      setLoading(true);
      const [
        admData,
        vitalsData,
        notesData,
        medsData,
        chargesData,
        depositsData,
        handoversData,
        transfersData,
        allBeds,
        summaryData,
      ] = await Promise.all([
        ipdApi.admissions.get(id),
        ipdApi.vitals.list(id),
        ipdApi.notes.list(id),
        ipdApi.medications.list(id),
        ipdApi.charges.list(id),
        ipdApi.deposits.list(id),
        ipdApi.handovers.list(id),
        ipdApi.transfers.list(id),
        ipdApi.beds.list().catch(() => [] as IpdBed[]),
        ipdApi.discharge.getSummary(id).catch(() => null),
      ]);
      setAdmission(admData);
      setVitals(vitalsData);
      setNotes(notesData);
      setMedications(medsData);
      setCharges(chargesData);
      setDeposits(depositsData);
      setHandovers(handoversData);
      setTransfers(transfersData);
      const vacant = allBeds.filter((b) => b.status === 'VACANT');
      setVacantBeds(vacant);
      setDischargeSummary(summaryData);
      setProfileForm({
        allergies: admData.allergies || '',
        dietOrder: admData.dietOrder || 'Regular Diet',
        codeStatus: admData.codeStatus || 'FULL_CODE',
        insuranceProvider: admData.insuranceProvider || '',
        insurancePolicyNo: admData.insurancePolicyNo || '',
        creditLimit: admData.creditLimit || 0,
      });
      if (summaryData) {
        setSummaryForm({
          dischargeType: summaryData.dischargeType || 'PLANNED_RECOVERY',
          finalDiagnosis: summaryData.finalDiagnosis || admData.admittingDiagnosis || '',
          icd10Code: summaryData.icd10Code || '',
          clinicalSummary: summaryData.clinicalSummary || '',
          hospitalCourse: summaryData.hospitalCourse || '',
          proceduresPerformed: summaryData.proceduresPerformed || '',
          conditionAtDischarge: summaryData.conditionAtDischarge || 'Hemodynamically stable, afebrile, ambulatory.',
          dischargeMedications: summaryData.dischargeMedications || '',
          followUpInstructions: summaryData.followUpInstructions || '',
          warningSigns: summaryData.warningSigns || '',
          verifiedByDoctor: summaryData.verifiedByDoctor || admData.attendingDoctorName || currentUserName,
        });
      } else {
        setSummaryForm((prev) => ({
          ...prev,
          finalDiagnosis: admData.admittingDiagnosis || '',
          clinicalSummary: `Patient presented with ${admData.admittingDiagnosis || 'acute illness'}.`,
          hospitalCourse: `Admitted under ${admData.attendingDoctorName || 'attending consultant'} in ${admData.wardName}. Managed with inpatient clinical care and monitoring.`,
          verifiedByDoctor: admData.attendingDoctorName || currentUserName,
        }));
      }
    } catch (err) {
      console.error('Failed to load admission detail:', err);
      toast.error('Failed to load inpatient chart.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmission();
  }, [admissionId]);

  const handleRecordVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.vitals.record(admission.id, { ...vitalsForm, recordedBy: vitalsForm.recordedBy || currentUserName });
      setIsVitalsModalOpen(false);
      await loadAdmission();
      toast.success('Vitals & NEWS2 score recorded.');
    } catch {
      toast.error('Failed to record vitals.');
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
      toast.success('SOAP progress note saved.');
    } catch {
      toast.error('Failed to save clinical note.');
    }
  };

  const handleScheduleMar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.medications.schedule(admission.id, marForm);
      setIsMarModalOpen(false);
      setMarForm({ medicationName: '', dose: '', route: 'IV_BOLUS', frequency: 'BD', notes: '' });
      await loadAdmission();
      toast.success('Medication scheduled on eMAR.');
    } catch {
      toast.error('Failed to schedule medication.');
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
      toast.success(`Marked ${mar.medicationName} as ${status}.`);
    } catch {
      toast.error('Failed to update MAR status.');
    }
  };

  const handleAddCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.charges.add(admission.id, chargeForm);
      setIsChargeModalOpen(false);
      setChargeForm({ chargeType: 'PROCEDURE_EQUIPMENT', description: '', quantity: 1, unitPrice: 500 });
      await loadAdmission();
      toast.success('Charge posted to inpatient folio.');
    } catch {
      toast.error('Failed to post charge.');
    }
  };

  const handleVoidCharge = async (reason: string) => {
    if (!voidTargetCharge) return;
    try {
      await ipdApi.charges.voidCharge(voidTargetCharge.id, { reason, voidedBy: currentUserName });
      await loadAdmission();
      toast.success('Charge voided with audit reason.');
    } catch {
      toast.error('Failed to void charge.');
    }
  };

  const handleAddDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      const receipt = await ipdApi.deposits.add(admission.id, {
        ...depositForm,
        receivedBy: depositForm.receivedBy || currentUserName,
      });
      setIsDepositModalOpen(false);
      setDepositForm({ amount: 5000, paymentMethod: 'CASH', referenceNo: '', receivedBy: currentUserName, notes: '' });
      await loadAdmission();
      toast.success(`Advance deposit recorded (${receipt.receiptNumber}).`);
    } catch {
      toast.error('Failed to record advance deposit.');
    }
  };

  const handleAddHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.handovers.create(admission.id, {
        ...handoverForm,
        handedOverBy: handoverForm.handedOverBy || currentUserName,
      });
      setIsHandoverModalOpen(false);
      setHandoverForm({
        shiftName: 'EVENING',
        handedOverBy: currentUserName,
        receivedBy: '',
        situation: '',
        background: '',
        assessment: '',
        recommendation: '',
        pendingTasks: '',
      });
      await loadAdmission();
      toast.success('SBAR shift handover logged.');
    } catch {
      toast.error('Failed to log shift handover.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.admissions.updateClinicalProfile(admission.id, profileForm);
      setIsProfileModalOpen(false);
      await loadAdmission();
      toast.success('Clinical safety & diet profile updated.');
    } catch {
      toast.error('Failed to update clinical profile.');
    }
  };

  const openSettleModal = () => {
    if (!admission) return;
    const paid = admission.totalDepositsPaid ?? admission.initialDepositAmount;
    const disc = admission.discountAmount || 0;
    const due = Math.max(0, admission.runningChargesTotal - disc - paid);
    setSettleForm({
      discountAmount: disc,
      discountReason: admission.discountReason || '',
      paymentAmount: due,
      paymentMethod: 'CASH',
      referenceNo: '',
      receivedBy: currentUserName,
      notes: due > 0 ? 'IPD Final Bill Settlement' : 'Discount / Settlement Adjustment',
    });
    setIsSettleModalOpen(true);
  };

  const handleSettleBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      const updated = await ipdApi.billing.settleBill(admission.id, settleForm);
      setIsSettleModalOpen(false);
      await loadAdmission();
      if (updated.billingStatus === 'SETTLED') {
        toast.success(`Bill settled in full (${updated.finalBillNumber || 'Settled'}).`);
      } else {
        toast.success('Payment recorded and billing ledger updated.');
      }
    } catch {
      toast.error('Failed to settle IPD bill.');
    }
  };

  const openTransferModal = () => {
    if (!admission) return;
    const first = vacantBeds[0];
    setTransferForm({
      admissionId: admission.id,
      toWardId: first ? first.wardId : 0,
      toBedId: first ? first.id : 0,
      transferReason: '',
      transferredBy: currentUserName,
    });
    setIsTransferModalOpen(true);
  };

  const handleTransferBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.toBedId || !transferForm.toWardId) {
      toast.error('Please select a vacant destination bed.');
      return;
    }
    try {
      await ipdApi.transfers.create(transferForm);
      setIsTransferModalOpen(false);
      await loadAdmission();
      toast.success('Patient transferred to new bed.');
    } catch {
      toast.error('Failed to transfer bed.');
    }
  };

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      const saved = await ipdApi.discharge.saveSummary(admission.id, summaryForm);
      setDischargeSummary(saved);
      toast.success('Discharge summary saved.');
    } catch {
      toast.error('Failed to save discharge summary.');
    }
  };

  const handleFinalizeDischarge = async () => {
    if (!admission) return;
    try {
      await ipdApi.discharge.finalize(admission.id);
      toast.success(`Discharged ${admission.patientName} & released bed ${admission.bedNumber}.`);
      await loadAdmission();
    } catch {
      toast.error('Failed to finalize discharge.');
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
      allergies: admission.allergies,
    });
  };

  if (loading || !admission) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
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
  const totalDeposits = admission.totalDepositsPaid ?? admission.initialDepositAmount;
  const discountAmt = admission.discountAmount || 0;
  const netBillable = Math.max(0, admission.runningChargesTotal - discountAmt);
  const netBalance = netBillable - totalDeposits;
  const isBillSettled = admission.billingStatus === 'SETTLED' || netBalance <= 0;
  const pendingMedsCount = medications.filter((m) => m.status === 'SCHEDULED').length;
  const latestVital = vitals[0] ?? null;
  const creditLimitExceeded = admission.creditLimit > 0 && netBalance > admission.creditLimit;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Breadcrumb & Action Header */}
      <div className="bg-surface border-b border-border px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate('/app/ipd')}
            className="p-2 rounded-lg bg-surface-muted hover:bg-surface-muted/80 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
            title={t('Back to Bed Census')}
          >
            <FaArrowLeft className="text-sm" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-extrabold text-foreground uppercase">{admission.patientName}</h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono">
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
              {latestVital && (
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black border ${getNews2BadgeStyle(
                    latestVital.news2Risk,
                  )}`}
                >
                  NEWS2: {latestVital.news2Score}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground font-medium mt-0.5">
              MRN: {admission.patientMrn || 'N/A'} • {admission.patientAgeGender || 'N/A'} • Stay:{' '}
              <strong className="text-foreground">{admission.losDays} Days</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {admission.patientId && (
            <>
              <button
                onClick={() => navigate(`/app/patients/${admission.patientId}`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
                title={t('Open full Patient EMR, Lab History & Invoices')}
              >
                <FaUser className="text-xs text-indigo-500" />
                {t('Patient EMR')}
              </button>
              <button
                onClick={() => navigate(`/app/orders/new?patientId=${admission.patientId}&chargeToIpd=1`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
                title={t('Create a new Laboratory Order and bill to IPD Folio')}
              >
                <FaFlask className="text-xs text-violet-500" />
                {t('Order Lab')}
              </button>
              <button
                onClick={() => navigate(`/app/radiology?patientId=${admission.patientId}&chargeToIpd=1`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
                title={t('Create a new Radiology Imaging Order and bill to IPD Folio')}
              >
                <FaXRay className="text-xs text-cyan-500" />
                {t('Order Imaging')}
              </button>
              <button
                onClick={() => navigate(`/app/pharmacy/pos?patientId=${admission.patientId}&chargeToIpd=1`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
                title={t('Dispense inpatient medications in Pharmacy POS and charge to IPD Folio')}
              >
                <FaPills className="text-xs text-emerald-500" />
                {t('Order Meds')}
              </button>
            </>
          )}
          <button
            onClick={openSettleModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <FaCreditCard className="text-xs" />
            {netBalance > 0 ? t('Pay / Settle Bill') : t('Billing Settled')}
          </button>
          <button
            onClick={() => setIsBillPrintOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <FaPrint className="text-xs text-teal-600" />
            {t('Print Bill')}
          </button>
          {admission.status === 'ADMITTED' && (
            <button
              onClick={openTransferModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
            >
              <FaArrowRightArrowLeft className="text-xs text-sky-600" />
              {t('Transfer Bed')}
            </button>
          )}
          <button
            onClick={() => setIsProfileModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <FaPenToSquare className="text-xs text-teal-600" />
            {t('Safety & Diet')}
          </button>
          <button
            onClick={openWristband}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <FaPrint className="text-xs text-muted-foreground" />
            {t('Wristband')}
          </button>
          <button
            onClick={() => setActiveTab('DISCHARGE')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <FaFileWaveform className="text-xs" />
            {t('Discharge')}
          </button>
        </div>
      </div>

      {/* Persistent Clinical Safety Banner */}
      <div className="bg-surface-muted border-b border-border px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          {admission.allergies ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shadow-xs">
              <FaTriangleExclamation className="text-xs animate-pulse" />
              ALLERGIES: {admission.allergies}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/30">
              <FaShieldHalved className="text-xs" />
              No Known Drug Allergies (NKDA)
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold border ${
              admission.codeStatus === 'FULL_CODE'
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
            }`}
          >
            Code: {(admission.codeStatus || 'FULL_CODE').replace(/_/g, ' ')}
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-border text-foreground font-medium">
            <FaUtensils className="text-teal-600 text-[11px]" />
            Diet: <strong>{admission.dietOrder || 'Regular Diet'}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {admission.insuranceProvider && (
            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-semibold">
              Insurance: {admission.insuranceProvider}
              {admission.insurancePolicyNo ? ` (${admission.insurancePolicyNo})` : ''}
            </span>
          )}
          {creditLimitExceeded && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold animate-pulse">
              Credit Limit Exceeded (Limit: NPR {admission.creditLimit.toLocaleString()})
            </span>
          )}
        </div>
      </div>

      {/* Patient Vital Stats & Allocation Banner */}
      <div className="bg-teal-900 text-white px-4 lg:px-6 py-4 shadow-inner">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">Assigned Ward &amp; Bed</span>
            <span className="text-sm font-extrabold text-white">
              {admission.wardName} - {admission.bedNumber}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">Attending Consultant</span>
            <span className="text-sm font-bold text-white">{admission.attendingDoctorName || 'Not Assigned'}</span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">Admission Diagnosis</span>
            <span className="text-sm font-medium text-teal-100 truncate block">{admission.admittingDiagnosis || 'N/A'}</span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">Emergency Contact</span>
            <span className="text-sm font-medium text-white">
              {admission.emergencyContactName || 'N/A'} ({admission.emergencyContactPhone || 'N/A'})
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">Net Running Folio</span>
            <span className="text-sm font-black text-amber-300 font-mono">
              NPR {Math.abs(netBalance).toLocaleString()} {netBalance > 0 ? 'Due' : 'Credit'}
            </span>
          </div>
          <div>
            <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">Fluid Balance</span>
            <span className="text-sm font-bold text-white flex items-center gap-1">
              <FaDroplet className="text-teal-400 text-xs" />
              {netFluidBalance > 0 ? `+${netFluidBalance}` : netFluidBalance} mL
            </span>
          </div>
        </div>
      </div>

      {/* Main Workstation Navigation Tabs */}
      <div className="bg-surface border-b border-border px-4 lg:px-6 flex items-center gap-1.5 overflow-x-auto py-2">
        {(
          [
            { key: 'VITALS', label: 'Vitals & NEWS2', icon: FaHeartPulse, count: vitals.length },
            { key: 'SOAP_ROUNDS', label: 'SOAP Rounds', icon: FaNotesMedical, count: notes.length },
            { key: 'MAR', label: 'eMAR', icon: FaPills, count: medications.length },
            { key: 'FOLIO', label: 'Billing & Payment', icon: FaFileInvoiceDollar, count: charges.length },
            { key: 'HANDOVER', label: 'Shift Handover (SBAR)', icon: FaClipboardList, count: handovers.length },
            { key: 'TRANSFERS', label: 'Transfers', icon: FaArrowsTurnToDots, count: transfers.length },
            { key: 'DISCHARGE', label: 'Discharge', icon: FaFileWaveform, count: dischargeSummary ? 1 : 0 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
                  : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className={active ? 'text-teal-600 dark:text-teal-400' : 'text-muted'} />
              {t(tab.label)}
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-muted text-foreground/80">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Workspace Body */}
      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {/* TAB 1: VITALS & NEWS2 */}
        {activeTab === 'VITALS' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t('Vitals Observations, NEWS2 & Fluid Balance')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('Automated Royal College of Physicians NEWS2 early warning scoring & intake/output tracking')}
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

            <IpdVitalsTrendChart vitals={vitals} />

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
                      v.isAbnormal ? 'border-rose-400 dark:border-rose-700 bg-rose-50/20 dark:bg-rose-950/20' : 'border-border'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-border/70 pb-2 gap-2">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <FaClock className="text-[10px]" />
                        <span>{new Date(v.recordedAt).toLocaleString()}</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${getNews2BadgeStyle(v.news2Risk)}`}>
                        NEWS2: {v.news2Score}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Temp</span>
                        <strong className="text-sm font-bold text-foreground">{v.temperatureC ?? '--'} °C</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Pulse</span>
                        <strong className="text-sm font-bold text-foreground">{v.pulseBpm ?? '--'} bpm</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">SpO₂</span>
                        <strong className="text-sm font-bold text-teal-700 dark:text-teal-300">
                          {v.spo2Percent ?? '--'} %
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">BP</span>
                        <strong className="text-sm font-bold text-foreground">
                          {v.bpSystolic ?? '--'}/{v.bpDiastolic ?? '--'}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Resp</span>
                        <strong className="text-sm font-bold text-foreground">{v.respiratoryRate ?? '--'} /m</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">Glucose</span>
                        <strong className="text-sm font-bold text-foreground">{v.bloodGlucoseMgdl ?? '--'}</strong>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-[11px] flex items-center justify-between">
                      <span>
                        In: <strong>{(v.ivIntakeMl ?? 0) + (v.oralIntakeMl ?? 0)} mL</strong>
                      </span>
                      <span>
                        Out: <strong>{(v.urineOutputMl ?? 0) + (v.drainOutputMl ?? 0)} mL</strong>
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
                <h3 className="text-sm font-bold text-foreground">{t('Clinical Rounds & Progress Notes (SOAP)')}</h3>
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
                      note.isConfidential ? 'border-amber-400 bg-amber-50/10' : 'border-border'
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
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                          (S) Subjective
                        </span>
                        <p className="text-foreground whitespace-pre-line">{note.subjective || 'No complaints elicited.'}</p>
                      </div>
                      <div className="p-3 bg-surface-muted rounded-xl border border-border">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                          (O) Objective
                        </span>
                        <p className="text-foreground whitespace-pre-line">{note.objective || 'Examination unremarkable.'}</p>
                      </div>
                      <div className="p-3 bg-surface-muted rounded-xl border border-border">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                          (A) Assessment
                        </span>
                        <p className="text-foreground whitespace-pre-line">{note.assessment || 'Progressing favorably.'}</p>
                      </div>
                      <div className="p-3 bg-teal-500/10 rounded-xl border border-teal-500/30">
                        <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                          (P) Plan
                        </span>
                        <p className="text-foreground whitespace-pre-line font-medium">{note.plan || 'Continue management.'}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: eMAR */}
        {activeTab === 'MAR' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t('Electronic Medication Administration Record (eMAR)')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('Scheduled IV, IM, and oral doses with bedside nurse verification')}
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
                <div className="overflow-x-auto">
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
                        <tr key={mar.id} className="hover:bg-surface-muted/60 transition-colors">
                          <td className="py-3 px-4">
                            <span className="font-bold text-foreground block uppercase">{mar.medicationName}</span>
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
                              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-end gap-1">
                                <FaCircleCheck /> Logged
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
          </div>
        )}

        {/* TAB 4: FOLIO CHARGES & INTERIM DEPOSITS */}
        {activeTab === 'FOLIO' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t('Inpatient Financial Ledger, Void Audit & Advance Deposits')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('Bed tariffs, procedures, doctor visits, medico-legal charge voiding, and interim advance receipts')}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={openSettleModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <FaCreditCard />
                  {t('Pay / Settle Final Bill')}
                </button>
                <button
                  onClick={() => setIsDepositModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-xs font-bold cursor-pointer"
                >
                  <FaMoneyBillWave />
                  {t('Advance Deposit')}
                </button>
                <button
                  onClick={() => setIsBillPrintOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-input bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold cursor-pointer"
                >
                  <FaPrint />
                  {t('Print A4 Bill')}
                </button>
                <button
                  onClick={() => setIsChargeModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <FaPlus />
                  {t('Add Charge')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="bg-surface p-3.5 rounded-xl border border-border shadow-xs">
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Gross Charges</span>
                <span className="text-lg font-black text-foreground font-mono mt-1 block">
                  NPR {admission.runningChargesTotal.toLocaleString()}
                </span>
              </div>
              <div className="bg-surface p-3.5 rounded-xl border border-border shadow-xs">
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Discount</span>
                <span className="text-lg font-black text-amber-600 dark:text-amber-300 font-mono mt-1 block">
                  - NPR {discountAmt.toLocaleString()}
                </span>
              </div>
              <div className="bg-surface p-3.5 rounded-xl border border-border shadow-xs">
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Net Billable</span>
                <span className="text-lg font-black text-foreground font-mono mt-1 block">
                  NPR {netBillable.toLocaleString()}
                </span>
              </div>
              <div className="bg-surface p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/25 shadow-xs">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-300 block">
                  Paid ({deposits.length} receipts)
                </span>
                <span className="text-lg font-black text-emerald-700 dark:text-emerald-300 font-mono mt-1 block">
                  NPR {totalDeposits.toLocaleString()}
                </span>
              </div>
              <div className="bg-surface p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/25 shadow-xs">
                <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-300 block">
                  {netBalance > 0 ? 'Balance Payable' : netBalance < 0 ? 'Refundable' : 'Status'}
                </span>
                <span className="text-lg font-black text-rose-700 dark:text-rose-300 font-mono mt-1 block">
                  {netBalance === 0 ? 'SETTLED' : `NPR ${Math.abs(netBalance).toLocaleString()}`}
                </span>
                {admission.finalBillNumber && (
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 block mt-0.5">
                    {admission.finalBillNumber}
                  </span>
                )}
              </div>
            </div>

            {/* Charges Table */}
            <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-surface-muted/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">Itemized Charges</h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">{t('Date')}</th>
                      <th className="py-3 px-3">{t('Category')}</th>
                      <th className="py-3 px-4">{t('Description')}</th>
                      <th className="py-3 px-3 text-center">{t('Qty')}</th>
                      <th className="py-3 px-3 text-right">{t('Unit (NPR)')}</th>
                      <th className="py-3 px-4 text-right">{t('Total (NPR)')}</th>
                      <th className="py-3 px-3 text-center">{t('Status')}</th>
                      <th className="py-3 px-4 text-right">{t('Audit')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {charges.map((c) => (
                      <tr
                        key={c.id}
                        className={`hover:bg-surface-muted/60 ${c.isVoided ? 'opacity-55 line-through' : ''}`}
                      >
                        <td className="py-3 px-4 text-muted-foreground font-sans">
                          {new Date(c.chargeDate).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-muted text-foreground">
                            {c.chargeType.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-sans font-medium text-foreground">
                          {c.description}
                          {c.isVoided && c.voidReason && (
                            <span className="block text-[10px] text-rose-600 no-underline">
                              Voided by {c.voidedBy}: {c.voidReason}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center text-foreground/90">{c.quantity}</td>
                        <td className="py-3 px-3 text-right text-foreground/90">{c.unitPrice.toLocaleString()}</td>
                        <td className="py-3 px-4 text-right font-bold text-foreground">{c.totalAmount.toLocaleString()}</td>
                        <td className="py-3 px-3 text-center font-sans">
                          {c.isVoided ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                              Voided
                            </span>
                          ) : c.isBilled ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Billed
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Open
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-sans">
                          {!c.isVoided && (
                            <button
                              onClick={() => setVoidTargetCharge(c)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <FaBan /> Void
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Deposits Receipts Table */}
            <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-surface-muted/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">Advance Deposit Receipts</h4>
              </div>
              {deposits.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">No advance deposit receipts recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                        <th className="py-2.5 px-4">{t('Receipt #')}</th>
                        <th className="py-2.5 px-3">{t('Received At')}</th>
                        <th className="py-2.5 px-3">{t('Method')}</th>
                        <th className="py-2.5 px-3">{t('Reference')}</th>
                        <th className="py-2.5 px-3">{t('Received By')}</th>
                        <th className="py-2.5 px-4 text-right">{t('Amount (NPR)')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {deposits.map((d) => (
                        <tr key={d.id} className="hover:bg-surface-muted/60">
                          <td className="py-2.5 px-4 font-mono font-bold text-teal-700 dark:text-teal-300">
                            {d.receiptNumber}
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">
                            {new Date(d.receivedAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-muted text-foreground">
                              {d.paymentMethod}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">{d.referenceNo || '--'}</td>
                          <td className="py-2.5 px-3 text-foreground">{d.receivedBy}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">
                            NPR {d.amount.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: SBAR SHIFT HANDOVER */}
        {activeTab === 'HANDOVER' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t('Nurse Shift Handover Log (SBAR Protocol)')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('Structured Situation, Background, Assessment, Recommendation handoff between nursing shifts')}
                </p>
              </div>
              <button
                onClick={() => setIsHandoverModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <FaPlus />
                {t('Log Shift Handover')}
              </button>
            </div>

            {handovers.length === 0 ? (
              <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
                <FaClipboardList className="text-3xl text-border mx-auto mb-2" />
                <p className="font-semibold text-xs">{t('No SBAR shift handovers logged yet.')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {handovers.map((h) => (
                  <div key={h.id} className="bg-surface rounded-2xl border border-border p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          {h.shiftName} SHIFT
                        </span>
                        <span className="text-xs text-foreground">
                          <strong>{h.handedOverBy}</strong> → <strong>{h.receivedBy}</strong>
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground font-mono">
                        {new Date(h.handedOverAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-surface-muted border border-border">
                        <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                          (S) Situation
                        </span>
                        <p className="text-foreground whitespace-pre-line">{h.situation}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-muted border border-border">
                        <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                          (B) Background
                        </span>
                        <p className="text-foreground whitespace-pre-line">{h.background || 'See admission record.'}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-muted border border-border">
                        <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                          (A) Assessment
                        </span>
                        <p className="text-foreground whitespace-pre-line">{h.assessment || 'Stable on current regimen.'}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/30">
                        <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                          (R) Recommendation &amp; Pending Tasks
                        </span>
                        <p className="text-foreground whitespace-pre-line font-medium">{h.recommendation}</p>
                        {h.pendingTasks && (
                          <p className="text-amber-700 dark:text-amber-300 mt-1.5 font-semibold">
                            Pending: {h.pendingTasks}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: TRANSFER TIMELINE */}
        {activeTab === 'TRANSFERS' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t('Bed & Ward Transfer Audit Trail')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('Complete chronological movement history across hospital wards and beds')}
                </p>
              </div>
              {admission.status === 'ADMITTED' && (
                <button
                  onClick={openTransferModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <FaArrowRightArrowLeft />
                  {t('Transfer Bed Now')}
                </button>
              )}
            </div>

            {transfers.length === 0 ? (
              <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
                <FaArrowsTurnToDots className="text-3xl text-border mx-auto mb-2" />
                <p className="font-semibold text-xs">
                  {t('Patient has remained in initial bed since admission.')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {transfers.map((tr) => (
                  <div
                    key={tr.id}
                    className="bg-surface rounded-xl border border-border p-4 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 font-bold text-foreground">
                        <span className="px-2 py-0.5 rounded bg-surface-muted">
                          {tr.fromWardName} • {tr.fromBedNumber}
                        </span>
                        <span className="text-teal-600">→</span>
                        <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300">
                          {tr.toWardName} • {tr.toBedNumber}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        Reason: <strong className="text-foreground">{tr.transferReason}</strong>
                      </p>
                    </div>
                    <div className="text-right text-[11px] text-muted-foreground">
                      <div className="font-mono">{new Date(tr.transferredAt).toLocaleString()}</div>
                      <div>Authorized by: <strong className="text-foreground">{tr.transferredBy}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 7: CENTRALIZED DISCHARGE CLEARANCE & SUMMARY */}
        {activeTab === 'DISCHARGE' && (
          <div className="space-y-6">
            {/* 3-Step Discharge Readiness Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  dischargeSummary
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-amber-500/10 border-amber-500/30'
                }`}
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    Step 1 • Clinical Summary
                  </span>
                  <strong className="text-foreground">
                    {dischargeSummary ? `Saved (${dischargeSummary.dischargeNumber})` : 'Draft Not Saved Yet'}
                  </strong>
                </div>
                {dischargeSummary ? (
                  <FaCircleCheck className="text-emerald-600 text-lg shrink-0" />
                ) : (
                  <FaTriangleExclamation className="text-amber-500 text-lg shrink-0" />
                )}
              </div>

              <div
                className={`p-4 rounded-xl border flex items-center justify-between gap-2 ${
                  isBillSettled
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-rose-500/10 border-rose-500/30'
                }`}
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    Step 2 • Financial Clearance
                  </span>
                  <strong className="text-foreground">
                    {isBillSettled
                      ? `Cleared (${admission.finalBillNumber || 'Settled'})`
                      : `Due: NPR ${netBalance.toLocaleString()}`}
                  </strong>
                </div>
                {isBillSettled ? (
                  <FaCircleCheck className="text-emerald-600 text-lg shrink-0" />
                ) : (
                  <button
                    type="button"
                    onClick={openSettleModal}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    Pay &amp; Settle
                  </button>
                )}
              </div>

              <div
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  pendingMedsCount === 0
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-sky-500/10 border-sky-500/30'
                }`}
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    Step 3 • eMAR Verification
                  </span>
                  <strong className="text-foreground">
                    {pendingMedsCount === 0 ? 'All Doses Logged' : `${pendingMedsCount} Scheduled Dose(s) Remaining`}
                  </strong>
                </div>
                <FaPills className="text-teal-600 text-lg shrink-0" />
              </div>
            </div>

            {/* Discharge Summary Form */}
            <div className="bg-surface rounded-2xl border border-border shadow-xs p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-border">
                <div>
                  <h3 className="text-sm font-bold text-foreground">{t('Inpatient Discharge Summary & Clearance')}</h3>
                  <p className="text-xs text-muted-foreground">
                    {t('Complete clinical summary, print A4 discharge card, and release bed right from this chart')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBillPrintOpen(true)}
                    className="px-3 py-2 rounded-lg border border-input bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <FaPrint /> {t('Print Final Bill')}
                  </button>
                  <button
                    type="button"
                    disabled={!dischargeSummary}
                    onClick={() => setIsDischargePrintOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <FaPrint /> {t('Print A4 Discharge Card')}
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveSummary} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Discharge Type')}</label>
                    <select
                      value={summaryForm.dischargeType}
                      onChange={(e) => setSummaryForm({ ...summaryForm, dischargeType: e.target.value as DischargeType })}
                      className={IPD_SELECT_CLASS}
                    >
                      <option value="PLANNED_RECOVERY">Planned Recovery</option>
                      <option value="LAMA">LAMA (Left Against Medical Advice)</option>
                      <option value="DOR">DOR (Discharged on Request)</option>
                      <option value="REFERRED_HIGHER_CENTER">Referred to Higher Center</option>
                      <option value="DEATH">Deceased</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Final Diagnosis')} *</label>
                    <input
                      type="text"
                      required
                      value={summaryForm.finalDiagnosis}
                      onChange={(e) => setSummaryForm({ ...summaryForm, finalDiagnosis: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('ICD-10 Code')}</label>
                    <input
                      type="text"
                      placeholder="e.g. K80.00"
                      value={summaryForm.icd10Code || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, icd10Code: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Clinical Summary')} *</label>
                    <textarea
                      rows={3}
                      required
                      value={summaryForm.clinicalSummary}
                      onChange={(e) => setSummaryForm({ ...summaryForm, clinicalSummary: e.target.value })}
                      className={IPD_TEXTAREA_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Hospital Course')} *</label>
                    <textarea
                      rows={3}
                      required
                      value={summaryForm.hospitalCourse}
                      onChange={(e) => setSummaryForm({ ...summaryForm, hospitalCourse: e.target.value })}
                      className={IPD_TEXTAREA_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Condition at Discharge')} *</label>
                    <input
                      type="text"
                      required
                      value={summaryForm.conditionAtDischarge}
                      onChange={(e) => setSummaryForm({ ...summaryForm, conditionAtDischarge: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Procedures Performed')}</label>
                    <input
                      type="text"
                      value={summaryForm.proceduresPerformed || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, proceduresPerformed: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">
                    {t('Discharge Medications & Take-Home Regimen')}
                  </label>
                  <textarea
                    rows={3}
                    value={summaryForm.dischargeMedications || ''}
                    onChange={(e) => setSummaryForm({ ...summaryForm, dischargeMedications: e.target.value })}
                    className={`${IPD_TEXTAREA_CLASS} font-mono`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Follow-up Instructions')}</label>
                    <input
                      type="text"
                      value={summaryForm.followUpInstructions || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, followUpInstructions: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-rose-600 mb-1">{t('Warning Signs')}</label>
                    <input
                      type="text"
                      value={summaryForm.warningSigns || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, warningSigns: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Verified By Doctor')} *</label>
                    <input
                      type="text"
                      required
                      value={summaryForm.verifiedByDoctor}
                      onChange={(e) => setSummaryForm({ ...summaryForm, verifiedByDoctor: e.target.value })}
                      className={IPD_INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-foreground text-background hover:opacity-90 font-bold text-xs cursor-pointer shadow-sm"
                  >
                    {t('Save Summary Draft')}
                  </button>

                  {admission.status === 'ADMITTED' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!dischargeSummary) {
                          toast.error('Please save the discharge summary draft first.');
                          return;
                        }
                        setIsFinalizeDialogOpen(true);
                      }}
                      className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-sm inline-flex items-center gap-2"
                    >
                      <FaCircleCheck />
                      {t('Finalize Discharge & Release Bed')}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* CLINICAL SAFETY & DIET PROFILE MODAL */}
      {isProfileModalOpen && (
        <WorkspaceModal
          title={t('Clinical Safety, Diet & Insurance Profile')}
          maxWidth="max-w-lg"
          onClose={() => setIsProfileModalOpen(false)}
        >
          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-rose-600 mb-1.5">{t('Known Drug / Food Allergies')}</label>
              <input
                type="text"
                placeholder="e.g. Penicillin (Anaphylaxis), Sulfa, Peanuts (leave blank for NKDA)"
                value={profileForm.allergies || ''}
                onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground/90 mb-1.5">{t('Code Status')}</label>
                <select
                  value={profileForm.codeStatus || 'FULL_CODE'}
                  onChange={(e) => setProfileForm({ ...profileForm, codeStatus: e.target.value as CodeStatus })}
                  className={IPD_SELECT_CLASS}
                >
                  <option value="FULL_CODE">Full Code</option>
                  <option value="DNR">DNR (Do Not Resuscitate)</option>
                  <option value="DNI">DNI (Do Not Intubate)</option>
                  <option value="COMFORT_CARE">Comfort Care Only</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1.5">{t('Diet Order')}</label>
                <input
                  type="text"
                  placeholder="e.g. NPO / Soft Diet / Diabetic Low-Salt"
                  value={profileForm.dietOrder || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, dietOrder: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-foreground/90 mb-1.5">{t('Insurance / SSF')}</label>
                <input
                  type="text"
                  placeholder="e.g. SSF / Shikhar"
                  value={profileForm.insuranceProvider || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, insuranceProvider: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1.5">{t('Policy Number')}</label>
                <input
                  type="text"
                  value={profileForm.insurancePolicyNo || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, insurancePolicyNo: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1.5">{t('Credit Limit (NPR)')}</label>
                <input
                  type="number"
                  min="0"
                  value={profileForm.creditLimit ?? 0}
                  onChange={(e) => setProfileForm({ ...profileForm, creditLimit: Number(e.target.value) })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
              >
                {t('Cancel')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
              >
                {t('Save Profile')}
              </button>
            </div>
          </form>
        </WorkspaceModal>
      )}

      {/* RECORD VITALS MODAL */}
      {isVitalsModalOpen && (
        <WorkspaceModal
          title={t('Record Vitals & Fluid Intake/Output')}
          maxWidth="max-w-xl"
          onClose={() => setIsVitalsModalOpen(false)}
        >
          <form onSubmit={handleRecordVitals} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Temperature (°C)')}</label>
                  <input
                    type="number"
                    step="0.1"
                    value={vitalsForm.temperatureC ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Pulse (bpm)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.pulseBpm ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, pulseBpm: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('SpO₂ (%)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.spo2Percent ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, spo2Percent: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('BP Systolic')}</label>
                  <input
                    type="number"
                    value={vitalsForm.bpSystolic ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bpSystolic: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('BP Diastolic')}</label>
                  <input
                    type="number"
                    value={vitalsForm.bpDiastolic ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bpDiastolic: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Resp. Rate (/m)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.respiratoryRate ?? ''}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, respiratoryRate: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-surface-muted rounded-xl border border-border">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('IV In (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.ivIntakeMl ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, ivIntakeMl: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Oral In (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.oralIntakeMl ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, oralIntakeMl: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Urine Out (mL)')}</label>
                  <input
                    type="number"
                    value={vitalsForm.urineOutputMl ?? 0}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, urineOutputMl: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('GCS (3-15)')}</label>
                  <input
                    type="number"
                    min="3"
                    max="15"
                    value={vitalsForm.gcsScore ?? 15}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, gcsScore: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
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
        </WorkspaceModal>
      )}

      {/* ADD SOAP NOTE MODAL */}
      {isSoapModalOpen && (
        <WorkspaceModal
          title={t('Doctor Rounds & SOAP Progress Note')}
          maxWidth="max-w-2xl"
          onClose={() => setIsSoapModalOpen(false)}
        >
          <form onSubmit={handleAddSoap} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Note Category')}</label>
                  <select
                    value={soapForm.noteType}
                    onChange={(e) => setSoapForm({ ...soapForm, noteType: e.target.value as NoteType })}
                    className={IPD_SELECT_CLASS}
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
                    className={IPD_INPUT_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(S) Subjective')}</label>
                <textarea
                  rows={2}
                  value={soapForm.subjective || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, subjective: e.target.value })}
                  className={IPD_TEXTAREA_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(O) Objective')}</label>
                <textarea
                  rows={2}
                  value={soapForm.objective || ''}
                  onChange={(e) => setSoapForm({ ...soapForm, objective: e.target.value })}
                  className={IPD_TEXTAREA_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(A) Assessment')} *</label>
                <textarea
                  rows={2}
                  required
                  value={soapForm.assessment}
                  onChange={(e) => setSoapForm({ ...soapForm, assessment: e.target.value })}
                  className={IPD_TEXTAREA_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(P) Plan')} *</label>
                <textarea
                  rows={2}
                  required
                  value={soapForm.plan}
                  onChange={(e) => setSoapForm({ ...soapForm, plan: e.target.value })}
                  className={IPD_TEXTAREA_CLASS}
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
        </WorkspaceModal>
      )}

      {/* SCHEDULE MAR MODAL */}
      {isMarModalOpen && (
        <WorkspaceModal
          title={t('Schedule Inpatient Medication (eMAR)')}
          maxWidth="max-w-md"
          onClose={() => setIsMarModalOpen(false)}
        >
          <form onSubmit={handleScheduleMar} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Medication Name')} *</label>
              <input
                type="text"
                required
                placeholder="e.g. Inj. Ceftriaxone"
                value={marForm.medicationName}
                onChange={(e) => setMarForm({ ...marForm, medicationName: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Dose')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1g"
                    value={marForm.dose}
                    onChange={(e) => setMarForm({ ...marForm, dose: e.target.value })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Route')}</label>
                  <select
                    value={marForm.route}
                    onChange={(e) => setMarForm({ ...marForm, route: e.target.value as MedicationRoute })}
                    className={IPD_SELECT_CLASS}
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
                  className={IPD_SELECT_CLASS}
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
        </WorkspaceModal>
      )}

      {/* ADD CHARGE MODAL */}
      {isChargeModalOpen && (
        <WorkspaceModal
          title={t('Add Item to Inpatient Folio')}
          maxWidth="max-w-md"
          onClose={() => setIsChargeModalOpen(false)}
        >
          <form onSubmit={handleAddCharge} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Charge Type')}</label>
              <select
                value={chargeForm.chargeType}
                onChange={(e) => setChargeForm({ ...chargeForm, chargeType: e.target.value as ChargeType })}
                className={IPD_SELECT_CLASS}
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
                placeholder="e.g. Daily Consultant Visit"
                value={chargeForm.description}
                onChange={(e) => setChargeForm({ ...chargeForm, description: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Quantity')}</label>
                  <input
                    type="number"
                    min="1"
                    value={chargeForm.quantity ?? 1}
                    onChange={(e) => setChargeForm({ ...chargeForm, quantity: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Unit Price (NPR)')}</label>
                  <input
                    type="number"
                    min="0"
                    value={chargeForm.unitPrice}
                    onChange={(e) => setChargeForm({ ...chargeForm, unitPrice: Number(e.target.value) })}
                    className={IPD_INPUT_CLASS}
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
                  {t('Post Charge')}
                </button>
              </div>
            </form>
        </WorkspaceModal>
      )}

      {/* RECORD ADVANCE DEPOSIT MODAL */}
      {isDepositModalOpen && (
        <WorkspaceModal
          title={t('Record Interim Advance Deposit')}
          maxWidth="max-w-md"
          onClose={() => setIsDepositModalOpen(false)}
        >
          <form onSubmit={handleAddDeposit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Amount (NPR)')} *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={depositForm.amount}
                    onChange={(e) => setDepositForm({ ...depositForm, amount: Number(e.target.value) })}
                    className={`${IPD_INPUT_CLASS} font-bold`}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Payment Method')}</label>
                  <select
                    value={depositForm.paymentMethod || 'CASH'}
                    onChange={(e) => setDepositForm({ ...depositForm, paymentMethod: e.target.value as PaymentMethod })}
                    className={IPD_SELECT_CLASS}
                  >
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card / POS</option>
                    <option value="ESEWA">eSewa</option>
                    <option value="KHALTI">Khalti</option>
                    <option value="FONEPAY">Fonepay QR</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="INSURANCE">Insurance / SSF</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Transaction / Reference No.')}</label>
                <input
                  type="text"
                  placeholder="Optional UTR / Fonepay / Receipt ref"
                  value={depositForm.referenceNo || ''}
                  onChange={(e) => setDepositForm({ ...depositForm, referenceNo: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Notes')}</label>
                <input
                  type="text"
                  placeholder="e.g. Paid by spouse at IPD billing counter"
                  value={depositForm.notes || ''}
                  onChange={(e) => setDepositForm({ ...depositForm, notes: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsDepositModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {t('Issue Receipt')}
                </button>
              </div>
            </form>
        </WorkspaceModal>
      )}

      {/* SBAR SHIFT HANDOVER MODAL */}
      {isHandoverModalOpen && (
        <WorkspaceModal
          title={t('Log Nurse Shift Handover (SBAR)')}
          maxWidth="max-w-2xl"
          onClose={() => setIsHandoverModalOpen(false)}
        >
          <form onSubmit={handleAddHandover} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Shift')}</label>
                  <select
                    value={handoverForm.shiftName || 'EVENING'}
                    onChange={(e) => setHandoverForm({ ...handoverForm, shiftName: e.target.value as ShiftName })}
                    className={IPD_SELECT_CLASS}
                  >
                    <option value="MORNING">Morning Shift</option>
                    <option value="EVENING">Evening Shift</option>
                    <option value="NIGHT">Night Shift</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Handed Over By')} *</label>
                  <input
                    type="text"
                    required
                    value={handoverForm.handedOverBy}
                    onChange={(e) => setHandoverForm({ ...handoverForm, handedOverBy: e.target.value })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Received By')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="Incoming Nurse Name"
                    value={handoverForm.receivedBy}
                    onChange={(e) => setHandoverForm({ ...handoverForm, receivedBy: e.target.value })}
                    className={IPD_INPUT_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(S) Situation')} *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Current status, vitals stability, active drips..."
                  value={handoverForm.situation}
                  onChange={(e) => setHandoverForm({ ...handoverForm, situation: e.target.value })}
                  className={IPD_TEXTAREA_CLASS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(B) Background')}</label>
                  <textarea
                    rows={2}
                    value={handoverForm.background || ''}
                    onChange={(e) => setHandoverForm({ ...handoverForm, background: e.target.value })}
                    className={IPD_TEXTAREA_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(A) Assessment')}</label>
                  <textarea
                    rows={2}
                    value={handoverForm.assessment || ''}
                    onChange={(e) => setHandoverForm({ ...handoverForm, assessment: e.target.value })}
                    className={IPD_TEXTAREA_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(R) Recommendation')} *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Key watch items, next antibiotic dose, repeat lab..."
                  value={handoverForm.recommendation}
                  onChange={(e) => setHandoverForm({ ...handoverForm, recommendation: e.target.value })}
                  className={IPD_TEXTAREA_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Pending Tasks for Incoming Shift')}</label>
                <input
                  type="text"
                  placeholder="e.g. Repeat CBC at 06:00, dressing change, evening IV Ceftriaxone"
                  value={handoverForm.pendingTasks || ''}
                  onChange={(e) => setHandoverForm({ ...handoverForm, pendingTasks: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsHandoverModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Sign & Save Handover')}
                </button>
              </div>
            </form>
        </WorkspaceModal>
      )}

      {/* PAY & SETTLE FINAL BILL MODAL */}
      {isSettleModalOpen && (
        <WorkspaceModal
          title={t('Pay & Settle IPD Hospital Bill')}
          maxWidth="max-w-lg"
          onClose={() => setIsSettleModalOpen(false)}
        >
          <form onSubmit={handleSettleBill} className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-surface-muted border border-border space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Gross Running Charges:</span>
                <strong className="font-mono text-foreground shrink-0">
                  NPR {admission.runningChargesTotal.toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Already Paid / Deposits:</span>
                <strong className="font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                  - NPR {totalDeposits.toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between gap-2 border-t border-border pt-1.5 font-bold">
                <span>Remaining After Discount:</span>
                <span className="font-mono text-rose-600 dark:text-rose-400 shrink-0">
                  NPR{' '}
                  {Math.max(
                    0,
                    admission.runningChargesTotal - (settleForm.discountAmount || 0) - totalDeposits,
                  ).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Discount (NPR)')}</label>
                <input
                  type="number"
                  min="0"
                  max={admission.runningChargesTotal}
                  value={settleForm.discountAmount ?? 0}
                  onChange={(e) => {
                    const disc = Number(e.target.value);
                    const rem = Math.max(0, admission.runningChargesTotal - disc - totalDeposits);
                    setSettleForm({ ...settleForm, discountAmount: disc, paymentAmount: rem });
                  }}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Discount Reason')}</label>
                <input
                  type="text"
                  placeholder="e.g. Senior Citizen / Staff / Package"
                  value={settleForm.discountReason || ''}
                  onChange={(e) => setSettleForm({ ...settleForm, discountReason: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Payment Collecting Now (NPR)')}</label>
                <input
                  type="number"
                  min="0"
                  value={settleForm.paymentAmount ?? 0}
                  onChange={(e) => setSettleForm({ ...settleForm, paymentAmount: Number(e.target.value) })}
                  className={`${IPD_INPUT_CLASS} font-bold`}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Payment Method')}</label>
                <select
                  value={settleForm.paymentMethod || 'CASH'}
                  onChange={(e) => setSettleForm({ ...settleForm, paymentMethod: e.target.value as PaymentMethod })}
                  className={IPD_SELECT_CLASS}
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card / POS</option>
                  <option value="ESEWA">eSewa</option>
                  <option value="KHALTI">Khalti</option>
                  <option value="FONEPAY">Fonepay QR</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="INSURANCE">Insurance / SSF Claim</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Reference / Transaction #')}</label>
                <input
                  type="text"
                  placeholder="Optional UTR / QR ref"
                  value={settleForm.referenceNo || ''}
                  onChange={(e) => setSettleForm({ ...settleForm, referenceNo: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block font-bold text-foreground/90 mb-1">{t('Notes')}</label>
                <input
                  type="text"
                  value={settleForm.notes || ''}
                  onChange={(e) => setSettleForm({ ...settleForm, notes: e.target.value })}
                  className={IPD_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsSettleModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
              >
                {t('Cancel')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                {t('Confirm Payment & Settle')}
              </button>
            </div>
          </form>
        </WorkspaceModal>
      )}

      {/* TRANSFER BED MODAL (CENTRALIZED IN WORKSTATION) */}
      {isTransferModalOpen && (
        <WorkspaceModal
          title={t('Transfer Patient to Another Bed / Ward')}
          maxWidth="max-w-md"
          onClose={() => setIsTransferModalOpen(false)}
        >
          <form onSubmit={handleTransferBed} className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-surface-muted border border-border">
              Current Allocation:{' '}
              <strong className="text-foreground">
                {admission.wardName} — {admission.bedNumber}
              </strong>
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Destination Vacant Bed')} *</label>
              <select
                required
                value={transferForm.toBedId || ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const b = vacantBeds.find((x) => x.id === id);
                  setTransferForm({ ...transferForm, toBedId: id, toWardId: b ? b.wardId : 0 });
                }}
                className={IPD_SELECT_CLASS}
              >
                <option value="">{t('-- Select Vacant Bed --')}</option>
                {vacantBeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.wardName} - {b.bedNumber} (NPR {b.dailyRate}/d)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1">{t('Clinical Reason')} *</label>
              <textarea
                rows={2}
                required
                placeholder="e.g. Step-down from ICU to Deluxe Cabin after stabilization"
                value={transferForm.transferReason}
                onChange={(e) => setTransferForm({ ...transferForm, transferReason: e.target.value })}
                className={IPD_TEXTAREA_CLASS}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
              >
                {t('Cancel')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
              >
                {t('Execute Transfer')}
              </button>
            </div>
          </form>
        </WorkspaceModal>
      )}

      {/* FINALIZE DISCHARGE CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={isFinalizeDialogOpen}
        onClose={() => setIsFinalizeDialogOpen(false)}
        onConfirm={handleFinalizeDischarge}
        title={t('Finalize Inpatient Discharge')}
        message={`Finalize discharge for ${admission.patientName} (${admission.admissionNumber})? Bed ${admission.bedNumber} will be released for cleaning.${
          netBalance > 0 ? ` Warning: Outstanding balance of NPR ${netBalance.toLocaleString()} is still unpaid.` : ''
        }`}
        confirmLabel={t('Finalize Discharge')}
        tone="primary"
      />

      {/* VOID CHARGE CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={!!voidTargetCharge}
        onClose={() => setVoidTargetCharge(null)}
        onConfirm={handleVoidCharge}
        title={t('Void Folio Charge')}
        message={
          voidTargetCharge
            ? `Void "${voidTargetCharge.description}" (NPR ${voidTargetCharge.totalAmount.toLocaleString()})? The charge will remain in the medico-legal audit trail as voided and be deducted from the running total.`
            : ''
        }
        confirmLabel={t('Void Charge')}
        tone="danger"
        reason="required"
      />

      {/* PRINT MODALS */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
      {isBillPrintOpen && (
        <IpdBillPrint
          admission={admission}
          charges={charges}
          deposits={deposits}
          onClose={() => setIsBillPrintOpen(false)}
        />
      )}
      {isDischargePrintOpen && (
        <IpdDischargeSummaryPrint
          admission={admission}
          summary={dischargeSummary}
          onClose={() => setIsDischargePrintOpen(false)}
        />
      )}
    </div>
  );
}
