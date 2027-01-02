import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  FaFloppyDisk,
  FaCircleCheck,
  FaPrint,
  FaSliders,
  FaArrowLeft,
  FaXRay,
  FaMicrophone,
  FaStop,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useToast } from '@/components/ui/toast';
import { EmptyState } from '@/components/ui/PageState';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';
import { useIsDirty, useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { settingsApi, type ReportSignatory } from '@/features/settings/api';
import { signatoryName as formatSignatoryName, councilRegistration } from '@/lib/signatory';
import { radiologyApi } from './api';
import type {
  RadiologyOrder,
  RadiologyStudy,
  RadiologyReport,
  RadiologyTemplate,
  SaveReportRequest,
} from './types';
import { RadiologyHeader } from './RadiologyHeader';
import { RadiologyStudyViewer } from './RadiologyStudyViewer';
import { RadiologyReportPrint } from './RadiologyReportPrint';

/**
 * Strips a courtesy/professional title so the signatory master and the logged-in user's name can be
 * compared as the same person ("Dr. Om Prakash Jha" vs "Om Prakash Jha").
 */
function normalizeSignatoryName(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/^\s*(dr|prof|assoc\.?\s*prof|asst\.?\s*prof|mr|mrs|ms|miss)\.?\s*/i, '')
    .trim()
    .toLowerCase();
}

/**
 * The dictated part of a radiology report - what is actually lost when the form is reloaded.
 *
 * <p>The signing radiologist's name and council number are deliberately not in here. They persist
 * across orders on purpose (one radiologist reports a batch of studies) and are auto-filled from
 * the lab's configured signatories, so counting them as unsaved work would arm the leave-page
 * warning on a form nobody has typed into.
 */
interface ReportDraft {
  clinicalHistory: string;
  technique: string;
  comparison: string;
  findings: string;
  impression: string;
  recommendations: string;
  biRadsScore: string;
  isCritical: boolean;
  criticalNotifiedTo: string;
}

