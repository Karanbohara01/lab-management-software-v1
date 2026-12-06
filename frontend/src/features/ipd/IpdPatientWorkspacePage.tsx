import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ApiError } from '@/types/api';
import { ipdApi } from './api';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import { IpdBillPrint } from './IpdBillPrint';
import { IpdDischargeSummaryPrint } from './IpdDischargeSummaryPrint';
import {
  AdmissionHeader,
  ClinicalSafetyBanner,
  AdmissionStatsBanner,
  WorkspaceTabs,
  VitalsPanel,
  RecordVitalsDialog,
  NotesPanel,
  SoapNoteDialog,
  MedicationAdminPanel,
  ScheduleMedicationDialog,
  ChargesPanel,
  AddChargeDialog,
  RecordDepositDialog,
  HandoverPanel,
  HandoverDialog,
  TransfersPanel,
  TransferBedDialog,
  DischargePanel,
  SettleBillDialog,
  ClinicalProfileDialog,
  VALID_TABS,
  type WorkspaceTab,
  type MedicationAdminStatus,
} from './workspace';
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
} from './types';

/**
 * The inpatient clinical workstation for one admission: vitals/NEWS2, SOAP rounds, eMAR, the
 * folio & deposits, SBAR handovers, bed transfers and discharge, each its own tab. This page owns
 * data loading, the dialog forms and the API calls; every tab body and dialog is a presentational
 * component under `./workspace` that just renders what it is given and calls back up.
 */
