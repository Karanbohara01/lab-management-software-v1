import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  History,
  Plus,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useIsDirty, useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { pharmacyApi } from '@/features/pharmacy/api';
import { testCatalogApi } from '@/features/catalog/api';
import { radiologyApi } from '@/features/radiology/api';
import { ipdApi } from '@/features/ipd/api';
import { physioApi } from '@/features/physiotherapy/api';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import type { PharmacyItem } from '@/features/pharmacy/types';
import type { RadiologyProcedure } from '@/features/radiology/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT, tOpts, type Opt } from '@/i18n';
import { opdApi } from './api';
import type { OpdClinicalTemplate, OpdPatientHistoryVisit, OpdVisitDetail } from './types';
import { OpdHeader } from './OpdHeader';
import { OpdMedicalCertificateModal } from './OpdMedicalCertificateModal';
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

type EmrTab = 'SOAP' | 'RX' | 'LAB' | 'RADIOLOGY' | 'PROCEDURE' | 'IPD';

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

const RX_FREQUENCY_OPTIONS: Opt<string>[] = [
  { value: 'OD', label: 'OD (Once Daily)' },
  { value: 'BD', label: 'BD (Twice Daily)' },
  { value: 'TDS', label: 'TDS (3× Daily)' },
  { value: 'QID', label: 'QID (4× Daily)' },
  { value: 'HS', label: 'HS (Bedtime)' },
  { value: 'SOS', label: 'SOS (As Needed)' },
];

const LAB_URGENCY_OPTIONS: Opt<'ROUTINE' | 'URGENT' | 'STAT'>[] = [
  { value: 'ROUTINE', label: 'Routine' },
  { value: 'URGENT', label: 'Urgent' },
  { value: 'STAT', label: 'STAT (Immediate)' },
];

const RAD_URGENCY_OPTIONS: Opt<string>[] = [
  { value: 'ROUTINE', label: 'Routine' },
  { value: 'URGENT', label: 'Urgent' },
  { value: 'STAT_EMERGENCY', label: 'STAT Emergency' },
];

const ORDER_TYPE_LABELS: Record<string, string> = {
  LAB: 'Lab',
  RADIOLOGY: 'Radiology',
  PROCEDURE: 'Minor Procedure',
  PHARMACY_RX: 'Pharmacy Rx',
  IPD_ADMISSION: 'IPD Admission',
};

/** The eleven SOAP fields as the server currently holds them, falling back to the visit's own. */
function soapFromServer(detail: OpdVisitDetail | undefined) {
  const c = detail?.consultation;
  return {
    chiefComplaint: c?.chiefComplaint ?? detail?.visit.chiefComplaint ?? '',
    hpi: c?.historyOfPresentIllness ?? '',
    pmh: c?.pastMedicalHistory ?? '',
    exam: c?.physicalExamination ?? '',
    provisionalDx: c?.provisionalDiagnosis ?? '',
    finalDx: c?.finalDiagnosis ?? '',
    icd10Code: c?.icd10Code ?? '',
    clinicalPlan: c?.clinicalPlan ?? '',
    dietAdvice: c?.dietAndLifestyleAdvice ?? '',
    followUpDate: c?.followUpDate ?? detail?.visit.followUpDate ?? '',
    followUpNotes: c?.followUpNotes ?? '',
    referredToDept: c?.referredToDepartment ?? '',
  };
}

interface DraftRxRow {
  item: PharmacyItem;
  dosage: string;
  frequency: string;
  durationDays: number;
  quantityPrescribed: number;
  instructions: string;
}

