import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  BedDouble,
  CheckCircle2,
  GripVertical,
  LayoutGrid,
  Pill,
  Plus,
  Printer,
  ScanLine,
  Search,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { FaHospitalUser, FaArrowRightArrowLeft } from 'react-icons/fa6';
import { cn } from '@/lib/cn';
import { AnimatedNumber, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { ipdApi } from './api';
import { patientsApi } from '@/features/patients/api';
import { doctorsApi } from '@/features/doctors/api';
import { IpdHeader } from './IpdHeader';
import { IpdBedIllustration } from './IpdBedIllustration';
import { IpdBedQuickPeekDrawer } from './IpdBedQuickPeekDrawer';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import { PharmacyCameraScannerModal } from '@/features/pharmacy/PharmacyCameraScannerModal';
import { IPD_INPUT_CLASS, IPD_TEXTAREA_CLASS } from './ui';
import type {
  IpdWard,
  IpdBed,
  IpdAdmission,
  IpdStats,
  BedStatus,
  TriageLevel,
  AdmissionCreateRequest,
  BedTransferRequest,
} from './types';
import type { PatientListItem } from '@/features/patients/types';
import type { Doctor } from '@/features/doctors/types';

type CensusViewMode = 'CARDS' | 'COMPACT' | 'ACUITY';

const PILL_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };
const CARD_LAYOUT_TRANSITION = { type: 'spring' as const, stiffness: 380, damping: 34, mass: 0.8 };

const TRIAGE_PRIORITY: Record<TriageLevel, number> = {
  CRITICAL: 0,
  URGENT: 1,
  ROUTINE: 2,
};

function getStatusDotClass(bed: IpdBed, admission?: IpdAdmission): string {
  if (bed.status === 'OCCUPIED') {
    if (admission?.triageLevel === 'CRITICAL' || bed.latestNews2Risk === 'HIGH') return 'bg-rose-600';
    if (admission?.triageLevel === 'URGENT' || bed.latestNews2Risk === 'MEDIUM') return 'bg-amber-500';
    return 'bg-primary';
  }
  if (bed.status === 'VACANT') return 'bg-emerald-500';
  if (bed.status === 'RESERVED') return 'bg-sky-500';
  return 'bg-amber-500';
}

function CensusSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading bed census">
      {[0, 1].map((wardIdx) => (
        <div key={wardIdx} className="rounded-xl border border-border bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-6 w-14 rounded-md bg-surface-muted animate-pulse" />
              <div className="space-y-1.5">
                <div className="h-4 w-40 rounded bg-surface-muted animate-pulse" />
                <div className="h-3 w-28 rounded bg-surface-muted/80 animate-pulse" />
              </div>
            </div>
            <div className="h-5 w-32 rounded bg-surface-muted animate-pulse" />
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-44 rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-3 animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-20 rounded bg-surface-muted" />
                  <div className="h-4 w-14 rounded-full bg-surface-muted" />
                </div>
                <div className="h-16 rounded-lg bg-surface-muted/70" />
                <div className="h-7 rounded-lg bg-surface-muted/60" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function IpdBedCensusPage() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || 'Staff';
  const skipMotion = isTestEnv();

  // Core Data
  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [beds, setBeds] = useState<IpdBed[]>([]);
  const [activeAdmissions, setActiveAdmissions] = useState<IpdAdmission[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & View Mode
  const [selectedWardFilter, setSelectedWardFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<CensusViewMode>('CARDS');

  // Drag-and-Drop Bed Transfer State
  const [draggingBed, setDraggingBed] = useState<IpdBed | null>(null);
  const [dropTargetBedId, setDropTargetBedId] = useState<number | null>(null);

  // Quick-Peek Drawer & Modals
  const [peekBedId, setPeekBedId] = useState<number | null>(null);
  const [isAdmitModalOpen, setIsAdmitModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedBedForTransfer, setSelectedBedForTransfer] = useState<IpdBed | null>(null);
  const [wristbandData, setWristbandData] = useState<WristbandData | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [updatingBedId, setUpdatingBedId] = useState<number | null>(null);

  // Patients & Doctors for Dropdowns
  const [patientsList, setPatientsList] = useState<PatientListItem[]>([]);
  const [doctorsList, setDoctorsList] = useState<Doctor[]>([]);

  // Admit Form State
  const [admitForm, setAdmitForm] = useState<AdmissionCreateRequest>({
    patientId: undefined,
    patientName: '',
    patientMrn: '',
    patientPhone: '',
    patientAgeGender: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    relationship: '',
    attendingDoctorId: undefined,
    attendingDoctorName: '',
    admittingDiagnosis: '',
    initialVitals: '',
    triageLevel: 'ROUTINE',
    wardId: 0,
    bedId: 0,
    initialDepositAmount: 5000,
    notes: '',
  });

  // Transfer Form State
  const [transferForm, setTransferForm] = useState<BedTransferRequest>({
    admissionId: 0,
    toWardId: 0,
    toBedId: 0,
    transferReason: '',
    transferredBy: currentUserName,
  });

  // Load Data (including active admissions for live clinical acuity & safety overlays)
  const loadCensus = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [statsData, wardsData, bedsData, admPage] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
        ipdApi.beds.list(),
        ipdApi.admissions.list({ status: 'ADMITTED', size: 100 }).catch(() => ({
          content: [] as IpdAdmission[],
        })),
      ]);
      setStats(statsData);
      setWards(wardsData);
      setBeds(bedsData);
      setActiveAdmissions(admPage.content ?? []);
    } catch (err) {
      console.error('Failed to load IPD census:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCensus();
    doctorsApi
      .list({ size: 100, activeOnly: true })
      .then((res) => setDoctorsList(res.content || []))
      .catch(console.error);

    patientsApi
      .list({ size: 100, activeOnly: true })
      .then((res) => setPatientsList(res.content || []))
      .catch(console.error);
  }, [loadCensus]);

  // 30-second gentle background sync so ward station monitors reflect live admissions, transfers & NEWS2 spikes
  useEffect(() => {
    if (isAdmitModalOpen || isTransferModalOpen || draggingBed) return;
    const id = window.setInterval(() => {
      void loadCensus(true);
    }, 30000);
    return () => window.clearInterval(id);
  }, [loadCensus, isAdmitModalOpen, isTransferModalOpen, draggingBed]);

  const admissionsById = useMemo(() => {
    const map = new Map<number, IpdAdmission>();
    for (const adm of activeAdmissions) {
      map.set(adm.id, adm);
    }
    return map;
  }, [activeAdmissions]);

  const wardsById = useMemo(() => {
    const map = new Map<number, IpdWard>();
    for (const w of wards) map.set(w.id, w);
    return map;
  }, [wards]);

  const peekBed = useMemo(
    () => (peekBedId != null ? beds.find((b) => b.id === peekBedId) ?? null : null),
    [beds, peekBedId],
  );
  const peekAdmission = useMemo(
    () =>
      peekBed?.currentAdmissionId ? admissionsById.get(peekBed.currentAdmissionId) ?? null : null,
    [peekBed, admissionsById],
  );

  // Filter beds by ward, status, critical-only, and query (bed, patient, MRN, diagnosis, doctor)
  const matchesFilters = useCallback(
    (b: IpdBed): boolean => {
      if (selectedStatusFilter !== 'ALL' && b.status !== selectedStatusFilter) return false;
      const adm = b.currentAdmissionId ? admissionsById.get(b.currentAdmissionId) : undefined;
      const ward = wardsById.get(b.wardId);

      if (criticalOnly) {
        const isCriticalPatient = adm?.triageLevel === 'CRITICAL';
        const isIcuBed =
          b.status === 'OCCUPIED' &&
          (ward?.category === 'ICU' || ward?.category === 'CCU' || ward?.category === 'NICU' || b.bedType === 'ICU_VENTILATOR');
        if (!isCriticalPatient && !isIcuBed) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchBed = b.bedNumber.toLowerCase().includes(q);
        const matchPatient = b.patientName ? b.patientName.toLowerCase().includes(q) : false;
        const matchMrn = b.patientMrn ? b.patientMrn.toLowerCase().includes(q) : false;
        const matchDoctor = (adm?.attendingDoctorName || b.admittingDoctorName || '').toLowerCase().includes(q);
        const matchDx = (adm?.admittingDiagnosis || '').toLowerCase().includes(q);
        return matchBed || matchPatient || matchMrn || matchDoctor || matchDx;
      }
      return true;
    },
    [selectedStatusFilter, criticalOnly, searchQuery, admissionsById, wardsById],
  );

  const filteredWards = useMemo(() => {
    return wards
      .filter((w) => selectedWardFilter === 'ALL' || w.id.toString() === selectedWardFilter)
      .map((w) => {
        const wardBeds = beds.filter((b) => b.wardId === w.id && matchesFilters(b));
        return { ward: w, beds: wardBeds };
      })
      .filter(({ beds: wb }) => wb.length > 0 || (selectedStatusFilter === 'ALL' && !criticalOnly && !searchQuery.trim()));
  }, [wards, beds, selectedWardFilter, selectedStatusFilter, criticalOnly, searchQuery, matchesFilters]);

  // Acuity-sorted list of occupied beds for Acuity view
  const acuityRows = useMemo(() => {
    return beds
      .filter((b) => {
        if (b.status !== 'OCCUPIED') return false;
        if (selectedWardFilter !== 'ALL' && b.wardId.toString() !== selectedWardFilter) return false;
        return matchesFilters(b);
      })
      .map((bed) => ({
        bed,
        admission: bed.currentAdmissionId ? admissionsById.get(bed.currentAdmissionId) : undefined,
      }))
      .sort((a, b) => {
        const na = a.bed.latestNews2Score ?? -1;
        const nb = b.bed.latestNews2Score ?? -1;
        if (na !== nb) return nb - na;
        const pa = TRIAGE_PRIORITY[a.admission?.triageLevel ?? 'ROUTINE'];
        const pb = TRIAGE_PRIORITY[b.admission?.triageLevel ?? 'ROUTINE'];
        if (pa !== pb) return pa - pb;
        return (b.admission?.losDays ?? 0) - (a.admission?.losDays ?? 0);
      });
  }, [beds, selectedWardFilter, matchesFilters, admissionsById]);

  const vacantBeds = useMemo(() => beds.filter((b) => b.status === 'VACANT'), [beds]);

  // Deep link support: `/app/ipd?patientId=123` opens the Admit Patient modal pre-filled for that patient.
  useEffect(() => {
    const rawPatientId = searchParams.get('patientId');
    if (!rawPatientId || loading) return;
    const patId = Number(rawPatientId);
    if (!Number.isFinite(patId) || patId <= 0) return;

    let cancelled = false;
    patientsApi
      .get(patId)
      .then((p) => {
        if (cancelled) return;
        const targetBed = vacantBeds[0];
        const ageGender = `${p.ageYears ?? '?'}Y / ${p.gender}`;
        setAdmitForm({
          patientId: p.id,
          patientName: p.fullName,
          patientMrn: p.mrn || '',
          patientPhone: p.phone || '',
          patientAgeGender: ageGender,
          emergencyContactName: p.emergencyContact?.name || '',
          emergencyContactPhone: p.emergencyContact?.phone || '',
          relationship: p.emergencyContact?.relationship || '',
          attendingDoctorId: doctorsList[0]?.id,
          attendingDoctorName: doctorsList[0]?.fullName || '',
          admittingDiagnosis: '',
          initialVitals: '',
          triageLevel: 'ROUTINE',
          wardId: targetBed ? targetBed.wardId : 0,
          bedId: targetBed ? targetBed.id : 0,
          initialDepositAmount: 5000,
          notes: '',
        });
        setIsAdmitModalOpen(true);
        setSearchParams({}, { replace: true });
      })
      .catch(() => {
        setSearchParams({}, { replace: true });
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, loading, vacantBeds, doctorsList]);

  // Handlers
  const handleOpenAdmitModal = (bed?: IpdBed) => {
    const targetBed = bed || vacantBeds[0];
    setAdmitForm({
      patientId: undefined,
      patientName: '',
      patientMrn: '',
      patientPhone: '',
      patientAgeGender: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      relationship: '',
      attendingDoctorId: doctorsList[0]?.id,
      attendingDoctorName: doctorsList[0]?.fullName || '',
      admittingDiagnosis: '',
      initialVitals: '',
      triageLevel: 'ROUTINE',
      wardId: targetBed ? targetBed.wardId : 0,
      bedId: targetBed ? targetBed.id : 0,
      initialDepositAmount: 5000,
      notes: '',
    });
    setIsAdmitModalOpen(true);
  };

  const handleSelectPatient = (patientIdStr: string) => {
    if (!patientIdStr) {
      setAdmitForm((prev) => ({ ...prev, patientId: undefined }));
      return;
    }
    const id = Number(patientIdStr);
    const p = patientsList.find((x) => x.id === id);
    if (p) {
      const ageGender = `${p.ageYears ?? '?'}Y / ${p.gender}`;
      setAdmitForm((prev) => ({
        ...prev,
        patientId: p.id,
        patientName: p.fullName,
        patientMrn: p.mrn || '',
        patientPhone: p.phone || '',
        patientAgeGender: ageGender,
      }));
    }
  };

  const handleSelectDoctor = (doctorIdStr: string) => {
    const id = doctorIdStr ? Number(doctorIdStr) : undefined;
    const d = doctorsList.find((x) => x.id === id);
    setAdmitForm((prev) => ({
      ...prev,
      attendingDoctorId: id,
      attendingDoctorName: d ? d.fullName : prev.attendingDoctorName,
    }));
  };

  const handleSelectBedForAdmit = (bedIdStr: string) => {
    const bedId = Number(bedIdStr);
    const b = vacantBeds.find((x) => x.id === bedId);
    setAdmitForm((prev) => ({
      ...prev,
      bedId,
      wardId: b ? b.wardId : 0,
    }));
  };

  const handleOpenTransferModal = (bed: IpdBed, destinationBed?: IpdBed) => {
    if (!bed.currentAdmissionId) return;
    setSelectedBedForTransfer(bed);
    const target = destinationBed ?? vacantBeds[0];
    setTransferForm({
      admissionId: bed.currentAdmissionId,
      toWardId: target ? target.wardId : 0,
      toBedId: target ? target.id : 0,
      transferReason: '',
      transferredBy: currentUserName,
    });
    setIsTransferModalOpen(true);
  };

  const handleBedStatusChange = async (bedId: number, status: BedStatus) => {
    const previousBeds = beds;
    setUpdatingBedId(bedId);
    setBeds((prev) => prev.map((b) => (b.id === bedId ? { ...b, status } : b)));
    try {
      await ipdApi.beds.updateStatus(bedId, status);
      await loadCensus(true);
      toast.success(
        status === 'VACANT'
          ? t('Bed marked clean and ready for admission.')
          : t('Bed status updated to {status}.', { status: status.replace(/_/g, ' ') }),
      );
    } catch (err) {
      setBeds(previousBeds);
      console.error('Failed to change bed status:', err);
      toast.error(t('Failed to update bed status.'));
    } finally {
      setUpdatingBedId(null);
    }
  };

  const handlePostDailyTariffs = async () => {
    try {
      const res = await ipdApi.billing.postDailyBedCharges();
      if (res.postedCount === 0) {
        toast.info(`All active admissions already have bed tariffs posted for ${res.runDate}.`);
      } else {
        toast.success(
          `Posted ${res.postedCount} daily bed tariff(s) totaling NPR ${res.totalAmountPosted.toLocaleString()}.`,
        );
      }
      await loadCensus(true);
    } catch {
      toast.error('Failed to run daily bed tariff posting.');
    }
  };

  const handleSubmitAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admitForm.patientName.trim()) {
      toast.error('Please select or enter a patient name.');
      return;
    }
    if (!admitForm.attendingDoctorName.trim()) {
      toast.error('Please select or enter an attending doctor.');
      return;
    }
    if (!admitForm.bedId || !admitForm.wardId) {
      toast.error('Please select a vacant bed.');
      return;
    }
    try {
      const created = await ipdApi.admissions.admit(admitForm);
      setIsAdmitModalOpen(false);
      await loadCensus(true);
      toast.success(`Admitted ${created.patientName} (${created.admissionNumber}).`);
    } catch (err) {
      console.error('Admission failed:', err);
      toast.error('Failed to admit patient.');
    }
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.toBedId || !transferForm.toWardId) {
      toast.error('Please select a destination bed.');
      return;
    }
    try {
      await ipdApi.transfers.create(transferForm);
      setIsTransferModalOpen(false);
      await loadCensus(true);
      toast.success('Bed transfer completed successfully.');
    } catch (err) {
      console.error('Transfer failed:', err);
      toast.error('Failed to transfer patient.');
    }
  };

  const handleOpenWristband = (bed: IpdBed) => {
    if (!bed.currentAdmissionId || !bed.patientName) return;
    const adm = admissionsById.get(bed.currentAdmissionId);
    setWristbandData({
      patientName: bed.patientName,
      patientMrn: bed.patientMrn || `ADM-${bed.currentAdmissionId}`,
      admissionNumber: adm?.admissionNumber || `IPD-${bed.currentAdmissionId}`,
      ageGender: bed.patientAgeGender || 'N/A',
      wardName: bed.wardName,
      bedNumber: bed.bedNumber,
      doctorName: adm?.attendingDoctorName || bed.admittingDoctorName || undefined,
      admittedAt: adm?.admissionDate || bed.admissionDate || new Date().toISOString(),
    });
  };

  // Drag-and-drop handlers for bed transfer
  const handleBedDragStart = (e: React.DragEvent, bed: IpdBed) => {
    if (bed.status !== 'OCCUPIED' || !bed.currentAdmissionId) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(bed.id));
    setDraggingBed(bed);
  };

  const handleBedDragEnd = () => {
    setDraggingBed(null);
    setDropTargetBedId(null);
  };

  const handleVacantDragOver = (e: React.DragEvent, targetBed: IpdBed) => {
    if (!draggingBed || targetBed.status !== 'VACANT') return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetBedId !== targetBed.id) {
      setDropTargetBedId(targetBed.id);
    }
  };

  const handleVacantDrop = (e: React.DragEvent, targetBed: IpdBed) => {
    e.preventDefault();
    if (!draggingBed || targetBed.status !== 'VACANT') return;
    const source = draggingBed;
    setDraggingBed(null);
    setDropTargetBedId(null);
    handleOpenTransferModal(source, targetBed);
  };

  const handleWristbandDetected = (rawCode: string) => {
    const q = rawCode.trim().toLowerCase();
    setScannerOpen(false);
    if (!q) return;
    const matchedAdm = activeAdmissions.find(
      (a) =>
        a.admissionNumber.toLowerCase() === q ||
        (a.patientMrn && a.patientMrn.toLowerCase() === q) ||
        a.bedNumber.toLowerCase() === q,
    );
    if (matchedAdm) {
      toast.success(
        t('Opening chart for {name} ({bed})', { name: matchedAdm.patientName, bed: matchedAdm.bedNumber }),
      );
      navigate(`/app/ipd/patient/${matchedAdm.id}`);
      return;
    }
    const matchedBed = beds.find(
      (b) => b.bedNumber.toLowerCase() === q || (b.patientMrn && b.patientMrn.toLowerCase() === q),
    );
    if (matchedBed?.currentAdmissionId) {
      navigate(`/app/ipd/patient/${matchedBed.currentAdmissionId}`);
      return;
    }
    setSearchQuery(rawCode.trim());
    toast.info(t('Filtered census for scanned code "{code}".', { code: rawCode.trim() }));
  };

  // Interactive KPI click filter
  const applyKpiFilter = (status: string, crit = false) => {
    if (crit) {
      const nextCrit = !criticalOnly;
      setCriticalOnly(nextCrit);
      setSelectedStatusFilter(nextCrit ? 'OCCUPIED' : 'ALL');
      return;
    }
    setCriticalOnly(false);
    setSelectedStatusFilter((prev) => (prev === status ? 'ALL' : status));
  };

  const hasActiveFilters =
    selectedWardFilter !== 'ALL' || selectedStatusFilter !== 'ALL' || criticalOnly || searchQuery.trim().length > 0;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader
        stats={stats}
        onAdmitClick={() => handleOpenAdmitModal()}
        onPostDailyTariffs={handlePostDailyTariffs}
      />

      <main className="flex-1 p-4 lg:p-6 space-y-5">
        {/* Uniform 6-Column Executive KPI Strip (Clickable Quick Filters) */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                key: 'ALL',
                label: t('Total Capacity'),
                value: stats.totalBeds,
                sub: `${wards.length} ${t('wards')}`,
                accentTop: 'border-t-border',
                dot: 'bg-muted-foreground',
                active: selectedStatusFilter === 'ALL' && !criticalOnly,
                onClick: () => {
                  setSelectedStatusFilter('ALL');
                  setCriticalOnly(false);
                },
              },
              {
                key: 'OCCUPIED',
                label: t('Occupied'),
                value: stats.occupiedBeds,
                sub: `${stats.occupancyRate}% ${t('occupancy')}`,
                accentTop: 'border-t-primary',
                dot: 'bg-primary',
                active: selectedStatusFilter === 'OCCUPIED' && !criticalOnly,
                onClick: () => applyKpiFilter('OCCUPIED'),
              },
              {
                key: 'VACANT',
                label: t('Vacant Ready'),
                value: stats.vacantBeds,
                sub: t('Ready to admit'),
                accentTop: 'border-t-emerald-500',
                dot: 'bg-emerald-500',
                active: selectedStatusFilter === 'VACANT',
                onClick: () => applyKpiFilter('VACANT'),
              },
              {
                key: 'CLEANING_MAINTENANCE',
                label: t('Turnover / Maint.'),
                value: stats.cleaningBeds,
                sub: stats.cleaningBeds > 0 ? t('Needs housekeeping') : t('All clean'),
                accentTop: stats.cleaningBeds > 0 ? 'border-t-amber-500' : 'border-t-border',
                dot: stats.cleaningBeds > 0 ? 'bg-amber-500' : 'bg-muted-foreground/50',
                active: selectedStatusFilter === 'CLEANING_MAINTENANCE',
                onClick: () => applyKpiFilter('CLEANING_MAINTENANCE'),
              },
              {
                key: 'ACTIVE',
                label: t('Active Inpatients'),
                value: stats.activeAdmissionsCount,
                sub: t('Open clinical charts'),
                accentTop: 'border-t-border',
                dot: 'bg-sky-500',
                active: false,
                onClick: () => navigate('/app/ipd/admissions'),
              },
              {
                key: 'CRITICAL',
                label: t('Critical / ICU'),
                value: stats.criticalIcuBeds,
                sub: stats.criticalIcuBeds > 0 ? t('High-acuity watch') : t('No ICU criticals'),
                accentTop: stats.criticalIcuBeds > 0 ? 'border-t-rose-600' : 'border-t-border',
                dot: stats.criticalIcuBeds > 0 ? 'bg-rose-600' : 'bg-muted-foreground/50',
                active: criticalOnly,
                onClick: () => applyKpiFilter('OCCUPIED', true),
              },
            ].map((kpi) => (
              <button
                key={kpi.key}
                type="button"
                onClick={kpi.onClick}
                className={cn(
                  'group text-left rounded-xl border border-t-2 bg-surface px-3.5 py-3 transition-all cursor-pointer',
                  kpi.accentTop,
                  kpi.active
                    ? 'border-primary/60 ring-1 ring-primary/20 shadow-xs'
                    : 'border-border hover:border-foreground/25',
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground truncate">{kpi.label}</span>
                  <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', kpi.dot)} />
                </div>
                <div className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  <AnimatedNumber value={kpi.value} duration={0.45} />
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground truncate">{kpi.sub}</div>
              </button>
            ))}
          </div>
        )}

        {/* Command Toolbar: Search, Ward, Status, Semantic Legend & Animated View Switcher */}
        <div className="rounded-xl border border-border bg-surface p-3 sm:px-3.5 sm:py-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:flex-1 lg:min-w-0">
            <div className="flex items-center gap-2 w-full sm:w-auto sm:flex-1 lg:flex-none">
              <div className="relative flex-1 min-w-0 sm:w-60 lg:w-64 xl:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t('Search bed, patient, MRN, diagnosis...')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-9 pl-9 pr-8 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('Clear search')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="sm:hidden shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground transition-colors cursor-pointer"
                title={t('Scan patient wristband barcode to open bedside chart')}
                aria-label={t('Scan Wristband')}
              >
                <ScanLine className="h-4 w-4 text-primary" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center">
              <div className="min-w-0 sm:w-44">
                <Select
                  size="sm"
                  value={selectedWardFilter}
                  onChange={(e) => setSelectedWardFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: t('All Wards') },
                    ...wards.map((w) => ({
                      value: w.id.toString(),
                      label: `${w.name} (${w.occupiedBedsCount}/${w.totalBeds})`,
                    })),
                  ]}
                />
              </div>

              <div className="min-w-0 sm:w-40">
                <Select
                  size="sm"
                  value={selectedStatusFilter}
                  onChange={(e) => {
                    setCriticalOnly(false);
                    setSelectedStatusFilter(e.target.value);
                  }}
                  options={[
                    { value: 'ALL', label: t('All Statuses') },
                    { value: 'OCCUPIED', label: t('Occupied') },
                    { value: 'VACANT', label: t('Vacant Ready') },
                    { value: 'CLEANING_MAINTENANCE', label: t('Turnover / Maint.') },
                    { value: 'RESERVED', label: t('Reserved') },
                  ]}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="hidden sm:inline-flex shrink-0 items-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium transition-colors cursor-pointer"
              title={t('Scan patient wristband barcode to open bedside chart')}
            >
              <ScanLine className="h-3.5 w-3.5 text-primary" />
              <span>{t('Scan Wristband')}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedWardFilter('ALL');
                  setSelectedStatusFilter('ALL');
                  setCriticalOnly(false);
                  setSearchQuery('');
                }}
                className="self-start sm:self-auto inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" />
                {t('Reset')}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            {/* Restrained Semantic Rail Legend */}
            <div className="hidden xl:flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-primary" />
                {t('Occupied')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-emerald-500" />
                {t('Vacant')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-amber-500" />
                {t('Turnover')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-rose-600" />
                {t('Critical')}
              </span>
            </div>

            {/* Animated Segmented View Mode Switcher */}
            <div
              role="group"
              aria-label={t('Bed census view mode')}
              className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex items-center rounded-lg border border-border bg-surface-muted/70 p-0.5"
            >
              {(
                [
                  { id: 'CARDS', label: t('Cards'), icon: LayoutGrid },
                  { id: 'COMPACT', label: t('Floorplan'), icon: BedDouble },
                  { id: 'ACUITY', label: t('Acuity'), icon: Activity },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = viewMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    aria-pressed={active}
                    className={cn(
                      'relative inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                      active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {active &&
                      (skipMotion ? (
                        <span className="absolute inset-0 rounded-md bg-surface shadow-xs border border-border/80" />
                      ) : (
                        <motion.span
                          layoutId="ipd-census-view-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-md bg-surface shadow-xs border border-border/80"
                        />
                      ))}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Active Drag-to-Transfer Command Banner */}
        <AnimatePresence>
          {draggingBed && (
            <motion.div
              initial={skipMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={skipMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.14 }}
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/8 px-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-medium">
                <ArrowRightLeft className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {t('Transferring')}{' '}
                  <strong className="font-semibold">{draggingBed.patientName}</strong> ({draggingBed.wardName} ·{' '}
                  {draggingBed.bedNumber}) — {t('drop onto any highlighted vacant bed to transfer.')}
                </span>
              </div>
              <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 tabular-nums shrink-0">
                {vacantBeds.length} {t('vacant targets')}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        {loading ? (
          <CensusSkeleton />
        ) : viewMode === 'ACUITY' ? (
          /* ACUITY-SORTED CLINICAL PRIORITY TABLE */
          <div className="rounded-xl border border-border bg-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-foreground">
                  {t('Acuity-Sorted Inpatient Queue')}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {t('Ordered automatically by triage severity (Critical → Urgent → Routine) and length of stay')}
                </p>
              </div>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {acuityRows.length} {t('occupied')}
              </span>
            </div>

            {acuityRows.length === 0 ? (
              <div className="py-14 text-center text-muted-foreground text-xs">
                {t('No occupied beds match the current filters.')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="py-2.5 px-4">{t('Acuity')}</th>
                      <th className="py-2.5 px-3">{t('Bed / Ward')}</th>
                      <th className="py-2.5 px-3">{t('Patient & Diagnosis')}</th>
                      <th className="py-2.5 px-3">{t('Safety Flags')}</th>
                      <th className="py-2.5 px-3">{t('LOS')}</th>
                      <th className="py-2.5 px-3">{t('Attending')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Folio Due')}</th>
                      <th className="py-2.5 px-4 text-right">{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {acuityRows.map(({ bed, admission }) => {
                      const triage = admission?.triageLevel ?? 'ROUTINE';
                      const paid = admission ? admission.totalDepositsPaid ?? admission.initialDepositAmount : 0;
                      const due = admission
                        ? Math.max(0, admission.runningChargesTotal - (admission.discountAmount ?? 0) - paid)
                        : 0;

                      return (
                        <tr
                          key={bed.id}
                          onClick={() => setPeekBedId(bed.id)}
                          className="hover:bg-surface-muted/50 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-4">
                            {triage === 'CRITICAL' ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/12 border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-60 [animation-duration:2.4s]" />
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                                </span>
                                {t('Critical')}
                              </span>
                            ) : triage === 'URGENT' ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                {t('Urgent')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                                {t('Routine')}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-semibold text-foreground block">{bed.bedNumber}</span>
                            <span className="text-[11px] text-muted-foreground">{bed.wardName}</span>
                          </td>
                          <td className="py-2.5 px-3 max-w-[260px]">
                            <span className="font-semibold text-foreground block truncate">{bed.patientName}</span>
                            <span className="text-[11px] text-muted-foreground block truncate">
                              {admission?.admittingDiagnosis || bed.patientMrn || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1">
                              {admission?.allergies && (
                                <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  {t('Allergy')}
                                </span>
                              )}
                              {admission?.codeStatus && admission.codeStatus !== 'FULL_CODE' && (
                                <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                  {admission.codeStatus.replace(/_/g, ' ')}
                                </span>
                              )}
                              {admission?.dietOrder && (
                                <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] text-muted-foreground truncate max-w-[110px]">
                                  {admission.dietOrder}
                                </span>
                              )}
                              {!admission?.allergies &&
                                (!admission?.codeStatus || admission.codeStatus === 'FULL_CODE') &&
                                !admission?.dietOrder && <span className="text-muted-foreground/60">—</span>}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-foreground font-medium">
                            {admission ? `${Math.max(1, admission.losDays)}d` : '—'}
                          </td>
                          <td className="py-2.5 px-3 max-w-[160px] truncate text-muted-foreground">
                            {admission?.attendingDoctorName || bed.admittingDoctorName || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums font-mono">
                            {due > 0 ? (
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                NPR {due.toLocaleString()}
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400 text-[11px] font-medium">
                                {t('Cleared')}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPeekBedId(bed.id)}
                                className="h-7 px-2.5 rounded-md border border-border bg-surface hover:bg-surface-muted text-[11px] font-medium text-foreground cursor-pointer"
                              >
                                {t('Peek')}
                              </button>
                              {bed.currentAdmissionId && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/app/ipd/patient/${bed.currentAdmissionId}`)}
                                  className="h-7 px-2.5 rounded-md bg-primary hover:bg-primary/90 text-[11px] font-semibold text-primary-foreground cursor-pointer"
                                >
                                  {t('Chart')}
                                </button>
                              )}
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
        ) : filteredWards.length === 0 ? (
          <div className="p-14 bg-surface rounded-xl border border-border text-center text-muted-foreground">
            <BedDouble className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">{t('No beds match your filters')}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {t('Try clearing the ward, status, or search filter to inspect the full census.')}
            </p>
          </div>
        ) : (
          /* WARD-GROUPED CARDS OR COMPACT FLOORPLAN MATRIX */
          <div className="space-y-5">
            {filteredWards.map(({ ward, beds: wardBeds }) => {
              const occRate = ward.totalBeds > 0 ? Math.round((ward.occupiedBedsCount / ward.totalBeds) * 100) : 0;

              return (
                <section
                  key={ward.id}
                  className="rounded-xl border border-border bg-surface overflow-hidden"
                >
                  {/* Ward Header */}
                  <div className="px-4 lg:px-5 py-3 bg-surface-muted/40 border-b border-border flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wider bg-surface text-foreground border border-border uppercase font-mono">
                        {ward.code}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm font-semibold text-foreground truncate">{ward.name}</h2>
                          <span className="text-[11px] text-muted-foreground">
                            {ward.category.replace(/_/g, ' ')}
                            {ward.floorNumber ? ` · ${ward.floorNumber}` : ''}
                          </span>
                        </div>
                        {ward.inChargeNurse && (
                          <p className="text-[11px] text-muted-foreground truncate">
                            {t('In-charge')}: <span className="font-medium text-foreground/85">{ward.inChargeNurse}</span>
                            {ward.contactExt ? ` · Ext ${ward.contactExt}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Ward Capacity Telemetry */}
                    <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-3 tabular-nums">
                      <div className="flex-1 sm:flex-none text-left sm:text-right">
                        <span className="text-xs font-medium text-foreground">
                          {ward.occupiedBedsCount} / {ward.totalBeds}{' '}
                          <span className="text-muted-foreground font-normal">{t('occupied')}</span>
                        </span>
                        <div className="w-full sm:w-28 h-1.5 bg-surface-muted rounded-full overflow-hidden mt-1">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-300',
                              occRate >= 90 ? 'bg-rose-600' : occRate >= 70 ? 'bg-amber-500' : 'bg-primary',
                            )}
                            style={{ width: `${occRate}%` }}
                          />
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md border border-border bg-surface text-foreground">
                        {occRate}%
                      </span>
                    </div>
                  </div>

                  {/* Bed Grid: Compact Floorplan vs. Clinical Cards */}
                  {viewMode === 'COMPACT' ? (
                    <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                      {wardBeds.map((bed) => {
                        const isOccupied = bed.status === 'OCCUPIED';
                        const isVacant = bed.status === 'VACANT';
                        const adm = bed.currentAdmissionId ? admissionsById.get(bed.currentAdmissionId) : undefined;
                        const isCritical = isOccupied && adm?.triageLevel === 'CRITICAL';
                        const isDropTarget = Boolean(draggingBed && isVacant);
                        const isDropHovered = dropTargetBedId === bed.id;

                        return (
                          <motion.div
                            key={bed.id}
                            layout={skipMotion ? undefined : 'position'}
                            transition={CARD_LAYOUT_TRANSITION}
                            draggable={isOccupied && Boolean(bed.currentAdmissionId)}
                            onDragStart={(e) => handleBedDragStart(e as unknown as React.DragEvent, bed)}
                            onDragEnd={handleBedDragEnd}
                            onDragOver={(e) => handleVacantDragOver(e as unknown as React.DragEvent, bed)}
                            onDragLeave={() => {
                              if (dropTargetBedId === bed.id) setDropTargetBedId(null);
                            }}
                            onDrop={(e) => handleVacantDrop(e as unknown as React.DragEvent, bed)}
                            onClick={() => {
                              if (isOccupied) setPeekBedId(bed.id);
                              else if (isVacant) handleOpenAdmitModal(bed);
                              else void handleBedStatusChange(bed.id, 'VACANT');
                            }}
                            className={cn(
                              'group relative rounded-xl border bg-surface p-3 text-left transition-all duration-150 cursor-pointer select-none flex flex-col justify-between gap-2',
                              isDropHovered
                                ? 'border-emerald-500 ring-2 ring-emerald-500/35 bg-emerald-500/[0.04]'
                                : isDropTarget
                                ? 'border-dashed border-emerald-500/70'
                                : isCritical
                                ? 'border-rose-500/45 hover:border-rose-500/70'
                                : 'border-border hover:border-foreground/25 hover:shadow-xs',
                              draggingBed?.id === bed.id && 'opacity-50 scale-[0.98]',
                            )}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold text-foreground truncate">{bed.bedNumber}</span>
                              {isCritical ? (
                                <span className="relative flex h-2 w-2 shrink-0" title={t('Critical triage')}>
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-60 [animation-duration:2.4s]" />
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                                </span>
                              ) : (
                                <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', getStatusDotClass(bed, adm))} />
                              )}
                            </div>

                            <div className="flex items-center justify-center py-0.5">
                              <IpdBedIllustration
                                status={bed.status}
                                bedType={bed.bedType}
                                triageLevel={adm?.triageLevel}
                                size="compact"
                                className="transition-transform duration-200 group-hover:scale-[1.04]"
                              />
                            </div>

                            <p className="text-[11px] font-medium text-muted-foreground truncate text-center">
                              {isOccupied
                                ? bed.patientName || t('Occupied')
                                : isDropTarget
                                ? t('Drop to transfer')
                                : isVacant
                                ? `NPR ${bed.dailyRate.toLocaleString()}/d`
                                : bed.status === 'RESERVED'
                                ? t('Reserved')
                                : t('Cleaning')}
                            </p>
                          </motion.div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
                      {wardBeds.map((bed) => {
                        const isOccupied = bed.status === 'OCCUPIED';
                        const isVacant = bed.status === 'VACANT';
                        const isReserved = bed.status === 'RESERVED';
                        const adm = bed.currentAdmissionId ? admissionsById.get(bed.currentAdmissionId) : undefined;
                        const isCritical = isOccupied && (adm?.triageLevel === 'CRITICAL' || bed.latestNews2Risk === 'HIGH');
                        const isUrgent = isOccupied && (adm?.triageLevel === 'URGENT' || bed.latestNews2Risk === 'MEDIUM');
                        const isDropTarget = Boolean(draggingBed && isVacant);
                        const isDropHovered = dropTargetBedId === bed.id;
                        const paid = adm ? adm.totalDepositsPaid ?? adm.initialDepositAmount : 0;
                        const due = adm
                          ? Math.max(0, adm.runningChargesTotal - (adm.discountAmount ?? 0) - paid)
                          : 0;

                        const statusLabel = isCritical
                          ? t('Critical')
                          : isUrgent
                          ? t('Urgent')
                          : isOccupied
                          ? adm
                            ? `Day ${Math.max(1, adm.losDays)}`
                            : t('Occupied')
                          : isVacant
                          ? t('Vacant')
                          : isReserved
                          ? t('Reserved')
                          : t('Cleaning');

                        return (
                          <motion.article
                            key={bed.id}
                            layout={skipMotion ? undefined : 'position'}
                            transition={CARD_LAYOUT_TRANSITION}
                            draggable={isOccupied && Boolean(bed.currentAdmissionId)}
                            onDragStart={(e) => handleBedDragStart(e as unknown as React.DragEvent, bed)}
                            onDragEnd={handleBedDragEnd}
                            onDragOver={(e) => handleVacantDragOver(e as unknown as React.DragEvent, bed)}
                            onDragLeave={() => {
                              if (dropTargetBedId === bed.id) setDropTargetBedId(null);
                            }}
                            onDrop={(e) => handleVacantDrop(e as unknown as React.DragEvent, bed)}
                            className={cn(
                              'group relative rounded-xl border bg-surface flex flex-col justify-between transition-all duration-150',
                              isDropHovered
                                ? 'border-emerald-500 ring-2 ring-emerald-500/35 bg-emerald-500/[0.03] shadow-sm'
                                : isDropTarget
                                ? 'border-dashed border-emerald-500/70'
                                : isCritical
                                ? 'border-rose-500/45 hover:border-rose-500/70 hover:shadow-sm'
                                : 'border-border hover:border-foreground/25 hover:shadow-sm',
                              draggingBed?.id === bed.id && 'opacity-50 scale-[0.98]',
                            )}
                          >
                            {/* Clean Open Card Canvas — No Box-Inside-a-Box, No Left Stripe */}
                            <div
                              onClick={() => {
                                if (isOccupied && bed.currentAdmissionId) setPeekBedId(bed.id);
                              }}
                              className={cn('p-4 flex-1 flex flex-col', isOccupied && 'cursor-pointer')}
                            >
                              {/* Top Row: Bed Title + Quiet Single Status Indicator */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    {isOccupied && (
                                      <span
                                        title={t('Drag onto any vacant bed to transfer')}
                                        className="text-muted-foreground/45 group-hover:text-muted-foreground transition-colors cursor-grab active:cursor-grabbing shrink-0"
                                      >
                                        <GripVertical className="h-3.5 w-3.5" />
                                      </span>
                                    )}
                                    <span
                                      title={bed.bedNumber}
                                      className="text-sm font-semibold tracking-tight text-foreground truncate"
                                    >
                                      {bed.bedNumber}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-muted-foreground truncate tabular-nums">
                                    {bed.bedType
                                      .replace(/_/g, ' ')
                                      .toLowerCase()
                                      .replace(/\b\w/g, (c) => c.toUpperCase())}
                                    {bed.roomNumber ? ` · ${t('Rm')} ${bed.roomNumber}` : ''}
                                    {` · NPR ${bed.dailyRate.toLocaleString()}/d`}
                                  </p>
                                </div>

                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1.5 text-[11px] font-medium shrink-0 tabular-nums pt-0.5',
                                    isCritical
                                      ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                      : 'text-muted-foreground',
                                  )}
                                >
                                  {isCritical ? (
                                    <span className="relative flex h-2 w-2">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-60 [animation-duration:2.4s]" />
                                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                                    </span>
                                  ) : (
                                    <span className={cn('h-1.5 w-1.5 rounded-full', getStatusDotClass(bed, adm))} />
                                  )}
                                  {statusLabel}
                                </span>
                              </div>

                              {/* Hero 3/4 Hospital Bed Floating Directly on Clean Surface */}
                              {isOccupied && bed.patientName ? (
                                <div className="mt-3.5 flex-1 flex flex-col justify-between gap-2.5">
                                  <div className="flex items-center gap-3">
                                    <IpdBedIllustration
                                      status={bed.status}
                                      bedType={bed.bedType}
                                      triageLevel={adm?.triageLevel}
                                      size="compact"
                                      className="transition-transform duration-200 group-hover:scale-[1.04]"
                                    />
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <p className="text-xs font-semibold text-foreground truncate leading-snug">
                                        {bed.patientName}
                                      </p>
                                      <p className="text-[11px] text-muted-foreground truncate">
                                        {adm?.admittingDiagnosis ||
                                          `${bed.patientMrn || `ADM-${bed.currentAdmissionId}`}${
                                            bed.patientAgeGender ? ` · ${bed.patientAgeGender}` : ''
                                          }`}
                                      </p>
                                      <p className="text-[11px] text-muted-foreground/80 truncate">
                                        {adm?.attendingDoctorName || bed.admittingDoctorName || t('Unassigned')}
                                      </p>
                                    </div>
                                  </div>

                                  {(bed.latestNews2Score != null ||
                                    (bed.pendingMedsCount ?? 0) > 0 ||
                                    adm?.allergies ||
                                    (adm?.codeStatus && adm.codeStatus !== 'FULL_CODE') ||
                                    due > 0) && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] tabular-nums">
                                      {bed.latestNews2Score != null && (
                                        <span
                                          className={cn(
                                            'inline-flex items-center rounded px-1.5 py-0.5 font-semibold',
                                            bed.latestNews2Risk === 'HIGH'
                                              ? 'bg-rose-600 text-white'
                                              : bed.latestNews2Risk === 'MEDIUM'
                                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                              : 'bg-surface-muted text-muted-foreground',
                                          )}
                                        >
                                          NEWS2 {bed.latestNews2Score}
                                        </span>
                                      )}
                                      {(bed.pendingMedsCount ?? 0) > 0 && (
                                        <span className="inline-flex items-center gap-0.5 rounded bg-surface-muted px-1.5 py-0.5 font-medium text-foreground">
                                          <Pill className="h-2.5 w-2.5 text-amber-600" />
                                          {bed.pendingMedsCount} {t('due')}
                                        </span>
                                      )}
                                      {adm?.allergies && (
                                        <span
                                          title={`${t('Allergy')}: ${adm.allergies}`}
                                          className="inline-flex items-center gap-1 rounded bg-rose-500/10 px-1.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300"
                                        >
                                          <AlertTriangle className="h-2.5 w-2.5" />
                                          {t('Allergy')}
                                        </span>
                                      )}
                                      {adm?.codeStatus && adm.codeStatus !== 'FULL_CODE' && (
                                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                                          <ShieldAlert className="h-2.5 w-2.5" />
                                          {adm.codeStatus.replace(/_/g, ' ')}
                                        </span>
                                      )}
                                      {due > 0 && (
                                        <span className="ml-auto font-mono font-medium text-muted-foreground tabular-nums">
                                          {t('Due')} {due.toLocaleString()}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="my-2 flex-1 flex flex-col items-center justify-center py-2">
                                  <IpdBedIllustration
                                    status={bed.status}
                                    bedType={bed.bedType}
                                    size="card"
                                    className="transition-transform duration-200 ease-out group-hover:scale-[1.04]"
                                  />
                                  {isDropTarget && (
                                    <span className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                      {t('Drop here to transfer')}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Quiet Monochrome Footer Actions */}
                            <div className="px-4 py-2.5 border-t border-border/60 flex items-center gap-1.5">
                              {isOccupied && bed.currentAdmissionId ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/app/ipd/patient/${bed.currentAdmissionId}`)}
                                    className="flex-1 h-7 px-2.5 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-medium transition-colors cursor-pointer"
                                  >
                                    {t('Workstation')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPeekBedId(bed.id)}
                                    title={t('Quick-Peek Vitals & eMAR')}
                                    className="h-7 px-2 rounded-md border border-border bg-surface hover:bg-surface-muted text-foreground text-[11px] font-medium transition-colors cursor-pointer"
                                  >
                                    {t('Peek')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenTransferModal(bed)}
                                    title={t('Transfer Bed')}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
                                  >
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenWristband(bed)}
                                    title={t('Print Wristband')}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : isVacant ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenAdmitModal(bed)}
                                    className="flex-1 h-7 inline-flex items-center justify-center gap-1 px-2.5 rounded-md border border-border bg-surface hover:bg-primary hover:border-primary hover:text-primary-foreground text-foreground text-[11px] font-medium transition-colors cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                    {t('Admit')}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingBedId === bed.id}
                                    onClick={() => void handleBedStatusChange(bed.id, 'CLEANING_MAINTENANCE')}
                                    title={t('Mark Cleaning / Maintenance')}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <Wrench className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={updatingBedId === bed.id}
                                  onClick={() => void handleBedStatusChange(bed.id, 'VACANT')}
                                  className="w-full h-7 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-md border border-border bg-surface hover:bg-surface-muted text-foreground text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
                                  {t('Mark Ready')}
                                </button>
                              )}
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* COMMAND-CENTER QUICK-PEEK DRAWER */}
      <IpdBedQuickPeekDrawer
        bed={peekBed}
        admission={peekAdmission}
        onClose={() => setPeekBedId(null)}
        onOpenWorkstation={(admissionId, tab) => {
          setPeekBedId(null);
          navigate(tab ? `/app/ipd/patient/${admissionId}?tab=${tab}` : `/app/ipd/patient/${admissionId}`);
        }}
        onTransferBed={(bed) => handleOpenTransferModal(bed)}
        onPrintWristband={(bed) => handleOpenWristband(bed)}
      />

      {/* ADMIT INPATIENT MODAL */}
      <Modal
        open={isAdmitModalOpen}
        onClose={() => setIsAdmitModalOpen(false)}
        title={t('Admit Inpatient')}
        description={t('Allocate bed, assign attending doctor, and set clinical triage level.')}
        icon={<FaHospitalUser className="h-4 w-4" />}
        size="lg"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsAdmitModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="admit-inpatient-form">
              {t('Confirm Admission')}
            </Button>
          </>
        }
      >
        <form id="admit-inpatient-form" onSubmit={handleSubmitAdmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Select Registered Patient')}</label>
              <Combobox
                value={admitForm.patientId ? String(admitForm.patientId) : ''}
                onChange={(val) => handleSelectPatient(val)}
                placeholder={t('-- Choose Patient (or type below) --')}
                options={patientsList.map((p) => ({
                  value: String(p.id),
                  label: p.fullName,
                  badge: p.mrn || `ID:${p.id}`,
                  description: p.phone || undefined,
                }))}
              />
            </div>

            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Allocate Bed')} *</label>
              <Combobox
                value={admitForm.bedId ? String(admitForm.bedId) : ''}
                onChange={(val) => handleSelectBedForAdmit(val)}
                clearable={false}
                placeholder={t('-- Select Vacant Bed --')}
                options={vacantBeds.map((bed) => ({
                  value: String(bed.id),
                  label: `${bed.wardName} - ${bed.bedNumber}`,
                  badge: bed.bedType.replace(/_/g, ' '),
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Patient Name')} *</label>
              <input
                type="text"
                required
                placeholder="Full patient name"
                value={admitForm.patientName}
                onChange={(e) => setAdmitForm({ ...admitForm, patientName: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('MRN')}</label>
              <input
                type="text"
                placeholder="e.g. MRN-1001"
                value={admitForm.patientMrn || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, patientMrn: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Age / Gender')}</label>
              <input
                type="text"
                placeholder="e.g. 42Y / MALE"
                value={admitForm.patientAgeGender || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, patientAgeGender: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Triage Level')}</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      value: 'ROUTINE',
                      label: 'Routine',
                      dot: 'bg-emerald-500',
                      activeClass:
                        'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
                    },
                    {
                      value: 'URGENT',
                      label: 'Urgent',
                      dot: 'bg-amber-500',
                      activeClass:
                        'border-amber-500/50 bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/20',
                    },
                    {
                      value: 'CRITICAL',
                      label: 'Critical',
                      dot: 'bg-rose-500',
                      activeClass:
                        'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25',
                    },
                  ] as const
                ).map((lvl) => {
                  const active = (admitForm.triageLevel || 'ROUTINE') === lvl.value;
                  return (
                    <button
                      key={lvl.value}
                      type="button"
                      onClick={() => setAdmitForm({ ...admitForm, triageLevel: lvl.value as TriageLevel })}
                      aria-pressed={active}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-all cursor-pointer ${
                        active
                          ? lvl.activeClass
                          : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground'
                      }`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ${lvl.dot}`} aria-hidden />
                      {t(lvl.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Attending Doctor')}</label>
              <Combobox
                value={admitForm.attendingDoctorId ? String(admitForm.attendingDoctorId) : ''}
                onChange={(val) => handleSelectDoctor(val)}
                placeholder={t('-- Select Doctor --')}
                options={doctorsList.map((d) => ({
                  value: String(d.id),
                  label: d.fullName,
                  badge: d.specialization || 'General',
                }))}
              />
            </div>

            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Doctor Name')} *</label>
              <input
                type="text"
                required
                placeholder="Dr. Full Name"
                value={admitForm.attendingDoctorName}
                onChange={(e) => setAdmitForm({ ...admitForm, attendingDoctorName: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Admitting Diagnosis')} *</label>
              <input
                type="text"
                required
                placeholder="e.g. Acute Appendicitis / COPD Exacerbation"
                value={admitForm.admittingDiagnosis}
                onChange={(e) => setAdmitForm({ ...admitForm, admittingDiagnosis: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Initial Vitals')}</label>
              <input
                type="text"
                placeholder="e.g. BP 120/80, HR 82, SpO2 98%, T 37.2C"
                value={admitForm.initialVitals || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, initialVitals: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-rose-600 mb-1.5">{t('Known Allergies (Optional)')}</label>
              <input
                type="text"
                placeholder="e.g. Penicillin, Sulfa (leave blank if NKDA)"
                value={admitForm.allergies || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, allergies: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Diet Order')}</label>
              <input
                type="text"
                placeholder="e.g. Regular Diet / NPO / Soft Diet"
                value={admitForm.dietOrder || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, dietOrder: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="p-3.5 bg-surface-muted rounded-xl border border-border grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Emergency Contact Name')}</label>
              <input
                type="text"
                placeholder="Next of Kin"
                value={admitForm.emergencyContactName || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, emergencyContactName: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Emergency Phone')}</label>
              <input
                type="text"
                placeholder="98XXXXXXXX"
                value={admitForm.emergencyContactPhone || ''}
                onChange={(e) => setAdmitForm({ ...admitForm, emergencyContactPhone: e.target.value })}
                className={IPD_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground/90 mb-1.5">{t('Advance Deposit (NPR)')}</label>
              <input
                type="number"
                min="0"
                value={admitForm.initialDepositAmount || 0}
                onChange={(e) => setAdmitForm({ ...admitForm, initialDepositAmount: Number(e.target.value) })}
                className={`${IPD_INPUT_CLASS} font-bold`}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* TRANSFER BED MODAL */}
      <Modal
        open={Boolean(isTransferModalOpen && selectedBedForTransfer)}
        onClose={() => setIsTransferModalOpen(false)}
        title={t('Bed / Ward Transfer')}
        description={t('Move inpatient to a vacant bed with an audited clinical transfer note.')}
        icon={<FaArrowRightArrowLeft className="h-4 w-4" />}
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsTransferModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="transfer-bed-form">
              {t('Execute Transfer')}
            </Button>
          </>
        }
      >
        {selectedBedForTransfer && (
          <form id="transfer-bed-form" onSubmit={handleSubmitTransfer} className="space-y-4 text-xs">
            <div className="p-3.5 bg-surface-muted/50 rounded-xl border border-border space-y-1">
              <p className="text-muted-foreground">
                {t('Patient')}:{' '}
                <strong className="text-foreground uppercase">{selectedBedForTransfer.patientName}</strong>
              </p>
              <p className="text-muted-foreground">
                {t('Current Bed')}:{' '}
                <strong className="text-foreground">
                  {selectedBedForTransfer.wardName} - {selectedBedForTransfer.bedNumber}
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-foreground/90 mb-1.5">{t('Destination Bed')} *</label>
              <Combobox
                value={transferForm.toBedId ? String(transferForm.toBedId) : ''}
                onChange={(val) => {
                  const id = Number(val);
                  const b = vacantBeds.find((x) => x.id === id);
                  setTransferForm({
                    ...transferForm,
                    toBedId: id,
                    toWardId: b ? b.wardId : 0,
                  });
                }}
                clearable={false}
                placeholder={t('-- Choose Vacant Destination Bed --')}
                options={vacantBeds.map((bed) => ({
                  value: String(bed.id),
                  label: `${bed.wardName} - ${bed.bedNumber}`,
                  badge: bed.bedType.replace(/_/g, ' '),
                }))}
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-foreground/90 mb-1.5">
                {t('Clinical Transfer Reason')} *
              </label>
              <textarea
                rows={2}
                required
                placeholder="e.g. Stepped down from ICU to General Ward following stabilization"
                value={transferForm.transferReason}
                onChange={(e) => setTransferForm({ ...transferForm, transferReason: e.target.value })}
                className={IPD_TEXTAREA_CLASS}
              />
            </div>
          </form>
        )}
      </Modal>

      {/* WRISTBAND PRINT & BARCODE SCANNER MODALS */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
      <PharmacyCameraScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleWristbandDetected}
        title={t('Scan Patient Wristband')}
        subtitle={t('Scan the printed IPD wristband barcode to jump directly to the bedside chart')}
      />
    </div>
  );
}
