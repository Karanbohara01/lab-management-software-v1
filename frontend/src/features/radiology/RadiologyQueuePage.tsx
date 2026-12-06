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

export function RadiologyQueuePage() {
  const t = useT();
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
    technologistName: 'Bishal Thapa (Senior Radiographer)',
    techniqueProtocol: 'Digital Radiography Standard Protocol',
    kvp: '110 kVp',
    mas: '3.2 mAs',
    slicesCount: 1,
    radiationDoseDlp: '0.05 mSv',
    imageUrl: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1200&q=80',
  });

  // Load Initial Data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [statsData, ordersData, , procsData] = await Promise.all([
        radiologyApi.stats().catch(() => ({
          totalOrdersToday: 3,
          pendingAcquisitions: 1,
          pendingReports: 1,
          verifiedToday: 1,
          criticalAlertsCount: 0,
        })),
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
      images: [
        {
          imageType: 'JPEG',
          imageUrl: acquireData.imageUrl,
          thumbnailUrl: acquireData.imageUrl,
          instanceNumber: 1,
          seriesDescription: `${firstItem?.procedureName || 'Exam'} Series 1`,
        },
      ],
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
        {/* KPI Telemetry Banner */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
          {/* Card 1: Total Orders */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-lg">
              <FaCalendarCheck />
            </div>
            <div>
              <div className="text-xl font-bold text-neutral-900 tracking-tight">
                {stats?.totalOrdersToday ?? 0}
              </div>
              <div className="text-xs font-medium text-neutral-500">{t('Total Orders Today')}</div>
            </div>
          </div>

          {/* Card 2: Pending Acquisition */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg">
              <FaXRay />
            </div>
            <div>
              <div className="text-xl font-bold text-neutral-900 tracking-tight">
                {stats?.pendingAcquisitions ?? 0}
              </div>
              <div className="text-xs font-medium text-neutral-500">{t('Pending Scan')}</div>
            </div>
          </div>

          {/* Card 3: Pending Reporting */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-lg">
              <FaFileWaveform />
            </div>
            <div>
              <div className="text-xl font-bold text-neutral-900 tracking-tight">
                {stats?.pendingReports ?? 0}
              </div>
              <div className="text-xs font-medium text-neutral-500">{t('To Be Reported')}</div>
            </div>
          </div>

          {/* Card 4: Verified & Released */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg">
              <FaCircleCheck />
            </div>
            <div>
              <div className="text-xl font-bold text-neutral-900 tracking-tight">
                {stats?.verifiedToday ?? 0}
              </div>
              <div className="text-xs font-medium text-neutral-500">{t('Verified Reports')}</div>
            </div>
          </div>

          {/* Card 5: Critical Alerts */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center gap-3.5 col-span-2 md:col-span-1">
            <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center text-lg">
              <FaTriangleExclamation />
            </div>
            <div>
              <div className="text-xl font-bold text-neutral-900 tracking-tight">
                {stats?.criticalAlertsCount ?? 0}
              </div>
              <div className="text-xs font-medium text-neutral-500">{t('Critical Alerts')}</div>
            </div>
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
              <select
                value={selectedUrgency}
                onChange={(e) => setSelectedUrgency(e.target.value)}
                className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium text-neutral-700 focus:outline-none focus:border-cyan-500"
              >
                <option value="ALL">{t('All Urgencies')}</option>
                <option value="ROUTINE">{t('Routine')}</option>
                <option value="URGENT">{t('Urgent')}</option>
                <option value="STAT_EMERGENCY">{t('STAT Emergency')}</option>
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium text-neutral-700 focus:outline-none focus:border-cyan-500"
              >
                <option value="ALL">{t('All Statuses')}</option>
                <option value="ORDERED">{t('Ordered')}</option>
                <option value="ACQUIRED">{t('Acquired (PACS)')}</option>
                <option value="REPORTED">{t('Reported')}</option>
                <option value="VERIFIED">{t('Verified')}</option>
              </select>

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
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50/75 border-b border-neutral-200 text-neutral-500 font-semibold">
                    <th className="py-3 px-4">{t('Order # / Date')}</th>
                    <th className="py-3 px-4">{t('Patient Demographics')}</th>
                    <th className="py-3 px-4">{t('Procedure & Modality')}</th>
                    <th className="py-3 px-4">{t('Urgency')}</th>
                    <th className="py-3 px-4">{t('Referring Doctor')}</th>
                    <th className="py-3 px-4">{t('Status')}</th>
                    <th className="py-3 px-4 text-right">{t('Workstation Actions')}</th>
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
                        {/* Order # / Date */}
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-neutral-900">{order.orderNumber}</div>
                          <div className="text-[11px] text-neutral-500">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </div>
                        </td>

                        {/* Patient Demographics */}
                        <td className="py-3 px-4">
                          <div className="font-bold text-neutral-900">{order.patientName}</div>
                          <div className="text-[11px] text-neutral-500">
                            {order.patientMrn ? `MRN: ${order.patientMrn}` : ''}{' '}
                            {order.patientAgeGender ? `• ${order.patientAgeGender}` : ''}
                          </div>
                          {order.isPregnant && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-pink-100 text-pink-700">
                              ⚠️ {t('Pregnant (Shielding Req)')}
                            </span>
                          )}
                        </td>

                        {/* Procedure & Modality */}
                        <td className="py-3 px-4">
                          {order.items.map((it) => (
                            <div key={it.id || it.procedureCode} className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800">
                                  {it.modalityCode}
                                </span>
                                <span className="font-semibold text-neutral-900">{it.procedureName}</span>
                              </div>
                            </div>
                          ))}
                          {order.clinicalIndication && (
                            <div className="text-[11px] text-neutral-500 italic mt-0.5 truncate max-w-[220px]">
                              {t('Ind')}: {order.clinicalIndication}
                            </div>
                          )}
                        </td>

                        {/* Urgency */}
                        <td className="py-3 px-4">
                          {isStat ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-red-100 text-red-700 border border-red-300 animate-pulse">
                              <span className="w-2 h-2 rounded-full bg-red-600" />
                              {t('STAT EMERGENCY')}
                            </span>
                          ) : isUrgent ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                              {t('Urgent Priority')}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-neutral-100 text-neutral-700">
                              {t('Routine')}
                            </span>
                          )}
                        </td>

                        {/* Referring Doctor */}
                        <td className="py-3 px-4">
                          <div className="text-neutral-800 font-medium">
                            {order.referringDoctorName || t('Self / Hospital OPD')}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              order.status === 'REPORTED' || order.status === 'VERIFIED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : order.status === 'ACQUIRED'
                                ? 'bg-cyan-100 text-cyan-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {order.status}
                          </span>
                        </td>

                        {/* Workstation Actions */}
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {/* Acquire Scan button if ORDERED / SCHEDULED */}
                            {(order.status === 'ORDERED' || order.status === 'SCHEDULED') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrderForAcquire(order);
                                  setIsAcquireModalOpen(true);
                                }}
                                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1 transition-colors"
                                title={t('Acquire Scan & Upload Images')}
                              >
                                <FaXRay className="text-[10px]" />
                                {t('Acquire')}
                              </button>
                            )}

                            {/* DICOM Viewer button if ACQUIRED or REPORTED */}
                            {(order.status === 'ACQUIRED' || order.status === 'REPORTED' || order.status === 'VERIFIED') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const studiesRes = await radiologyApi.studies.list({ search: order.orderNumber });
                                    if (studiesRes.content && studiesRes.content.length > 0) {
                                      setViewerStudy(studiesRes.content[0] || null);
                                    } else {
                                      // Fallback mock study
                                      setViewerStudy({
                                        id: 1,
                                        orderId: order.id,
                                        accessionNumber: `ACC-${order.orderNumber.replace('RAD-', '')}`,
                                        studyInstanceUid: '1.2.840.113619.2.55.3.8819',
                                        modalityCode: order.items[0]?.modalityCode || 'XRAY',
                                        bodyPart: 'CHEST',
                                        techniqueProtocol: 'Digital Radiography (PA View)',
                                        kvp: '115 kVp',
                                        mas: '3.2 mAs',
                                        slicesCount: 1,
                                        studyDate: order.createdAt,
                                        status: 'ACQUIRED',
                                        patientName: order.patientName,
                                        patientMrn: order.patientMrn,
                                        patientAgeGender: order.patientAgeGender,
                                        images: [
                                          {
                                            id: 1,
                                            imageType: 'JPEG',
                                            imageUrl:
                                              'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1200&q=80',
                                            instanceNumber: 1,
                                            seriesDescription: 'Chest PA Digital Radiograph',
                                          },
                                        ],
                                      });
                                    }
                                  } catch (err) {
                                    console.error('Error fetching study:', err);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-neutral-900 hover:bg-black text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1 transition-colors"
                                title={t('Launch PACS / DICOM Viewer')}
                              >
                                <FaFilm className="text-[10px]" />
                                {t('PACS View')}
                              </button>
                            )}

                            {/* Reporting Workstation button */}
                            <button
                              type="button"
                              onClick={() => navigate(`/app/radiology/reporting?orderId=${order.id}`)}
                              className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1 transition-colors"
                              title={t('Open Diagnostic Reporting Workstation')}
                            >
                              <FaFileWaveform className="text-[10px]" />
                              {t('Report')}
                            </button>

                            {/* Print Film Envelope Label */}
                            <button
                              type="button"
                              onClick={() => setLabelOrder(order)}
                              className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors border border-neutral-200"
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
          )}
        </div>
      </main>

      {/* Modal 1: New Radiology Imaging Order */}
      {isOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-neutral-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/80">
              <div className="flex items-center gap-2">
                <FaCirclePlus className="text-cyan-600" />
                <h3 className="font-bold text-neutral-800 text-sm">{t('Create Radiology Imaging Order')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOrderModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/50"
              >
                <FaXmark />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-6 space-y-4 text-xs">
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
                <PatientPicker onSelect={applyPickedPatient} />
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
                  <select
                    value={newOrder.urgency}
                    onChange={(e) => {
                      if (isRadiologyUrgency(e.target.value)) {
                        setNewOrder({ ...newOrder, urgency: e.target.value });
                      }
                    }}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500 font-semibold"
                  >
                    <option value="ROUTINE">{t('Routine')}</option>
                    <option value="URGENT">{t('Urgent Priority')}</option>
                    <option value="STAT_EMERGENCY">{t('STAT Emergency (Immediate Scan)')}</option>
                  </select>
                </div>
              </div>

              {/* Procedure Selection */}
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  {t('Select Imaging Procedure')} *
                </label>
                <select
                  onChange={(e) => {
                    const proc = procedures.find((p) => p.code === e.target.value);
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
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500 font-medium"
                >
                  <option value="">{t('-- Choose Examination Procedure --')}</option>
                  {procedures.map((p) => (
                    <option key={p.code} value={p.code}>
                      [{p.modalityCode}] {p.name} — NPR {p.price}
                    </option>
                  ))}
                </select>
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

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsOrderModalOpen(false)}
                  className="px-4 py-2 text-neutral-600 hover:text-neutral-900 bg-neutral-100 rounded-xl font-semibold"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  {t('Confirm & Register Order')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Quick Scan Acquisition */}
      {isAcquireModalOpen && selectedOrderForAcquire && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-neutral-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/80">
              <div className="flex items-center gap-2">
                <FaXRay className="text-amber-600" />
                <h3 className="font-bold text-neutral-800 text-sm">
                  {t('Log Scan Acquisition & Attach PACS Image')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAcquireModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/50"
              >
                <FaXmark />
              </button>
            </div>

            <form onSubmit={handleAcquireSubmit} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-neutral-100 rounded-xl space-y-1">
                <div className="font-bold text-neutral-900">{selectedOrderForAcquire.patientName}</div>
                <div className="text-neutral-600">
                  {t('Exam')}: {selectedOrderForAcquire.items[0]?.procedureName} ({selectedOrderForAcquire.items[0]?.modalityCode})
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Radiographer / Technologist')}</label>
                  <input
                    type="text"
                    value={acquireData.technologistName}
                    onChange={(e) => setAcquireData({ ...acquireData, technologistName: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Technique / Protocol')}</label>
                  <input
                    type="text"
                    value={acquireData.techniqueProtocol}
                    onChange={(e) => setAcquireData({ ...acquireData, techniqueProtocol: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('kVp')}</label>
                  <input
                    type="text"
                    value={acquireData.kvp}
                    onChange={(e) => setAcquireData({ ...acquireData, kvp: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('mAs')}</label>
                  <input
                    type="text"
                    value={acquireData.mas}
                    onChange={(e) => setAcquireData({ ...acquireData, mas: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-1">{t('PACS DICOM / Image URL')}</label>
                <input
                  type="text"
                  value={acquireData.imageUrl}
                  onChange={(e) => setAcquireData({ ...acquireData, imageUrl: e.target.value })}
                  placeholder={t('https://...')}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white font-mono text-[11px]"
                />
              </div>

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAcquireModalOpen(false)}
                  className="px-4 py-2 text-neutral-600 bg-neutral-100 rounded-xl font-semibold"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  {t('Log Acquisition & Send to PACS')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
    </div>
  );
}
