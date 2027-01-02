import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Camera,
  CheckCircle2,
  Copy,
  FileText,
  FlaskConical,
  History,
  Link2,
  MessageCircle,
  Moon,
  PenTool,
  Pill,
  Plus,
  Printer,
  Save,
  Sparkles,
  Sun,
  Upload,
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
import { dermatologyApi } from './api';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { DermatologyHeader } from './DermatologyHeader';
import { FitzpatrickFacePicker, NorwoodLudwigPicker, hasCsvValue, toggleCsvValue } from './DermInfographics';
import { DermPhotoCard } from './DermPhotoCard';
import { DermAftercarePrintModal, DermConsentPrintModal, DermReceiptModal, DermSummaryPrintModal } from './DermPrintModal';
import { DermScoringModal } from './DermScoringModal';
import { buildWhatsAppPostLaserMessage, buildWhatsAppSkincareMessage, buildWhatsAppUrl } from './dermScoring';
import type { DermSession, DermVisit } from './types';
import {
  DERM_CLINICAL_TEMPLATES,
  DERM_LAB_BUNDLES,
  EMPTY_AM_PM,
  FITZPATRICK_SCALE,
  LESION_LOCATION_CHIPS,
  LESION_MORPHOLOGY_CHIPS,
  TOPICAL_DOSAGE_PRESETS,
  computePackageSavings,
  formatAmPmRegimen,
  parseAmPmRegimen,
  type AmPmRegimen,
  type DermClinicalTemplate,
  type DermLabBundle,
} from './dermPresets';

type EmrTab = 'emr' | 'procedures' | 'photos' | 'rx' | 'history';

function isoDatePlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function DermatologyEmrPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const id = Number(visitId);
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canClinical = hasPermission(PERMISSIONS.DERMATOLOGY_CLINICAL);
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || canClinical;
  const canBill = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_BILLING);

  const [tab, setTab] = useState<EmrTab>('emr');
  const [printSummaryOpen, setPrintSummaryOpen] = useState(false);
  const [printReceiptOpen, setPrintReceiptOpen] = useState(false);
  const [scoringOpen, setScoringOpen] = useState(false);
  const [consentSession, setConsentSession] = useState<DermSession | null>(null);
  const [aftercareSession, setAftercareSession] = useState<DermSession | null>(null);
  const [bookingNextId, setBookingNextId] = useState<number | null>(null);
  const [issuingVisitInvoice, setIssuingVisitInvoice] = useState(false);

  const { data: detail, loading, error, refetch } = useQuery(
    () => (id ? dermatologyApi.visits.detail(id) : Promise.reject('Invalid visit ID')),
    [id],
  );

  usePageTitle(detail ? `${detail.visit.patientName} · Dermatology EMR` : t('Dermatology EMR'));

  // EMR fields
  const [fitzpatrickType, setFitzpatrickType] = useState('TYPE_IV');
  const [skinType, setSkinType] = useState('');
  const [hairScalpType, setHairScalpType] = useState('');
  const [lesionLocation, setLesionLocation] = useState('');
  const [lesionMorphology, setLesionMorphology] = useState('');
  const [dermoscopyFindings, setDermoscopyFindings] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [homeCareRegimen, setHomeCareRegimen] = useState('');
  const [amPm, setAmPm] = useState<AmPmRegimen>({ ...EMPTY_AM_PM });
  const [regimenMode, setRegimenMode] = useState<'structured' | 'freeform'>('structured');
  const [sunscreenAdvice, setSunscreenAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [savingEmr, setSavingEmr] = useState(false);

  // Quick laser booking state
  const { data: catalog } = useQuery(() => dermatologyApi.catalog.list({ activeOnly: true }), []);
  const [procId, setProcId] = useState('');
  const [procArea, setProcArea] = useState('');
  const [procDate, setProcDate] = useState(new Date().toISOString().slice(0, 10));
  const [procUsePackage, setProcUsePackage] = useState(false);
  const [bookingProc, setBookingProc] = useState(false);

  // Photo upload & comparison state
  const [photoPhase, setPhotoPhase] = useState('BEFORE');
  const [photoArea, setPhotoArea] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [compareBeforeId, setCompareBeforeId] = useState<string>('');
  const [compareAfterId, setCompareAfterId] = useState<string>('');

  // Rx state
  const [rxPickerValue, setRxPickerValue] = useState<number | ''>('');
  const [rxCart, setRxCart] = useState<
    { itemId: number; name: string; dosage: string; frequency: string; durationDays: number; quantityPrescribed: number }[]
  >([]);
  const [rxNotes, setRxNotes] = useState('');
  const [submittingRx, setSubmittingRx] = useState(false);
  const { data: medPage } = useQuery(
    () => (tab === 'rx' ? pharmacyApi.items.list({ size: 200 }) : Promise.resolve(null)),
    [tab],
  );

  // Walk-in linking state
  const [selectedLinkPatient, setSelectedLinkPatient] = useState<PatientListItem | null>(null);
  const [linkingPatient, setLinkingPatient] = useState(false);

  // Lab order state
  const [labQuery, setLabQuery] = useState('');
  const [selectedTests, setSelectedTests] = useState<{ id: number; name: string; code: string; price: number }[]>([]);
  const [labNotes, setLabNotes] = useState('');
  const [orderingLab, setOrderingLab] = useState(false);
  const { data: labCatalogPage } = useQuery(
    () => (tab === 'rx' ? testCatalogApi.list({ query: labQuery || undefined, activeOnly: true, size: 100 }) : Promise.resolve(null)),
    [tab, labQuery],
  );
  // Full active lab catalog for 1-click Derm Lab Bundles matching
  const { data: fullLabCatalogPage } = useQuery(
    () => (tab === 'rx' ? testCatalogApi.list({ activeOnly: true, size: 300 }) : Promise.resolve(null)),
    [tab],
  );

  // Longitudinal patient history across visits (visits, all photos for baseline vs latest slider, all laser sessions)
  const patientIdForHistory = detail?.visit.patientId ?? null;
  const { data: patientAllVisits } = useQuery(
    () => (patientIdForHistory ? dermatologyApi.visits.byPatient(patientIdForHistory).catch(() => []) : Promise.resolve([])),
    [patientIdForHistory],
  );
  const { data: patientAllPhotos, refetch: refetchPatientPhotos } = useQuery(
    () => (patientIdForHistory ? dermatologyApi.photos.list({ patientId: patientIdForHistory }).catch(() => []) : Promise.resolve([])),
    [patientIdForHistory],
  );
  const { data: patientAllSessionsPage } = useQuery(
    () =>
      patientIdForHistory && tab === 'history'
        ? dermatologyApi.sessions.list({ patientId: patientIdForHistory, size: 30 }).catch(() => null)
        : Promise.resolve(null),
    [patientIdForHistory, tab],
  );

  useEffect(() => {
    if (!detail) return;
    const v = detail.visit;
    setFitzpatrickType(v.fitzpatrickType || 'TYPE_IV');
    setSkinType(v.skinType || 'COMBINATION');
    setHairScalpType(v.hairScalpType || '');
    setLesionLocation(v.lesionLocation || '');
    setLesionMorphology(v.lesionMorphology || '');
    setDermoscopyFindings(v.dermoscopyFindings || '');
    setDiagnosis(v.diagnosis || '');
    setTreatmentPlan(v.treatmentPlan || '');
    const rawRegimen = v.homeCareRegimen || '';
    setHomeCareRegimen(rawRegimen);
    setAmPm(parseAmPmRegimen(rawRegimen));
    setSunscreenAdvice(v.sunscreenAdvice || 'Broad-spectrum SPF 50+ PA++++ every 3 hours indoors & outdoors');
    setFollowUpDate(v.followUpDate || '');
  }, [detail]);

  // Local preview URL cleanup for photo capture
  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const effectiveRegimen = useMemo(
    () => (regimenMode === 'structured' ? formatAmPmRegimen(amPm) : homeCareRegimen),
    [regimenMode, amPm, homeCareRegimen],
  );

  const selectedFitz = useMemo(
    () => FITZPATRICK_SCALE.find((f) => f.value === fitzpatrickType) ?? null,
    [fitzpatrickType],
  );

  const selectedCatalogProc = useMemo(
    () => (catalog ?? []).find((c) => String(c.id) === procId) ?? null,
    [catalog, procId],
  );

  const handleSaveEmr = async (markCompleted: boolean) => {
    if (!detail) return;
    setSavingEmr(true);
    try {
      await dermatologyApi.visits.saveEmr(detail.visit.id, {
        fitzpatrickType: fitzpatrickType || undefined,
        skinType: skinType || undefined,
        hairScalpType: hairScalpType || undefined,
        lesionLocation: lesionLocation || undefined,
        lesionMorphology: lesionMorphology || undefined,
        dermoscopyFindings: dermoscopyFindings || undefined,
        diagnosis: diagnosis || undefined,
        treatmentPlan: treatmentPlan || undefined,
        homeCareRegimen: effectiveRegimen || undefined,
        sunscreenAdvice: sunscreenAdvice || undefined,
        followUpDate: followUpDate || null,
        status: markCompleted ? 'COMPLETED' : 'IN_CONSULTATION',
      });
      toast.success(markCompleted ? t('Dermatology consultation signed off') : t('Skin & Hair EMR saved'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save EMR'));
    } finally {
      setSavingEmr(false);
    }
  };

  // Ctrl+S / Cmd+S keyboard shortcut on EMR tab
  useEffect(() => {
    if (tab !== 'emr' || !canClinical || !detail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!savingEmr) handleSaveEmr(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Longitudinal comparison photos: combines patient's full photo timeline (Visit #1 BEFORE vs Visit #4 AFTER!)
  const mergedPatientPhotos = useMemo(() => {
    const visitPhotos = detail?.photos ?? [];
    const map = new Map<number, (typeof visitPhotos)[number]>();
    for (const p of patientAllPhotos ?? []) map.set(p.id, p);
    for (const p of visitPhotos) map.set(p.id, p);
    return Array.from(map.values()).sort((a, b) => {
      const cmp = (a.takenDate || '').localeCompare(b.takenDate || '');
      return cmp !== 0 ? cmp : a.id - b.id;
    });
  }, [patientAllPhotos, detail?.photos]);

  const priorVisits = useMemo(
    () => (patientAllVisits ?? []).filter((v) => v.id !== detail?.visit.id),
    [patientAllVisits, detail?.visit.id],
  );

  if (loading && !detail) return <LoadingState label={t('Loading Dermatology EMR…')} />;
  if (error || !detail) return <ErrorState message={error || t('Visit not found')} onRetry={refetch} />;

  const { visit, sessions, prescriptions } = detail;

  const applyTemplate = (tpl: DermClinicalTemplate) => {
    setActiveTemplateId(tpl.id);
    setSkinType(tpl.skinType);
    if (tpl.hairScalpType) setHairScalpType(tpl.hairScalpType);
    setLesionLocation(tpl.lesionLocation);
    setLesionMorphology(tpl.lesionMorphology);
    setDermoscopyFindings(tpl.dermoscopyFindings);
    setDiagnosis(tpl.diagnosis);
    setTreatmentPlan(tpl.treatmentPlan);
    setAmPm({ ...tpl.amPm });
    setHomeCareRegimen(formatAmPmRegimen(tpl.amPm));
    setRegimenMode('structured');
    setSunscreenAdvice(tpl.sunscreenAdvice);
    setFollowUpDate(isoDatePlusDays(tpl.followUpDays));
    toast.success(t('Loaded "{name}" template — customize & save', { name: tpl.label }));
  };

  const updateAmPmField = (field: keyof AmPmRegimen, value: string) => {
    setAmPm((prev) => {
      const next = { ...prev, [field]: value };
      setHomeCareRegimen(formatAmPmRegimen(next));
      return next;
    });
  };

  const handleBookProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procId || !visit.patientId) {
      toast.error(t('Registered patient and procedure are required'));
      return;
    }
    setBookingProc(true);
    try {
      await dermatologyApi.sessions.create({
        visitId: visit.id,
        patientId: visit.patientId,
        procedureId: Number(procId),
        bodyArea: procArea || undefined,
        scheduledDate: procDate,
        usePackagePrice: procUsePackage,
      });
      toast.success(t('Laser / aesthetic session added to visit'));
      setProcId('');
      setProcArea('');
      setProcUsePackage(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule procedure'));
    } finally {
      setBookingProc(false);
    }
  };

  const handleUploadPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit.patientId || !photoFile) {
      toast.error(t('Patient record and image file required'));
      return;
    }
    setUploadingPhoto(true);
    try {
      await dermatologyApi.photos.upload({
        patientId: visit.patientId,
        visitId: visit.id,
        phase: photoPhase,
        bodyArea: photoArea || undefined,
        caption: photoCaption || undefined,
        file: photoFile,
      });
      toast.success(t('Clinical photo saved'));
      setPhotoFile(null);
      setPhotoCaption('');
      refetch();
      refetchPatientPhotos();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Upload failed'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmitRx = async () => {
    if (rxCart.length === 0) return;
    setSubmittingRx(true);
    try {
      const created = await dermatologyApi.visits.createPrescription(visit.id, {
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

  const handleLinkPatient = async () => {
    if (!selectedLinkPatient) return;
    setLinkingPatient(true);
    try {
      await dermatologyApi.visits.linkPatient(visit.id, selectedLinkPatient.id);
      toast.success(t('Walk-in visit linked to registered patient MRN'));
      setSelectedLinkPatient(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to link patient'));
    } finally {
      setLinkingPatient(false);
    }
  };

  const applyLabBundle = (bundle: DermLabBundle) => {
    const allTests = fullLabCatalogPage?.content ?? labCatalogPage?.content ?? [];
    if (allTests.length === 0) {
      toast.error(t('Lab catalog is still loading'));
      return;
    }
    const matched = allTests.filter((test) => {
      const hay = `${test.name} ${test.code}`.toLowerCase();
      return bundle.keywords.some((kw) => hay.includes(kw));
    });

    if (matched.length === 0) {
      toast.error(t('No matching tests found in your lab catalog for "{name}"', { name: bundle.label }));
      return;
    }

    setSelectedTests((prev) => {
      const existingIds = new Set(prev.map((x) => x.id));
      const toAdd = matched
        .filter((m) => !existingIds.has(m.id))
        .slice(0, 6)
        .map((m) => ({ id: m.id, name: m.name, code: m.code, price: m.price }));
      return [...prev, ...toAdd];
    });
    if (!labNotes.trim()) {
      setLabNotes(bundle.indication);
    }
    toast.success(t('Added matching {name} tests ({n})', { name: bundle.label, n: Math.min(matched.length, 6) }));
  };

  const handleOrderLab = async () => {
    if (selectedTests.length === 0) return;
    setOrderingLab(true);
    try {
      const created = await dermatologyApi.visits.orderLab(visit.id, {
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

  const copyFromPriorVisit = (prev: DermVisit) => {
    if (prev.fitzpatrickType) setFitzpatrickType(prev.fitzpatrickType);
    if (prev.skinType) setSkinType(prev.skinType);
    if (prev.hairScalpType) setHairScalpType(prev.hairScalpType);
    if (prev.lesionLocation) setLesionLocation(prev.lesionLocation);
    if (prev.lesionMorphology) setLesionMorphology(prev.lesionMorphology);
    if (prev.dermoscopyFindings) setDermoscopyFindings(prev.dermoscopyFindings);
    if (prev.diagnosis) setDiagnosis(prev.diagnosis);
    if (prev.treatmentPlan) setTreatmentPlan(prev.treatmentPlan);
    if (prev.homeCareRegimen) {
      setHomeCareRegimen(prev.homeCareRegimen);
      setAmPm(parseAmPmRegimen(prev.homeCareRegimen));
    }
    if (prev.sunscreenAdvice) setSunscreenAdvice(prev.sunscreenAdvice);
    setTab('emr');
    toast.success(t('Copied clinical notes & AM/PM skincare from {num}', { num: prev.visitNumber }));
  };

  const handleShareWhatsApp = () => {
    const draftVisit: DermVisit = {
      ...visit,
      diagnosis: diagnosis || visit.diagnosis,
      treatmentPlan: treatmentPlan || visit.treatmentPlan,
      homeCareRegimen: effectiveRegimen || visit.homeCareRegimen,
      sunscreenAdvice: sunscreenAdvice || visit.sunscreenAdvice,
      followUpDate: followUpDate || visit.followUpDate,
    };
    const msg = buildWhatsAppSkincareMessage(draftVisit);
    window.open(buildWhatsAppUrl(visit.patientPhone, msg), '_blank', 'noopener,noreferrer');
  };

  const handleBookNextSession = async (s: DermSession) => {
    setBookingNextId(s.id);
    try {
      const created = await dermatologyApi.sessions.bookNextSession(s.id);
      toast.success(
        t('Booked session {idx}/{total} ({num})', {
          idx: created.sessionIndex,
          total: created.totalSessions,
          num: created.sessionNumber,
        }),
      );
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule next package session'));
    } finally {
      setBookingNextId(null);
    }
  };

  const chronologicalPhotos = mergedPatientPhotos;
  const defaultBefore = chronologicalPhotos.find((p) => p.phase === 'BEFORE') ?? chronologicalPhotos[0];
  const defaultAfter =
    [...chronologicalPhotos].reverse().find((p) => (p.phase === 'AFTER' || p.phase === 'FOLLOW_UP') && p.id !== defaultBefore?.id) ??
    [...chronologicalPhotos].reverse().find((p) => p.id !== defaultBefore?.id);

  const activeBefore = chronologicalPhotos.find((p) => String(p.id) === compareBeforeId) ?? defaultBefore;
  const activeAfter = chronologicalPhotos.find((p) => String(p.id) === compareAfterId) ?? defaultAfter;

  const procSavings = selectedCatalogProc
    ? computePackageSavings(selectedCatalogProc.unitPrice, selectedCatalogProc.defaultSessions, selectedCatalogProc.packagePrice)
    : null;

  return (
    <>
      <DermatologyHeader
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
            <Button variant="secondary" size="sm" onClick={handleShareWhatsApp} title={t('Send AM/PM skincare & follow-up plan via WhatsApp')}>
              <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden />
              {t('WhatsApp Regimen')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPrintReceiptOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Receipt')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPrintSummaryOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print Summary & Regimen')}
            </Button>
            <Link to="/app/dermatology">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t('Back to Queue')}
              </Button>
            </Link>
          </div>
        }
      />

      {/* Walk-in MRN Linking Banner */}
      {!visit.patientId && canWrite && (
        <Card className="mb-4 border-amber-500/35 bg-amber-500/5 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-amber-800 dark:text-amber-300">
                <Link2 className="h-4 w-4" aria-hidden />
                {t('Walk-in Visit (No Linked MRN)')}
              </div>
              <p className="text-xs text-muted">
                {t('Link this visit to a Master Patient Record (MRN) to enable 1-click Lab Orders, Laser Sessions & Clinical Photo History.')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:min-w-[360px]">
              {selectedLinkPatient ? (
                <div className="flex flex-1 items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-1.5 text-xs">
                  <span className="truncate font-semibold text-foreground">
                    {selectedLinkPatient.fullName}{' '}
                    <span className="font-mono text-primary">({selectedLinkPatient.mrn})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedLinkPatient(null)}
                    className="text-muted hover:text-foreground"
                  >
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

      {/* Patient Clinical Banner + Tab Bar */}
      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={visit.status === 'COMPLETED' ? 'success' : 'info'}>{visit.status.replace(/_/g, ' ')}</Badge>
            <Badge tone="neutral">{visit.visitType.replace('_', ' ')}</Badge>
            {visit.fitzpatrickType && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted/60 px-2.5 py-0.5 text-xs font-semibold text-foreground">
                <span
                  className="h-3 w-3 rounded-full border border-black/15"
                  style={{ backgroundColor: selectedFitz?.swatch ?? '#c88d61' }}
                />
                Fitzpatrick {visit.fitzpatrickType.replace('TYPE_', '')}
              </span>
            )}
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
                  loading={issuingVisitInvoice}
                  onClick={async () => {
                    setIssuingVisitInvoice(true);
                    try {
                      const updated = await dermatologyApi.visits.issueInvoice(visit.id);
                      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
                      refetch();
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
                    } finally {
                      setIssuingVisitInvoice(false);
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
                { id: 'emr', label: t('Skin & Hair EMR'), icon: FileText },
                { id: 'procedures', label: `${t('Laser & Procedures')} (${sessions.length})`, icon: Sparkles },
                { id: 'photos', label: `${t('Before / After Photos')} (${mergedPatientPhotos.length})`, icon: Upload },
                { id: 'rx', label: `${t('Rx & Lab Orders')} (${prescriptions.length})`, icon: Pill },
                { id: 'history', label: `${t('Prior History')} (${priorVisits.length})`, icon: History },
              ] as const
            ).map((tItem) => {
              const Icon = tItem.icon;
              return (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setTab(tItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    tab === tItem.id
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'border border-border bg-surface-muted/50 text-muted hover:text-foreground'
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

      {tab === 'emr' && (
        <div className="space-y-4">
          {/* Returning Patient Banner: 1-Click Copy Prior EMR */}
          {canClinical && priorVisits.length > 0 && priorVisits[0] && (
            <Card className="border-indigo-500/25 bg-indigo-500/[0.04] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden />
                  <span className="font-semibold text-foreground">
                    {t('Returning patient · Last visit {date} ({num})', {
                      date: priorVisits[0].visitDate,
                      num: priorVisits[0].visitNumber,
                    })}
                  </span>
                  {priorVisits[0].diagnosis && (
                    <Badge tone="info">{priorVisits[0].diagnosis}</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => copyFromPriorVisit(priorVisits[0]!)}>
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    {t('Copy Prior EMR & Regimen')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setTab('history')}>
                    {t('View All ({n})', { n: priorVisits.length })}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* 1-Click Dermatology Clinical Templates */}
          {canClinical && (
            <Card className="border-rose-500/20 bg-rose-500/[0.03] p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                  <Wand2 className="h-3.5 w-3.5" aria-hidden />
                  {t('1-Click Clinical Dermatology Templates')}
                </div>
                <span className="text-[11px] text-muted">
                  {t('Pre-fills morphology, dermoscopy, diagnosis, AM/PM skincare & follow-up · Ctrl+S to save')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DERM_CLINICAL_TEMPLATES.map((tpl) => {
                  const active = activeTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                          : 'border-border bg-surface text-foreground hover:border-rose-400 hover:bg-rose-500/5'
                      }`}
                    >
                      <span>{tpl.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-medium ${
                          active ? 'bg-white/20 text-white' : 'bg-surface-muted text-muted'
                        }`}
                      >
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
              title={t('Clinical Dermatology Examination & Skincare Plan')}
              description={t('Document Fitzpatrick phototype, lesion morphology, dermoscopy findings, and AM/PM home-care regimen.')}
            />
            <CardBody className="space-y-5">
              {/* Visual Fitzpatrick I-VI Phototype Face Picker */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-foreground">{t('Fitzpatrick Skin Phototype (I–VI)')}</label>
                    {fitzpatrickType && (
                      <button
                        type="button"
                        onClick={() => setFitzpatrickType('')}
                        className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-muted hover:text-foreground transition-colors"
                      >
                        {t('Clear')}
                      </button>
                    )}
                  </div>
                  {selectedFitz?.pihRisk === 'HIGH' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-3 w-3" aria-hidden />
                      {t('Elevated PIH Risk · Prefer 1064nm / conservative laser fluence')}
                    </span>
                  )}
                </div>
                <FitzpatrickFacePicker
                  options={FITZPATRICK_SCALE}
                  value={fitzpatrickType}
                  onChange={setFitzpatrickType}
                />
                {selectedFitz && (
                  <div className="rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-[11px] text-muted">
                    <strong className="text-foreground">Selected: Type {selectedFitz.shortLabel}</strong>
                    {' · '}
                    {selectedFitz.pihRisk === 'HIGH'
                      ? t('High PIH risk — prefer Nd:YAG 1064nm, conservative fluence, strict SPF 50+ counseling.')
                      : t('Lower PIH risk — standard wavelength and test-spot protocol apply.')}
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label={t('Skin Type')}
                  value={skinType}
                  onChange={(e) => setSkinType(e.target.value)}
                  options={tOpts([
                    { value: 'NORMAL', label: 'Normal' },
                    { value: 'DRY', label: 'Dry / Barrier-compromised' },
                    { value: 'OILY', label: 'Oily / Seborrheic' },
                    { value: 'COMBINATION', label: 'Combination' },
                    { value: 'SENSITIVE', label: 'Sensitive / Rosacea-prone' },
                    { value: 'ACNE_PRONE', label: 'Acne-prone' },
                  ])}
                />
                <div className="space-y-2 sm:col-span-2">
                  <div className="flex items-end justify-between gap-2">
                    <div className="flex-1">
                      <Input
                        label={t('Hair & Scalp Assessment')}
                        value={hairScalpType}
                        onChange={(e) => setHairScalpType(e.target.value)}
                        placeholder="Norwood III / Ludwig II / Seborrheic scalp"
                      />
                    </div>
                    {hairScalpType.trim() && (
                      <button
                        type="button"
                        onClick={() => setHairScalpType('')}
                        className="mb-1 rounded-lg border border-border bg-surface-muted px-2.5 py-2 text-xs font-medium text-muted hover:text-foreground transition-colors"
                      >
                        {t('Clear')}
                      </button>
                    )}
                  </div>
                  <NorwoodLudwigPicker
                    value={hairScalpType}
                    onToggle={(stage) => setHairScalpType((prev) => toggleCsvValue(prev, stage.id))}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Input
                    label={t('Anatomical Location / Distribution')}
                    value={lesionLocation}
                    onChange={(e) => setLesionLocation(e.target.value)}
                    placeholder="Bilateral malar cheeks, forehead, chin / frontal scalp"
                  />
                  <div className="flex flex-wrap gap-1">
                    {LESION_LOCATION_CHIPS.map((chip) => {
                      const active = hasCsvValue(lesionLocation, chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setLesionLocation((prev) => toggleCsvValue(prev, chip))}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            active
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border bg-surface-muted/50 text-muted hover:border-primary/40 hover:text-foreground'
                          }`}
                        >
                          {active ? `× ${chip}` : `+ ${chip}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Input
                    label={t('Primary & Secondary Lesion Morphology')}
                    value={lesionMorphology}
                    onChange={(e) => setLesionMorphology(e.target.value)}
                    placeholder="Symmetric hyperpigmented macules / closed comedones & papules"
                  />
                  <div className="flex flex-wrap gap-1">
                    {LESION_MORPHOLOGY_CHIPS.slice(0, 6).map((chip) => {
                      const active = hasCsvValue(lesionMorphology, chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setLesionMorphology((prev) => toggleCsvValue(prev, chip))}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            active
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border bg-surface-muted/50 text-muted hover:border-primary/40 hover:text-foreground'
                          }`}
                        >
                          {active ? `× ${chip}` : `+ ${chip}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-foreground">
                    {t("Dermoscopy / Wood's Lamp / Trichoscopy Findings")}
                  </label>
                  {canClinical && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => setScoringOpen(true)}>
                      <Calculator className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                      {t('GAGS / mMASI / Itch Score')}
                    </Button>
                  )}
                </div>
                <Textarea
                  value={dermoscopyFindings}
                  onChange={(e) => setDermoscopyFindings(e.target.value)}
                  rows={2}
                  placeholder="Accentuation under Wood's lamp indicating epidermal melasma; follicular miniaturization >20%..."
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label={t('Clinical Diagnosis')}
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="Epidermal Melasma + Post-Inflammatory Hyperpigmentation"
                />
                <Textarea
                  label={t('In-Clinic Procedure & Laser Treatment Plan')}
                  value={treatmentPlan}
                  onChange={(e) => setTreatmentPlan(e.target.value)}
                  rows={2}
                  placeholder="4 sessions Q-Switched Nd:YAG 1064nm toning at 3-week intervals + Glycolic 35% peel"
                />
              </div>

              {/* Structured AM / PM Skincare Regimen Builder */}
              <div className="space-y-3 rounded-xl border border-border bg-surface-muted/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-foreground">
                      {t('AM / PM Home-Care Skincare Regimen')}
                    </div>
                    <p className="text-[11px] text-muted">
                      {t('Prints cleanly as a structured morning & evening routine on the patient takeaway summary.')}
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAmPm(parseAmPmRegimen(homeCareRegimen));
                        setRegimenMode('structured');
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        regimenMode === 'structured' ? 'bg-rose-600 text-white' : 'text-muted hover:text-foreground'
                      }`}
                    >
                      {t('AM / PM Builder')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHomeCareRegimen(formatAmPmRegimen(amPm));
                        setRegimenMode('freeform');
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        regimenMode === 'freeform' ? 'bg-rose-600 text-white' : 'text-muted hover:text-foreground'
                      }`}
                    >
                      {t('Plain Text')}
                    </button>
                  </div>
                </div>

                {regimenMode === 'structured' ? (
                  <div className="space-y-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                          <Sun className="h-3.5 w-3.5" aria-hidden />
                          {t('AM · Morning Routine')}
                        </div>
                        <Input
                          label={t('1. Morning Cleanser')}
                          value={amPm.amCleanser}
                          onChange={(e) => updateAmPmField('amCleanser', e.target.value)}
                          placeholder="Gentle pH-balanced cleanser"
                        />
                        <Input
                          label={t('2. Serum / Active')}
                          value={amPm.amSerum}
                          onChange={(e) => updateAmPmField('amSerum', e.target.value)}
                          placeholder="Vitamin C 15% / Niacinamide 5%"
                        />
                        <Input
                          label={t('3. Moisturizer')}
                          value={amPm.amMoisturizer}
                          onChange={(e) => updateAmPmField('amMoisturizer', e.target.value)}
                          placeholder="Ceramide gel-cream"
                        />
                        <Input
                          label={t('4. Sunscreen')}
                          value={amPm.amSunscreen}
                          onChange={(e) => updateAmPmField('amSunscreen', e.target.value)}
                          placeholder="Broad-Spectrum SPF 50+ PA++++"
                        />
                      </div>

                      <div className="space-y-2.5 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.04] p-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                          <Moon className="h-3.5 w-3.5" aria-hidden />
                          {t('PM · Night Routine')}
                        </div>
                        <Input
                          label={t('1. Night Cleanser')}
                          value={amPm.pmCleanser}
                          onChange={(e) => updateAmPmField('pmCleanser', e.target.value)}
                          placeholder="Gentle cleanser (double cleanse if sunscreen/makeup)"
                        />
                        <Input
                          label={t('2. Treatment / Retinoid / Depigmenting')}
                          value={amPm.pmTreatment}
                          onChange={(e) => updateAmPmField('pmTreatment', e.target.value)}
                          placeholder="Adapalene 0.1% / Azelaic Acid 20% / Minoxidil 5%"
                        />
                        <Input
                          label={t('3. Night Barrier Cream')}
                          value={amPm.pmMoisturizer}
                          onChange={(e) => updateAmPmField('pmMoisturizer', e.target.value)}
                          placeholder="Ceramide + Panthenol repair cream"
                        />
                        <Input
                          label={t('Additional Home-Care Notes')}
                          value={amPm.extraNotes}
                          onChange={(e) => updateAmPmField('extraNotes', e.target.value)}
                          placeholder="Avoid steam, scrubs, or picking lesions"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <Textarea
                    value={homeCareRegimen}
                    onChange={(e) => setHomeCareRegimen(e.target.value)}
                    rows={4}
                    placeholder="AM: Gentle cleanser + Vitamin C 15% + SPF 50+. PM: Azelaic acid 20% / Adapalene 0.1%..."
                  />
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={t('Sun Protection Advice')}
                  value={sunscreenAdvice}
                  onChange={(e) => setSunscreenAdvice(e.target.value)}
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
                      { label: '+2 wks', days: 14 },
                      { label: '+3 wks', days: 21 },
                      { label: '+4 wks', days: 28 },
                      { label: '+6 wks', days: 42 },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => setFollowUpDate(isoDatePlusDays(opt.days))}
                        className="rounded-md border border-border bg-surface-muted/50 px-2 py-0.5 text-[10px] font-semibold text-muted hover:border-rose-400 hover:text-foreground"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {canClinical && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-[11px] text-muted">{t('Tip: Press Ctrl+S anytime to save draft EMR')}</span>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" loading={savingEmr} onClick={() => handleSaveEmr(false)}>
                      <Save className="h-4 w-4" aria-hidden />
                      {t('Save Draft EMR')}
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

      {tab === 'procedures' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title={t('Booked Laser & Aesthetic Sessions')} />
            <CardBody>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted">{t('No procedures linked to this visit yet.')}</p>
              ) : (
                <div className="space-y-3">
                  {sessions.map((s) => {
                    const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                    return (
                      <div key={s.id} className="rounded-xl border border-border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-foreground">{s.procedureName}</div>
                            <div className="text-xs text-muted">
                              {s.sessionNumber} · {s.scheduledDate} {s.bodyArea ? `· ${s.bodyArea}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status.replace('_', ' ')}</Badge>
                            <span className="font-mono text-xs font-semibold">{formatMoney(s.feeAmount)}</span>
                          </div>
                        </div>
                        {s.totalSessions > 1 && (
                          <div className="mt-2.5 space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-rose-600 dark:text-rose-400">
                                {t('Session {i} of {total}', { i: s.sessionIndex, total: s.totalSessions })}
                                {s.packageCode ? ` · ${s.packageCode}` : ''}
                              </span>
                              <span className="font-mono text-muted">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                              <div className="h-full rounded-full bg-rose-600 transition-all" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        )}
                        {(s.fluenceJCm2 || s.spotSizeMm || s.wavelengthNm) && (
                          <div className="mt-2 text-xs text-muted">
                            {t('Params')}:{' '}
                            {[
                              s.deviceUsed,
                              s.wavelengthNm,
                              s.fluenceJCm2 && `${s.fluenceJCm2} J/cm²`,
                              s.spotSizeMm && `${s.spotSizeMm} mm`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                          <button
                            type="button"
                            onClick={() => setConsentSession(s)}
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
                            <Button size="sm" variant="secondary" onClick={() => setAftercareSession(s)}>
                              <FileText className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                              {t('Aftercare')}
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                const msg = buildWhatsAppPostLaserMessage(s);
                                window.open(buildWhatsAppUrl(visit.patientPhone, msg), '_blank', 'noopener,noreferrer');
                              }}
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                              {t('WhatsApp')}
                            </Button>
                            {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                              <Button
                                size="sm"
                                loading={bookingNextId === s.id}
                                onClick={() => handleBookNextSession(s)}
                              >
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

          {canWrite && (
            <Card>
              <CardHeader title={t('Order Laser / Procedure')} />
              <CardBody>
                <form onSubmit={handleBookProcedure} className="space-y-3">
                  <Select
                    label={t('Select Protocol')}
                    value={procId}
                    onChange={(e) => {
                      setProcId(e.target.value);
                      setProcUsePackage(false);
                    }}
                    options={[
                      { value: '', label: t('Choose procedure…') },
                      ...(catalog ?? []).map((c) => ({
                        value: String(c.id),
                        label: `${c.name} (${formatMoney(c.unitPrice)})`,
                      })),
                    ]}
                    required
                  />
                  {selectedCatalogProc && selectedCatalogProc.defaultSessions > 1 && (
                    <label className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/5 p-2.5 text-xs">
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={procUsePackage}
                          onChange={(e) => setProcUsePackage(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-input text-rose-600"
                        />
                        <div>
                          <div className="font-semibold text-foreground">
                            {t('Book Full {n}-Session Package', { n: selectedCatalogProc.defaultSessions })}
                          </div>
                          {procSavings && (
                            <span className="mt-0.5 inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {t('Save {pct}% ({amt})', { pct: procSavings.savedPercent, amt: formatMoney(procSavings.savedAmount) })}
                            </span>
                          )}
                        </div>
                      </div>
                      {selectedCatalogProc.packagePrice != null && (
                        <span className="shrink-0 font-mono font-bold text-rose-600 dark:text-rose-400">
                          {formatMoney(selectedCatalogProc.packagePrice)}
                        </span>
                      )}
                    </label>
                  )}
                  <Input
                    label={t('Body / Facial Area')}
                    value={procArea}
                    onChange={(e) => setProcArea(e.target.value)}
                    placeholder="Full face / Scalp"
                  />
                  <Input
                    label={t('Scheduled Date')}
                    type="date"
                    value={procDate}
                    onChange={(e) => setProcDate(e.target.value)}
                    required
                  />
                  <Button type="submit" loading={bookingProc} className="w-full" disabled={!visit.patientId}>
                    <Plus className="h-4 w-4" aria-hidden />
                    {visit.patientId ? t('Add Session to Visit') : t('Link Patient MRN Above First')}
                  </Button>
                </form>
              </CardBody>
            </Card>
          )}
        </div>
      )}

      {tab === 'photos' && (
        <div className="space-y-5">
          {activeBefore && activeAfter && activeBefore.id !== activeAfter.id && (
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-foreground">{t('Interactive Before & After Comparison')}</div>
                  <p className="text-xs text-muted">{t('Drag the split handle or switch to side-by-side to review progress with the patient.')}</p>
                </div>
                {chronologicalPhotos.length > 2 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={String(activeBefore.id)}
                      onChange={(e) => setCompareBeforeId(e.target.value)}
                      options={chronologicalPhotos.map((p) => ({
                        value: String(p.id),
                        label: `${p.phase} · ${p.takenDate}${p.bodyArea ? ` (${p.bodyArea})` : ''}`,
                      }))}
                      className="w-48"
                    />
                    <span className="text-xs font-semibold text-muted">vs</span>
                    <Select
                      value={String(activeAfter.id)}
                      onChange={(e) => setCompareAfterId(e.target.value)}
                      options={chronologicalPhotos.map((p) => ({
                        value: String(p.id),
                        label: `${p.phase} · ${p.takenDate}${p.bodyArea ? ` (${p.bodyArea})` : ''}`,
                      }))}
                      className="w-48"
                    />
                  </div>
                )}
              </div>
              <BeforeAfterSlider before={activeBefore} after={activeAfter} />
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
              {mergedPatientPhotos.length === 0 ? (
                <Card className="col-span-2 p-6 text-center text-sm text-muted">
                  {t('No clinical photos recorded for this patient yet.')}
                </Card>
              ) : (
                mergedPatientPhotos.map((p) => <DermPhotoCard key={p.id} photo={p} />)
              )}
            </div>

            {canWrite && (
              <Card>
                <CardHeader title={t('Capture / Upload Photo')} description={t('Auto-compressed for fast clinic sync')} />
                <CardBody>
                  <form onSubmit={handleUploadPhoto} className="space-y-3">
                    <Select
                      label={t('Phase')}
                      value={photoPhase}
                      onChange={(e) => setPhotoPhase(e.target.value)}
                      options={tOpts([
                        { value: 'BEFORE', label: 'BEFORE' },
                        { value: 'AFTER', label: 'AFTER' },
                        { value: 'DERMOSCOPY', label: 'DERMOSCOPY' },
                        { value: 'FOLLOW_UP', label: 'FOLLOW_UP' },
                      ])}
                    />
                    <Input label={t('Area')} value={photoArea} onChange={(e) => setPhotoArea(e.target.value)} placeholder="Malar cheek / Scalp" />
                    <Input label={t('Caption')} value={photoCaption} onChange={(e) => setPhotoCaption(e.target.value)} placeholder="Baseline pre-laser" />

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/5 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 dark:text-rose-300">
                        <Camera className="h-3.5 w-3.5" aria-hidden />
                        {t('Take Photo')}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                          className="sr-only"
                        />
                      </label>
                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted">
                        <Upload className="h-3.5 w-3.5" aria-hidden />
                        {t('Choose File')}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {photoPreviewUrl && (
                      <div className="overflow-hidden rounded-lg border border-border bg-surface-muted">
                        <img src={photoPreviewUrl} alt="Preview" className="h-40 w-full object-cover" />
                        <div className="flex items-center justify-between px-2.5 py-1 text-[11px] text-muted">
                          <span className="truncate">{photoFile?.name}</span>
                          <button type="button" onClick={() => setPhotoFile(null)} className="text-rose-600 hover:underline">
                            {t('Clear')}
                          </button>
                        </div>
                      </div>
                    )}

                    <Button type="submit" loading={uploadingPhoto} disabled={!photoFile || !visit.patientId} className="w-full">
                      <Upload className="h-4 w-4" aria-hidden />
                      {t('Upload Photo')}
                    </Button>
                  </form>
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'rx' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader
                title={t('Topical Skincare, Medicated & Oral Rx')}
                description={t('Stock-aware picker · sends straight to Pharmacy Doctor Rx Queue')}
              />
              <CardBody className="space-y-3">
                {prescriptions.filter((p) => p.linkType !== 'LAB_ORDER').length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase text-muted">{t('Issued Prescriptions')}</div>
                    {prescriptions
                      .filter((p) => p.linkType !== 'LAB_ORDER')
                      .map((rx) => (
                        <div key={rx.id} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                          <div className="font-mono font-semibold text-foreground">{rx.prescriptionNumber}</div>
                          <div className="mt-0.5 text-muted">{rx.summary}</div>
                        </div>
                      ))}
                  </div>
                )}

                {canClinical && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-foreground">
                      {t('Add Medication / Topical / Sunscreen')}
                    </label>
                    <PharmacyMedicinePicker
                      medicines={medPage?.content ?? []}
                      value={rxPickerValue}
                      placeholder={t('Search sunscreen, adapalene, minoxidil, ketoconazole, cetirizine…')}
                      onChange={(itemId, item) => {
                        setRxPickerValue('');
                        if (!itemId || !item) return;
                        setRxCart((prev) => [
                          ...prev,
                          {
                            itemId: item.id,
                            name: item.name,
                            dosage: 'Apply thin layer at night (HS)',
                            frequency: 'HS (Nightly)',
                            durationDays: 28,
                            quantityPrescribed: 1,
                          },
                        ]);
                      }}
                    />
                    <p className="text-[11px] text-muted">
                      {t('Select any medicine from the dropdown to add it to the Rx cart on the right.')}
                    </p>
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('Rx Cart')} description={t('Tap a topical/oral preset chip to speed up dosing')} />
              <CardBody className="space-y-3">
                {rxCart.length === 0 ? (
                  <p className="text-sm text-muted">
                    {t('Select skincare / dermatology medications from the left to build an e-prescription.')}
                  </p>
                ) : (
                  <>
                    {rxCart.map((c, idx) => (
                      <div key={`${c.itemId}-${idx}`} className="space-y-2 rounded-lg border border-border p-3 text-xs">
                        <div className="flex items-center justify-between font-semibold text-foreground">
                          <span>{c.name}</span>
                          <button
                            type="button"
                            onClick={() => setRxCart((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:underline"
                          >
                            {t('Remove')}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {TOPICAL_DOSAGE_PRESETS.map((preset) => (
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
                                        }
                                      : row,
                                  ),
                                )
                              }
                              className="rounded-full border border-border bg-surface-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted hover:border-rose-400 hover:text-foreground"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Input
                            label={t('Dosage / Application')}
                            value={c.dosage}
                            onChange={(e) =>
                              setRxCart((prev) => prev.map((row, i) => (i === idx ? { ...row, dosage: e.target.value } : row)))
                            }
                          />
                          <Input
                            label={t('Days')}
                            type="number"
                            min="1"
                            value={String(c.durationDays)}
                            onChange={(e) =>
                              setRxCart((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, durationDays: Number(e.target.value) || 7 } : row)),
                              )
                            }
                          />
                          <Input
                            label={t('Qty')}
                            type="number"
                            min="1"
                            value={String(c.quantityPrescribed)}
                            onChange={(e) =>
                              setRxCart((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, quantityPrescribed: Number(e.target.value) || 1 } : row)),
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                    <Input label={t('Pharmacist / Patient Notes')} value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
                    <Button loading={submittingRx} onClick={handleSubmitRx} className="w-full">
                      <Pill className="h-4 w-4" aria-hidden />
                      {t('Send E-Prescription to Pharmacy')}
                    </Button>
                  </>
                )}
              </CardBody>
            </Card>
          </div>

          {/* 1-Click Pathology / Histopathology Lab Orders */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader
                title={t('Pathology, Hair-Loss Panel & Histopathology Orders')}
                description={t('Use 1-click dermatology panels or search individual tests')}
              />
              <CardBody className="space-y-3">
                {prescriptions.filter((p) => p.linkType === 'LAB_ORDER').length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase text-muted">{t('Placed Lab Orders')}</div>
                    {prescriptions
                      .filter((p) => p.linkType === 'LAB_ORDER')
                      .map((lo) => (
                        <div key={lo.id} className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs">
                          <Link to={`/app/orders/${lo.prescriptionId}`} className="font-mono font-semibold text-primary hover:underline">
                            {lo.prescriptionNumber}
                          </Link>
                          <div className="mt-0.5 text-muted">{lo.summary}</div>
                        </div>
                      ))}
                  </div>
                )}

                {canClinical && (
                  <>
                    {/* 1-Click Derm Lab Bundles */}
                    <div className="grid grid-cols-2 gap-2">
                      {DERM_LAB_BUNDLES.map((b) => (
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

                    <Input
                      label={t('Search Lab Test Catalog')}
                      placeholder={t('e.g., LFT, Lipid, CBC, Ferritin, TSH, Biopsy…')}
                      value={labQuery}
                      onChange={(e) => setLabQuery(e.target.value)}
                    />
                    <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                      {(labCatalogPage?.content ?? []).slice(0, 20).map((test) => {
                        const already = selectedTests.some((s) => s.id === test.id);
                        return (
                          <div key={test.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <div>
                              <div className="font-semibold text-foreground">{test.name}</div>
                              <div className="text-muted">
                                {test.code} · {test.departmentName} · {formatMoney(test.price)}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={already}
                              onClick={() =>
                                setSelectedTests((prev) => [...prev, { id: test.id, name: test.name, code: test.code, price: test.price }])
                              }
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden />
                              {already ? t('Added') : t('Add')}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('Selected Lab Tests')} />
              <CardBody className="space-y-3">
                {selectedTests.length === 0 ? (
                  <p className="text-sm text-muted">
                    {t('Tap a quick dermatology panel or select tests from the catalog to place a confirmed lab order.')}
                  </p>
                ) : (
                  <>
                    <div className="space-y-2">
                      {selectedTests.map((tItem) => (
                        <div key={tItem.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                          <div>
                            <span className="font-semibold text-foreground">{tItem.name}</span>
                            <span className="ml-2 font-mono text-muted">{tItem.code}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-semibold">{formatMoney(tItem.price)}</span>
                            <button
                              type="button"
                              onClick={() => setSelectedTests((prev) => prev.filter((x) => x.id !== tItem.id))}
                              className="text-rose-600 hover:underline"
                            >
                              {t('Remove')}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-surface-muted/60 px-3 py-2 text-xs font-semibold">
                      <span className="text-muted">{t('Estimated Lab Total')}</span>
                      <span className="font-mono text-foreground">
                        {formatMoney(selectedTests.reduce((sum, x) => sum + (x.price || 0), 0))}
                      </span>
                    </div>
                    <Input
                      label={t('Clinical Indication / Notes')}
                      value={labNotes}
                      onChange={(e) => setLabNotes(e.target.value)}
                      placeholder="Baseline pre-isotretinoin workup / Hair loss panel"
                    />
                    <Button loading={orderingLab} onClick={handleOrderLab} disabled={!visit.patientId} className="w-full">
                      <FlaskConical className="h-4 w-4" aria-hidden />
                      {visit.patientId ? t('Place Confirmed Lab Order') : t('Link Patient MRN Above First')}
                    </Button>
                  </>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title={t('Previous Dermatology Consultations ({n})', { n: priorVisits.length })}
              description={t('Review past diagnoses, dermoscopy notes, and skincare regimens — copy any visit forward in 1 click.')}
            />
            <CardBody>
              {priorVisits.length === 0 ? (
                <p className="text-sm text-muted">
                  {visit.patientId
                    ? t('This is the patient’s first recorded dermatology consultation.')
                    : t('Link this walk-in visit to a patient MRN to view longitudinal dermatology history.')}
                </p>
              ) : (
                <div className="space-y-3">
                  {priorVisits.map((pv) => (
                    <div key={pv.id} className="rounded-xl border border-border bg-surface-muted/20 p-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-primary">{pv.visitNumber}</span>
                            <span className="text-xs text-muted">· {pv.visitDate}</span>
                            <Badge tone={pv.status === 'COMPLETED' ? 'success' : 'info'}>{pv.status.replace(/_/g, ' ')}</Badge>
                            {pv.fitzpatrickType && (
                              <Badge tone="neutral">Fitz {pv.fitzpatrickType.replace('TYPE_', '')}</Badge>
                            )}
                          </div>
                          <div className="mt-1 text-sm font-bold text-foreground">
                            {pv.diagnosis || pv.chiefComplaint || t('General Dermatology Review')}
                          </div>
                          <div className="text-xs text-muted">{pv.doctorName}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {canClinical && (
                            <Button size="sm" variant="secondary" onClick={() => copyFromPriorVisit(pv)}>
                              <Copy className="h-3.5 w-3.5" aria-hidden />
                              {t('Copy into Today')}
                            </Button>
                          )}
                          <Link to={`/app/dermatology/visit/${pv.id}`}>
                            <Button size="sm" variant="ghost">
                              {t('Open')}
                            </Button>
                          </Link>
                        </div>
                      </div>
                      {pv.dermoscopyFindings && (
                        <p className="mt-2 text-xs text-foreground/85">
                          <span className="font-semibold text-muted">{t('Findings')}: </span>
                          {pv.dermoscopyFindings}
                        </p>
                      )}
                      {pv.treatmentPlan && (
                        <p className="mt-1 text-xs text-foreground/85">
                          <span className="font-semibold text-muted">{t('Plan')}: </span>
                          {pv.treatmentPlan}
                        </p>
                      )}
                      {pv.homeCareRegimen && (
                        <p className="mt-1 whitespace-pre-line rounded-lg bg-surface p-2 text-[11px] text-muted">
                          {pv.homeCareRegimen}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t('Past Laser & Procedure Fluence Log')}
              description={t('All laser sessions recorded for this patient')}
            />
            <CardBody>
              {!patientAllSessionsPage || patientAllSessionsPage.content.length === 0 ? (
                <p className="text-sm text-muted">{t('No prior laser or aesthetic sessions recorded.')}</p>
              ) : (
                <div className="space-y-2.5">
                  {patientAllSessionsPage.content.map((ps) => (
                    <div key={ps.id} className="rounded-lg border border-border p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{ps.procedureName}</span>
                        <Badge tone={ps.status === 'COMPLETED' ? 'success' : 'info'}>
                          #{ps.sessionIndex}/{ps.totalSessions}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {ps.scheduledDate} {ps.bodyArea ? `· ${ps.bodyArea}` : ''}
                      </div>
                      {(ps.deviceUsed || ps.fluenceJCm2 || ps.wavelengthNm) && (
                        <div className="mt-1 rounded bg-surface-muted/60 px-2 py-1 font-mono text-[10px] text-foreground">
                          {[
                            ps.deviceUsed,
                            ps.wavelengthNm,
                            ps.fluenceJCm2 && `${ps.fluenceJCm2} J/cm²`,
                            ps.pulseWidthMs && `${ps.pulseWidthMs} ms`,
                            ps.spotSizeMm && `${ps.spotSizeMm} mm`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      {ps.adverseReaction && (
                        <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                          {t('Response')}: {ps.adverseReaction}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      <DermScoringModal
        open={scoringOpen}
        onClose={() => setScoringOpen(false)}
        onInsertScore={(line) => {
          setDermoscopyFindings((prev) => (prev.trim() ? `${prev.trim()}\n${line}` : line));
          toast.success(t('Inserted "{line}" into clinical findings', { line }));
        }}
      />

      <DermSummaryPrintModal open={printSummaryOpen} onClose={() => setPrintSummaryOpen(false)} detail={detail} />

      <DermConsentPrintModal
        session={consentSession}
        onClose={() => setConsentSession(null)}
        onConsentSigned={() => refetch()}
      />

      <DermAftercarePrintModal
        session={aftercareSession}
        onClose={() => setAftercareSession(null)}
      />

      <DermReceiptModal
        open={printReceiptOpen}
        onClose={() => setPrintReceiptOpen(false)}
        refNumber={visit.visitNumber}
        date={visit.visitDate}
        patientName={visit.patientName}
        patientMrn={visit.patientMrn}
        providerName={visit.doctorName}
        itemTitle={`${t('Dermatology')} · ${visit.visitType.replace(/_/g, ' ')}`}
        itemSubtitle={visit.chiefComplaint}
        feeAmount={visit.consultationFee}
        paidAmount={visit.paidAmount}
        paymentStatus={visit.paymentStatus}
        paymentMethod={visit.paymentMethod}
      />
    </>
  );
}