export function OpdConsultationPage() {
  const t = useT();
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
  const [certOpen, setCertOpen] = useState(false);
  const [templates, setTemplates] = useState<OpdClinicalTemplate[]>([]);
  const [patientHistory, setPatientHistory] = useState<OpdPatientHistoryVisit[]>([]);
  const [savingTpl, setSavingTpl] = useState(false);

  useEffect(() => {
    opdApi.templates.list().then(setTemplates).catch(() => undefined);
  }, []);

  useEffect(() => {
    const pid = detail?.visit.patientId;
    if (!pid) {
      setPatientHistory([]);
      return;
    }
    opdApi.patientHistory(pid).then(setPatientHistory).catch(() => undefined);
  }, [detail?.visit.patientId]);

  const applyTemplate = (tpl: OpdClinicalTemplate) => {
    if (tpl.chiefComplaint) setChiefComplaint(tpl.chiefComplaint);
    if (tpl.historyOfPresentIllness) setHpi(tpl.historyOfPresentIllness);
    if (tpl.physicalExamination) setExam(tpl.physicalExamination);
    if (tpl.provisionalDiagnosis) setProvisionalDx(tpl.provisionalDiagnosis);
    if (tpl.finalDiagnosis) setFinalDx(tpl.finalDiagnosis);
    if (tpl.icd10Code) setIcd10Code(tpl.icd10Code);
    if (tpl.clinicalPlan) setClinicalPlan(tpl.clinicalPlan);
    if (tpl.dietAndLifestyleAdvice) setDietAdvice(tpl.dietAndLifestyleAdvice);
    if (tpl.defaultFollowUpDays && tpl.defaultFollowUpDays > 0) {
      const d = new Date();
      d.setDate(d.getDate() + tpl.defaultFollowUpDays);
      setFollowUpDate(d.toISOString().slice(0, 10));
    }
    toast.success(`Applied template "${tpl.name}"`);
  };

  const handleSaveAsTemplate = async () => {
    const name = window.prompt('Save current SOAP note as reusable template — Name:', finalDx || provisionalDx || '');
    if (!name || !name.trim()) return;
    setSavingTpl(true);
    try {
      const created = await opdApi.templates.create({
        name: name.trim(),
        specialty: detail?.visit.departmentName || 'General Medicine',
        chiefComplaint: chiefComplaint || null,
        historyOfPresentIllness: hpi || null,
        physicalExamination: exam || null,
        provisionalDiagnosis: provisionalDx || null,
        finalDiagnosis: finalDx || null,
        icd10Code: icd10Code || null,
        clinicalPlan: clinicalPlan || null,
        dietAndLifestyleAdvice: dietAdvice || null,
        defaultFollowUpDays: 7,
      });
      setTemplates((prev) => [...prev, created]);
      toast.success(`Saved clinical template "${created.name}"`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save clinical template');
    } finally {
      setSavingTpl(false);
    }
  };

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

  // Physiotherapy Cross-Department Referral State (shown when PHYSIOTHERAPY module is active)
  const { hasPhysio } = useModuleAccess();
  const [physioRefOpen, setPhysioRefOpen] = useState(false);
  const [physioRefRegion, setPhysioRefRegion] = useState('');
  const [physioRefNote, setPhysioRefNote] = useState('');
  const [physioRefFee, setPhysioRefFee] = useState('600');
  const [sendingPhysioRef, setSendingPhysioRef] = useState(false);
  const [lastPhysioRefNumber, setLastPhysioRefNumber] = useState<string | null>(null);

  useEffect(() => {
    if (!detail) return;
    const saved = soapFromServer(detail);
    setChiefComplaint(saved.chiefComplaint);
    setHpi(saved.hpi);
    setPmh(saved.pmh);
    setExam(saved.exam);
    setProvisionalDx(saved.provisionalDx);
    setFinalDx(saved.finalDx);
    setIcd10Code(saved.icd10Code);
    setClinicalPlan(saved.clinicalPlan);
    setDietAdvice(saved.dietAdvice);
    setFollowUpDate(saved.followUpDate);
    setFollowUpNotes(saved.followUpNotes);
    setReferredToDept(saved.referredToDept);
  }, [detail]);

  /**
   * The doctor's highest-traffic screen: eleven free-text SOAP fields, typed over a whole
   * consultation, that used to vanish without a word on any route change — Back to the queue, a
   * patient link, the triage screen. Compared against the same prefill the effect above applies,
   * so a field edited and put back reports clean and a save followed by `refetch()` clears it.
   */
  const soapDraft = useMemo(
    () => ({
      chiefComplaint,
      hpi,
      pmh,
      exam,
      provisionalDx,
      finalDx,
      icd10Code,
      clinicalPlan,
      dietAdvice,
      followUpDate,
      followUpNotes,
      referredToDept,
    }),
    [
      chiefComplaint,
      hpi,
      pmh,
      exam,
      provisionalDx,
      finalDx,
      icd10Code,
      clinicalPlan,
      dietAdvice,
      followUpDate,
      followUpNotes,
      referredToDept,
    ],
  );
  const soapSaved = useMemo(() => soapFromServer(detail), [detail]);
  const soapDirty = useIsDirty(soapDraft, soapSaved);
  const { allowNextNavigation, dialog: unsavedDialog } = useUnsavedChanges(soapDirty);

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

  // 4b. Minor OPD Procedures State
  const [procSearch, setProcSearch] = useState('');
  const { data: opdProcedures = [] } = useQuery(() => opdApi.procedures.listCatalog(true).catch(() => []), []);
  const filteredOpdProcs = useMemo(() => {
    const q = procSearch.trim().toLowerCase();
    if (!q) return opdProcedures.slice(0, 16);
    return opdProcedures
      .filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .slice(0, 16);
  }, [opdProcedures, procSearch]);
  const [selectedOpdProcs, setSelectedOpdProcs] = useState<{ id: number; name: string; code: string; category: string; unitPrice: number }[]>([]);
  const [procNotes, setProcNotes] = useState('');
  const [sendingProc, setSendingProc] = useState(false);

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
          <OpdPulseLoader label={t('Loading OPD Clinical Workstation...')} />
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
            title={t('OPD Visit not found')}
            action={<Button onClick={() => navigate('/app/opd')}>{t('Back to OPD Queue')}</Button>}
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
      toast.success(
        completeVisit
          ? t('Consultation completed & signed for {token}', { token: visit.tokenDisplay })
          : t('Clinical notes saved'),
      );
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save consultation'));
    } finally {
      setSavingSoap(false);
    }
  };

  const addMedicineRow = (item: PharmacyItem) => {
    if (rxRows.some((r) => r.item.id === item.id)) {
      toast.info(t('{name} is already added to this Rx', { name: item.name }));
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
      toast.error(t('Add at least one medicine to prescribe'));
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
      toast.success(t('E-Prescription {ref} sent to Pharmacy Rx Queue', { ref: link.targetReference }));
      setRxRows([]);
      setRxNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create E-Prescription'));
    } finally {
      setSendingRx(false);
    }
  };

  const handleSendLabOrder = async () => {
    if (selectedTests.length === 0) {
      toast.error(t('Select at least one Lab test'));
      return;
    }
    setSendingLab(true);
    try {
      const link = await opdApi.orders.orderLab(visit.id, {
        testIds: selectedTests.map((test) => test.id),
        priority: labPriority,
        clinicalNotes: labNotes.trim() || undefined,
        confirmOrder: true,
      });
      toast.success(t('Lab Order {ref} sent to Billing Counter & Lab', { ref: link.targetReference }));
      setSelectedTests([]);
      setLabNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to place Lab Order'));
    } finally {
      setSendingLab(false);
    }
  };

  const handleSendRadiology = async () => {
    if (selectedProcs.length === 0) {
      toast.error(t('Select at least one Radiology procedure'));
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
      toast.success(t('Radiology Order {ref} sent to Billing Counter & Imaging Queue', { ref: link.targetReference }));
      setSelectedProcs([]);
      setRadIndication('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to place Radiology Order'));
    } finally {
      setSendingRad(false);
    }
  };

  const handleSendProcedures = async () => {
    if (selectedOpdProcs.length === 0) {
      toast.error(t('Select at least one minor procedure'));
      return;
    }
    setSendingProc(true);
    try {
      const link = await opdApi.orders.orderProcedures(visit.id, {
        items: selectedOpdProcs.map((p) => ({
          procedureId: p.id,
          procedureName: p.name,
          category: p.category,
          unitPrice: p.unitPrice,
          quantity: 1,
        })),
        clinicalNotes: procNotes.trim() || undefined,
      });
      toast.success(t('Procedure Order {ref} sent to Billing Counter', { ref: link.targetReference }));
      setSelectedOpdProcs([]);
      setProcNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to order minor procedure'));
    } finally {
      setSendingProc(false);
    }
  };

  const handleAdmitIpd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWardId || !selectedBedId) {
      toast.error(t('Please select an available Ward and Vacant Bed'));
      return;
    }
    if (!admitDiagnosis.trim()) {
      toast.error(t('Admitting diagnosis is required'));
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
      toast.success(t('Patient admitted to IPD ({ref})', { ref: link.targetReference }));
      refetch();
      if (link.targetId) {
        // Deliberate post-admission navigation: the notes are still as the server has them, and
        // `refetch()` has not landed yet, so the blocker would otherwise challenge an intended move.
        allowNextNavigation();
        navigate(`/app/ipd/patient/${link.targetId}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to admit patient to IPD'));
    } finally {
      setAdmitting(false);
    }
  };

  const tabs: { id: EmrTab; step: number; label: string; icon: React.ReactNode }[] = [
    { id: 'SOAP', step: 1, label: t('Clinical Notes (SOAP)'), icon: <FlatClipboardNoteIcon className="h-4 w-4" /> },
    { id: 'RX', step: 2, label: t('E-Prescription (Rx)'), icon: <FlatRxPadIcon className="h-4 w-4" /> },
    { id: 'LAB', step: 3, label: t('Order Lab Tests'), icon: <FlatLabTubeIcon className="h-4 w-4" /> },
    { id: 'RADIOLOGY', step: 4, label: t('Order Radiology'), icon: <FlatScanImagingIcon className="h-4 w-4" /> },
    { id: 'PROCEDURE', step: 5, label: t('Minor Procedures'), icon: <FlatClipboardNoteIcon className="h-4 w-4" /> },
    { id: 'IPD', step: 6, label: t('Admit to IPD'), icon: <FlatBedAdmitIcon className="h-4 w-4" /> },
  ];

  const skipMotion = isTestEnv();

  const orderIcon = (type: string) => {
    if (type === 'PHARMACY_RX') return <FlatRxPadIcon className="h-4 w-4 shrink-0" />;
    if (type === 'LAB') return <FlatLabTubeIcon className="h-4 w-4 shrink-0" />;
    if (type === 'RADIOLOGY') return <FlatScanImagingIcon className="h-4 w-4 shrink-0" />;
    if (type === 'PROCEDURE') return <FlatClipboardNoteIcon className="h-4 w-4 shrink-0" />;
    return <FlatBedAdmitIcon className="h-4 w-4 shrink-0" />;
  };

  const orderTypeLabel = (type: string): string => {
    const key = ORDER_TYPE_LABELS[type];
    return key ? t(key) : type.replace('_', ' ');
  };

  return (
    <OpdPageMotion>
      <OpdHeader />

      {/* Sticky Clinical Workstation Top Header */}
      <div className="sticky top-14 z-10 rounded-xl border border-border bg-surface/95 p-3.5 shadow-card backdrop-blur-md space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/app/opd/doctor-desk')}
              className="h-8 gap-1 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              {t('Doctor Desk')}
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
                {visit.visitNumber} · {visit.patientMrn || t('WALK-IN')}{' '}
                {visit.patientAgeGender ? `· ${visit.patientAgeGender}` : ''} · {visit.doctorName} ({visit.roomNumber || 'OPD'})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setCertOpen(true)} className="gap-1.5 text-xs">
              <FileCheck2 className="h-3.5 w-3.5" />
              {t('Certificates')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPrintOpen(true)} className="gap-1.5 text-xs">
              <FlatPrinterReceiptIcon className="h-4 w-4" />
              {t('Print Rx / Summary')}
            </Button>
            {visit.status !== 'COMPLETED' && visit.status !== 'ADMITTED_TO_IPD' && (
              <Button
                size="sm"
                onClick={() => handleSaveSoap(true)}
                disabled={savingSoap}
                className="gap-1.5 text-xs"
              >
                <FlatCheckInIcon className="h-4 w-4" />
                {t('Complete Visit')}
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
                  <span>{t('Temp')} <strong>{latestVital.temperatureC}</strong>°C</span>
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
                  <span>{t('Allergies: {allergies}', { allergies: latestVital.allergies })}</span>
                </div>
              )}
              {vitalAbnormal && (
                <span className="rounded-md bg-warning/20 px-2 py-1 text-[11px] font-bold text-warning">
                  {t('Vital Alert')}
                </span>
              )}
            </div>
          ) : (
            <span className="text-muted px-1">{t('No nursing vitals captured yet.')}</span>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/app/opd/triage?visitId=${visit.id}`)}
            className="h-7 gap-1 px-2 text-[11px] font-semibold"
          >
            <FlatTriageVitalsIcon className="h-3.5 w-3.5" />
            {t('Update Vitals')}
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
                {/* 1-Click Clinical Templates / SOAP Macros Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-muted">
                      <Sparkles className="h-3.5 w-3.5 text-primary" /> Macros:
                    </span>
                    {templates.length === 0 ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const seeded = await opdApi.templates.seedDefaults();
                            setTemplates(seeded);
                            toast.success(`Loaded ${seeded.length} clinical templates`);
                          } catch {
                            toast.error('Unable to load starter templates');
                          }
                        }}
                        className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                      >
                        + Load Starter Clinical Templates
                      </button>
                    ) : (
                      templates.slice(0, 6).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyTemplate(tpl)}
                          className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/5 cursor-pointer"
                          title={`${tpl.specialty}${tpl.icd10Code ? ` · ${tpl.icd10Code}` : ''}`}
                        >
                          {tpl.name}
                        </button>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingTpl}
                    onClick={() => void handleSaveAsTemplate()}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted hover:text-foreground cursor-pointer"
                  >
                    <Save className="h-3 w-3" /> Save as Template
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Input
                      label={t('Chief Complaint (Presenting Symptoms)')}
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder={t('Primary reason patient presented today...')}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      {t('History of Present Illness (HPI)')}
                    </label>
                    <textarea
                      rows={3}
                      value={hpi}
                      onChange={(e) => setHpi(e.target.value)}
                      placeholder={t('Onset, duration, severity, associated symptoms...')}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      {t('Past Medical / Surgical History')}
                    </label>
                    <textarea
                      rows={3}
                      value={pmh}
                      onChange={(e) => setPmh(e.target.value)}
                      placeholder={t('DM, HTN, Asthma, TB, surgeries, chronic meds...')}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      {t('Physical Examination (Objective Findings)')}
                    </label>
                    <textarea
                      rows={3}
                      value={exam}
                      onChange={(e) => setExam(e.target.value)}
                      placeholder={t('General appearance, RS, CVS, P/A, CNS examination...')}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                {/* Diagnosis & ICD-10 Presets */}
                <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">
                      {t('Diagnosis & ICD-10 Coding')}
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
                          {p.code} · {t(p.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label={t('Provisional Diagnosis')}
                      value={provisionalDx}
                      onChange={(e) => setProvisionalDx(e.target.value)}
                    />
                    <Input
                      label={t('Final Diagnosis')}
                      value={finalDx}
                      onChange={(e) => setFinalDx(e.target.value)}
                    />
                    <Input
                      label={t('ICD-10 Code')}
                      placeholder="e.g., J20.9"
                      value={icd10Code}
                      onChange={(e) => setIcd10Code(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      {t('Clinical Plan & Instructions')}
                    </label>
                    <textarea
                      rows={3}
                      value={clinicalPlan}
                      onChange={(e) => setClinicalPlan(e.target.value)}
                      placeholder={t('Treatment summary, investigations advised, warning signs...')}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      {t('Diet & Lifestyle Advice')}
                    </label>
                    <textarea
                      rows={3}
                      value={dietAdvice}
                      onChange={(e) => setDietAdvice(e.target.value)}
                      placeholder={t('Hydration, dietary restrictions, physiotherapy...')}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label={t('Follow-Up Date')}
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                  />
                  <Input
                    label={t('Follow-Up Instructions')}
                    placeholder={t('Review with CBC / Fasting Sugar...')}
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                  />
                  <Input
                    label={t('Cross-Consult / Referral Dept')}
                    placeholder={t('Optional specialist referral...')}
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
                    {t('Next: Write E-Prescription')}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" disabled={savingSoap} onClick={() => handleSaveSoap(false)}>
                      {t('Save Draft Notes')}
                    </Button>
                    <Button disabled={savingSoap} onClick={() => handleSaveSoap(true)} className="gap-1.5">
                      <FlatCheckInIcon className="h-4 w-4" />
                      {t('Save & Complete Consultation')}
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
                  <h3 className="text-sm font-bold text-foreground">{t('Write E-Prescription (Auto-sends to Pharmacy Rx Queue)')}</h3>
                  <p className="text-xs text-muted">{t('Search live pharmacy inventory, set dosage schedule, and dispatch straight to Counter POS.')}</p>
                </div>

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder={t('Search medicine by brand or generic name...')}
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
                          {t('Stock: {n}', { n: m.totalStockUnits })}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary">
                          <Plus className="h-3 w-3" /> {t('Add')}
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
                            label={t('Dosage')}
                            value={row.dosage}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, dosage: val } : r)));
                            }}
                          />
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-foreground">{t('Frequency')}</label>
                            <Select
                              size="sm"
                              value={row.frequency}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, frequency: val } : r)));
                              }}
                              options={tOpts(RX_FREQUENCY_OPTIONS)}
                            />
                          </div>
                          <Input
                            label={t('Days')}
                            type="number"
                            min="1"
                            value={String(row.durationDays)}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, durationDays: val } : r)));
                            }}
                          />
                          <Input
                            label={t('Total Qty')}
                            type="number"
                            min="1"
                            value={String(row.quantityPrescribed)}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setRxRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantityPrescribed: val } : r)));
                            }}
                          />
                          <Input
                            label={t('Instructions')}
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
                  label={t('Pharmacist Dispensing Note (Optional)')}
                  placeholder={t('e.g., Counsel patient on inhaler technique...')}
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
                    {t('Next: Order Lab Tests')}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button disabled={sendingRx || rxRows.length === 0} onClick={handleSendRx} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingRx ? t('Sending Rx…') : t('Send E-Prescription to Pharmacy ({n} items)', { n: rxRows.length })}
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
                  <h3 className="text-sm font-bold text-foreground">{t('Order Laboratory Investigations')}</h3>
                  <p className="text-xs text-muted">
                    {t('Directly creates a confirmed Lab Order & generates Sample collection barcode in the Laboratory Queue.')}
                  </p>
                </div>

                {!visit.patientId && (
                  <div className="rounded-lg border border-warning/30 bg-warning/15 px-3.5 py-2.5 text-xs font-semibold text-warning">
                    {t('Walk-in visit is not linked to a Master Patient Record (MRN). Lab orders require a registered Patient MRN.')}
                  </div>
                )}

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder={t('Search lab tests (CBC, LFT, RFT, HbA1c, Urine R/E)...')}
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
                    <label className="mb-1 block text-xs font-semibold text-foreground">{t('Lab Urgency')}</label>
                    <Select
                      size="sm"
                      value={labPriority}
                      onChange={(e) => setLabPriority(e.target.value as 'ROUTINE' | 'URGENT' | 'STAT')}
                      options={tOpts(LAB_URGENCY_OPTIONS)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label={t('Clinical Indication / Sample Note')}
                      value={labNotes}
                      onChange={(e) => setLabNotes(e.target.value)}
                      placeholder={t('e.g., Rule out enteric fever / leukocytosis')}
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
                      {t('Next: Radiology')}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                    <span className="text-xs font-bold text-foreground tabular-nums">
                      {t('Est: {amount}', { amount: formatMoney(selectedTests.reduce((s, x) => s + x.price, 0)) })}
                    </span>
                  </div>
                  <Button
                    disabled={sendingLab || selectedTests.length === 0 || !visit.patientId}
                    onClick={handleSendLabOrder}
                    className="gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingLab ? t('Ordering…') : t('Order Lab Tests ({n})', { n: selectedTests.length })}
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
                  <h3 className="text-sm font-bold text-foreground">{t('Order Radiology & Medical Imaging')}</h3>
                  <p className="text-xs text-muted">{t('Sends X-Ray, Ultrasound, CT, or MRI requests directly to the Radiology Worklist.')}</p>
                </div>

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder={t('Search imaging procedure (Chest X-Ray, USG Abdomen, CT Head)...')}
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
                    <label className="mb-1 block text-xs font-semibold text-foreground">{t('Urgency')}</label>
                    <Select
                      size="sm"
                      value={radUrgency}
                      onChange={(e) => setRadUrgency(e.target.value)}
                      options={tOpts(RAD_URGENCY_OPTIONS)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label={t('Clinical Indication')}
                      value={radIndication}
                      onChange={(e) => setRadIndication(e.target.value)}
                      placeholder={t('e.g., Right lower lobe consolidation suspected')}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    {t('Estimated Total: {amount}', { amount: formatMoney(selectedProcs.reduce((s, x) => s + x.price, 0)) })}
                  </span>
                  <Button disabled={sendingRad || selectedProcs.length === 0} onClick={handleSendRadiology} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingRad ? t('Sending…') : t('Order Scans ({n})', { n: selectedProcs.length })}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* TAB 5: MINOR OPD PROCEDURES */}
            {tab === 'PROCEDURE' && (
              <motion.div
                key="PROCEDURE"
                initial={skipMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">{t('Order Minor OPD Procedures')}</h3>
                    <p className="text-xs text-muted">
                      {t('Assign ECG, Nebulization, Wound Dressing, Suturing, or Injections — sent automatically to the Billing Counter.')}
                    </p>
                  </div>
                  {opdProcedures.length === 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        try {
                          await opdApi.procedures.seedDefaults();
                          toast.success('Loaded 15 starter clinic procedures — reload or search above');
                          window.location.reload();
                        } catch {
                          toast.error('Unable to seed clinic procedures');
                        }
                      }}
                    >
                      + Load Starter Procedures
                    </Button>
                  )}
                </div>

                <Input
                  leadingIcon={<Search className="h-4 w-4" aria-hidden />}
                  placeholder={t('Search procedure (ECG, Nebulization, Wound Dressing, Injection, Suture)...')}
                  value={procSearch}
                  onChange={(e) => setProcSearch(e.target.value)}
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-surface-muted/30 p-2">
                  {filteredOpdProcs.length === 0 ? (
                    <p className="col-span-2 py-6 text-center text-xs text-muted">
                      {t('No matching procedures in catalog yet.')}
                    </p>
                  ) : (
                    filteredOpdProcs.map((proc) => {
                      const chosen = selectedOpdProcs.some((p) => p.id === proc.id);
                      return (
                        <button
                          key={proc.id}
                          type="button"
                          onClick={() =>
                            setSelectedOpdProcs((prev) =>
                              chosen
                                ? prev.filter((p) => p.id !== proc.id)
                                : [...prev, { id: proc.id, name: proc.name, code: proc.code, category: proc.category, unitPrice: proc.unitPrice }],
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
                            <p className="font-mono text-[10px] text-muted">{proc.code} · {proc.category}</p>
                          </div>
                          <span className="shrink-0 font-bold tabular-nums">{formatMoney(proc.unitPrice)}</span>
                        </button>
                      );
                    })
                  )}
                </div>

                <Input
                  label={t('Nursing / Procedure Instructions')}
                  value={procNotes}
                  onChange={(e) => setProcNotes(e.target.value)}
                  placeholder={t('e.g., Salbutamol + Normal Saline nebulization, or sterile dressing left forearm')}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    {t('Estimated Total: {amount}', { amount: formatMoney(selectedOpdProcs.reduce((s, x) => s + x.unitPrice, 0)) })}
                  </span>
                  <Button disabled={sendingProc || selectedOpdProcs.length === 0} onClick={handleSendProcedures} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    {sendingProc ? t('Sending…') : t('Send to Billing Counter ({n})', { n: selectedOpdProcs.length })}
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
                  <h3 className="text-sm font-bold text-foreground">{t('Direct OPD → Inpatient (IPD) Admission Handoff')}</h3>
                  <p className="text-xs text-muted">{t('Assigns a vacant hospital bed and transfers diagnosis, triage vitals, and allergies to the IPD Workstation.')}</p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">{t('Select Hospital Ward *')}</label>
                    <Select
                      size="sm"
                      value={selectedWardId}
                      onChange={(e) => setSelectedWardId(e.target.value)}
                      options={wards.map((w) => ({
                        value: String(w.id),
                        label: t('{name} ({n} vacant)', { name: w.name, n: w.vacantBedsCount }),
                      }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">{t('Assign Vacant Bed *')}</label>
                    <Combobox
                      size="sm"
                      clearable={false}
                      value={selectedBedId}
                      onChange={(val) => setSelectedBedId(val)}
                      placeholder={t('No vacant beds in this ward')}
                      options={wardBeds.map((b) => ({
                        value: String(b.id),
                        label: `${b.bedNumber} (${b.roomNumber || b.bedType})`,
                        badge: `${formatMoney(b.dailyRate)}/day`,
                      }))}
                    />
                  </div>
                </div>

                <Input
                  label={t('Admitting Diagnosis *')}
                  value={admitDiagnosis}
                  onChange={(e) => setAdmitDiagnosis(e.target.value)}
                  placeholder={t('Reason / provisional diagnosis requiring inpatient admission...')}
                  required
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label={t('Initial Deposit (NPR)')}
                    type="number"
                    min="0"
                    value={admitDeposit}
                    onChange={(e) => setAdmitDeposit(e.target.value)}
                  />
                  <Input
                    label={t('Emergency Contact Name')}
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                  />
                  <Input
                    label={t('Emergency Contact Phone')}
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  />
                </div>

                <div className="flex justify-end border-t border-border pt-3">
                  <Button type="submit" variant="danger" disabled={admitting || wardBeds.length === 0} className="gap-1.5">
                    <FlatBedAdmitIcon className="h-4 w-4" />
                    {admitting ? t('Admitting to Bed…') : t('Confirm IPD Admission')}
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
              <h3 className="text-sm font-bold text-foreground">{t('Initiated Orders & Referrals')}</h3>
              <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                {linkedOrders.length}
              </span>
            </div>

            {linkedOrders.length === 0 ? (
              <p className="rounded-lg bg-surface-muted/50 p-3 text-xs text-muted">
                {t('No Lab, Radiology, Pharmacy Rx, or IPD orders created during this visit yet. Follow steps 1–5 on the left to dispatch orders.')}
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
                          : link.orderType === 'PROCEDURE'
                            ? `/app/billing-counter`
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
                          {orderTypeLabel(link.orderType)}
                        </span>
                        <span className="font-mono font-semibold text-foreground">{link.targetReference}</span>
                      </div>
                      {link.summary && <p className="text-muted-foreground line-clamp-2">{link.summary}</p>}
                      {targetPath && (
                        <Link
                          to={targetPath}
                          className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-primary hover:underline"
                        >
                          {t('Open in Department')} <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Cross-Department Physiotherapy Referral (when Physiotherapy module is enabled) */}
          {hasPhysio && visit.patientId && (
            <div className="rounded-xl border border-teal-500/30 bg-teal-500/[0.04] p-4 shadow-card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  Physiotherapy &amp; Rehab Referral
                </h3>
                {!physioRefOpen && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPhysioRefRegion(finalDx || provisionalDx || chiefComplaint || '');
                      setPhysioRefNote(clinicalPlan || chiefComplaint || '');
                      setPhysioRefOpen(true);
                    }}
                  >
                    + Refer to Physio
                  </Button>
                )}
              </div>

              {lastPhysioRefNumber && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                  <span>Referred: <strong className="font-mono">{lastPhysioRefNumber}</strong></span>
                  <Link to="/app/physiotherapy" className="font-semibold underline">
                    Open Physio Queue →
                  </Link>
                </div>
              )}

              {physioRefOpen ? (
                <div className="space-y-2 text-xs">
                  <Input
                    label="Affected Body Region"
                    placeholder="e.g. Lumbar Spine, Right Knee, Frozen Shoulder"
                    value={physioRefRegion}
                    onChange={(e) => setPhysioRefRegion(e.target.value)}
                  />
                  <Input
                    label="Clinical Indication / Referral Note"
                    placeholder="e.g. Sciatica, post-fracture stiffness, electrotherapy + exercise"
                    value={physioRefNote}
                    onChange={(e) => setPhysioRefNote(e.target.value)}
                  />
                  <Input
                    label="Physio Consult Fee (NPR — 0 if included in OPD)"
                    type="number"
                    className="font-mono"
                    value={physioRefFee}
                    onChange={(e) => setPhysioRefFee(e.target.value)}
                  />
                  <div className="flex justify-end gap-1.5 pt-1">
                    <Button size="sm" variant="ghost" onClick={() => setPhysioRefOpen(false)} disabled={sendingPhysioRef}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={sendingPhysioRef}
                      onClick={async () => {
                        setSendingPhysioRef(true);
                        try {
                          const created = await physioApi.createVisit({
                            patientId: visit.patientId ?? undefined,
                            doctorName: visit.doctorName || 'Physiotherapist',
                            visitType: 'REFERRAL',
                            bodyRegion: physioRefRegion.trim() || undefined,
                            chiefComplaint: `OPD Referral (${visit.visitNumber}): ${physioRefNote.trim() || finalDx || chiefComplaint || 'Physiotherapy evaluation'}`,
                            consultationFee: Math.max(0, Number(physioRefFee) || 0),
                          });
                          setLastPhysioRefNumber(created.visitNumber);
                          setPhysioRefOpen(false);
                          toast.success(`Patient referred to Physiotherapy Queue (${created.visitNumber})`);
                        } catch (err) {
                          toast.error(err instanceof ApiError ? err.message : 'Failed to create physiotherapy referral');
                        } finally {
                          setSendingPhysioRef(false);
                        }
                      }}
                    >
                      {sendingPhysioRef ? 'Sending...' : 'Send to Physio Queue'}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-muted">
                  Send this patient directly to the Physiotherapy OPD queue with clinical diagnosis &amp; billing linkage.
                </p>
              )}
            </div>
          )}

          {/* Longitudinal Patient OPD History Card */}
          {visit.patientId && (
            <div className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {t('Previous Visits')} ({patientHistory.filter((h) => h.visitId !== visit.id).length})
                  </h3>
                </div>
              </div>
              {patientHistory.filter((h) => h.visitId !== visit.id).length === 0 ? (
                <p className="text-xs text-muted">{t('First recorded OPD visit for this patient.')}</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {patientHistory
                    .filter((h) => h.visitId !== visit.id)
                    .slice(0, 6)
                    .map((h) => (
                      <div key={h.visitId} className="rounded-lg border border-border bg-surface-muted/30 p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-foreground">{h.visitDate}</span>
                          <span className="text-[10px] text-muted truncate">{h.doctorName}</span>
                        </div>
                        {(h.finalDiagnosis || h.chiefComplaint) && (
                          <div className="font-medium text-foreground">
                            {h.finalDiagnosis || h.chiefComplaint}
                            {h.icd10Code && (
                              <span className="ml-1.5 rounded bg-primary/10 px-1 py-0.5 font-mono text-[10px] text-primary">
                                {h.icd10Code}
                              </span>
                            )}
                          </div>
                        )}
                        {h.vital && (
                          <div className="font-mono text-[10px] text-muted">
                            BP {h.vital.bpSystolic ?? '—'}/{h.vital.bpDiastolic ?? '—'} · HR {h.vital.pulseBpm ?? '—'} · SpO₂{' '}
                            {h.vital.spo2Percent ?? '—'}% {h.vital.weightKg ? `· ${h.vital.weightKg}kg` : ''}
                          </div>
                        )}
                        {h.clinicalPlan && <p className="text-[11px] text-muted line-clamp-2">{h.clinicalPlan}</p>}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Consultation Action Bar */}
      <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface/95 px-4 py-2.5 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="font-mono font-bold text-primary">{visit.tokenDisplay}</span>
          <span className="truncate font-semibold text-foreground">{visit.patientName}</span>
          {soapDirty && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              {t('Unsaved changes')}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handleSaveSoap(false)}
            disabled={savingSoap}
            className="h-8 text-xs"
          >
            {t('Save Draft')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPrintOpen(true)}
            className="h-8 gap-1.5 text-xs"
          >
            <FlatPrinterReceiptIcon className="h-3.5 w-3.5" />
            {t('Print Rx')}
          </Button>
          {visit.status !== 'COMPLETED' && visit.status !== 'ADMITTED_TO_IPD' && (
            <Button
              size="sm"
              onClick={() => handleSaveSoap(true)}
              disabled={savingSoap}
              className="h-8 gap-1.5 text-xs"
            >
              <FlatCheckInIcon className="h-3.5 w-3.5" />
              {t('Complete Visit')}
            </Button>
          )}
        </div>
      </div>

      <OpdMedicalCertificateModal
        open={certOpen}
        onClose={() => setCertOpen(false)}
        visit={visit}
        consultation={detail.consultation}
        latestVital={latestVital}
      />

      <OpdPrescriptionPrint
        detail={detail}
        open={printOpen}
        onClose={() => setPrintOpen(false)}
      />
      {unsavedDialog}
    </OpdPageMotion>
  );
}
