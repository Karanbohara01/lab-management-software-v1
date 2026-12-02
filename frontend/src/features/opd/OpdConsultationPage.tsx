import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ExternalLink,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from '@/features/pharmacy/api';
import { testCatalogApi } from '@/features/catalog/api';
import { radiologyApi } from '@/features/radiology/api';
import { ipdApi } from '@/features/ipd/api';
import type { PharmacyItem } from '@/features/pharmacy/types';
import type { RadiologyProcedure } from '@/features/radiology/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import { OpdPrescriptionPrint } from './OpdPrescriptionPrint';
import {
  FlatAllergyShieldIcon,
  FlatBedAdmitIcon,
  FlatBloodPressureIcon,
  FlatBodyScaleIcon,
  FlatCheckInIcon,
  FlatClipboardNoteIcon,
  FlatHeartPulseIcon,
  FlatLabTubeIcon,
  FlatPrinterReceiptIcon,
  FlatRxPadIcon,
  FlatScanImagingIcon,
  FlatSpO2OximeterIcon,
  FlatThermometerIcon,
  FlatTriageVitalsIcon,
} from './OpdFlatIcons';
import {
  OpdEmptyState,
  OpdPageMotion,
  OpdPriorityBadge,
  OpdPulseLoader,
  OpdStatusBadge,
  OpdVisitJourneyBar,
  isVitalAbnormal,
} from './OpdUi';

type EmrTab = 'SOAP' | 'RX' | 'LAB' | 'RADIOLOGY' | 'IPD';

const ICD10_PRESETS = [
  { code: 'J06.9', label: 'Acute URTI' },
  { code: 'J20.9', label: 'Acute Bronchitis' },
  { code: 'I10', label: 'Essential Hypertension' },
  { code: 'E11.9', label: 'Type 2 Diabetes' },
  { code: 'K29.7', label: 'Gastritis' },
  { code: 'A09', label: 'Acute Gastroenteritis' },
  { code: 'N39.0', label: 'Urinary Tract Infection' },
  { code: 'M54.5', label: 'Low Back Pain' },
];

interface DraftRxRow {
  item: PharmacyItem;
  dosage: string;
  frequency: string;
  durationDays: number;
  quantityPrescribed: number;
  instructions: string;
}

