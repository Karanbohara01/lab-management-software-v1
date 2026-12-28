import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  FlaskConical,
  History,
  Link2,
  MessageCircle,
  PenTool,
  Pill,
  Plus,
  Printer,
  Save,
  ScanLine,
  UserRound,
  Wand2,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { pharmacyApi } from '@/features/pharmacy/api';
import { PharmacyMedicinePicker } from '@/features/pharmacy/PharmacyMedicinePicker';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { testCatalogApi } from '@/features/catalog/api';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import {
  DentalConsentPrintModal,
  DentalPostOpPrintModal,
  DentalReceiptModal,
  DentalSummaryPrintModal,
} from './DentalPrintModal';
import { OdontogramChart, parseOdontogram, type OdontogramMap } from './OdontogramChart';
import { PeriodontalChart, parsePerioChart, type PerioChartMap } from './PeriodontalChart';
import {
  TreatmentPlanQuotePanel,
  parseTreatmentQuote,
  type TreatmentQuoteItem,
  type TreatmentQuoteState,
} from './TreatmentPlanQuotePanel';
import { DentalPhotoGalleryPanel } from './DentalPhotoGalleryPanel';
import {
  DENTAL_CLINICAL_TEMPLATES,
  DENTAL_LAB_BUNDLES,
  DENTAL_MEDICAL_ALERT_CHIPS,
  DENTAL_RX_DOSAGE_PRESETS,
  buildDentalWhatsAppCareMessage,
  buildDentalWhatsAppPostOpMessage,
  buildDentalWhatsAppUrl,
  computeDentalPackageSavings,
  type DentalClinicalTemplate,
  type DentalLabBundle,
} from './dentalPresets';
import type { DentalTreatment, DentalVisit } from './types';

type EmrTab = 'odontogram' | 'perio' | 'quote' | 'treatments' | 'imaging' | 'labs' | 'rx' | 'history';

const DENTAL_IMAGING_PRESETS = [
  { code: 'DENT-OPG', name: 'OPG (Orthopantomogram Panoramic X-Ray)', modality: 'XRAY', price: 1200 },
  { code: 'DENT-CBCT-QUAD', name: 'CBCT 3D Dental Scan (Single Arch / Quadrant)', modality: 'CT', price: 4500 },
  { code: 'DENT-CBCT-FULL', name: 'CBCT 3D Full Maxilla & Mandible', modality: 'CT', price: 7500 },
  { code: 'DENT-CEPH', name: 'Lateral Cephalogram (Orthodontic Analysis)', modality: 'XRAY', price: 1000 },
];

function isoDatePlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toggleAlertChip(current: string, chip: string): string {
  const parts = current
    .split(/,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
  const next = exists ? parts.filter((p) => p.toLowerCase() !== chip.toLowerCase()) : [...parts, chip];
  return next.join(', ');
}

export function DentalEmrPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const id = Number(visitId);
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canClinical = hasPermission(PERMISSIONS.DENTAL_CLINICAL);
  const canWrite = hasPermission(PERMISSIONS.DENTAL_WRITE) || canClinical;
  const canBill = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_BILLING);

  const [tab, setTab] = useState<EmrTab>('odontogram');
  const [pinXray, setPinXray] = useState(false);
  const [printSummaryOpen, setPrintSummaryOpen] = useState(false);
  const [printReceiptOpen, setPrintReceiptOpen] = useState(false);
  const [consentTreatment, setConsentTreatment] = useState<DentalTreatment | null>(null);
  const [postOpTreatment, setPostOpTreatment] = useState<DentalTreatment | null>(null);
  const [bookingNextId, setBookingNextId] = useState<number | null>(null);
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  const { data: detail, loading, error, refetch } = useQuery(
    () => (id ? dentalApi.visits.detail(id) : Promise.reject('Invalid visit ID')),
    [id],
  );

  usePageTitle(detail ? `${detail.visit.patientName} · Dental Odontogram` : t('Dental Odontogram'));

  // Clinical & Odontogram fields
  const [medicalAlerts, setMedicalAlerts] = useState('');
  const [oralHygieneStatus, setOralHygieneStatus] = useState('GOOD');
  const [occlusionType, setOcclusionType] = useState('CLASS_I');
  const [periodontalNotes, setPeriodontalNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [odontogram, setOdontogram] = useState<OdontogramMap>({});
  const [perioChart, setPerioChart] = useState<PerioChartMap>({});
  const [treatmentQuote, setTreatmentQuote] = useState<TreatmentQuoteState>({ items: [], patientApproved: false });
  const [schedulingQuote, setSchedulingQuote] = useState(false);
  const [orderingRadCode, setOrderingRadCode] = useState<string | null>(null);
  const [homeCareAdvice, setHomeCareAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [savingEmr, setSavingEmr] = useState(false);

  // Quick treatment booking
  const { data: catalog } = useQuery(() => dentalApi.catalog.list({ activeOnly: true }), []);
  const [procId, setProcId] = useState('');
  const [toothNumbers, setToothNumbers] = useState('');
  const [procDate, setProcDate] = useState(new Date().toISOString().slice(0, 10));
  const [procUsePackage, setProcUsePackage] = useState(false);
  const [bookingProc, setBookingProc] = useState(false);

  // Walk-in MRN linking
  const [selectedLinkPatient, setSelectedLinkPatient] = useState<PatientListItem | null>(null);
  const [linkingPatient, setLinkingPatient] = useState(false);

  // Pharmacy Rx & Lab Orders
  const [rxPickerValue, setRxPickerValue] = useState<number | ''>('');
  const [rxCart, setRxCart] = useState<
    { itemId: number; name: string; dosage: string; frequency: string; durationDays: number; quantityPrescribed: number }[]
  >([]);
  const [rxNotes, setRxNotes] = useState('');
  const [submittingRx, setSubmittingRx] = useState(false);

  const [labQuery, setLabQuery] = useState('');
  const [selectedTests, setSelectedTests] = useState<{ id: number; code: string; name: string; price: number }[]>([]);
  const [labNotes, setLabNotes] = useState('');
  const [orderingLab, setOrderingLab] = useState(false);

  const { data: medPage } = useQuery(
    () => (tab === 'rx' && canClinical ? pharmacyApi.items.list({ size: 200 }) : Promise.resolve(null)),
    [tab, canClinical],
  );

  const { data: labCatalogPage } = useQuery(
    () => (tab === 'rx' && canClinical ? testCatalogApi.list({ query: labQuery || undefined, activeOnly: true, size: 100 }) : Promise.resolve(null)),
    [tab, canClinical, labQuery],
  );

  const { data: fullLabCatalogPage } = useQuery(
    () => (tab === 'rx' && canClinical ? testCatalogApi.list({ activeOnly: true, size: 300 }) : Promise.resolve(null)),
    [tab, canClinical],
  );

  // Longitudinal dental history for returning patients
  const patientIdForHistory = detail?.visit.patientId ?? null;
  const { data: patientAllVisits } = useQuery(
    () => (patientIdForHistory ? dentalApi.visits.byPatient(patientIdForHistory).catch(() => []) : Promise.resolve([])),
    [patientIdForHistory],
  );
  const { data: patientAllTreatmentsPage } = useQuery(
    () =>
      patientIdForHistory && tab === 'history'
        ? dentalApi.treatments.list({ patientId: patientIdForHistory, size: 30 }).catch(() => null)
        : Promise.resolve(null),
    [patientIdForHistory, tab],
  );

  useEffect(() => {
    if (!detail?.visit) return;
    const v = detail.visit;
    setMedicalAlerts(v.medicalAlerts || '');
    setOralHygieneStatus(v.oralHygieneStatus || 'GOOD');
    setOcclusionType(v.occlusionType || 'CLASS_I');
    setPeriodontalNotes(v.periodontalNotes || '');
    setDiagnosis(v.diagnosis || '');
    setTreatmentPlan(v.treatmentPlan || '');
    setOdontogram(parseOdontogram(v.odontogramJson));
    setPerioChart(parsePerioChart(v.perioChartJson));
    setTreatmentQuote(parseTreatmentQuote(v.treatmentQuoteJson));
    setHomeCareAdvice(v.homeCareAdvice || 'Brush twice daily with soft-bristled brush & fluoridated toothpaste; floss nightly.');
    setFollowUpDate(v.followUpDate || '');
  }, [detail]);

  const selectedCatalogProc = useMemo(
    () => (catalog ?? []).find((c) => String(c.id) === procId) ?? null,
    [catalog, procId],
  );

  const procSavings = selectedCatalogProc
    ? computeDentalPackageSavings(selectedCatalogProc.unitPrice, selectedCatalogProc.defaultSessions, selectedCatalogProc.packagePrice)
    : null;

  const handleSaveEmr = async (markCompleted: boolean) => {
    if (!detail) return;
    setSavingEmr(true);
    try {
      await dentalApi.visits.saveEmr(detail.visit.id, {
        medicalAlerts: medicalAlerts || undefined,
        oralHygieneStatus: oralHygieneStatus || undefined,
        occlusionType: occlusionType || undefined,
        periodontalNotes: periodontalNotes || undefined,
        diagnosis: diagnosis || undefined,
        treatmentPlan: treatmentPlan || undefined,
        treatmentQuoteJson: JSON.stringify(treatmentQuote),
        odontogramJson: JSON.stringify(odontogram),
        perioChartJson: JSON.stringify(perioChart),
        homeCareAdvice: homeCareAdvice || undefined,
        followUpDate: followUpDate || null,
        status: markCompleted ? 'COMPLETED' : 'IN_CONSULTATION',
      });
      toast.success(markCompleted ? t('Dental consultation signed off') : t('Odontogram & Dental EMR saved'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save Dental EMR'));
    } finally {
      setSavingEmr(false);
    }
  };

  // Ctrl+S / Cmd+S shortcut on Odontogram tab
  useEffect(() => {
    if (tab !== 'odontogram' || !canClinical || !detail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!savingEmr) handleSaveEmr(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (loading && !detail) return <LoadingState label={t('Loading Dental EMR & Odontogram…')} />;
  if (error || !detail) return <ErrorState message={error || t('Visit not found')} onRetry={refetch} />;

  const { visit, treatments, prescriptions, labCases = [], photos = [] } = detail;

  const handleScheduleApprovedQuote = async (approvedItems: TreatmentQuoteItem[]) => {
    if (!visit.patientId) {
      toast.error(t('Link a registered patient MRN before scheduling quote treatments'));
      return;
    }
    setSchedulingQuote(true);
    try {
      for (const item of approvedItems) {
        await dentalApi.treatments.create({
          visitId: visit.id,
          patientId: visit.patientId,
          procedureId: item.procedureId ?? null,
          procedureName: item.procedureName,
          category: item.category,
          toothNumbers: item.toothNumbers || undefined,
          feeAmount: item.unitFee * item.qty,
          discountAmount: item.discount,
        });
      }
      const scheduledIds = new Set(approvedItems.map((i) => i.id));
      const updatedQuote: TreatmentQuoteState = {
        ...treatmentQuote,
        patientApproved: true,
        items: treatmentQuote.items.map((i) => (scheduledIds.has(i.id) ? { ...i, scheduled: true } : i)),
      };
      setTreatmentQuote(updatedQuote);
      await dentalApi.visits.saveEmr(visit.id, {
        treatmentQuoteJson: JSON.stringify(updatedQuote),
      });
      toast.success(t('Scheduled {n} approved treatment(s) from quote', { n: approvedItems.length }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to schedule approved items'));
    } finally {
      setSchedulingQuote(false);
    }
  };

  const handleOrderDentalRadiology = async (preset: (typeof DENTAL_IMAGING_PRESETS)[number]) => {
    setOrderingRadCode(preset.code);
    try {
      const created = await dentalApi.visits.orderRadiology(visit.id, {
        clinicalIndication: diagnosis || visit.chiefComplaint || 'Dental imaging evaluation',
        urgency: 'ROUTINE',
        items: [
          {
            procedureCode: preset.code,
            procedureName: preset.name,
            modalityCode: preset.modality,
            price: preset.price,
          },
        ],
      });
      toast.success(t('Radiology order {num} placed ({name})', { num: created.prescriptionNumber, name: preset.code }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not place dental radiology order'));
    } finally {
      setOrderingRadCode(null);
    }
  };

  const priorVisits = (patientAllVisits ?? []).filter((v) => v.id !== visit.id);

  const applyTemplate = (tpl: DentalClinicalTemplate) => {
    setActiveTemplateId(tpl.id);
    setOralHygieneStatus(tpl.oralHygieneStatus);
    setOcclusionType(tpl.occlusionType);
    setPeriodontalNotes(tpl.periodontalNotes);
    setDiagnosis(tpl.diagnosis);
    setTreatmentPlan(tpl.treatmentPlan);
    setHomeCareAdvice(tpl.homeCareAdvice);
    setFollowUpDate(isoDatePlusDays(tpl.followUpDays));
    toast.success(t('Loaded "{name}" clinical template', { name: tpl.label }));
  };

  const carryForwardFromVisit = (prev: DentalVisit) => {
    const prevChart = parseOdontogram(prev.odontogramJson);
    if (Object.keys(prevChart).length > 0) setOdontogram(prevChart);
    if (prev.medicalAlerts) setMedicalAlerts(prev.medicalAlerts);
    if (prev.oralHygieneStatus) setOralHygieneStatus(prev.oralHygieneStatus);
    if (prev.occlusionType) setOcclusionType(prev.occlusionType);
    if (prev.periodontalNotes) setPeriodontalNotes(prev.periodontalNotes);
    setTab('odontogram');
    toast.success(t('Carried forward Odontogram & Medical Alerts from {num}', { num: prev.visitNumber }));
  };

  const handleShareWhatsApp = () => {
    const draft: DentalVisit = {
      ...visit,
      diagnosis: diagnosis || visit.diagnosis,
      treatmentPlan: treatmentPlan || visit.treatmentPlan,
      homeCareAdvice: homeCareAdvice || visit.homeCareAdvice,
      followUpDate: followUpDate || visit.followUpDate,
    };
    window.open(buildDentalWhatsAppUrl(visit.patientPhone, buildDentalWhatsAppCareMessage(draft)), '_blank', 'noopener,noreferrer');
  };

  const handleBookTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procId || !visit.patientId) {
      toast.error(t('Registered patient MRN and procedure are required'));
      return;
    }
    setBookingProc(true);
    try {
      await dentalApi.treatments.create({
        visitId: visit.id,
        patientId: visit.patientId,
        procedureId: Number(procId),
        toothNumbers: toothNumbers || undefined,
        scheduledDate: procDate,
        usePackagePrice: procUsePackage,
      });
      toast.success(t('Dental treatment added to visit'));
      setProcId('');
      setToothNumbers('');
      setProcUsePackage(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule treatment'));
    } finally {
      setBookingProc(false);
    }
  };

  const handleBookNextVisit = async (s: DentalTreatment) => {
    setBookingNextId(s.id);
    try {
      const next = await dentalApi.treatments.bookNextSession(s.id);
      toast.success(t('Scheduled visit #{n}/{total}', { n: next.sessionIndex, total: next.totalSessions }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule next visit'));
    } finally {
      setBookingNextId(null);
    }
  };

  const handleLinkPatient = async () => {
    if (!selectedLinkPatient) return;
    setLinkingPatient(true);
    try {
      await dentalApi.visits.linkPatient(visit.id, selectedLinkPatient.id);
      toast.success(t('Walk-in visit linked to patient MRN'));
      setSelectedLinkPatient(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to link patient'));
    } finally {
      setLinkingPatient(false);
    }
  };

  const handleSubmitRx = async () => {
    if (rxCart.length === 0) return;
    setSubmittingRx(true);
    try {
      const created = await dentalApi.visits.createPrescription(visit.id, {
        diagnosis: diagnosis || visit.chiefComplaint || undefined,
        notes: rxNotes || undefined,
        items: rxCart.map((c) => ({
          itemId: c.itemId,
          dosage: c.dosage,
          frequency: c.frequency,
          durationDays: c.durationDays,
          quantityPrescribed: c.quantityPrescribed,
          unitType: 'UNIT',
        })),
      });
      toast.success(t('E-Prescription {num} sent to Pharmacy Queue', { num: created.prescriptionNumber }));
      setRxCart([]);
      setRxNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to send prescription'));
    } finally {
      setSubmittingRx(false);
    }
  };

  const applyLabBundle = (bundle: DentalLabBundle) => {
    const all = fullLabCatalogPage?.content ?? labCatalogPage?.content ?? [];
    if (all.length === 0) {
      toast.error(t('Lab catalog is still loading'));
      return;
    }
    const matched = all.filter((test) => {
      const hay = `${test.name} ${test.code}`.toLowerCase();
      return bundle.keywords.some((kw) => hay.includes(kw));
    });
    if (matched.length === 0) {
      toast.error(t('No matching tests found in your lab catalog for "{name}"', { name: bundle.label }));
      return;
    }
    setSelectedTests((prev) => {
      const ids = new Set(prev.map((x) => x.id));
      const added = matched
        .filter((m) => !ids.has(m.id))
        .slice(0, 6)
        .map((m) => ({ id: m.id, code: m.code, name: m.name, price: m.price }));
      return [...prev, ...added];
    });
    if (!labNotes.trim()) setLabNotes(bundle.indication);
    toast.success(t('Added matching {name} tests ({n})', { name: bundle.label, n: Math.min(matched.length, 6) }));
  };

  const handleOrderLab = async () => {
    if (selectedTests.length === 0) return;
    setOrderingLab(true);
    try {
      const created = await dentalApi.visits.orderLab(visit.id, {
        testIds: selectedTests.map((x) => x.id),
        priority: 'ROUTINE',
        clinicalNotes: labNotes || undefined,
        confirmOrder: true,
      });
      toast.success(t('Lab order {num} placed', { num: created.prescriptionNumber }));
      setSelectedTests([]);
      setLabNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not place lab order'));
    } finally {
      setOrderingLab(false);
    }
  };

  return (
    <>
      <DentalHeader
        title={`${visit.patientName} · ${visit.visitNumber}`}
        description={`${visit.doctorName} · ${visit.patientMrn || 'WALK-IN'}${visit.patientAgeGender ? ` · ${visit.patientAgeGender}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {visit.patientId && (
              <Link to={`/app/patients/${visit.patientId}`}>
                <Button variant="secondary" size="sm" title={t('Open Patient 360° Chart & Lab Results')}>
                  <UserRound className="h-4 w-4" aria-hidden />
                  {t('Patient 360°')}
                </Button>
              </Link>
            )}
            <Button variant="secondary" size="sm" onClick={handleShareWhatsApp} title={t('Share Dental Care Plan via WhatsApp')}>
              <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden />
              {t('WhatsApp Plan')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPrintReceiptOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Receipt')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPrintSummaryOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print Dental Summary')}
            </Button>
            <Link to="/app/dental">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t('Back to Queue')}
              </Button>
            </Link>
          </div>
        }
      />

      {/* Medical Alert Red Banner when Alerts Present */}
      {medicalAlerts.trim() && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden />
          <span>
            <strong>{t('MEDICAL ALERT')}:</strong> {medicalAlerts}
          </span>
        </div>
      )}

      {!visit.patientId && canWrite && (
        <Card className="mb-4 border-amber-500/35 bg-amber-500/5 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-amber-800 dark:text-amber-300">
                <Link2 className="h-4 w-4" aria-hidden />
                {t('Walk-in Visit (No Linked MRN)')}
              </div>
              <p className="text-xs text-muted">
                {t('Link this visit to a Master Patient Record (MRN) to enable Treatments, Lab Orders & IRD Tax Invoicing.')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:min-w-[360px]">
              {selectedLinkPatient ? (
                <div className="flex flex-1 items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-1.5 text-xs">
                  <span className="truncate font-semibold text-foreground">
                    {selectedLinkPatient.fullName} <span className="font-mono text-primary">({selectedLinkPatient.mrn})</span>
                  </span>
                  <button type="button" onClick={() => setSelectedLinkPatient(null)} className="text-muted hover:text-foreground">
                    {t('Change')}
                  </button>
                </div>
              ) : (
                <div className="min-w-[240px] flex-1">
                  <PatientPicker onSelect={(p) => setSelectedLinkPatient(p)} />
                </div>
              )}
              <Button size="sm" onClick={handleLinkPatient} loading={linkingPatient} disabled={!selectedLinkPatient}>
                {t('Link Patient')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Sticky Clinical Banner + Tabs */}
      <Card className="sticky top-14 z-10 mb-5 border-border/90 bg-surface/95 p-3.5 shadow-sm backdrop-blur-md">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-foreground">{visit.patientName}</span>
            {visit.patientMrn && <span className="font-mono text-primary">{visit.patientMrn}</span>}
            {visit.patientAgeGender && <span className="text-muted">· {visit.patientAgeGender}</span>}
            {visit.chairName && (
              <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                {visit.chairName}
              </span>
            )}
          </div>
          {medicalAlerts.trim() && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-3 w-3" aria-hidden />
              {medicalAlerts}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={visit.status === 'COMPLETED' ? 'success' : 'info'}>{visit.status.replace(/_/g, ' ')}</Badge>
            <Badge tone="neutral">{visit.visitType.replace(/_/g, ' ')}</Badge>
            <Badge tone={visit.paymentStatus === 'PAID' ? 'success' : 'danger'}>
              Fee {formatMoney(visit.consultationFee)} · {visit.paymentStatus}
            </Badge>
            {visit.invoiceId ? (
              <Link
                to={`/app/invoices/${visit.invoiceId}`}
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 hover:underline dark:bg-indigo-950/40 dark:text-indigo-300"
              >
                IRD {visit.invoiceNumber}
              </Link>
            ) : (
              canBill &&
              visit.patientId &&
              visit.consultationFee > 0 &&
              visit.status !== 'CANCELLED' && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={issuingInvoice}
                  onClick={async () => {
                    setIssuingInvoice(true);
                    try {
                      const updated = await dentalApi.visits.issueInvoice(visit.id);
                      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
                      refetch();
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
                    } finally {
                      setIssuingInvoice(false);
                    }
                  }}
                >
                  {t('Issue IRD Bill')}
                </Button>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'odontogram', label: t('Odontogram'), icon: FileText },
                { id: 'perio', label: `${t('Perio Chart')} (${Object.keys(perioChart).length})`, icon: Activity },
                { id: 'quote', label: `${t('Plan & Quote')} (${treatmentQuote.items.length})`, icon: ClipboardList },
                { id: 'treatments', label: `${t('Treatments')} (${treatments.length})`, icon: Plus },
                { id: 'imaging', label: `${t('Imaging')} (${photos.length})`, icon: Camera },
                { id: 'labs', label: `${t('Lab Cases')} (${labCases.length})`, icon: FlaskConical },
                { id: 'rx', label: `${t('Rx & Orders')} (${prescriptions.length})`, icon: Pill },
                { id: 'history', label: `${t('History')} (${priorVisits.length})`, icon: History },
              ] as const
            ).map((tItem) => {
              const Icon = tItem.icon;
              return (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setTab(tItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === tItem.id
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'border border-border bg-surface-muted/50 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {tItem.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {tab === 'odontogram' && (
        <div className="space-y-4">
          {/* Returning Patient Banner: 1-Click Carry-Forward Odontogram */}
          {canClinical && priorVisits.length > 0 && priorVisits[0] && (
            <Card className="border-indigo-500/25 bg-indigo-500/[0.04] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden />
                  <span className="font-semibold text-foreground">
                    {t('Returning patient · Last dental visit {date} ({num})', {
                      date: priorVisits[0].visitDate,
                      num: priorVisits[0].visitNumber,
                    })}
                  </span>
                  {priorVisits[0].diagnosis && <Badge tone="info">{priorVisits[0].diagnosis}</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => carryForwardFromVisit(priorVisits[0]!)}>
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    {t('Carry Forward Odontogram')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setTab('history')}>
                    {t('View All ({n})', { n: priorVisits.length })}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* 1-Click Dental Clinical Templates */}
          {canClinical && (
            <Card className="border-sky-500/20 bg-sky-500/[0.03] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                  <Wand2 className="h-3.5 w-3.5" aria-hidden />
                  {t('1-Click Dental Clinical Templates')}
                </div>
                <span className="text-[11px] text-muted">{t('Pre-fills perio notes, diagnosis, treatment plan & home care · Ctrl+S to save')}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DENTAL_CLINICAL_TEMPLATES.map((tpl) => {
                  const active = activeTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                          : 'border-border bg-surface text-foreground hover:border-sky-400 hover:bg-sky-500/5'
                      }`}
                    >
                      <span>{tpl.label}</span>
                      <span className={`rounded-full px-1.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-surface-muted text-muted'}`}>
                        {tpl.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title={t('Interactive Adult & Pediatric FDI Odontogram')}
              description={t('Use Quick Brush mode to mark multiple teeth rapidly, or click any tooth to edit surfaces & notes')}
              action={
                photos.length > 0 ? (
                  <Button
                    size="sm"
                    variant={pinXray ? 'primary' : 'secondary'}
                    onClick={() => setPinXray((v) => !v)}
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden />
                    {pinXray ? t('Hide X-Ray') : t('Pin X-Ray')} ({photos.length})
                  </Button>
                ) : undefined
              }
            />
            <CardBody>
              <div className={pinXray && photos.length > 0 ? 'grid gap-4 xl:grid-cols-12' : undefined}>
                <div className={pinXray && photos.length > 0 ? 'xl:col-span-8' : undefined}>
                  <OdontogramChart
                    value={odontogram}
                    onChange={setOdontogram}
                    readOnly={!canClinical}
                    onDraftPlan={
                      canClinical
                        ? (draft) => {
                            setTreatmentPlan((prev) => (prev.trim() ? `${prev.trim()}\n${draft}` : draft));
                            toast.success(t('Drafted treatment plan from charted teeth'));
                          }
                        : undefined
                    }
                  />
                </div>
                {pinXray && photos.length > 0 && (
                  <div className="xl:col-span-4 rounded-xl border border-border bg-surface-muted/30 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>{t('Pinned Radiographs & Photos')}</span>
                      <button
                        type="button"
                        onClick={() => setTab('imaging')}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        {t('Open Gallery')} →
                      </button>
                    </div>
                    <DentalPhotoGalleryPanel
                      visitId={visit.id}
                      patientId={visit.patientId}
                      photos={photos}
                      canEdit={false}
                      onUploaded={refetch}
                    />
                  </div>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Oral Examination & Treatment Plan')} />
            <CardBody className="space-y-4">
              {/* Medical Alerts + Quick Safety Chips */}
              <div className="space-y-2">
                <Input
                  label={t('Medical Alerts & Contraindications')}
                  value={medicalAlerts}
                  onChange={(e) => setMedicalAlerts(e.target.value)}
                  placeholder="Allergies, Warfarin, Diabetes, Bisphosphonates, Pregnancy"
                />
                <div className="flex flex-wrap gap-1">
                  {DENTAL_MEDICAL_ALERT_CHIPS.map((chip) => {
                    const active = medicalAlerts.toLowerCase().includes(chip.toLowerCase());
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setMedicalAlerts((prev) => toggleAlertChip(prev, chip))}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                          active
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-border bg-surface-muted/50 text-muted hover:border-rose-400 hover:text-foreground'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label={t('Oral Hygiene Status')}
                  value={oralHygieneStatus}
                  onChange={(e) => setOralHygieneStatus(e.target.value)}
                  options={tOpts([
                    { value: 'GOOD', label: 'Good' },
                    { value: 'FAIR', label: 'Fair (Mild Calculus)' },
                    { value: 'POOR', label: 'Poor (Heavy Calculus / Plaque)' },
                  ])}
                />
                <Select
                  label={t('Occlusion Classification')}
                  value={occlusionType}
                  onChange={(e) => setOcclusionType(e.target.value)}
                  options={tOpts([
                    { value: 'CLASS_I', label: 'Angle Class I (Normal)' },
                    { value: 'CLASS_II', label: 'Angle Class II' },
                    { value: 'CLASS_III', label: 'Angle Class III' },
                    { value: 'CROSSBITE', label: 'Crossbite / Open Bite' },
                  ])}
                />
              </div>
              <Input
                label={t('Periodontal / Gingival Notes')}
                value={periodontalNotes}
                onChange={(e) => setPeriodontalNotes(e.target.value)}
                placeholder="Bleeding on probing, pocket depths, mobility..."
              />
              <Input
                label={t('Clinical Diagnosis')}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g., Irreversible pulpitis #46, Generalized gingivitis"
              />
              <Textarea
                label={t('Planned Dental Procedures')}
                value={treatmentPlan}
                onChange={(e) => setTreatmentPlan(e.target.value)}
                rows={3}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={t('Home Care & Oral Hygiene Advice')}
                  value={homeCareAdvice}
                  onChange={(e) => setHomeCareAdvice(e.target.value)}
                />
                <div className="space-y-1.5">
                  <Input
                    label={t('Next Follow-up Date')}
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: '+3d', days: 3 },
                      { label: '+7d (Suture/RCT)', days: 7 },
                      { label: '+14d', days: 14 },
                      { label: '+1 mo (Ortho)', days: 28 },
                      { label: '+6 mo (Recall)', days: 180 },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => setFollowUpDate(isoDatePlusDays(opt.days))}
                        className="rounded-md border border-border bg-surface-muted/50 px-2 py-0.5 text-[10px] font-semibold text-muted hover:border-sky-400 hover:text-foreground"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {canClinical && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-[11px] text-muted">{t('Tip: Press Ctrl+S anytime to save odontogram & draft EMR')}</span>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" loading={savingEmr} onClick={() => handleSaveEmr(false)}>
                      <Save className="h-4 w-4" aria-hidden />
                      {t('Save Odontogram & EMR')}
                    </Button>
                    <Button loading={savingEmr} onClick={() => handleSaveEmr(true)}>
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      {t('Complete & Sign Consultation')}
                    </Button>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'treatments' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title={t('Linked Treatments, Ortho & Implants')} />
            <CardBody>
              {treatments.length === 0 ? (
                <p className="text-sm text-muted">{t('No treatments linked to this visit yet.')}</p>
              ) : (
                <div className="space-y-3">
                  {treatments.map((s) => {
                    const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                    return (
                      <div key={s.id} className="rounded-xl border border-border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-foreground">{s.procedureName}</div>
                            <div className="text-xs text-muted">
                              {s.sessionNumber} · {s.scheduledDate} {s.toothNumbers ? `· FDI #${s.toothNumbers}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status.replace('_', ' ')}</Badge>
                            <span className="font-mono text-xs font-semibold">{formatMoney(s.feeAmount)}</span>
                          </div>
                        </div>

                        {s.totalSessions > 1 && (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-sky-600 dark:text-sky-400">
                                {t('Visit {i} of {total}', { i: s.sessionIndex, total: s.totalSessions })}
                                {s.packageCode ? ` · ${s.packageCode}` : ''}
                              </span>
                              <span className="font-mono text-muted">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                              <div className="h-full rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                          <button
                            type="button"
                            onClick={() => setConsentTreatment(s)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              s.consentSigned
                                ? 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300'
                            }`}
                          >
                            <PenTool className="h-3 w-3" aria-hidden />
                            {s.consentSignedAt ? t('Digital Consent ✓') : s.consentSigned ? t('Consent ✓') : t('Sign Consent')}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button size="sm" variant="secondary" onClick={() => setPostOpTreatment(s)}>
                              <FileText className="h-3.5 w-3.5 text-sky-600" aria-hidden />
                              {t('Post-Op Sheet')}
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                window.open(
                                  buildDentalWhatsAppUrl(visit.patientPhone, buildDentalWhatsAppPostOpMessage(s)),
                                  '_blank',
                                  'noopener,noreferrer',
                                )
                              }
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                              {t('WhatsApp')}
                            </Button>
                            {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                              <Button size="sm" loading={bookingNextId === s.id} onClick={() => handleBookNextVisit(s)}>
                                <Plus className="h-3.5 w-3.5" aria-hidden />
                                {t('Book #{n}/{total}', { n: s.sessionIndex + 1, total: s.totalSessions })}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Schedule Treatment from Chair')} />
            <CardBody>
              {!visit.patientId ? (
                <p className="text-xs text-muted">{t('Link a registered patient MRN above first.')}</p>
              ) : (
                <form onSubmit={handleBookTreatment} className="space-y-3">
                  <Select
                    label={t('Dental Procedure')}
                    value={procId}
                    onChange={(e) => {
                      setProcId(e.target.value);
                      setProcUsePackage(false);
                    }}
                    options={[
                      { value: '', label: t('Choose…') },
                      ...(catalog ?? []).map((c) => ({ value: String(c.id), label: `${c.name} (${formatMoney(c.unitPrice)})` })),
                    ]}
                  />
                  {selectedCatalogProc && selectedCatalogProc.defaultSessions > 1 && (
                    <label className="flex items-start justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/5 p-2.5 text-xs">
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={procUsePackage}
                          onChange={(e) => setProcUsePackage(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-input text-sky-600"
                        />
                        <div>
                          <div className="font-semibold text-foreground">
                            {t('Book Full {n}-Visit Package', { n: selectedCatalogProc.defaultSessions })}
                          </div>
                          {procSavings && (
                            <span className="mt-0.5 inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {t('Save {pct}% ({amt})', { pct: procSavings.savedPercent, amt: formatMoney(procSavings.savedAmount) })}
                            </span>
                          )}
                        </div>
                      </div>
                      {selectedCatalogProc.packagePrice != null && (
                        <span className="shrink-0 font-mono font-bold text-sky-600 dark:text-sky-400">
                          {formatMoney(selectedCatalogProc.packagePrice)}
                        </span>
                      )}
                    </label>
                  )}
                  <Input
                    label={t('FDI Tooth #(s)')}
                    value={toothNumbers}
                    onChange={(e) => setToothNumbers(e.target.value)}
                    placeholder="e.g., 16, 46"
                  />
                  <Input label={t('Date')} type="date" value={procDate} onChange={(e) => setProcDate(e.target.value)} />
                  <Button type="submit" loading={bookingProc} className="w-full">
                    <Plus className="h-4 w-4" aria-hidden />
                    {t('Add Treatment')}
                  </Button>
                </form>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'rx' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader
                title={t('Dental Antibiotics, Analgesics & Mouthwash Rx')}
                description={t('Stock-aware picker · sends straight to Pharmacy Doctor Rx Queue')}
              />
              <CardBody className="space-y-3">
                {prescriptions
                  .filter((p) => p.linkType !== 'LAB_ORDER')
                  .map((rx) => (
                    <div key={rx.id} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                      <div className="font-mono font-semibold">{rx.prescriptionNumber}</div>
                      <div className="text-muted">{rx.summary}</div>
                    </div>
                  ))}
                {canClinical && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-foreground">{t('Add Dental Medication / Mouthwash')}</label>
                    <PharmacyMedicinePicker
                      medicines={medPage?.content ?? []}
                      value={rxPickerValue}
                      placeholder={t('Search Amoxicillin, Ketorolac, Metronidazole, Chlorhexidine, Pantoprazole…')}
                      onChange={(itemId, item) => {
                        setRxPickerValue('');
                        if (!itemId || !item) return;
                        setRxCart((prev) => [
                          ...prev,
                          {
                            itemId: item.id,
                            name: item.name,
                            dosage: '1 tablet three times daily after meals',
                            frequency: 'TDS',
                            durationDays: 5,
                            quantityPrescribed: 15,
                          },
                        ]);
                      }}
                    />
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('Rx Cart')} description={t('Tap a dental dosing preset to auto-fill dosage, days & qty')} />
              <CardBody className="space-y-3">
                {rxCart.length === 0 ? (
                  <p className="text-sm text-muted">{t('Select medicines from the left to build a dental prescription.')}</p>
                ) : (
                  <>
                    <div className="space-y-2">
                      {rxCart.map((c, idx) => (
                        <div key={`${c.itemId}-${idx}`} className="space-y-2 rounded-lg border border-border p-2.5 text-xs">
                          <div className="flex items-center justify-between font-semibold">
                            <span>{c.name}</span>
                            <button type="button" className="text-rose-600 hover:underline" onClick={() => setRxCart((p) => p.filter((_, i) => i !== idx))}>
                              {t('Remove')}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {DENTAL_RX_DOSAGE_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                  setRxCart((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            dosage: preset.dosage,
                                            frequency: preset.frequency,
                                            durationDays: preset.durationDays,
                                            quantityPrescribed: preset.qty,
                                          }
                                        : row,
                                    ),
                                  )
                                }
                                className="rounded-full border border-border bg-surface-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted hover:border-sky-400 hover:text-foreground"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <Input
                              label={t('Dosage')}
                              value={c.dosage}
                              onChange={(e) => setRxCart((p) => p.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))}
                            />
                            <Input
                              label={t('Days')}
                              type="number"
                              min="1"
                              value={String(c.durationDays)}
                              onChange={(e) => setRxCart((p) => p.map((x, i) => (i === idx ? { ...x, durationDays: Number(e.target.value) || 1 } : x)))}
                            />
                            <Input
                              label={t('Qty')}
                              type="number"
                              min="1"
                              value={String(c.quantityPrescribed)}
                              onChange={(e) => setRxCart((p) => p.map((x, i) => (i === idx ? { ...x, quantityPrescribed: Number(e.target.value) || 1 } : x)))}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <Input label={t('Rx Notes')} value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
                    <Button onClick={handleSubmitRx} loading={submittingRx} className="w-full">
                      <Pill className="h-4 w-4" aria-hidden />
                      {t('Send E-Prescription to Pharmacy')}
                    </Button>
                  </>
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader
              title={t('Pre-Op Blood, Coagulation & Biopsy Lab Orders')}
              description={t('Use 1-click Pre-Op Dental Panels or search tests directly from Pathology')}
            />
            <CardBody className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                {prescriptions
                  .filter((p) => p.linkType === 'LAB_ORDER')
                  .map((ord) => (
                    <div key={ord.id} className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs">
                      <div className="flex items-center justify-between font-mono font-semibold">
                        <span>{ord.prescriptionNumber}</span>
                        <Link to={`/app/orders/${ord.prescriptionId}`} className="text-sky-600 hover:underline">
                          {t('Open Order')}
                        </Link>
                      </div>
                      <div className="text-muted">{ord.summary}</div>
                    </div>
                  ))}
                {canClinical && visit.patientId && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {DENTAL_LAB_BUNDLES.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => applyLabBundle(b)}
                          className="rounded-lg border border-sky-500/25 bg-sky-500/[0.04] p-2.5 text-left transition-colors hover:border-sky-500 hover:bg-sky-500/10"
                        >
                          <div className="text-xs font-bold text-foreground">+ {b.label}</div>
                          <div className="mt-0.5 text-[10px] text-muted">{b.subtitle}</div>
                        </button>
                      ))}
                    </div>

                    <Input label={t('Search Lab Tests')} placeholder="CBC, PT/INR, HbA1c, Biopsy…" value={labQuery} onChange={(e) => setLabQuery(e.target.value)} />
                    <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                      {(labCatalogPage?.content ?? []).slice(0, 20).map((test) => {
                        const chosen = selectedTests.some((x) => x.id === test.id);
                        return (
                          <div key={test.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <div>
                              <div className="font-semibold text-foreground">{test.name}</div>
                              <div className="font-mono text-muted">
                                {test.code} · {formatMoney(test.price)}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={chosen ? 'ghost' : 'secondary'}
                              disabled={chosen}
                              onClick={() => setSelectedTests((prev) => [...prev, { id: test.id, code: test.code, name: test.name, price: test.price }])}
                            >
                              {chosen ? t('Added') : t('Add')}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-3">
                {selectedTests.length === 0 ? (
                  <p className="text-sm text-muted">
                    {t('Tap a Pre-Op Dental Panel or pick tests on the left to place a confirmed lab order.')}
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {selectedTests.map((tst) => (
                        <div key={tst.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5 text-xs">
                          <span>
                            <strong className="text-foreground">{tst.name}</strong>{' '}
                            <span className="font-mono text-muted">{tst.code}</span>
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-semibold">{formatMoney(tst.price)}</span>
                            <button type="button" className="text-rose-600 hover:underline" onClick={() => setSelectedTests((p) => p.filter((x) => x.id !== tst.id))}>
                              {t('Remove')}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-surface-muted/60 px-3 py-2 text-xs font-semibold">
                      <span className="text-muted">{t('Estimated Lab Total')}</span>
                      <span className="font-mono text-foreground">
                        {formatMoney(selectedTests.reduce((s, x) => s + (x.price || 0), 0))}
                      </span>
                    </div>
                    <Input label={t('Clinical Notes')} value={labNotes} onChange={(e) => setLabNotes(e.target.value)} />
                    <Button onClick={handleOrderLab} loading={orderingLab} className="w-full">
                      <FlaskConical className="h-4 w-4" aria-hidden />
                      {t('Confirm & Send Lab Order')}
                    </Button>
                  </>
                )}
              </div>
            </CardBody>
          </Card>

          {/* 1-Click Dental Radiology Ordering (OPG / CBCT / Ceph) */}
          <Card>
            <CardHeader
              title={t('1-Click Dental Radiology Orders (OPG / CBCT / Cephalogram)')}
              description={t('Dispatches imaging requests straight into the hospital Radiology Queue linked to this encounter')}
            />
            <CardBody className="space-y-3">
              {prescriptions.filter((p) => p.linkType === 'RADIOLOGY_ORDER').length > 0 && (
                <div className="space-y-2">
                  {prescriptions
                    .filter((p) => p.linkType === 'RADIOLOGY_ORDER')
                    .map((ord) => (
                      <div key={ord.id} className="flex items-center justify-between gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/5 px-3 py-2 text-xs">
                        <div>
                          <span className="font-mono font-semibold text-foreground">{ord.prescriptionNumber}</span>
                          <span className="ml-2 text-muted-foreground">{ord.summary}</span>
                        </div>
                        <Link to="/app/radiology" className="font-semibold text-primary hover:underline shrink-0">
                          {t('Radiology Queue')}
                        </Link>
                      </div>
                    ))}
                </div>
              )}

              {canClinical && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {DENTAL_IMAGING_PRESETS.map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      disabled={orderingRadCode === preset.code}
                      onClick={() => handleOrderDentalRadiology(preset)}
                      className="text-left rounded-xl border border-border bg-surface-muted/35 p-3 transition-all hover:border-primary/50 hover:bg-surface cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-primary">
                          <ScanLine className="h-3 w-3" /> {preset.modality}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-foreground tabular-nums">
                          {formatMoney(preset.price)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-foreground line-clamp-2">{preset.name}</p>
                      <p className="mt-1 text-[10px] font-medium text-primary">
                        {orderingRadCode === preset.code ? t('Ordering…') : `+ ${t('Order Now')}`}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'perio' && (
        <div className="space-y-4">
          <PeriodontalChart value={perioChart} onChange={setPerioChart} readOnly={!canClinical} />
          {canClinical && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => handleSaveEmr(false)} loading={savingEmr} className="gap-1.5">
                <Save className="h-3.5 w-3.5" />
                {t('Save Periodontal Chart')}
              </Button>
            </div>
          )}
        </div>
      )}

      {tab === 'quote' && (
        <div className="space-y-4">
          <TreatmentPlanQuotePanel
            visit={visit}
            catalog={catalog ?? []}
            value={treatmentQuote}
            onChange={setTreatmentQuote}
            canEdit={canClinical}
            onScheduleApproved={handleScheduleApprovedQuote}
            scheduling={schedulingQuote}
          />
          {canClinical && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => handleSaveEmr(false)} loading={savingEmr} className="gap-1.5">
                <Save className="h-3.5 w-3.5" />
                {t('Save Quote to Chart')}
              </Button>
            </div>
          )}
        </div>
      )}

      {tab === 'imaging' && (
        <DentalPhotoGalleryPanel
          visitId={visit.id}
          patientId={visit.patientId}
          photos={photos}
          canEdit={canWrite}
          onUploaded={refetch}
        />
      )}

      {tab === 'labs' && (
        <Card>
          <CardHeader
            title={t('Prosthetics & External Dental Lab Cases')}
            description={t('Crowns, bridges, dentures & aligners linked to this visit')}
            action={
              <Link to="/app/dental/labs">
                <Button size="sm" variant="primary" className="gap-1.5">
                  <FlaskConical className="h-3.5 w-3.5" />
                  {t('Open Full Lab Tracker')}
                </Button>
              </Link>
            }
          />
          <CardBody>
            {labCases.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t('No prosthetic lab cases linked to this visit yet. Open the Lab Tracker to create a crown, bridge, or aligner order.')}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {labCases.map((lc) => (
                  <div key={lc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                    <div>
                      <div className="font-mono font-bold text-foreground">
                        {lc.caseNumber} · {lc.material} {lc.prosthesisType.replace(/_/g, ' ')}
                        {lc.toothNumbers ? ` (#${lc.toothNumbers})` : ''}
                        {lc.shade ? ` · Shade ${lc.shade}` : ''}
                      </div>
                      <div className="text-muted-foreground">
                        {lc.labName} · {t('Due')} {lc.dueDate || '—'} · {formatMoney(lc.labCost)}
                      </div>
                    </div>
                    <Badge tone={lc.stage === 'SEATED' ? 'success' : lc.overdue ? 'danger' : 'info'}>
                      {lc.stage.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === 'history' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title={t('Previous Dental Visits ({n})', { n: priorVisits.length })}
              description={t('Carry forward previous FDI odontogram & medical alerts in 1 click')}
            />
            <CardBody>
              {priorVisits.length === 0 ? (
                <p className="text-sm text-muted">
                  {visit.patientId
                    ? t('This is the patient’s first recorded dental visit.')
                    : t('Link this walk-in visit to a patient MRN to view dental history.')}
                </p>
              ) : (
                <div className="space-y-3">
                  {priorVisits.map((pv) => {
                    const count = Object.keys(parseOdontogram(pv.odontogramJson)).length;
                    return (
                      <div key={pv.id} className="rounded-xl border border-border bg-surface-muted/20 p-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-primary">{pv.visitNumber}</span>
                              <span className="text-xs text-muted">· {pv.visitDate}</span>
                              <Badge tone={pv.status === 'COMPLETED' ? 'success' : 'info'}>{pv.status.replace(/_/g, ' ')}</Badge>
                              {count > 0 && <Badge tone="neutral">{count} teeth charted</Badge>}
                            </div>
                            <div className="mt-1 text-sm font-bold text-foreground">
                              {pv.diagnosis || pv.chiefComplaint || t('Dental Review')}
                            </div>
                            <div className="text-xs text-muted">{pv.doctorName}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {canClinical && (
                              <Button size="sm" variant="secondary" onClick={() => carryForwardFromVisit(pv)}>
                                <Copy className="h-3.5 w-3.5" aria-hidden />
                                {t('Carry Forward Chart')}
                              </Button>
                            )}
                            <Link to={`/app/dental/visit/${pv.id}`}>
                              <Button size="sm" variant="ghost">
                                {t('Open')}
                              </Button>
                            </Link>
                          </div>
                        </div>
                        {pv.treatmentPlan && (
                          <p className="mt-2 whitespace-pre-line rounded-lg bg-surface p-2 text-xs text-muted">{pv.treatmentPlan}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Past Dental Treatments')} description={t('All tooth-level & package procedures')} />
            <CardBody>
              {!patientAllTreatmentsPage || patientAllTreatmentsPage.content.length === 0 ? (
                <p className="text-sm text-muted">{t('No prior dental treatments recorded.')}</p>
              ) : (
                <div className="space-y-2.5">
                  {patientAllTreatmentsPage.content.map((pt) => (
                    <div key={pt.id} className="rounded-lg border border-border p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{pt.procedureName}</span>
                        <Badge tone={pt.status === 'COMPLETED' ? 'success' : 'info'}>
                          #{pt.sessionIndex}/{pt.totalSessions}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {pt.scheduledDate} {pt.toothNumbers ? `· FDI #${pt.toothNumbers}` : ''}
                      </div>
                      {pt.anesthesiaUsed && <div className="mt-1 text-[11px] text-muted">{t('LA')}: {pt.anesthesiaUsed}</div>}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      <DentalSummaryPrintModal open={printSummaryOpen} onClose={() => setPrintSummaryOpen(false)} detail={detail} />
      <DentalConsentPrintModal
        treatment={consentTreatment}
        onClose={() => setConsentTreatment(null)}
        onConsentSigned={() => refetch()}
      />
      <DentalPostOpPrintModal treatment={postOpTreatment} onClose={() => setPostOpTreatment(null)} />
      <DentalReceiptModal
        open={printReceiptOpen}
        onClose={() => setPrintReceiptOpen(false)}
        refNumber={visit.visitNumber}
        date={visit.visitDate}
        patientName={visit.patientName}
        patientMrn={visit.patientMrn}
        providerName={visit.doctorName}
        itemTitle={`Dental Consultation (${visit.visitType.replace(/_/g, ' ')})`}
        itemSubtitle={visit.diagnosis || visit.chiefComplaint}
        feeAmount={visit.consultationFee}
        paidAmount={visit.paidAmount}
        paymentStatus={visit.paymentStatus}
        paymentMethod={visit.paymentMethod}
      />
    </>
  );
}