export function IpdPatientWorkspacePage() {
  const { admissionId } = useParams<{ admissionId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || t('Staff');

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
      toast.error(err instanceof ApiError ? err.message : t('Failed to load inpatient chart.'));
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
      toast.success(t('Vitals & NEWS2 score recorded.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to record vitals.'));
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
      toast.success(t('SOAP progress note saved.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save clinical note.'));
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
      toast.success(t('Medication scheduled on eMAR.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to schedule medication.'));
    }
  };

  const handleAdministerMed = async (mar: IpdMedicationAdmin, status: MedicationAdminStatus) => {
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
      toast.success(t('Marked {name} as {status}.', { name: mar.medicationName, status }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update MAR status.'));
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
      toast.success(t('Charge posted to inpatient folio.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to post charge.'));
    }
  };

  const handleVoidCharge = async (reason: string) => {
    if (!voidTargetCharge) return;
    try {
      await ipdApi.charges.voidCharge(voidTargetCharge.id, { reason, voidedBy: currentUserName });
      await loadAdmission();
      toast.success(t('Charge voided with audit reason.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to void charge.'));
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
      toast.success(t('Advance deposit recorded ({receipt}).', { receipt: receipt.receiptNumber }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to record advance deposit.'));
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
      toast.success(t('SBAR shift handover logged.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to log shift handover.'));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      await ipdApi.admissions.updateClinicalProfile(admission.id, profileForm);
      setIsProfileModalOpen(false);
      await loadAdmission();
      toast.success(t('Clinical safety & diet profile updated.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update clinical profile.'));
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
        toast.success(t('Bill settled in full ({number}).', { number: updated.finalBillNumber || t('Settled') }));
      } else {
        toast.success(t('Payment recorded and billing ledger updated.'));
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to settle IPD bill.'));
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
      toast.error(t('Please select a vacant destination bed.'));
      return;
    }
    try {
      await ipdApi.transfers.create(transferForm);
      setIsTransferModalOpen(false);
      await loadAdmission();
      toast.success(t('Patient transferred to new bed.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to transfer bed.'));
    }
  };

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admission) return;
    try {
      const saved = await ipdApi.discharge.saveSummary(admission.id, summaryForm);
      setDischargeSummary(saved);
      toast.success(t('Discharge summary saved.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save discharge summary.'));
    }
  };

  const handleFinalizeDischarge = async () => {
    if (!admission) return;
    try {
      await ipdApi.discharge.finalize(admission.id);
      toast.success(t('Discharged {name} & released bed {bed}.', { name: admission.patientName, bed: admission.bedNumber }));
      await loadAdmission();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to finalize discharge.'));
    }
  };

  const requestFinalizeDischarge = () => {
    if (!dischargeSummary) {
      toast.error(t('Please save the discharge summary draft first.'));
      return;
    }
    setIsFinalizeDialogOpen(true);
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

  const finalizeMessage =
    t('Finalize discharge for {patient} ({admission})? Bed {bed} will be released for cleaning.', {
      patient: admission.patientName,
      admission: admission.admissionNumber,
      bed: admission.bedNumber,
    }) +
    (netBalance > 0
      ? ` ${t('Warning: Outstanding balance of NPR {amount} is still unpaid.', { amount: netBalance.toLocaleString() })}`
      : '');

  const voidMessage = voidTargetCharge
    ? t(
        'Void "{description}" (NPR {amount})? The charge will remain in the medico-legal audit trail as voided and be deducted from the running total.',
        { description: voidTargetCharge.description, amount: voidTargetCharge.totalAmount.toLocaleString() },
      )
    : '';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <AdmissionHeader
        admission={admission}
        latestVital={latestVital}
        netBalance={netBalance}
        onBack={() => navigate('/app/ipd')}
        onOpenPatient={(patientId) => navigate(`/app/patients/${patientId}`)}
        onOrderLab={(patientId) => navigate(`/app/orders/new?patientId=${patientId}&chargeToIpd=1`)}
        onOrderImaging={(patientId) => navigate(`/app/radiology?patientId=${patientId}&chargeToIpd=1`)}
        onOrderMeds={(patientId) => navigate(`/app/pharmacy/pos?patientId=${patientId}&chargeToIpd=1`)}
        onSettleBill={openSettleModal}
        onPrintBill={() => setIsBillPrintOpen(true)}
        onTransferBed={openTransferModal}
        onEditProfile={() => setIsProfileModalOpen(true)}
        onPrintWristband={openWristband}
        onDischarge={() => setActiveTab('DISCHARGE')}
      />

      <ClinicalSafetyBanner admission={admission} creditLimitExceeded={creditLimitExceeded} />

      <AdmissionStatsBanner admission={admission} netBalance={netBalance} netFluidBalance={netFluidBalance} />

      <WorkspaceTabs
        activeTab={activeTab}
        counts={{
          vitals: vitals.length,
          notes: notes.length,
          medications: medications.length,
          charges: charges.length,
          handovers: handovers.length,
          transfers: transfers.length,
          dischargeSummary: dischargeSummary ? 1 : 0,
        }}
        onSelect={setActiveTab}
      />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {activeTab === 'VITALS' && <VitalsPanel vitals={vitals} onRecord={() => setIsVitalsModalOpen(true)} />}

        {activeTab === 'SOAP_ROUNDS' && <NotesPanel notes={notes} onAdd={() => setIsSoapModalOpen(true)} />}

        {activeTab === 'MAR' && (
          <MedicationAdminPanel
            medications={medications}
            onSchedule={() => setIsMarModalOpen(true)}
            onAdminister={handleAdministerMed}
          />
        )}

        {activeTab === 'FOLIO' && (
          <ChargesPanel
            admission={admission}
            charges={charges}
            deposits={deposits}
            totals={{ totalDeposits, discountAmt, netBillable, netBalance }}
            onSettleBill={openSettleModal}
            onAddDeposit={() => setIsDepositModalOpen(true)}
            onPrintBill={() => setIsBillPrintOpen(true)}
            onAddCharge={() => setIsChargeModalOpen(true)}
            onVoidCharge={setVoidTargetCharge}
          />
        )}

        {activeTab === 'HANDOVER' && <HandoverPanel handovers={handovers} onLog={() => setIsHandoverModalOpen(true)} />}

        {activeTab === 'TRANSFERS' && (
          <TransfersPanel admission={admission} transfers={transfers} onTransfer={openTransferModal} />
        )}

        {activeTab === 'DISCHARGE' && (
          <DischargePanel
            admission={admission}
            dischargeSummary={dischargeSummary}
            form={summaryForm}
            onChange={setSummaryForm}
            onSaveSummary={handleSaveSummary}
            isBillSettled={isBillSettled}
            netBalance={netBalance}
            pendingMedsCount={pendingMedsCount}
            onSettleBill={openSettleModal}
            onPrintBill={() => setIsBillPrintOpen(true)}
            onPrintDischargeCard={() => setIsDischargePrintOpen(true)}
            onRequestFinalize={requestFinalizeDischarge}
          />
        )}
      </main>

      {isProfileModalOpen && (
        <ClinicalProfileDialog
          form={profileForm}
          onChange={setProfileForm}
          onSubmit={handleSaveProfile}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}

      {isVitalsModalOpen && (
        <RecordVitalsDialog
          form={vitalsForm}
          onChange={setVitalsForm}
          onSubmit={handleRecordVitals}
          onClose={() => setIsVitalsModalOpen(false)}
        />
      )}

      {isSoapModalOpen && (
        <SoapNoteDialog form={soapForm} onChange={setSoapForm} onSubmit={handleAddSoap} onClose={() => setIsSoapModalOpen(false)} />
      )}

      {isMarModalOpen && (
        <ScheduleMedicationDialog
          form={marForm}
          onChange={setMarForm}
          onSubmit={handleScheduleMar}
          onClose={() => setIsMarModalOpen(false)}
        />
      )}

      {isChargeModalOpen && (
        <AddChargeDialog
          form={chargeForm}
          onChange={setChargeForm}
          onSubmit={handleAddCharge}
          onClose={() => setIsChargeModalOpen(false)}
        />
      )}

      {isDepositModalOpen && (
        <RecordDepositDialog
          form={depositForm}
          onChange={setDepositForm}
          onSubmit={handleAddDeposit}
          onClose={() => setIsDepositModalOpen(false)}
        />
      )}

      {isHandoverModalOpen && (
        <HandoverDialog
          form={handoverForm}
          onChange={setHandoverForm}
          onSubmit={handleAddHandover}
          onClose={() => setIsHandoverModalOpen(false)}
        />
      )}

      {isSettleModalOpen && (
        <SettleBillDialog
          admission={admission}
          totalDeposits={totalDeposits}
          form={settleForm}
          onChange={setSettleForm}
          onSubmit={handleSettleBill}
          onClose={() => setIsSettleModalOpen(false)}
        />
      )}

      {isTransferModalOpen && (
        <TransferBedDialog
          admission={admission}
          vacantBeds={vacantBeds}
          form={transferForm}
          onChange={setTransferForm}
          onSubmit={handleTransferBed}
          onClose={() => setIsTransferModalOpen(false)}
        />
      )}

      {/* FINALIZE DISCHARGE CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={isFinalizeDialogOpen}
        onClose={() => setIsFinalizeDialogOpen(false)}
        onConfirm={handleFinalizeDischarge}
        title={t('Finalize Inpatient Discharge')}
        message={finalizeMessage}
        confirmLabel={t('Finalize Discharge')}
        tone="primary"
      />

      {/* VOID CHARGE CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={!!voidTargetCharge}
        onClose={() => setVoidTargetCharge(null)}
        onConfirm={handleVoidCharge}
        title={t('Void Folio Charge')}
        message={voidMessage}
        confirmLabel={t('Void Charge')}
        tone="danger"
        reason="required"
      />

      {/* PRINT MODALS */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
      {isBillPrintOpen && (
        <IpdBillPrint admission={admission} charges={charges} deposits={deposits} onClose={() => setIsBillPrintOpen(false)} />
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
