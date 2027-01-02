import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FaXRay,
  FaCalendarCheck,
  FaFileWaveform,
  FaCircleCheck,
  FaTriangleExclamation,
  FaMagnifyingGlass,
  FaCirclePlus,
  FaFilm,
  FaTag,
  FaRotate,
  FaClock,
  FaFilter,
  FaXmark,
  FaBedPulse,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { useToast } from '@/components/ui/toast';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { patientsApi } from '@/features/patients/api';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';
import { radiologyApi } from './api';
import {
  isRadiologyUrgency,
  type RadiologyOrder,
  type RadiologyProcedure,
  type RadiologyStats,
  type CreateRadiologyOrderRequest,
  type AcquireStudyRequest,
  type RadiologyStudy,
} from './types';
import { RadiologyHeader } from './RadiologyHeader';
import { RadiologyFilmLabelModal } from './RadiologyFilmLabel';
import { RadiologyStudyViewer } from './RadiologyStudyViewer';
import { RadiologyBodySelector, matchesRadiologyRegion } from './RadiologyBodySelector';

export function RadiologyQueuePage() {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // State
  const [orders, setOrders] = useState<RadiologyOrder[]>([]);
  const [stats, setStats] = useState<RadiologyStats | null>(null);
  const [procedures, setProcedures] = useState<RadiologyProcedure[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIpd, setActiveIpd] = useState<IpdAdmission | null>(null);
  const [wantChargeToIpd, setWantChargeToIpd] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedModality, setSelectedModality] = useState<string>('ALL');
  const [selectedUrgency, setSelectedUrgency] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Modals
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isAcquireModalOpen, setIsAcquireModalOpen] = useState(false);
  const [selectedOrderForAcquire, setSelectedOrderForAcquire] = useState<RadiologyOrder | null>(null);

  const [labelOrder, setLabelOrder] = useState<RadiologyOrder | null>(null);
  const [viewerStudy, setViewerStudy] = useState<RadiologyStudy | null>(null);
  const [mwlOpen, setMwlOpen] = useState(false);
  const [mwlLoading, setMwlLoading] = useState(false);
  const [mwlItems, setMwlItems] = useState<Record<string, unknown>[]>([]);
  const [orderBodyRegion, setOrderBodyRegion] = useState<string | null>(null);

  const openMwlFeed = async () => {
    setMwlOpen(true);
    setMwlLoading(true);
    try {
      const mod = selectedModality === 'ALL' ? undefined : selectedModality;
      const data = await radiologyApi.mwl(mod);
      setMwlItems(data || []);
    } catch {
      toast.error(t('Failed to load DICOM Modality Worklist'));
    } finally {
      setMwlLoading(false);
    }
  };

  const downloadMwlJson = () => {
    const blob = new Blob([JSON.stringify(mwlItems, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dicom-mwl-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // New Order Form State
  const [newOrder, setNewOrder] = useState<CreateRadiologyOrderRequest>({
    patientName: '',
    patientMrn: '',
    patientPhone: '',
    patientAgeGender: '',
    referringDoctorName: '',
    clinicalIndication: '',
    urgency: 'ROUTINE',
    isPregnant: false,
    serumCreatinine: undefined,
    contrastAllergyHistory: '',
    notes: '',
    items: [],
  });

  // Acquire Form State
  const [acquireData, setAcquireData] = useState<{
    technologistName: string;
    techniqueProtocol: string;
    kvp: string;
    mas: string;
    slicesCount: number;
    radiationDoseDlp: string;
    imageUrl: string;
  }>({
    // Everything here is recorded against a real patient's study, so nothing is pre-filled. The
    // radiographer's name, the exposure factors and the image URL used to arrive as invented
    // values (a stock internet photograph among them), saved verbatim by whoever clicked save.
    technologistName: '',
    techniqueProtocol: '',
    kvp: '',
    mas: '',
    slicesCount: 1,
    radiationDoseDlp: '',
    imageUrl: '',
  });

  // Load Initial Data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [statsData, ordersData, , procsData] = await Promise.all([
        // A failed stats call shows nothing, not invented counts. The old fallback reported three
        // orders and a pending report that did not exist.
        radiologyApi.stats().catch(() => null),
        radiologyApi.orders.list({
          status: selectedStatus === 'ALL' ? undefined : selectedStatus,
          urgency: selectedUrgency === 'ALL' ? undefined : selectedUrgency,
          search: search.trim() ? search.trim() : undefined,
          size: 50,
        }),
        radiologyApi.modalities.list().catch(() => []),
        radiologyApi.procedures.list().catch(() => []),
      ]);

      setStats(statsData);
      setOrders(ordersData?.content || []);
      setProcedures(procsData || []);
    } catch (err) {
      console.error('Failed to load radiology data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedStatus, selectedUrgency, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Pre-fill new order modal when navigated from IPD Workstation or Patient EMR (?patientId=...&chargeToIpd=1)
  useEffect(() => {
    const pidParam = searchParams.get('patientId');
    if (!pidParam) return;
    const pid = Number(pidParam);
    if (!pid || Number.isNaN(pid)) return;
    const chargeParam = searchParams.get('chargeToIpd') === '1';

    patientsApi
      .get(pid)
      .then((p) => {
        const ageGender = [p.ageYears != null ? `${p.ageYears}Y` : '', p.gender ? p.gender.charAt(0).toUpperCase() : '']
          .filter(Boolean)
          .join(' / ');
        setNewOrder((prev) => ({
          ...prev,
          patientId: p.id,
          patientName: p.fullName,
          patientMrn: p.mrn || '',
          patientPhone: p.phone || '',
          patientAgeGender: ageGender,
          referringDoctorId: p.referringDoctorId ?? undefined,
          referringDoctorName: p.referringDoctorName || '',
        }));
        setWantChargeToIpd(chargeParam);
        setIsOrderModalOpen(true);
        setSearchParams({}, { replace: true });
      })
      .catch(() => {
        /* ignore invalid patientId */
      });
  }, [searchParams, setSearchParams]);

  // Detect active IPD stay whenever a registered patient is attached to the new order
  useEffect(() => {
    if (!newOrder.patientId) {
      setActiveIpd(null);
      setWantChargeToIpd(false);
      return;
    }
    let cancelled = false;
    ipdApi.admissions
      .byPatient(newOrder.patientId)
      .then((list) => {
        if (cancelled) return;
        const admitted = list.find((a) => a.status === 'ADMITTED') ?? null;
        setActiveIpd(admitted);
        if (!admitted) setWantChargeToIpd(false);
      })
      .catch(() => {
        if (!cancelled) setActiveIpd(null);
      });
    return () => {
      cancelled = true;
    };
  }, [newOrder.patientId]);

  const applyPickedPatient = (p: PatientListItem) => {
    const ageGender = [p.ageYears != null ? `${p.ageYears}Y` : '', p.gender ? p.gender.charAt(0).toUpperCase() : '']
      .filter(Boolean)
      .join(' / ');
    setNewOrder((prev) => ({
      ...prev,
      patientId: p.id,
      patientName: p.fullName,
      patientMrn: p.mrn || '',
      patientPhone: p.phone || '',
      patientAgeGender: ageGender,
      referringDoctorName: p.referringDoctorName || prev.referringDoctorName || '',
    }));
  };

  // Handle Order Create
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrder.patientName || newOrder.items.length === 0) {
      alert(t('Please fill patient name and select at least one procedure.'));
      return;
    }

    try {
      await radiologyApi.orders.create({
        ...newOrder,
        chargeToIpd: !!(activeIpd && wantChargeToIpd),
        ipdAdmissionId: activeIpd && wantChargeToIpd ? activeIpd.id : undefined,
      });
      setIsOrderModalOpen(false);
      setActiveIpd(null);
      setWantChargeToIpd(false);
      setNewOrder({
        patientId: undefined,
        patientName: '',
        patientMrn: '',
        patientPhone: '',
        patientAgeGender: '',
        referringDoctorName: '',
        clinicalIndication: '',
        urgency: 'ROUTINE',
        isPregnant: false,
        items: [],
      });
      loadData();
    } catch (err) {
      console.error('Failed to create order:', err);
      alert(t('Error creating order. Please check backend status.'));
    }
  };

  // Handle Acquire Scan
  const handleAcquireSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForAcquire) return;

    const firstItem = selectedOrderForAcquire.items[0];
    const payload: AcquireStudyRequest = {
      orderId: selectedOrderForAcquire.id,
      orderItemId: firstItem?.id,
      modalityCode: firstItem?.modalityCode || 'XRAY',
      bodyPart: 'CHEST',
      techniqueProtocol: acquireData.techniqueProtocol,
      kvp: acquireData.kvp,
      mas: acquireData.mas,
      slicesCount: acquireData.slicesCount,
      radiationDoseDlp: acquireData.radiationDoseDlp,
      technologistName: acquireData.technologistName,
      // No URL, no image row: an acquisition with nothing attached is recorded as having no image
      // rather than one pointing nowhere.
      images: acquireData.imageUrl.trim()
        ? [
            {
              imageType: 'JPEG',
              imageUrl: acquireData.imageUrl.trim(),
              thumbnailUrl: acquireData.imageUrl.trim(),
              instanceNumber: 1,
              seriesDescription: `${firstItem?.procedureName || 'Exam'} Series 1`,
            },
          ]
        : [],
    };

    try {
      await radiologyApi.studies.acquire(payload);
      setIsAcquireModalOpen(false);
      setSelectedOrderForAcquire(null);
      loadData();
    } catch (err) {
      console.error('Failed to acquire study:', err);
      alert(t('Error saving acquisition.'));
    }
  };

  // Filtered orders by modality tab
  const displayedOrders = orders.filter((o) => {
    if (selectedModality === 'ALL') return true;
    return o.items.some((item) => item.modalityCode === selectedModality);
  });

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <RadiologyHeader />

      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
        {/* KPI Summary Row */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {/* Card 1: Total Orders */}
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Total Orders Today')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.totalOrdersToday ?? 0}
              </div>
            </div>
            <FaCalendarCheck className="text-sm text-muted/70 mt-0.5" />
          </div>

          {/* Card 2: Pending Acquisition */}
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Pending Scan')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.pendingAcquisitions ?? 0}
              </div>
            </div>
            <FaXRay className="text-sm text-muted/70 mt-0.5" />
          </div>

          {/* Card 3: Pending Reporting */}
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('To Be Reported')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.pendingReports ?? 0}
              </div>
            </div>
            <FaFileWaveform className="text-sm text-muted/70 mt-0.5" />
          </div>

          {/* Card 4: Verified & Released */}
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Verified Reports')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.verifiedToday ?? 0}
              </div>
            </div>
            <FaCircleCheck className="text-sm text-muted/70 mt-0.5" />
          </div>

          {/* Card 5: Critical Alerts */}
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between col-span-2 md:col-span-1">
            <div>
              <div className="text-xs font-medium text-muted">{t('Critical Alerts')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.criticalAlertsCount ?? 0}
              </div>
            </div>
            <FaTriangleExclamation className="text-sm text-muted/70 mt-0.5" />
          </div>
        </div>

        {/* Filter & Action Bar */}
        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[260px] max-w-md">
              <FaMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
              <input
                type="text"
                placeholder={t('Search by Patient Name, MRN, Order #...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all"
              />
            </div>

            {/* Quick Filter Selectors & Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[140px]">
                <Select
                  size="sm"
                  value={selectedUrgency}
                  onChange={(e) => setSelectedUrgency(e.target.value)}
                  options={[
                    { value: 'ALL', label: t('All Urgencies') },
                    { value: 'ROUTINE', label: t('Routine') },
                    { value: 'URGENT', label: t('Urgent') },
                    { value: 'STAT_EMERGENCY', label: t('STAT Emergency') },
                  ]}
                />
              </div>

              <div className="min-w-[145px]">
                <Select
                  size="sm"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  options={[
                    { value: 'ALL', label: t('All Statuses') },
                    { value: 'ORDERED', label: t('Ordered') },
                    { value: 'ACQUIRED', label: t('Acquired (PACS)') },
                    { value: 'REPORTED', label: t('Reported') },
                    { value: 'VERIFIED', label: t('Verified') },
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={loadData}
                className="p-2 text-neutral-500 hover:text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors"
                title={t('Refresh Queue')}
              >
                <FaRotate />
              </button>

              <button
                type="button"
                onClick={openMwlFeed}
                className="px-3 py-2 bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                title={t('DICOM Modality Worklist (MWL) JSON feed')}
              >
                <FaFilm />
                {t('MWL Feed')}
              </button>

              <button
                type="button"
                onClick={() => setIsOrderModalOpen(true)}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
              >
                <FaCirclePlus />
                {t('New Imaging Order')}
              </button>
            </div>
          </div>

          {/* Modality Filter Tabs */}
          <div className="flex items-center gap-2 pt-2 border-t border-neutral-100 overflow-x-auto no-scrollbar">
            <span className="text-xs font-semibold text-neutral-500 flex items-center gap-1 mr-1">
              <FaFilter className="text-[10px]" />
              {t('Modality')}:
            </span>
            {['ALL', 'XRAY', 'USG', 'CT', 'MRI', 'MAMMOGRAPHY'].map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setSelectedModality(mod)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  selectedModality === mod
                    ? 'bg-neutral-900 text-white shadow-xs'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                }`}
              >
                {mod === 'ALL' ? t('All Modalities') : mod}
              </button>
            ))}
          </div>
        </div>

        {/* Worklist Orders Table */}
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/50">
            <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <FaClock className="text-cyan-600" />
              {t('Active Radiology Examination Worklist')} ({displayedOrders.length})
            </h2>
          </div>

          {loading ? (
            <div className="p-12 text-center text-neutral-500 text-xs">
              <FaRotate className="animate-spin text-lg mx-auto mb-2 text-cyan-600" />
              {t('Loading examination orders...')}
            </div>
          ) : displayedOrders.length === 0 ? (
            <div className="p-12 text-center text-neutral-500 text-xs">
              <FaXRay className="text-3xl text-neutral-300 mx-auto mb-2" />
              {t('No radiology orders match the selected filters.')}
            </div>
          ) : (
            <>
              {/* Mobile / Tablet Radiology Cards (< lg) */}
              <div className="divide-y divide-neutral-200 lg:hidden">
                {displayedOrders.map((order) => {
                  const isStat = order.urgency === 'STAT_EMERGENCY';
                  const isUrgent = order.urgency === 'URGENT';
                  return (
                    <div
                      key={order.id}
                      className={`p-3.5 space-y-2.5 text-xs ${isStat ? 'bg-red-50/30 border-l-4 border-l-red-500' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-neutral-900">{order.orderNumber}</span>
                            {isStat ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-700">STAT</span>
                            ) : isUrgent ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Urgent</span>
                            ) : null}
                          </div>
                          <div className="mt-0.5 font-bold text-sm text-neutral-900 truncate">{order.patientName}</div>
                          <div className="text-[11px] text-neutral-500">
                            {order.patientMrn ? `MRN: ${order.patientMrn}` : ''}{' '}
                            {order.patientAgeGender ? `· ${order.patientAgeGender}` : ''} · {order.referringDoctorName || t('Self / Hospital OPD')}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            order.status === 'REPORTED' || order.status === 'VERIFIED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : order.status === 'ACQUIRED'
                              ? 'bg-cyan-100 text-cyan-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {order.items.map((it) => (
                          <div key={it.id || it.procedureCode} className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800">{it.modalityCode}</span>
                            <span className="font-semibold text-neutral-900 truncate">{it.procedureName}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                        {(order.status === 'ORDERED' || order.status === 'SCHEDULED') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrderForAcquire(order);
                              setIsAcquireModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                          >
                            <FaXRay className="text-[10px]" />
                            {t('Acquire')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/app/radiology/reporting?orderId=${order.id}`)}
                          className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                        >
                          <FaFileWaveform className="text-[10px]" />
                          {t('Report')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLabelOrder(order)}
                          className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg border border-neutral-200"
                          title={t('Print Thermal Film Jacket Label')}
                        >
                          <FaTag className="text-[11px]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Zero-Scroll Fixed-Width Desktop Table (lg+) */}
              <div className="hidden lg:block">
                <table className="w-full table-fixed text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50/75 border-b border-neutral-200 text-neutral-500 font-semibold uppercase text-[10px] tracking-wider">
                      <th className="w-[24%] py-2.5 px-3.5">{t('Order & Patient')}</th>
                      <th className="w-[30%] py-2.5 px-3">{t('Modality, Procedure & Ref')}</th>
                      <th className="w-[20%] py-2.5 px-3">{t('Urgency & Status')}</th>
                      <th className="w-[26%] py-2.5 px-3.5 text-right">{t('Workstation Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {displayedOrders.map((order) => {
                      const isStat = order.urgency === 'STAT_EMERGENCY';
                      const isUrgent = order.urgency === 'URGENT';

                      return (
                        <tr
                          key={order.id}
                          className={`hover:bg-neutral-50/70 transition-colors ${
                            isStat ? 'bg-red-50/20' : ''
                          }`}
                        >
                          <td className="py-3 px-3.5 align-top">
                            <div className="font-bold text-neutral-900 truncate" title={order.patientName}>{order.patientName}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-neutral-500">
                              <span className="font-mono font-semibold text-neutral-800">{order.orderNumber}</span>
                              {order.patientMrn && <span className="font-mono">{order.patientMrn}</span>}
                            </div>
                            <div className="text-[10px] text-neutral-500">
                              {new Date(order.createdAt).toLocaleDateString()}
                              {order.patientAgeGender ? ` · ${order.patientAgeGender}` : ''}
                            </div>
                            {order.isPregnant && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-pink-100 text-pink-700">
                                {t('Pregnant (Shielding Req)')}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 align-top">
                            {order.items.map((it) => (
                              <div key={it.id || it.procedureCode} className="flex items-center gap-1.5 min-w-0 mb-0.5">
                                <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800">
                                  {it.modalityCode}
                                </span>
                                <span className="font-semibold text-neutral-900 truncate" title={it.procedureName}>{it.procedureName}</span>
                              </div>
                            ))}
                            <div className="text-[11px] text-neutral-600 truncate">
                              {order.referringDoctorName || t('Self / Hospital OPD')}
                            </div>
                            {order.clinicalIndication && (
                              <div className="text-[11px] text-neutral-500 italic mt-0.5 truncate" title={order.clinicalIndication}>
                                {t('Ind')}: {order.clinicalIndication}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 align-top">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  order.status === 'REPORTED' || order.status === 'VERIFIED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : order.status === 'ACQUIRED'
                                    ? 'bg-cyan-100 text-cyan-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {order.status}
                              </span>
                              {isStat ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-700 border border-red-300">
                                  {t('STAT')}
                                </span>
                              ) : isUrgent ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                  {t('Urgent')}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-700">
                                  {t('Routine')}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3.5 align-top text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              {(order.status === 'ORDERED' || order.status === 'SCHEDULED') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrderForAcquire(order);
                                    setIsAcquireModalOpen(true);
                                  }}
                                  className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title={t('Acquire Scan & Upload Images')}
                                >
                                  <FaXRay className="text-[10px]" />
                                  {t('Acquire')}
                                </button>
                              )}

                              {(order.status === 'ACQUIRED' || order.status === 'REPORTED' || order.status === 'VERIFIED') && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const studiesRes = await radiologyApi.studies.list({ search: order.orderNumber });
                                      if (studiesRes.content && studiesRes.content.length > 0) {
                                        setViewerStudy(studiesRes.content[0] || null);
                                      } else {
                                        toast.error(
                                          t('No acquired imaging study found in PACS for this order.'),
                                        );
                                      }
                                    } catch (err) {
                                      console.error('Error fetching study:', err);
                                      toast.error(t('Could not load the imaging study for this order.'));
                                    }
                                  }}
                                  className="px-2 py-1 bg-neutral-900 hover:bg-black text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title={t('Launch PACS / DICOM Viewer')}
                                >
                                  <FaFilm className="text-[10px]" />
                                  {t('PACS')}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => navigate(`/app/radiology/reporting?orderId=${order.id}`)}
                                className="px-2 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                title={t('Open Diagnostic Reporting Workstation')}
                              >
                                <FaFileWaveform className="text-[10px]" />
                                {t('Report')}
                              </button>

                              <button
                                type="button"
                                onClick={() => setLabelOrder(order)}
                                className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors border border-neutral-200 cursor-pointer"
                                title={t('Print Thermal Film Jacket Label')}
                              >
                                <FaTag className="text-[11px]" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Modal 1: New Radiology Imaging Order */}
      <Modal
        open={isOrderModalOpen}
        onClose={() => setIsOrderModalOpen(false)}
        title={t('Create Radiology Imaging Order')}
        description={t('Register an imaging study, link a patient or active IPD folio, and assign urgency.')}
        icon={<FaCirclePlus className="h-4 w-4" />}
        size="lg"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsOrderModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="rad-order-form">
              {t('Confirm & Register Order')}
            </Button>
          </>
        }
      >
        <form id="rad-order-form" onSubmit={handleCreateOrder} className="space-y-4 text-xs">
              <div className="p-3 bg-cyan-50/70 border border-cyan-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-cyan-900">
                    {t('Link Registered Hospital Patient (Optional — Auto-fills & Detects IPD Stay)')}
                  </span>
                  {newOrder.patientId && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewOrder((prev) => ({ ...prev, patientId: undefined }));
                        setActiveIpd(null);
                        setWantChargeToIpd(false);
                      }}
                      className="text-[11px] font-semibold text-cyan-700 hover:underline"
                    >
                      {t('Clear Link')}
                    </button>
                  )}
                </div>
                <PatientPicker autoFocus onSelect={applyPickedPatient} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Patient Full Name')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrder.patientName}
                    onChange={(e) => setNewOrder({ ...newOrder, patientName: e.target.value })}
                    placeholder={t('e.g. Ramesh Adhikari')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Patient MRN / Hospital Number')}
                  </label>
                  <input
                    type="text"
                    value={newOrder.patientMrn || ''}
                    onChange={(e) => setNewOrder({ ...newOrder, patientMrn: e.target.value })}
                    placeholder={t('e.g. MRN-10920')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Age / Gender')}
                  </label>
                  <input
                    type="text"
                    value={newOrder.patientAgeGender || ''}
                    onChange={(e) => setNewOrder({ ...newOrder, patientAgeGender: e.target.value })}
                    placeholder={t('e.g. 42Y / M')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Phone Number')}
                  </label>
                  <input
                    type="text"
                    value={newOrder.patientPhone || ''}
                    onChange={(e) => setNewOrder({ ...newOrder, patientPhone: e.target.value })}
                    placeholder={t('e.g. 9841000000')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Referring Clinician / Doctor')}
                  </label>
                  <input
                    type="text"
                    value={newOrder.referringDoctorName || ''}
                    onChange={(e) => setNewOrder({ ...newOrder, referringDoctorName: e.target.value })}
                    placeholder={t('e.g. Dr. Ramesh Shrestha')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Urgency Priority')}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {
                          value: 'ROUTINE',
                          label: 'Routine',
                          dot: 'bg-emerald-500',
                          activeClass: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
                        },
                        {
                          value: 'URGENT',
                          label: 'Urgent',
                          dot: 'bg-amber-500',
                          activeClass: 'border-amber-500/50 bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/20',
                        },
                        {
                          value: 'STAT_EMERGENCY',
                          label: 'STAT',
                          dot: 'bg-rose-500',
                          activeClass: 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25',
                        },
                      ] as const
                    ).map((urg) => {
                      const active = newOrder.urgency === urg.value;
                      return (
                        <button
                          key={urg.value}
                          type="button"
                          onClick={() => {
                            if (isRadiologyUrgency(urg.value)) {
                              setNewOrder({ ...newOrder, urgency: urg.value });
                            }
                          }}
                          aria-pressed={active}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-all ${
                            active
                              ? urg.activeClass
                              : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground'
                          }`}
                        >
                          <span className={`h-2 w-2 shrink-0 rounded-full ${urg.dot}`} aria-hidden />
                          {t(urg.label)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Visual Body-Part Filter & Procedure Selection */}
              <div className="space-y-2.5">
                <RadiologyBodySelector
                  procedures={procedures}
                  selectedRegion={orderBodyRegion}
                  onSelectRegion={setOrderBodyRegion}
                />
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {t('Select Imaging Procedure')} *
                  </label>
                  <Combobox
                    value={newOrder.items[0]?.procedureCode ?? ''}
                    onChange={(code) => {
                      const proc = procedures.find((p) => p.code === code);
                      if (proc) {
                        setNewOrder({
                          ...newOrder,
                          items: [
                            {
                              procedureId: proc.id,
                              procedureCode: proc.code,
                              procedureName: proc.name,
                              modalityCode: proc.modalityCode,
                              price: proc.price,
                            },
                          ],
                        });
                      }
                    }}
                    clearable={false}
                    placeholder={t('-- Choose Examination Procedure --')}
                    options={(
                      orderBodyRegion
                        ? (() => {
                            const matched = procedures.filter((p) => matchesRadiologyRegion(p, orderBodyRegion));
                            return matched.length > 0 ? matched : procedures;
                          })()
                        : procedures
                    ).map((p) => ({
                      value: p.code,
                      label: p.name,
                      badge: p.modalityCode,
                      description: `NPR ${p.price}`,
                    }))}
                  />
                </div>
              </div>

              {/* Clinical Indication */}
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  {t('Clinical Indication / Symptoms / Provisional Diagnosis')}
                </label>
                <textarea
                  rows={2}
                  value={newOrder.clinicalIndication || ''}
                  onChange={(e) => setNewOrder({ ...newOrder, clinicalIndication: e.target.value })}
                  placeholder={t('e.g. Persistent dry cough for 3 weeks, mild evening fever, rule out pulmonary Kochs')}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Safety Checklist */}
              <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl space-y-2">
                <div className="font-bold text-amber-900 text-xs flex items-center gap-1.5">
                  <FaTriangleExclamation />
                  {t('Radiation Safety & Contrast Screening')}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-neutral-800">
                    <input
                      type="checkbox"
                      checked={newOrder.isPregnant || false}
                      onChange={(e) => setNewOrder({ ...newOrder, isPregnant: e.target.checked })}
                      className="rounded text-cyan-600 focus:ring-cyan-500"
                    />
                    <span>{t('Patient is Pregnant / Suspected Pregnancy')}</span>
                  </label>
                </div>
              </div>

              {activeIpd && (
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-indigo-900 font-semibold">
                    <FaBedPulse className="text-indigo-600" />
                    <span>
                      {t('Active IPD Stay')}: {activeIpd.wardName} · {t('Bed')} {activeIpd.bedNumber} ({activeIpd.admissionNumber})
                    </span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-indigo-950">
                    <input
                      type="checkbox"
                      checked={wantChargeToIpd}
                      onChange={(e) => setWantChargeToIpd(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>{t('Post directly to IPD Folio (No Upfront Counter Collection)')}</span>
                  </label>
                </div>
              )}
        </form>
      </Modal>

      {/* Modal 2: Quick Scan Acquisition */}
      <Modal
        open={Boolean(isAcquireModalOpen && selectedOrderForAcquire)}
        onClose={() => setIsAcquireModalOpen(false)}
        title={t('Log Scan Acquisition & Attach PACS Image')}
        description={t('Record acquisition protocol, exposure parameters, and PACS image reference.')}
        icon={<FaXRay className="h-4 w-4" />}
        tone="warning"
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsAcquireModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="rad-acquire-form">
              {t('Log Acquisition & Send to PACS')}
            </Button>
          </>
        }
      >
        {selectedOrderForAcquire && (
          <form id="rad-acquire-form" onSubmit={handleAcquireSubmit} className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5 text-xs space-y-1">
              <div className="font-semibold text-foreground">{selectedOrderForAcquire.patientName}</div>
              <div className="text-muted">
                {t('Exam')}: {selectedOrderForAcquire.items[0]?.procedureName} ({selectedOrderForAcquire.items[0]?.modalityCode})
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label={t('Radiographer / Technologist')}
                placeholder={t('Who performed the acquisition')}
                value={acquireData.technologistName}
                onChange={(e) => setAcquireData({ ...acquireData, technologistName: e.target.value })}
              />
              <Input
                label={t('Technique / Protocol')}
                placeholder={t('e.g. Digital Radiography (PA View)')}
                value={acquireData.techniqueProtocol}
                onChange={(e) => setAcquireData({ ...acquireData, techniqueProtocol: e.target.value })}
              />
              <Input
                label={t('kVp')}
                placeholder={t('As set on the modality')}
                value={acquireData.kvp}
                onChange={(e) => setAcquireData({ ...acquireData, kvp: e.target.value })}
              />
              <Input
                label={t('mAs')}
                placeholder={t('As set on the modality')}
                value={acquireData.mas}
                onChange={(e) => setAcquireData({ ...acquireData, mas: e.target.value })}
              />
            </div>

            <Input
              label={t('PACS DICOM / Image URL')}
              value={acquireData.imageUrl}
              onChange={(e) => setAcquireData({ ...acquireData, imageUrl: e.target.value })}
              placeholder={t('https://...')}
              className="font-mono text-xs"
            />
          </form>
        )}
      </Modal>

      {/* Modal 3: DICOM Study Viewer */}
      {viewerStudy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-hidden">
          <div className="relative w-full max-w-5xl h-[88vh] flex flex-col bg-neutral-950 rounded-2xl overflow-hidden shadow-2xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setViewerStudy(null)}
              className="absolute top-3 right-3 z-30 p-2 text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors"
            >
              <FaXmark className="text-sm" />
            </button>
            <RadiologyStudyViewer study={viewerStudy} className="w-full h-full" />
          </div>
        </div>
      )}

      {/* Thermal Film Label Modal */}
      {labelOrder && (
        <RadiologyFilmLabelModal
          order={labelOrder}
          onClose={() => setLabelOrder(null)}
        />
      )}

      {/* DICOM Modality Worklist (MWL) Modal */}
      <Modal
        open={mwlOpen}
        onClose={() => setMwlOpen(false)}
        title={t('DICOM Modality Worklist (MWL)')}
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-neutral-50 border border-neutral-200">
            <div className="text-xs font-mono text-neutral-700 break-all">
              {`${window.location.origin}/api/radiology/mwl${selectedModality !== 'ALL' ? `?modalityCode=${selectedModality}` : ''}`}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const endpoint = `${window.location.origin}/api/radiology/mwl${selectedModality !== 'ALL' ? `?modalityCode=${selectedModality}` : ''}`;
                  navigator.clipboard?.writeText(endpoint);
                  toast.success(t('MWL endpoint copied'));
                }}
              >
                {t('Copy URL')}
              </Button>
              <Button variant="primary" size="sm" onClick={downloadMwlJson} disabled={mwlItems.length === 0}>
                {t('Download JSON')}
              </Button>
            </div>
          </div>

          <p className="text-xs text-neutral-500">
            {t('Point your local CR/DR X-ray, USG, or Orthanc/DCMTK MWL bridge to this endpoint to auto-populate patient worklists.')}
          </p>

          {mwlLoading ? (
            <div className="py-8 text-center text-xs text-neutral-500">{t('Loading worklist...')}</div>
          ) : mwlItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-500">{t('No active studies in MWL queue.')}</div>
          ) : (
            <pre className="max-h-80 overflow-auto p-3 rounded-lg bg-neutral-900 text-neutral-100 text-[11px] font-mono">
              {JSON.stringify(mwlItems, null, 2)}
            </pre>
          )}
        </div>
      </Modal>
    </div>
  );
}