export function RadiologyReportingPage() {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();
  const { hasPermission, user } = useAuth();
  const canReport = hasPermission(PERMISSIONS.RADIOLOGY_REPORT) || hasPermission(PERMISSIONS.RADIOLOGY_VERIFY);
  const canVerify = hasPermission(PERMISSIONS.RADIOLOGY_VERIFY);
  const [searchParams] = useSearchParams();
  const orderIdParam = searchParams.get('orderId');

  // State
  const [orders, setOrders] = useState<RadiologyOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(
    orderIdParam ? parseInt(orderIdParam, 10) : null
  );
  const [study, setStudy] = useState<RadiologyStudy | null>(null);
  const [studyLookupDone, setStudyLookupDone] = useState(false);
  const [report, setReport] = useState<RadiologyReport | null>(null);
  const [templates, setTemplates] = useState<RadiologyTemplate[]>([]);
  const [signatories, setSignatories] = useState<ReportSignatory[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form Fields. The signing radiologist starts blank on purpose: a name and a Nepal Medical
  // Council number are assertions about a real person, and this screen has no business inventing
  // either. They are filled from the lab's configured report signatories (Settings → Report
  // Signatories) or typed by whoever is actually reporting.
  const [radiologistName, setRadiologistName] = useState('');
  const [radiologistNmcNo, setRadiologistNmcNo] = useState('');
  const [clinicalHistory, setClinicalHistory] = useState('');
  const [technique, setTechnique] = useState('');
  const [comparison, setComparison] = useState('');
  const [findings, setFindings] = useState('');
  const [impression, setImpression] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [biRadsScore, setBiRadsScore] = useState('');
  const [isCritical, setIsCritical] = useState(false);
  const [criticalNotifiedTo, setCriticalNotifiedTo] = useState('');

  // Voice-to-Text Dictation (Web Speech API)
  const [dictatingField, setDictatingField] = useState<'findings' | 'impression' | null>(null);
  const [dictationLang, setDictationLang] = useState<'en-US' | 'ne-NP'>('en-US');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const toggleDictation = (field: 'findings' | 'impression') => {
    if (dictatingField === field) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setDictatingField(null);
      return;
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error(t('Voice dictation is not supported in this browser. Please use Chrome or Edge.'));
      return;
    }
    const rec = new SpeechRec();
    rec.lang = dictationLang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res && res.isFinal && res[0]?.transcript) {
          chunk += `${res[0].transcript.trim()} `;
        }
      }
      if (!chunk.trim()) return;
      if (field === 'findings') {
        setFindings((prev) => (prev ? `${prev.trimEnd()} ${chunk.trim()}` : chunk.trim()));
      } else {
        setImpression((prev) => (prev ? `${prev.trimEnd()} ${chunk.trim()}` : chunk.trim()));
      }
    };
    rec.onerror = () => {
      setDictatingField(null);
      recognitionRef.current = null;
    };
    rec.onend = () => {
      setDictatingField(null);
      recognitionRef.current = null;
    };
    recognitionRef.current = rec;
    setDictatingField(field);
    rec.start();
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const printComponentRef = useRef<HTMLDivElement>(null);

  /**
   * A radiologist's dictation used to be lost two ways: on any route change (Back to Worklist, the
   * header), and - without navigating at all - whenever this page reloaded the form from the
   * server, which it did on every pass of the init effect because `orders` gets a new array
   * identity each time. Both are now guarded on a dirty check.
   */
  const draft = useMemo<ReportDraft>(
    () => ({
      clinicalHistory,
      technique,
      comparison,
      findings,
      impression,
      recommendations,
      biRadsScore,
      isCritical,
      criticalNotifiedTo,
    }),
    [
      clinicalHistory,
      technique,
      comparison,
      findings,
      impression,
      recommendations,
      biRadsScore,
      isCritical,
      criticalNotifiedTo,
    ],
  );
  /** The draft as the server last gave it to us, or as a freshly selected order starts out. */
  const [savedDraft, setSavedDraft] = useState<ReportDraft | null>(null);
  const reportDirty = useIsDirty(draft, savedDraft);
  // No `allowNextNavigation()`: every navigation off this page is a deliberate "Back to Worklist",
  // which is exactly what should be challenged while a report is half-dictated.
  const { dialog: unsavedDialog } = useUnsavedChanges(reportDirty);
  /** The order whose report is currently on screen, and whether it is safe to replace it. */
  const loadedOrderIdRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  dirtyRef.current = reportDirty;
  /** An order the radiologist asked to switch to while the open report still has unsaved text. */
  const [pendingOrderId, setPendingOrderId] = useState<number | null>(null);

  const requestSelectOrder = (id: number) => {
    if (id === selectedOrderId) return;
    if (reportDirty) {
      setPendingOrderId(id);
      return;
    }
    setSelectedOrderId(id);
  };

  // Load orders and templates on mount
  useEffect(() => {
    async function init() {
      try {
        const [ordersRes, studiesRes, tplsRes, sigsRes] = await Promise.all([
          radiologyApi.orders.list({ size: 100 }),
          radiologyApi.studies.list({ size: 200 }).catch(() => ({ content: [] as RadiologyStudy[] })),
          radiologyApi.templates.list(),
          settingsApi.getReportSignatories().catch(() => [] as ReportSignatory[]),
        ]);
        const orderList = ordersRes.content || [];
        const studyOrderIds = new Set((studiesRes.content || []).map((s) => s.orderId));
        setOrders(orderList);
        setTemplates(tplsRes || []);
        setSignatories(sigsRes || []);

        if (!selectedOrderId && orderList.length > 0) {
          const withStudy = orderList.find((o) => studyOrderIds.has(o.id));
          setSelectedOrderId((withStudy ?? orderList[0])!.id);
        }
      } catch (err) {
        console.error('Error loading initial reporting data:', err);
      }
    }
    init();
  }, [selectedOrderId]);

  // When selected order changes, load study and existing report
  useEffect(() => {
    if (!selectedOrderId) return;
    // Re-running for the order already on screen must not overwrite text being dictated. A first
    // load, or a genuine change of order, still goes ahead - a fresh form is never dirty, and a
    // change of order is itself gated by `requestSelectOrder`.
    if (loadedOrderIdRef.current === selectedOrderId && dirtyRef.current) return;
    async function loadOrderStudyAndReport() {
      setLoading(true);
      setStudyLookupDone(false);
      try {
        const currentOrder = orders.find((o) => o.id === selectedOrderId);
        if (currentOrder) {
          setClinicalHistory(currentOrder.clinicalIndication || '');
        }

        // Fetch studies for order by orderId first (so accessionNumber mismatches never hide a
        // real study), then fall back to searching by orderNumber.
        const allStudiesRes = await radiologyApi.studies.list({ size: 200 });
        let matchedStudy: RadiologyStudy | null =
          (allStudiesRes.content || []).find((s) => s.orderId === selectedOrderId) ?? null;
        if (!matchedStudy && currentOrder?.orderNumber) {
          const searchRes = await radiologyApi.studies.list({ search: currentOrder.orderNumber });
          matchedStudy =
            searchRes.content && searchRes.content.length > 0 && searchRes.content[0]
              ? searchRes.content[0]
              : null;
        }
        setStudy(matchedStudy);

        // Fetch existing report if any
        if (matchedStudy) {
          try {
            const rep = await radiologyApi.reports.byStudy(matchedStudy.id);
            if (rep) {
              const loaded: ReportDraft = {
                clinicalHistory: rep.clinicalHistory || '',
                technique: rep.technique || '',
                comparison: rep.comparison || '',
                findings: rep.findings || '',
                impression: rep.impression || '',
                recommendations: rep.recommendations || '',
                biRadsScore: rep.biRadsScore || '',
                isCritical: rep.isCritical || false,
                criticalNotifiedTo: rep.criticalNotifiedTo || '',
              };
              setReport(rep);
              setRadiologistName(rep.radiologistName);
              setRadiologistNmcNo(rep.radiologistNmcNo || '');
              setClinicalHistory(loaded.clinicalHistory);
              setTechnique(loaded.technique);
              setComparison(loaded.comparison);
              setFindings(loaded.findings);
              setImpression(loaded.impression);
              setRecommendations(loaded.recommendations);
              setBiRadsScore(loaded.biRadsScore);
              setIsCritical(loaded.isCritical);
              setCriticalNotifiedTo(loaded.criticalNotifiedTo);
              setSavedDraft(loaded);
              loadedOrderIdRef.current = selectedOrderId;
              return;
            }
          } catch {
            // No existing report, will create fresh
          }
        }

        // No report yet for this order: start from a genuinely blank form. Technique, BI-RADS and
        // the critical-notification fields used to be left alone here, so the previous patient's
        // technique line and critical contact carried over onto the next study's fresh report.
        const fresh: ReportDraft = {
          clinicalHistory: currentOrder?.clinicalIndication || '',
          technique: '',
          comparison: '',
          findings: '',
          impression: '',
          recommendations: '',
          biRadsScore: '',
          isCritical: false,
          criticalNotifiedTo: '',
        };
        setReport(null);
        setClinicalHistory(fresh.clinicalHistory);
        setTechnique(fresh.technique);
        setComparison(fresh.comparison);
        setFindings(fresh.findings);
        setImpression(fresh.impression);
        setRecommendations(fresh.recommendations);
        setBiRadsScore(fresh.biRadsScore);
        setIsCritical(fresh.isCritical);
        setCriticalNotifiedTo(fresh.criticalNotifiedTo);
        setSavedDraft(fresh);
        loadedOrderIdRef.current = selectedOrderId;
      } catch (err) {
        console.error('Error fetching study or report:', err);
      } finally {
        setLoading(false);
        setStudyLookupDone(true);
      }
    }

    loadOrderStudyAndReport();
  }, [selectedOrderId, orders]);

  // The signing radiologist is drawn from the lab's configured report signatories (Settings →
  // Report Signatories) when one of them is the user who is logged in. That is the only identity
  // this screen can honestly assert; everything else is typed by the person reporting.
  useEffect(() => {
    if (report) return;
    const me = normalizeSignatoryName(user?.fullName);
    if (!me) return;
    const mine = signatories.find((s) => normalizeSignatoryName(s.signatoryName) === me);
    if (!mine) return;
    setRadiologistName(formatSignatoryName(mine.signatoryName, mine.title) || '');
    setRadiologistNmcNo(councilRegistration(mine.councilRegNo) || '');
  }, [signatories, user, report]);

  const applySignatory = (sigId: string) => {
    const sig = signatories.find((s) => String(s.id) === sigId);
    if (!sig) return;
    setRadiologistName(formatSignatoryName(sig.signatoryName, sig.title) || '');
    setRadiologistNmcNo(councilRegistration(sig.councilRegNo) || '');
  };

  // Handle template selection
  const handleApplyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t.id === parseInt(tplId, 10));
    if (tpl) {
      if (tpl.clinicalHistoryTemplate && !clinicalHistory) {
        setClinicalHistory(tpl.clinicalHistoryTemplate);
      }
      if (tpl.techniqueTemplate) {
        setTechnique(tpl.techniqueTemplate);
      }
      setFindings(tpl.findingsTemplate);
      setImpression(tpl.impressionTemplate);
      if (tpl.recommendationsTemplate) {
        setRecommendations(tpl.recommendationsTemplate);
      }
    }
  };

  // Save report handler
  const handleSaveReport = async (status: 'DRAFT' | 'FINAL') => {
    if (!selectedOrderId || !study) return;
    if (!findings.trim() || !impression.trim()) {
      alert(t('Please fill both Findings and Impression before saving.'));
      return;
    }
    if (!radiologistName.trim()) {
      toast.error(t('Enter the reporting radiologist before saving — the report is signed in their name.'));
      return;
    }

    setSaving(true);
    setSuccessMessage(null);
    try {
      const payload: SaveReportRequest = {
        studyId: study.id,
        orderId: selectedOrderId,
        radiologistName,
        radiologistNmcNo,
        clinicalHistory,
        technique,
        comparison,
        findings,
        impression,
        recommendations,
        biRadsScore: biRadsScore || undefined,
        isCritical,
        criticalNotifiedTo: isCritical ? criticalNotifiedTo : undefined,
        status,
      };

      const saved = await radiologyApi.reports.save(payload);
      setReport(saved);
      // On screen is now what the server holds, so the leave-page warning stands down.
      setSavedDraft(draft);
      setSuccessMessage(
        status === 'FINAL'
          ? t('Diagnostic Report Verified & Signed Off Successfully!')
          : t('Report draft saved successfully.')
      );
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      console.error('Error saving report:', err);
      alert(t('Failed to save report. Please verify connection.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    if (!findings.trim() && !impression.trim() && !report) {
      toast.error(t('Please apply a template or write Findings & Impression before printing.'));
      return;
    }
    window.print();
  };

  const currentOrder = orders.find((o) => o.id === selectedOrderId);
  /** The order was looked up and PACS holds no acquired study for it — nothing can be reported. */
  const noStudyForOrder = Boolean(selectedOrderId) && studyLookupDone && !study;
  const printableReport: RadiologyReport | null =
    study && (report || (currentOrder && (findings.trim() || impression.trim())))
      ? {
          id: report?.id ?? 0,
          studyId: study?.id ?? report?.studyId ?? 0,
          orderId: currentOrder?.id ?? report?.orderId ?? 0,
          reportNumber: report?.reportNumber ?? `DRAFT-${currentOrder?.orderNumber || 'RAD'}`,
          radiologistId: report?.radiologistId,
          radiologistName: radiologistName || report?.radiologistName || '',
          radiologistNmcNo: radiologistNmcNo || report?.radiologistNmcNo,
          clinicalHistory: clinicalHistory || report?.clinicalHistory,
          technique: technique || report?.technique,
          comparison: comparison || report?.comparison,
          findings: findings || report?.findings || '',
          impression: impression || report?.impression || '',
          recommendations: recommendations || report?.recommendations,
          biRadsScore: biRadsScore || report?.biRadsScore,
          isCritical: isCritical ?? report?.isCritical ?? false,
          criticalNotifiedTo: criticalNotifiedTo || report?.criticalNotifiedTo,
          criticalNotifiedAt: report?.criticalNotifiedAt,
          status: report?.status ?? 'DRAFT',
          verifiedAt: report?.verifiedAt,
          createdAt: report?.createdAt ?? new Date().toISOString(),
        }
      : null;

  return (
    <div className="min-h-screen bg-neutral-900 text-neutral-100 flex flex-col">
      <div data-print-hide>
        <RadiologyHeader />
      </div>

      {/* Workstation Container */}
      <main className="flex-1 flex flex-col p-3 lg:p-4 gap-3 max-w-[1920px] w-full mx-auto overflow-hidden">
        {/* Top Control Bar */}
        <div data-print-hide className="bg-neutral-800/90 border border-neutral-700 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/app/radiology')}
              className="p-1.5 text-neutral-400 hover:text-white bg-neutral-700/50 hover:bg-neutral-700 rounded-lg transition-colors"
              title={t('Back to Worklist')}
            >
              <FaArrowLeft />
            </button>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-neutral-400">{t('Order')}:</span>
              <select
                value={selectedOrderId || ''}
                onChange={(e) => requestSelectOrder(parseInt(e.target.value, 10))}
                className="px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 font-medium focus:outline-none focus:border-cyan-500"
              >
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    [{o.orderNumber}] {o.patientName} — {o.items[0]?.modalityCode || 'RAD'}{' '}
                    ({o.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Template Quick Populator */}
          <div className="flex items-center gap-2">
            <FaSliders className="text-cyan-400" />
            <span className="font-semibold text-neutral-300">{t('Quick Template')}:</span>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleApplyTemplate(e.target.value)}
              className="px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="">{t('-- Choose Pre-configured Template --')}</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  [{tpl.modalityCode}] {tpl.templateName}
                </option>
              ))}
            </select>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || !canReport || !study}
              title={canReport ? undefined : t('Requires RADIOLOGY_REPORT permission')}
              onClick={() => handleSaveReport('DRAFT')}
              className="px-3 py-1.5 bg-neutral-700 hover:bg-neutral-600 text-neutral-200 rounded-xl font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <FaFloppyDisk />
              {t('Save Draft')}
            </button>
            <button
              type="button"
              disabled={saving || !canVerify || !study}
              title={canVerify ? undefined : t('Requires RADIOLOGY_VERIFY permission')}
              onClick={() => handleSaveReport('FINAL')}
              className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold shadow-md flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <FaCircleCheck />
              {t('Sign Off & Verify')}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!study}
              className="px-3 py-1.5 bg-white text-neutral-900 hover:bg-neutral-200 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
            >
              <FaPrint />
              {t('Print Report')}
            </button>
          </div>
        </div>

        {/* Success Alert Banner */}
        {successMessage && (
          <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2">
            <FaCircleCheck />
            {successMessage}
          </div>
        )}

        {/* No acquired study: the reporting form does not open. There is nothing to report on. */}
        {!study ? (
          !noStudyForOrder ? (
            <div
              data-print-hide
              className="flex-1 min-h-0 flex items-center justify-center text-neutral-500 text-xs"
            >
              {t('Loading imaging study…')}
            </div>
          ) : (
          <div
            data-print-hide
            data-testid="radiology-no-study"
            className="flex-1 min-h-0 rounded-2xl border border-neutral-700 bg-surface overflow-y-auto"
          >
            <EmptyState
              title={t('No images have been acquired for this study')}
              message={t(
                'This order has no acquired imaging study in PACS, so there is nothing to report on. Acquire the study from the radiology worklist first — a diagnostic report cannot be written against an image that does not exist.',
              )}
              action={
                <button
                  type="button"
                  onClick={() => navigate('/app/radiology')}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold transition-colors"
                >
                  {t('Back to Worklist')}
                </button>
              }
            />
          </div>
          )
        ) : (
        /* Main Split-Pane Workspace */
        <div data-print-hide className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
          {/* Left Pane: PACS DICOM Viewer (5 cols) */}
          <div className="lg:col-span-5 flex flex-col h-[76vh] bg-black rounded-2xl overflow-hidden border border-neutral-800 shadow-xl">
            {study ? (
              <RadiologyStudyViewer study={study} className="w-full h-full flex-1" />
            ) : (
              <div className="flex-1 flex items-center justify-center text-neutral-500 text-xs">
                <FaXRay className="text-3xl mb-2" />
                {t('Select an order with an acquired imaging study.')}
              </div>
            )}
          </div>

          {/* Right Pane: Structured Diagnostic Report Workstation (7 cols) */}
          <div className="lg:col-span-7 flex flex-col h-[76vh] bg-neutral-800/80 rounded-2xl border border-neutral-700 shadow-xl overflow-hidden">
            {/* Report Header Card */}
            <div className="px-5 py-3 border-b border-neutral-700 bg-neutral-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center text-sm font-bold">
                  Rx
                </div>
                <div>
                  <div className="font-bold text-neutral-100 text-sm">
                    {currentOrder?.patientName || t('Patient Name')}
                  </div>
                  <div className="text-neutral-400 text-[11px]">
                    {t('MRN')}: {currentOrder?.patientMrn || t('N/A')} • {currentOrder?.patientAgeGender || t('Adult')} •{' '}
                    {t('Exam')}: {currentOrder?.items[0]?.procedureName || t('Radiology Study')}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    report?.status === 'FINAL'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}
                >
                  {report?.status || t('NEW DRAFT')}
                </span>
                {report?.reportNumber && (
                  <div className="font-mono text-[10px] text-neutral-400 mt-0.5">
                    {report.reportNumber}
                  </div>
                )}
              </div>
            </div>

            {/* Scrollable Form Body */}
            <div className="flex-1 p-5 overflow-y-auto space-y-4 text-xs font-sans">
              {/* Radiologist Info */}
              <div className="p-3 bg-neutral-900/60 rounded-xl border border-neutral-700/60 space-y-3">
                {signatories.length > 0 && (
                  <div>
                    <label className="block text-neutral-400 font-semibold mb-1">
                      {t('Pick a configured report signatory')}
                    </label>
                    <select
                      defaultValue=""
                      onChange={(e) => applySignatory(e.target.value)}
                      className="w-full px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-200 focus:outline-none focus:border-cyan-500"
                    >
                      <option value="">{t('-- Select from Settings → Report Signatories --')}</option>
                      {signatories.map((sig) => (
                        <option key={sig.id} value={sig.id}>
                          {[sig.signatoryName, sig.title, sig.councilRegNo].filter(Boolean).join(' — ')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-400 font-semibold mb-1">
                      {t('Reporting Radiologist *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={radiologistName}
                      onChange={(e) => setRadiologistName(e.target.value)}
                      placeholder={t('Name of the radiologist signing this report')}
                      className="w-full px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-200 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-400 font-semibold mb-1">
                      {t('NMC Registration #')}
                    </label>
                    <input
                      type="text"
                      value={radiologistNmcNo}
                      onChange={(e) => setRadiologistNmcNo(e.target.value)}
                      placeholder={t('Council registration of the signing radiologist')}
                      className="w-full px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-200 font-mono focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              </div>

              {/* Clinical Indication & Technique */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    {t('Clinical Indication / History')}
                  </label>
                  <textarea
                    rows={2}
                    value={clinicalHistory}
                    onChange={(e) => setClinicalHistory(e.target.value)}
                    placeholder={t('Patient presentation, history, symptoms...')}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 focus:outline-none focus:border-cyan-500 leading-normal"
                  />
                </div>
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    {t('Technique & Protocol')}
                  </label>
                  <textarea
                    rows={2}
                    value={technique}
                    onChange={(e) => setTechnique(e.target.value)}
                    placeholder={t('Scan protocol, views, slice thickness...')}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 focus:outline-none focus:border-cyan-500 leading-normal"
                  />
                </div>
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    {t('Comparison')}
                  </label>
                  <textarea
                    rows={2}
                    value={comparison}
                    onChange={(e) => setComparison(e.target.value)}
                    placeholder={t('e.g. No prior relevant imaging available for comparison.')}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 focus:outline-none focus:border-cyan-500 leading-normal"
                  />
                </div>
              </div>

              {/* Findings */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-neutral-200 font-bold">
                    {t('Detailed Findings *')}
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={t('Dictation language')}
                      value={dictationLang}
                      onChange={(e) => setDictationLang(e.target.value as 'en-US' | 'ne-NP')}
                      className="px-2 py-0.5 bg-neutral-900 border border-neutral-700 rounded text-[10px] text-neutral-300"
                    >
                      <option value="en-US">EN (US)</option>
                      <option value="ne-NP">नेपाली (NE)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => toggleDictation('findings')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                        dictatingField === 'findings'
                          ? 'bg-red-600 text-white animate-pulse'
                          : 'bg-neutral-700 hover:bg-cyan-700 text-neutral-100'
                      }`}
                    >
                      {dictatingField === 'findings' ? <FaStop /> : <FaMicrophone />}
                      {dictatingField === 'findings' ? t('Stop') : t('Dictate')}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={8}
                  required
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  placeholder={t('TRACHEA & MEDIASTINUM: ...&#10;LUNGS: ...&#10;CARDIAC SILHOUETTE: ...&#10;PLEURA & CP ANGLES: ...')}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 font-mono text-xs focus:outline-none focus:border-cyan-500 leading-relaxed"
                />
              </div>

              {/* Impression */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-neutral-200 font-bold">
                    {t('Diagnostic Impression / Conclusion *')}
                  </label>
                  <button
                    type="button"
                    onClick={() => toggleDictation('impression')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                      dictatingField === 'impression'
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-neutral-700 hover:bg-cyan-700 text-neutral-100'
                    }`}
                  >
                    {dictatingField === 'impression' ? <FaStop /> : <FaMicrophone />}
                    {dictatingField === 'impression' ? t('Stop') : t('Dictate')}
                  </button>
                </div>
                <textarea
                  rows={3}
                  required
                  value={impression}
                  onChange={(e) => setImpression(e.target.value)}
                  placeholder={t('Summary conclusion / core radiological diagnosis...')}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-cyan-200 font-bold text-xs focus:outline-none focus:border-cyan-500 leading-normal"
                />
              </div>

              {/* Recommendations & BI-RADS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    {t('Recommendations & Advice')}
                  </label>
                  <input
                    type="text"
                    value={recommendations}
                    onChange={(e) => setRecommendations(e.target.value)}
                    placeholder={t('e.g. Clinical correlation, follow up scan in 3 months')}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    {t('BI-RADS / Category (Optional)')}
                  </label>
                  <select
                    value={biRadsScore}
                    onChange={(e) => setBiRadsScore(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-200 focus:outline-none focus:border-cyan-500"
                  >
                    <option value="">{t('None / Not Applicable')}</option>
                    <option value="BI-RADS 1 (Negative)">{t('BI-RADS 1 (Negative)')}</option>
                    <option value="BI-RADS 2 (Benign)">{t('BI-RADS 2 (Benign)')}</option>
                    <option value="BI-RADS 3 (Probably Benign)">{t('BI-RADS 3 (Probably Benign)')}</option>
                    <option value="BI-RADS 4A (Low Suspicion)">{t('BI-RADS 4A (Low Suspicion)')}</option>
                    <option value="BI-RADS 4B (Moderate Suspicion)">{t('BI-RADS 4B (Moderate Suspicion)')}</option>
                    <option value="BI-RADS 5 (Highly Suggestive)">{t('BI-RADS 5 (Highly Suggestive)')}</option>
                  </select>
                </div>
              </div>

              {/* Critical Finding Alert Section */}
              <div className="p-3 bg-red-950/40 border border-red-700/50 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-red-300">
                  <input
                    type="checkbox"
                    checked={isCritical}
                    onChange={(e) => setIsCritical(e.target.checked)}
                    className="rounded text-red-600 focus:ring-red-500"
                  />
                  <span>⚠️ {t('Flag as Critical Radiology Finding (Immediate Notification Required)')}</span>
                </label>

                {isCritical && (
                  <div className="pt-2 border-t border-red-800/40">
                    <label className="block text-red-200 text-xs font-semibold mb-1">
                      {t('Critical Result Verbally Communicated To')}:
                    </label>
                    <input
                      type="text"
                      value={criticalNotifiedTo}
                      onChange={(e) => setCriticalNotifiedTo(e.target.value)}
                      placeholder={t('e.g. Dr. P. Maharjan (Attending Neurologist) via Phone')}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-red-800 rounded-lg text-neutral-200 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        )}
      </main>

      <UnsavedChangesDialog
        open={pendingOrderId !== null}
        onStay={() => setPendingOrderId(null)}
        onDiscard={() => {
          setSelectedOrderId(pendingOrderId);
          setPendingOrderId(null);
        }}
      />
      {unsavedDialog}

      {/* Hidden Printable Component triggered by window.print() */}
      {printableReport && (
        <RadiologyReportPrint
          ref={printComponentRef}
          report={printableReport}
          order={currentOrder}
          study={study || undefined}
        />
      )}
    </div>
  );
}
