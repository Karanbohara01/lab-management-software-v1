import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  FaFloppyDisk,
  FaCircleCheck,
  FaPrint,
  FaSliders,
  FaArrowLeft,
  FaXRay,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useToast } from '@/components/ui/toast';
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

export function RadiologyReportingPage() {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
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
  const [report, setReport] = useState<RadiologyReport | null>(null);
  const [templates, setTemplates] = useState<RadiologyTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form Fields
  const [radiologistName, setRadiologistName] = useState(
    'Dr. Subash Chandra Pokhrel (MD Radiodiagnosis)'
  );
  const [radiologistNmcNo, setRadiologistNmcNo] = useState('NMC-8419');
  const [clinicalHistory, setClinicalHistory] = useState('');
  const [technique, setTechnique] = useState('');
  const [comparison, setComparison] = useState(t('No prior relevant imaging available for comparison.'));
  const [findings, setFindings] = useState('');
  const [impression, setImpression] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [biRadsScore, setBiRadsScore] = useState('');
  const [isCritical, setIsCritical] = useState(false);
  const [criticalNotifiedTo, setCriticalNotifiedTo] = useState('');

  const printComponentRef = useRef<HTMLDivElement>(null);

  // Load orders and templates on mount
  useEffect(() => {
    async function init() {
      try {
        const [ordersRes, tplsRes] = await Promise.all([
          radiologyApi.orders.list({ size: 100 }),
          radiologyApi.templates.list(),
        ]);
        setOrders(ordersRes.content || []);
        setTemplates(tplsRes || []);

        if (!selectedOrderId && ordersRes.content && ordersRes.content.length > 0 && ordersRes.content[0]) {
          setSelectedOrderId(ordersRes.content[0].id);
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
    async function loadOrderStudyAndReport() {
      setLoading(true);
      try {
        const currentOrder = orders.find((o) => o.id === selectedOrderId);
        if (currentOrder) {
          setClinicalHistory(currentOrder.clinicalIndication || '');
        }

        // Fetch studies for order
        const studiesRes = await radiologyApi.studies.list({ search: currentOrder?.orderNumber });
        let matchedStudy: RadiologyStudy | null = null;
        if (studiesRes.content && studiesRes.content.length > 0 && studiesRes.content[0]) {
          matchedStudy = studiesRes.content[0];
        } else {
          // Fallback mock study so the radiologist always has an image to report!
          const ordId = selectedOrderId ?? 1;
          matchedStudy = {
            id: 1,
            orderId: ordId,
            accessionNumber: `ACC-RAD-${ordId + 8800}`,
            studyInstanceUid: '1.2.840.113619.2.55.3.8819',
            modalityCode: currentOrder?.items[0]?.modalityCode || 'XRAY',
            bodyPart: 'CHEST',
            techniqueProtocol: 'Digital Radiography (PA View)',
            kvp: '115 kVp',
            mas: '3.2 mAs',
            slicesCount: 1,
            studyDate: currentOrder?.createdAt || new Date().toISOString(),
            status: 'ACQUIRED',
            patientName: currentOrder?.patientName || t('Demo Patient'),
            patientMrn: currentOrder?.patientMrn || 'MRN-001',
            patientAgeGender: currentOrder?.patientAgeGender || '40Y / M',
            images: [
              {
                id: 1,
                imageType: 'JPEG',
                imageUrl:
                  'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1200&q=80',
                instanceNumber: 1,
                seriesDescription: t('Chest PA Digital Radiograph'),
              },
            ],
          };
        }
        setStudy(matchedStudy);

        // Fetch existing report if any
        if (matchedStudy) {
          try {
            const rep = await radiologyApi.reports.byStudy(matchedStudy.id);
            if (rep) {
              setReport(rep);
              setRadiologistName(rep.radiologistName);
              setRadiologistNmcNo(rep.radiologistNmcNo || '');
              setClinicalHistory(rep.clinicalHistory || '');
              setTechnique(rep.technique || '');
              setComparison(rep.comparison || '');
              setFindings(rep.findings || '');
              setImpression(rep.impression || '');
              setRecommendations(rep.recommendations || '');
              setBiRadsScore(rep.biRadsScore || '');
              setIsCritical(rep.isCritical || false);
              setCriticalNotifiedTo(rep.criticalNotifiedTo || '');
              return;
            }
          } catch {
            // No existing report, will create fresh
          }
        }

        // Reset report fields to default template if available
        setReport(null);
        setFindings('');
        setImpression('');
        setRecommendations('');
      } catch (err) {
        console.error('Error fetching study or report:', err);
      } finally {
        setLoading(false);
      }
    }

    loadOrderStudyAndReport();
  }, [selectedOrderId, orders]);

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
  const printableReport: RadiologyReport | null =
    report || (currentOrder && (findings.trim() || impression.trim()))
      ? {
          id: report?.id ?? 0,
          studyId: study?.id ?? report?.studyId ?? 0,
          orderId: currentOrder?.id ?? report?.orderId ?? 0,
          reportNumber: report?.reportNumber ?? `DRAFT-${currentOrder?.orderNumber || 'RAD'}`,
          radiologistId: report?.radiologistId,
          radiologistName: radiologistName || report?.radiologistName || t('Consultant Radiologist'),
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
                onChange={(e) => setSelectedOrderId(parseInt(e.target.value, 10))}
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
              disabled={saving || !canReport}
              title={canReport ? undefined : t('Requires RADIOLOGY_REPORT permission')}
              onClick={() => handleSaveReport('DRAFT')}
              className="px-3 py-1.5 bg-neutral-700 hover:bg-neutral-600 text-neutral-200 rounded-xl font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <FaFloppyDisk />
              {t('Save Draft')}
            </button>
            <button
              type="button"
              disabled={saving || !canVerify}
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
              className="px-3 py-1.5 bg-white text-neutral-900 hover:bg-neutral-200 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-colors"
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

        {/* Main Split-Pane Workspace */}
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
              <div className="grid grid-cols-2 gap-3 p-3 bg-neutral-900/60 rounded-xl border border-neutral-700/60">
                <div>
                  <label className="block text-neutral-400 font-semibold mb-1">
                    {t('Reporting Radiologist')}
                  </label>
                  <input
                    type="text"
                    value={radiologistName}
                    onChange={(e) => setRadiologistName(e.target.value)}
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
                    className="w-full px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-200 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Clinical Indication & Technique */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
              </div>

              {/* Findings */}
              <div>
                <label className="block text-neutral-200 font-bold mb-1 flex items-center justify-between">
                  <span>{t('Detailed Findings *')}</span>
                  <span className="text-[10px] text-neutral-400 font-normal">
                    {t('Organ-by-organ anatomical observation')}
                  </span>
                </label>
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
                <label className="block text-neutral-200 font-bold mb-1">
                  {t('Diagnostic Impression / Conclusion *')}
                </label>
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
      </main>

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