export function OpdConsultationPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const numericVisitId = Number(visitId);

  const { data: detail, loading, refetch } = useQuery(
    () => opdApi.visits.detail(numericVisitId),
    [numericVisitId],
  );

  const [tab, setTab] = useState<EmrTab>('SOAP');
  const [printOpen, setPrintOpen] = useState(false);

  // 1. SOAP Clinical Notes State
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [hpi, setHpi] = useState('');
  const [pmh, setPmh] = useState('');
  const [exam, setExam] = useState('');
  const [provisionalDx, setProvisionalDx] = useState('');
  const [finalDx, setFinalDx] = useState('');
  const [icd10Code, setIcd10Code] = useState('');
  const [clinicalPlan, setClinicalPlan] = useState('');
  const [dietAdvice, setDietAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [referredToDept, setReferredToDept] = useState('');
  const [savingSoap, setSavingSoap] = useState(false);

  useEffect(() => {
    if (!detail) return;
    const c = detail.consultation;
    setChiefComplaint(c?.chiefComplaint ?? detail.visit.chiefComplaint ?? '');
    setHpi(c?.historyOfPresentIllness ?? '');
    setPmh(c?.pastMedicalHistory ?? '');
    setExam(c?.physicalExamination ?? '');
    setProvisionalDx(c?.provisionalDiagnosis ?? '');
    setFinalDx(c?.finalDiagnosis ?? '');
    setIcd10Code(c?.icd10Code ?? '');
    setClinicalPlan(c?.clinicalPlan ?? '');
    setDietAdvice(c?.dietAndLifestyleAdvice ?? '');
    setFollowUpDate(c?.followUpDate ?? detail.visit.followUpDate ?? '');
    setFollowUpNotes(c?.followUpNotes ?? '');
    setReferredToDept(c?.referredToDepartment ?? '');
  }, [detail]);

  // 2. E-Prescription State
  const [medSearch, setMedSearch] = useState('');
  const { data: medsPage } = useQuery(
    () => pharmacyApi.items.list({ query: medSearch.trim() || undefined, size: 12 }),
    [medSearch],
  );
  const medicines = medsPage?.content ?? [];
  const [rxRows, setRxRows] = useState<DraftRxRow[]>([]);
  const [rxNotes, setRxNotes] = useState('');
  const [sendingRx, setSendingRx] = useState(false);

  // 3. Lab Orders State
  const [testSearch, setTestSearch] = useState('');
  const { data: testsPage } = useQuery(
    () => testCatalogApi.list({ query: testSearch.trim() || undefined, activeOnly: true, size: 15 }),
    [testSearch],
  );
  const catalogTests = testsPage?.content ?? [];
  const [selectedTests, setSelectedTests] = useState<{ id: number; name: string; code: string; price: number }[]>([]);
  const [labPriority, setLabPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [labNotes, setLabNotes] = useState('');
  const [sendingLab, setSendingLab] = useState(false);

  // 4. Radiology Orders State
  const [radSearch, setRadSearch] = useState('');
  const { data: procedures = [] } = useQuery(() => radiologyApi.procedures.list(), []);
  const filteredProcedures = useMemo(() => {
    const q = radSearch.trim().toLowerCase();
    if (!q) return procedures.slice(0, 12);
    return procedures
      .filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.modalityCode.toLowerCase().includes(q))
      .slice(0, 12);
  }, [procedures, radSearch]);
  const [selectedProcs, setSelectedProcs] = useState<RadiologyProcedure[]>([]);
  const [radIndication, setRadIndication] = useState('');
  const [radUrgency, setRadUrgency] = useState('ROUTINE');
  const [sendingRad, setSendingRad] = useState(false);

  // 5. Admit to IPD State
  const { data: wards = [] } = useQuery(() => ipdApi.wards.list().catch(() => []), []);
  const { data: beds = [] } = useQuery(() => ipdApi.beds.list().catch(() => []), []);
  const vacantBeds = useMemo(() => beds.filter((b) => b.status === 'VACANT'), [beds]);
  const [selectedWardId, setSelectedWardId] = useState<string>('');
  const [selectedBedId, setSelectedBedId] = useState<string>('');
  const [admitDiagnosis, setAdmitDiagnosis] = useState('');
  const [admitDeposit, setAdmitDeposit] = useState('15000');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [admitting, setAdmitting] = useState(false);

  const wardBeds = useMemo(() => {
    if (!selectedWardId) return vacantBeds;
    return vacantBeds.filter((b) => String(b.wardId) === selectedWardId);
  }, [vacantBeds, selectedWardId]);

  useEffect(() => {
    if (!selectedWardId && wards.length > 0) {
      const first = wards[0];
      if (first) setSelectedWardId(String(first.id));
    }
  }, [wards, selectedWardId]);

  useEffect(() => {
    if (wardBeds.length > 0 && !wardBeds.some((b) => String(b.id) === selectedBedId)) {
      const first = wardBeds[0];
      if (first) setSelectedBedId(String(first.id));
    }
  }, [wardBeds, selectedBedId]);

  useEffect(() => {
    if (!admitDiagnosis && (finalDx || provisionalDx)) {
      setAdmitDiagnosis(finalDx || provisionalDx);
    }
  }, [finalDx, provisionalDx, admitDiagnosis]);

  if (loading && !detail) {
    return (
      <OpdPageMotion>
        <OpdHeader />
        <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
          <OpdPulseLoader label="Loading OPD Clinical Workstation..." />
        </div>
      </OpdPageMotion>
    );
  }

  if (!detail) {
    return (
      <OpdPageMotion>
        <OpdHeader />
        <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
          <OpdEmptyState
            icon={<FlatClipboardNoteIcon className="h-7 w-7" />}
            title="OPD Visit not found"
            action={<Button onClick={() => navigate('/app/opd')}>Back to OPD Queue</Button>}
          />
        </div>
      </OpdPageMotion>
    );
  }

  const { visit, vitals, linkedOrders } = detail;
  const latestVital = vitals[0] ?? visit.latestVital;
  const vitalAbnormal = isVitalAbnormal(latestVital);

  const handleSaveSoap = async (completeVisit: boolean) => {
    setSavingSoap(true);
    try {
      await opdApi.consultation.save(visit.id, {
        chiefComplaint,
        historyOfPresentIllness: hpi,
        pastMedicalHistory: pmh,
        physicalExamination: exam,
        provisionalDiagnosis: provisionalDx,
        finalDiagnosis: finalDx,
        icd10Code,
        clinicalPlan,
        dietAndLifestyleAdvice: dietAdvice,
        followUpDate: followUpDate || null,
        followUpNotes,
        referredToDepartment: referredToDept,
        completeVisit,
      });
      toast.success(completeVisit ? `Consultation completed & signed for ${visit.tokenDisplay}` : 'Clinical notes saved');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save consultation');
    } finally {
      setSavingSoap(false);
    }
  };

  const addMedicineRow = (item: PharmacyItem) => {
    if (rxRows.some((r) => r.item.id === item.id)) {
      toast.info(`${item.name} is already added to this Rx`);
      return;
    }
    setRxRows((prev) => [
      ...prev,
      {
        item,
        dosage: item.strength || '1 Tab',
        frequency: 'BD',
        durationDays: 5,
        quantityPrescribed: 10,
        instructions: 'After meals',
      },
    ]);
  };

  const handleSendRx = async () => {
    if (rxRows.length === 0) {
      toast.error('Add at least one medicine to prescribe');
      return;
    }
    setSendingRx(true);
    try {
      const link = await opdApi.orders.createPrescription(visit.id, {
        diagnosis: finalDx || provisionalDx || visit.chiefComplaint || undefined,
        notes: rxNotes.trim() || undefined,
        items: rxRows.map((r) => ({
          itemId: r.item.id,
          dosage: r.dosage,
          frequency: r.frequency,
          durationDays: r.durationDays,
          quantityPrescribed: r.quantityPrescribed,
          unitType: 'UNIT',
          instructions: `${r.frequency} × ${r.durationDays}d · ${r.instructions}`,
        })),
      });
      toast.success(`E-Prescription ${link.targetReference} sent to Pharmacy Rx Queue`);
      setRxRows([]);
      setRxNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create E-Prescription');
    } finally {
      setSendingRx(false);
    }
  };

  const handleSendLabOrder = async () => {
    if (selectedTests.length === 0) {
      toast.error('Select at least one Lab test');
      return;
    }
    setSendingLab(true);
    try {
      const link = await opdApi.orders.orderLab(visit.id, {
        testIds: selectedTests.map((t) => t.id),
        priority: labPriority,
        clinicalNotes: labNotes.trim() || undefined,
        confirmOrder: true,
      });
      toast.success(`Lab Order ${link.targetReference} created & confirmed`);
      setSelectedTests([]);
      setLabNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to place Lab Order');
    } finally {
      setSendingLab(false);
    }
  };

  const handleSendRadiology = async () => {
    if (selectedProcs.length === 0) {
      toast.error('Select at least one Radiology procedure');
      return;
    }
    setSendingRad(true);
    try {
      const link = await opdApi.orders.orderRadiology(visit.id, {
        urgency: radUrgency,
        clinicalIndication: radIndication.trim() || finalDx || visit.chiefComplaint || undefined,
        items: selectedProcs.map((p) => ({
          procedureId: p.id,
          procedureCode: p.code,
          procedureName: p.name,
          modalityCode: p.modalityCode,
          price: p.price,
        })),
      });
      toast.success(`Radiology Order ${link.targetReference} sent to Imaging Queue`);
      setSelectedProcs([]);
      setRadIndication('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to place Radiology Order');
    } finally {
      setSendingRad(false);
    }
  };

  const handleAdmitIpd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWardId || !selectedBedId) {
      toast.error('Please select an available Ward and Vacant Bed');
      return;
    }
    if (!admitDiagnosis.trim()) {
      toast.error('Admitting diagnosis is required');
      return;
    }
    setAdmitting(true);
    try {
      const link = await opdApi.orders.admitIpd(visit.id, {
        wardId: Number(selectedWardId),
        bedId: Number(selectedBedId),
        admittingDiagnosis: admitDiagnosis.trim(),
        initialDepositAmount: Number(admitDeposit) || 0,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
      });
      toast.success(`Patient admitted to IPD (${link.targetReference})`);
      refetch();
      if (link.targetId) {
        navigate(`/app/ipd/patient/${link.targetId}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to admit patient to IPD');
    } finally {
      setAdmitting(false);
    }
  };

  const tabs: { id: EmrTab; step: number; label: string; icon: React.ReactNode }[] = [
    { id: 'SOAP', step: 1, label: 'Clinical Notes (SOAP)', icon: <FlatClipboardNoteIcon className="h-4 w-4" /> },
    { id: 'RX', step: 2, label: 'E-Prescription (Rx)', icon: <FlatRxPadIcon className="h-4 w-4" /> },
    { id: 'LAB', step: 3, label: 'Order Lab Tests', icon: <FlatLabTubeIcon className="h-4 w-4" /> },
    { id: 'RADIOLOGY', step: 4, label: 'Order Radiology', icon: <FlatScanImagingIcon className="h-4 w-4" /> },
    { id: 'IPD', step: 5, label: 'Admit to IPD', icon: <FlatBedAdmitIcon className="h-4 w-4" /> },
  ];

  const skipMotion = isTestEnv();

  const orderIcon = (type: string) => {
    if (type === 'PHARMACY_RX') return <FlatRxPadIcon className="h-4 w-4 shrink-0" />;
    if (type === 'LAB') return <FlatLabTubeIcon className="h-4 w-4 shrink-0" />;
    if (type === 'RADIOLOGY') return <FlatScanImagingIcon className="h-4 w-4 shrink-0" />;
    return <FlatBedAdmitIcon className="h-4 w-4 shrink-0" />;
  };

  return (
    <OpdPageMotion>
      <OpdHeader />

      {/* Clinical Workstation Top Header */}
      <div className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/app/opd/doctor-desk')}
              className="h-8 gap-1 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              Doctor Desk
            </Button>
            <span className="rounded-lg bg-primary px-2.5 py-1 font-mono text-sm font-black text-primary-foreground tabular-nums">
              {visit.tokenDisplay}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {visit.patientId ? (
                  <Link
                    to={`/app/patients/${visit.patientId}`}
                    className="text-base font-bold text-foreground hover:text-primary hover:underline truncate"
                  >
                    {visit.patientName}
                  </Link>
                ) : (
                  <span className="text-base font-bold text-foreground">{visit.patientName}</span>
                )}
                <OpdPriorityBadge priority={visit.triagePriority} />
                <OpdStatusBadge status={visit.status} />
              </div>
              <p className="text-xs text-muted">
                {visit.visitNumber} · {visit.patientMrn || 'WALK-IN'}{' '}
                {visit.patientAgeGender ? `· ${visit.patientAgeGender}` : ''} · {visit.doctorName} ({visit.roomNumber || 'OPD'})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPrintOpen(true)} className="gap-1.5 text-xs">
              <FlatPrinterReceiptIcon className="h-4 w-4" />
              Print Rx / Summary
            </Button>
            {visit.status !== 'COMPLETED' && visit.status !== 'ADMITTED_TO_IPD' && (
              <Button
                size="sm"
                onClick={() => handleSaveSoap(true)}
                disabled={savingSoap}
                className="gap-1.5 text-xs"
              >
                <FlatCheckInIcon className="h-4 w-4" />
                Complete Visit
              </Button>
            )}
          </div>
        </div>

        <OpdVisitJourneyBar status={visit.status} variant="full" />

        {/* Triage Vitals Mini-Tiles with Rose Flat Icons */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 p-2.5 text-xs">
          {latestVital ? (
            <div className="flex flex-wrap items-center gap-2">
              {latestVital.bpSystolic != null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1">
                  <FlatBloodPressureIcon className="h-4 w-4" />
                  <span>BP <strong>{latestVital.bpSystolic}/{latestVital.bpDiastolic ?? '--'}</strong></span>
                </div>
              )}
              {latestVital.pulseBpm != null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1">
                  <FlatHeartPulseIcon className="h-4 w-4" />
                  <span>HR <strong>{latestVital.pulseBpm}</strong> bpm</span>
                </div>
              )}
              {latestVital.temperatureC != null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1">
                  <FlatThermometerIcon className="h-4 w-4" />
                  <span>Temp <strong>{latestVital.temperatureC}</strong>°C</span>
                </div>
              )}
              {latestVital.spo2Percent != null && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${
                    latestVital.spo2Percent < 94
                      ? 'border-danger/40 bg-danger/10 text-danger'
                      : 'border-border bg-surface'
                  }`}
                >
                  <FlatSpO2OximeterIcon className="h-4 w-4" />
                  <span>SpO₂ <strong>{latestVital.spo2Percent}%</strong></span>
                </div>
              )}
              {latestVital.bmi != null && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1">
                  <FlatBodyScaleIcon className="h-4 w-4" />
                  <span>BMI <strong>{latestVital.bmi}</strong></span>
                </div>
              )}
              {latestVital.allergies && latestVital.allergies.toUpperCase() !== 'NKDA' && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 px-2.5 py-1 font-bold text-danger">
                  <FlatAllergyShieldIcon className="h-4 w-4" />
                  <span>Allergies: {latestVital.allergies}</span>
                </div>
              )}
              {vitalAbnormal && (
                <span className="rounded-md bg-warning/20 px-2 py-1 text-[11px] font-bold text-warning">
                  Vital Alert
                </span>
              )}
            </div>
          ) : (
            <span className="text-muted px-1">No nursing vitals captured yet.</span>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/app/opd/triage?visitId=${visit.id}`)}
            className="h-7 gap-1 px-2 text-[11px] font-semibold"
          >
            <FlatTriageVitalsIcon className="h-3.5 w-3.5" />
            Update Vitals
          </Button>
        </div>
      </div>

      {/* Main Split Layout: Animated Encounter Flow Tabs + Linked Cross-Dept Orders */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {/* Guided Consultation Flow Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1.5 shadow-card">
            {tabs.map((tb, idx) => {
              const active = tab === tb.id;
              return (
                <div key={tb.id} className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab(tb.id)}
                    className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      active ? 'text-primary' : 'text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground'
                    }`}
                  >
                    {active && !skipMotion && (
                      <motion.span
                        layoutId="opd-emr-tab"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-lg bg-primary/10 border border-primary/25"
                      />
                    )}
                    <span className="relative flex items-center gap-1.5">
                      {tb.icon}
                      <span className="text-[10px] font-bold text-rose-500">{tb.step}.</span>
                      {tb.label}
                    </span>
                  </button>
                  {idx < tabs.length - 1 && (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" aria-hidden />
                  )}
                </div>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {/* TAB 1: SOAP CLINICAL NOTES */}
            {tab === 'SOAP' && (
              <motion.div
                key="SOAP"
                initial={skipMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Input
                      label="Chief Complaint (Presenting Symptoms)"
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder="Primary reason patient presented today..."
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      History of Present Illness (HPI)
                    </label>
                    <textarea
                      rows={3}
                      value={hpi}
                      onChange={(e) => setHpi(e.target.value)}
                      placeholder="Onset, duration, severity, associated symptoms..."
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Past Medical / Surgical History
                    </label>
                    <textarea
                      rows={3}
                      value={pmh}
                      onChange={(e) => setPmh(e.target.value)}
                      placeholder="DM, HTN, Asthma, TB, surgeries, chronic meds..."
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Physical Examination (Objective Findings)
                    </label>
                    <textarea
                      rows={3}
                      value={exam}
                      onChange={(e) => setExam(e.target.value)}
                      placeholder="General appearance, RS, CVS, P/A, CNS examination..."
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                {/* Diagnosis & ICD-10 Presets */}
                <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">
                      Diagnosis & ICD-10 Coding
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {ICD10_PRESETS.map((p) => (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => {
                            setIcd10Code(p.code);
                            if (!finalDx) setFinalDx(p.label);
                          }}
                          className="rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted-foreground hover:border-rose-500/40 hover:text-rose-600"
                        >
                          {p.code} · {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label="Provisional Diagnosis"
                      value={provisionalDx}
                      onChange={(e) => setProvisionalDx(e.target.value)}
                    />
                    <Input
                      label="Final Diagnosis"
                      value={finalDx}
                      onChange={(e) => setFinalDx(e.target.value)}
                    />
                    <Input
                      label="ICD-10 Code"
                      placeholder="e.g., J20.9"
                      value={icd10Code}
                      onChange={(e) => setIcd10Code(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Clinical Plan & Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={clinicalPlan}
                      onChange={(e) => setClinicalPlan(e.target.value)}
                      placeholder="Treatment summary, investigations advised, warning signs..."
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Diet & Lifestyle Advice
                    </label>
                    <textarea
                      rows={3}
                      value={dietAdvice}
                      onChange={(e) => setDietAdvice(e.target.value)}
                      placeholder="Hydration, dietary restrictions, physiotherapy..."
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label="Follow-Up Date"
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                  />
                  <Input
                    label="Follow-Up Instructions"
                    placeholder="Review with CBC / Fasting Sugar..."
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                  />
                  <Input
                    label="Cross-Consult / Referral Dept"
                    placeholder="Optional specialist referral..."
                    value={referredToDept}
                    onChange={(e) => setReferredToDept(e.target.value)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setTab('RX')}
                    className="gap-1.5 text-xs"
                  >
                    <FlatRxPadIcon className="h-4 w-4" />
                    Next: Write E-Prescription
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" disabled={savingSoap} onClick={() => handleSaveSoap(false)}>
                      Save Draft Notes
                    </Button>
                    <Button disabled={savingSoap} onClick={() => handleSaveSoap(true)} className="gap-1.5">
                      <FlatCheckInIcon className="h-4 w-4" />
                      Save & Complete Consultation
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* TAB 2: E-PRESCRIPTION TO PHARMACY */}
            {tab === 'RX' && (
              <motion.div
                key="RX"
                initial={skipMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-foreground">Write E-Prescription (Auto-sends to Pharmacy Rx Queue)</h3>
                  <p className="text-xs text-muted">Search live pharmacy inventory, set dosage schedule, and dispatch straight to Counter POS.</p>
                </div>

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder="Search medicine by brand or generic name..."
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-52 overflow-y-auto rounded-xl border border-border bg-surface-muted/30 p-2">
                  {medicines.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => addMedicineRow(m)}
                      className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-bold text-foreground truncate">{m.name}</p>
                        <p className="text-[11px] text-muted truncate">
                          {m.genericName || m.dosageForm} {m.strength ? `· ${m.strength}` : ''}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span
                          className={`block text-[10px] font-bold tabular-nums ${
                            m.totalStockUnits > 0 ? 'text-success' : 'text-danger'
                          }`}
                        >
                          Stock: {m.totalStockUnits}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary">
                          <Plus className="h-3 w-3" /> Add
                        </span>
                      </div>
                    </button>
                  ))}
                </div>

                {rxRows.length > 0 && (
                  <div className="space-y-2.5">
                    {rxRows.map((row, idx) => (
                      <div
                        key={row.item.id}
                        className="rounded-xl border border-border bg-surface-muted/40 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-xs font-bold text-foreground">{row.item.name}</span>
                            {row.item.genericName && (
                              <span className="ml-2 text-[11px] text-muted">({row.item.genericName})</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setRxRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-danger hover:opacity-80"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                          <Input
                            label="Dosage"
                            value={row.dosage}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, dosage: val } : r)));
                            }}
                          />
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-foreground">Frequency</label>
                            <select
                              value={row.frequency}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, frequency: val } : r)));
                              }}
                              className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs text-foreground"
                            >
                              <option value="OD">OD (Once Daily)</option>
                              <option value="BD">BD (Twice Daily)</option>
                              <option value="TDS">TDS (3× Daily)</option>
                              <option value="QID">QID (4× Daily)</option>
                              <option value="HS">HS (Bedtime)</option>
                              <option value="SOS">SOS (As Needed)</option>
                            </select>
                          </div>
                          <Input
                            label="Days"
                            type="number"
                            min="1"
                            value={String(row.durationDays)}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, durationDays: val } : r)));
                            }}
                          />
                          <Input
                            label="Total Qty"
                            type="number"
                            min="1"
                            value={String(row.quantityPrescribed)}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantityPrescribed: val } : r)));
                            }}
                          />
                          <Input
                            label="Instructions"
                            value={row.instructions}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, instructions: val } : r)));
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <Input
                  label="Pharmacist Dispensing Note (Optional)"
                  placeholder="e.g., Counsel patient on inhaler technique..."
                  value={rxNotes}
                  onChange={(e) => setRxNotes(e.target.value)}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setTab('LAB')}
                    className="gap-1.5 text-xs"
                  >
                    <FlatLabTubeIcon className="h-4 w-4" />
                    Next: Order Lab Tests
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button disabled={sendingRx || rxRows.length === 0} onClick={handleSendRx} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingRx ? 'Sending Rx…' : `Send E-Prescription to Pharmacy (${rxRows.length} items)`}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* TAB 3: ORDER LAB TESTS */}
            {tab === 'LAB' && (
              <motion.div
                key="LAB"
                initial={skipMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-foreground">Order Laboratory Investigations</h3>
                  <p className="text-xs text-muted">
                    Directly creates a confirmed Lab Order & generates Sample collection barcode in the Laboratory Queue.
                  </p>
                </div>

                {!visit.patientId && (
                  <div className="rounded-lg border border-warning/30 bg-warning/15 px-3.5 py-2.5 text-xs font-semibold text-warning">
                    Walk-in visit is not linked to a Master Patient Record (MRN). Lab orders require a registered Patient MRN.
                  </div>
                )}

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder="Search lab tests (CBC, LFT, RFT, HbA1c, Urine R/E)..."
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-surface-muted/30 p-2">
                  {catalogTests.map((tItem) => {
                    const chosen = selectedTests.some((s) => s.id === tItem.id);
                    return (
                      <button
                        key={tItem.id}
                        type="button"
                        onClick={() =>
                          setSelectedTests((prev) =>
                            chosen
                              ? prev.filter((s) => s.id !== tItem.id)
                              : [...prev, { id: tItem.id, name: tItem.name, code: tItem.code, price: tItem.price }],
                          )
                        }
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          chosen
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-surface text-foreground hover:border-primary/40'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-bold truncate">{tItem.name}</p>
                          <p className="font-mono text-[10px] text-muted">{tItem.code} · {tItem.departmentName}</p>
                        </div>
                        <span className="shrink-0 font-bold tabular-nums">{formatMoney(tItem.price)}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedTests.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/5 p-3">
                    {selectedTests.map((st) => (
                      <span
                        key={st.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                      >
                        {st.name}
                        <button
                          type="button"
                          onClick={() => setSelectedTests((prev) => prev.filter((x) => x.id !== st.id))}
                          className="opacity-80 hover:opacity-100"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">Lab Urgency</label>
                    <select
                      value={labPriority}
                      onChange={(e) => setLabPriority(e.target.value as 'ROUTINE' | 'URGENT' | 'STAT')}
                      className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground"
                    >
                      <option value="ROUTINE">Routine</option>
                      <option value="URGENT">Urgent</option>
                      <option value="STAT">STAT (Immediate)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label="Clinical Indication / Sample Note"
                      value={labNotes}
                      onChange={(e) => setLabNotes(e.target.value)}
                      placeholder="e.g., Rule out enteric fever / leukocytosis"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setTab('RADIOLOGY')}
                      className="gap-1.5 text-xs"
                    >
                      <FlatScanImagingIcon className="h-4 w-4" />
                      Next: Radiology
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                    <span className="text-xs font-bold text-foreground tabular-nums">
                      Est: {formatMoney(selectedTests.reduce((s, x) => s + x.price, 0))}
                    </span>
                  </div>
                  <Button
                    disabled={sendingLab || selectedTests.length === 0 || !visit.patientId}
                    onClick={handleSendLabOrder}
                    className="gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingLab ? 'Ordering…' : `Order Lab Tests (${selectedTests.length})`}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* TAB 4: ORDER RADIOLOGY */}
            {tab === 'RADIOLOGY' && (
              <motion.div
                key="RADIOLOGY"
                initial={skipMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-foreground">Order Radiology & Medical Imaging</h3>
                  <p className="text-xs text-muted">Sends X-Ray, Ultrasound, CT, or MRI requests directly to the Radiology Worklist.</p>
                </div>

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder="Search imaging procedure (Chest X-Ray, USG Abdomen, CT Head)..."
                  value={radSearch}
                  onChange={(e) => setRadSearch(e.target.value)}
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-surface-muted/30 p-2">
                  {filteredProcedures.map((proc) => {
                    const chosen = selectedProcs.some((p) => p.id === proc.id);
                    return (
                      <button
                        key={proc.id}
                        type="button"
                        onClick={() =>
                          setSelectedProcs((prev) =>
                            chosen ? prev.filter((p) => p.id !== proc.id) : [...prev, proc],
                          )
                        }
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          chosen
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-surface text-foreground hover:border-primary/40'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-bold truncate">{proc.name}</p>
                          <p className="font-mono text-[10px] text-muted">{proc.modalityCode} · {proc.bodyPart}</p>
                        </div>
                        <span className="shrink-0 font-bold tabular-nums">{formatMoney(proc.price)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">Urgency</label>
                    <select
                      value={radUrgency}
                      onChange={(e) => setRadUrgency(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground"
                    >
                      <option value="ROUTINE">Routine</option>
                      <option value="URGENT">Urgent</option>
                      <option value="STAT_EMERGENCY">STAT Emergency</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label="Clinical Indication"
                      value={radIndication}
                      onChange={(e) => setRadIndication(e.target.value)}
                      placeholder="e.g., Right lower lobe consolidation suspected"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    Estimated Total: {formatMoney(selectedProcs.reduce((s, x) => s + x.price, 0))}
                  </span>
                  <Button disabled={sendingRad || selectedProcs.length === 0} onClick={handleSendRadiology} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingRad ? 'Sending…' : `Order Scans (${selectedProcs.length})`}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* TAB 5: ADMIT TO IPD */}
            {tab === 'IPD' && (
              <motion.form
                key="IPD"
                initial={skipMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleAdmitIpd}
                className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-foreground">Direct OPD → Inpatient (IPD) Admission Handoff</h3>
                  <p className="text-xs text-muted">Assigns a vacant hospital bed and transfers diagnosis, triage vitals, and allergies to the IPD Workstation.</p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">Select Hospital Ward *</label>
                    <select
                      value={selectedWardId}
                      onChange={(e) => setSelectedWardId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground"
                    >
                      {wards.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.vacantBedsCount} vacant)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">Assign Vacant Bed *</label>
                    <select
                      value={selectedBedId}
                      onChange={(e) => setSelectedBedId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground"
                    >
                      {wardBeds.length === 0 && <option value="">No vacant beds in this ward</option>}
                      {wardBeds.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bedNumber} ({b.roomNumber || b.bedType}) — {formatMoney(b.dailyRate)}/day
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <Input
                  label="Admitting Diagnosis *"
                  value={admitDiagnosis}
                  onChange={(e) => setAdmitDiagnosis(e.target.value)}
                  placeholder="Reason / provisional diagnosis requiring inpatient admission..."
                  required
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label="Initial Deposit (NPR)"
                    type="number"
                    min="0"
                    value={admitDeposit}
                    onChange={(e) => setAdmitDeposit(e.target.value)}
                  />
                  <Input
                    label="Emergency Contact Name"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                  />
                  <Input
                    label="Emergency Contact Phone"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  />
                </div>

                <div className="flex justify-end border-t border-border pt-3">
                  <Button type="submit" variant="danger" disabled={admitting || wardBeds.length === 0} className="gap-1.5">
                    <FlatBedAdmitIcon className="h-4 w-4" />
                    {admitting ? 'Admitting to Bed…' : 'Confirm IPD Admission'}
                  </Button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {/* Right Sidebar: Cross-Department Orders Initiated */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Initiated Orders & Referrals</h3>
              <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                {linkedOrders.length}
              </span>
            </div>

            {linkedOrders.length === 0 ? (
              <p className="rounded-lg bg-surface-muted/50 p-3 text-xs text-muted">
                No Lab, Radiology, Pharmacy Rx, or IPD orders created during this visit yet. Follow steps 1–5 on the left to dispatch orders.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {linkedOrders.map((link) => {
                  const targetPath =
                    link.orderType === 'LAB' && link.targetId
                      ? `/app/orders/${link.targetId}`
                      : link.orderType === 'PHARMACY_RX'
                        ? `/app/pharmacy/prescriptions`
                        : link.orderType === 'RADIOLOGY'
                          ? `/app/radiology`
                          : link.orderType === 'IPD_ADMISSION' && link.targetId
                            ? `/app/ipd/patient/${link.targetId}`
                            : null;

                  return (
                    <li
                      key={link.id}
                      className="rounded-xl border border-border bg-surface-muted/30 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-primary">
                          {orderIcon(link.orderType)}
                          {link.orderType.replace('_', ' ')}
                        </span>
                        <span className="font-mono font-semibold text-foreground">{link.targetReference}</span>
                      </div>
                      {link.summary && <p className="text-muted-foreground line-clamp-2">{link.summary}</p>}
                      {targetPath && (
                        <Link
                          to={targetPath}
                          className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-primary hover:underline"
                        >
                          Open in Department <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      <OpdPrescriptionPrint
        detail={detail}
        open={printOpen}
        onClose={() => setPrintOpen(false)}
      />
    </OpdPageMotion>
  );
}
