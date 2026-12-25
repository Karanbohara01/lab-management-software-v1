import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FaBedPulse,
  FaBed,
  FaHospitalUser,
  FaArrowRightArrowLeft,
  FaPrint,
  FaMagnifyingGlass,
  FaCircleCheck,
  FaWrench,
} from 'react-icons/fa6';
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
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import { IPD_INPUT_CLASS, IPD_TEXTAREA_CLASS } from './ui';
import type {
  IpdWard,
  IpdBed,
  IpdStats,
  BedStatus,
  TriageLevel,
  AdmissionCreateRequest,
  BedTransferRequest,
} from './types';
import type { PatientListItem } from '@/features/patients/types';
import type { Doctor } from '@/features/doctors/types';

export function IpdBedCensusPage() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || 'Staff';

  // Core Data
  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [beds, setBeds] = useState<IpdBed[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedWardFilter, setSelectedWardFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isAdmitModalOpen, setIsAdmitModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedBedForTransfer, setSelectedBedForTransfer] = useState<IpdBed | null>(null);
  const [wristbandData, setWristbandData] = useState<WristbandData | null>(null);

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

  // Load Data
  const loadCensus = async () => {
    try {
      setLoading(true);
      const [statsData, wardsData, bedsData] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
        ipdApi.beds.list(),
      ]);
      setStats(statsData);
      setWards(wardsData);
      setBeds(bedsData);
    } catch (err) {
      console.error('Failed to load IPD census:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCensus();
    doctorsApi
      .list({ size: 100, activeOnly: true })
      .then((res) => setDoctorsList(res.content || []))
      .catch(console.error);

    patientsApi
      .list({ size: 100, activeOnly: true })
      .then((res) => setPatientsList(res.content || []))
      .catch(console.error);
  }, []);

  // Group beds by ward + apply filters
  const filteredWards = useMemo(() => {
    return wards
      .filter((w) => selectedWardFilter === 'ALL' || w.id.toString() === selectedWardFilter)
      .map((w) => {
        const wardBeds = beds.filter((b) => {
          if (b.wardId !== w.id) return false;
          if (selectedStatusFilter !== 'ALL' && b.status !== selectedStatusFilter) return false;
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const matchBed = b.bedNumber.toLowerCase().includes(q);
            const matchPatient = b.patientName ? b.patientName.toLowerCase().includes(q) : false;
            const matchMrn = b.patientMrn ? b.patientMrn.toLowerCase().includes(q) : false;
            return matchBed || matchPatient || matchMrn;
          }
          return true;
        });
        return { ward: w, beds: wardBeds };
      })
      .filter(({ beds: wb }) => wb.length > 0 || selectedStatusFilter === 'ALL');
  }, [wards, beds, selectedWardFilter, selectedStatusFilter, searchQuery]);

  // Vacant Beds for Dropdown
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

  const handleOpenTransferModal = (bed: IpdBed) => {
    if (!bed.currentAdmissionId) return;
    setSelectedBedForTransfer(bed);
    const firstVacant = vacantBeds[0];
    setTransferForm({
      admissionId: bed.currentAdmissionId,
      toWardId: firstVacant ? firstVacant.wardId : 0,
      toBedId: firstVacant ? firstVacant.id : 0,
      transferReason: '',
      transferredBy: currentUserName,
    });
    setIsTransferModalOpen(true);
  };

  const handleBedStatusChange = async (bedId: number, status: BedStatus) => {
    try {
      await ipdApi.beds.updateStatus(bedId, status);
      await loadCensus();
      toast.success(`Bed status updated to ${status.replace(/_/g, ' ')}.`);
    } catch (err) {
      console.error('Failed to change bed status:', err);
      toast.error('Failed to update bed status.');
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
      await loadCensus();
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
      await loadCensus();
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
      await loadCensus();
      toast.success('Bed transfer completed successfully.');
    } catch (err) {
      console.error('Transfer failed:', err);
      toast.error('Failed to transfer patient.');
    }
  };

  const handleOpenWristband = (bed: IpdBed) => {
    if (!bed.currentAdmissionId || !bed.patientName) return;
    setWristbandData({
      patientName: bed.patientName,
      patientMrn: bed.patientMrn || `ADM-${bed.currentAdmissionId}`,
      admissionNumber: `IPD-${bed.currentAdmissionId}`,
      ageGender: bed.patientAgeGender || 'N/A',
      wardName: bed.wardName,
      bedNumber: bed.bedNumber,
      doctorName: bed.admittingDoctorName || undefined,
      admittedAt: bed.admissionDate || new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} onAdmitClick={() => handleOpenAdmitModal()} onPostDailyTariffs={handlePostDailyTariffs} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {/* KPI Cards Row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-surface p-4 rounded-xl border border-border shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                Total Capacity
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-foreground">{stats.totalBeds}</span>
                <span className="text-xs text-muted-foreground font-medium">Beds</span>
              </div>
            </div>

            <div className="bg-surface p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 block">
                Occupied Beds
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-rose-700 dark:text-rose-300">{stats.occupiedBeds}</span>
                <span className="text-xs font-bold text-rose-700">({stats.occupancyRate}%)</span>
              </div>
            </div>

            <div className="bg-surface p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                Vacant Available
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300">{stats.vacantBeds}</span>
                <span className="text-xs text-emerald-700 font-semibold">Ready</span>
              </div>
            </div>

            <div className="bg-surface p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
                Cleaning / Maint.
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-amber-700 dark:text-amber-300">{stats.cleaningBeds}</span>
                <span className="text-xs text-amber-700 font-semibold">Beds</span>
              </div>
            </div>

            <div className="bg-surface p-4 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/40 dark:bg-teal-950/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 block">
                Active Admissions
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-teal-700 dark:text-teal-300">{stats.activeAdmissionsCount}</span>
                <span className="text-xs text-teal-700 font-semibold">Patients</span>
              </div>
            </div>

            <div className="bg-surface p-4 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700 block">
                Critical / ICU
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-purple-700 dark:text-purple-300">{stats.criticalIcuBeds}</span>
                <span className="text-xs text-purple-700 font-semibold">Occupied</span>
              </div>
            </div>
          </div>
        )}

        {/* Filters & Search Toolbar */}
        <div className="bg-surface p-4 rounded-xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap flex-1 w-full">
            <div className="relative w-full sm:w-auto sm:min-w-[240px] flex-1 sm:max-w-sm">
              <FaMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-xs" />
              <input
                type="text"
                placeholder={t('Search bed #, patient name, MRN...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div className="flex items-center gap-1.5 min-w-[180px]">
              <span className="text-xs font-semibold text-muted-foreground shrink-0">{t('Ward')}:</span>
              <div className="flex-1">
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
            </div>

            <div className="flex items-center gap-1.5 min-w-[170px]">
              <span className="text-xs font-semibold text-muted-foreground shrink-0">{t('Status')}:</span>
              <div className="flex-1">
                <Select
                  size="sm"
                  value={selectedStatusFilter}
                  onChange={(e) => setSelectedStatusFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: t('All Statuses') },
                    { value: 'VACANT', label: t('Vacant Available') },
                    { value: 'OCCUPIED', label: t('Occupied') },
                    { value: 'CLEANING_MAINTENANCE', label: t('Cleaning / Maintenance') },
                    { value: 'RESERVED', label: t('Reserved') },
                  ]}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-500 shadow-xs" />
              {t('Vacant')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-500 shadow-xs" />
              {t('Occupied')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-500 shadow-xs" />
              {t('Cleaning / Maint.')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-sky-500 shadow-xs" />
              {t('Reserved')}
            </span>
          </div>
        </div>

        {/* Wards Matrix Grid */}
        {loading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">
            <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            {t('Loading ward census matrix...')}
          </div>
        ) : filteredWards.length === 0 ? (
          <div className="p-12 bg-surface rounded-xl border border-border text-center text-muted-foreground">
            <FaBedPulse className="text-4xl text-border mx-auto mb-2" />
            <p className="text-sm font-semibold">{t('No beds found matching your filters.')}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredWards.map(({ ward, beds: wardBeds }) => {
              const occRate = ward.totalBeds > 0 ? Math.round((ward.occupiedBedsCount / ward.totalBeds) * 100) : 0;

              return (
                <div
                  key={ward.id}
                  className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden"
                >
                  {/* Ward Header */}
                  <div className="px-5 py-3.5 bg-surface-muted/80 border-b border-border flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black tracking-wider bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200 uppercase">
                        {ward.code}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-foreground">{ward.name}</h3>
                          <span className="text-[11px] text-muted-foreground font-medium">
                            • {ward.category.replace(/_/g, ' ')}
                            {ward.floorNumber ? ` • ${ward.floorNumber}` : ''}
                          </span>
                        </div>
                        {ward.inChargeNurse && (
                          <p className="text-[11px] text-muted-foreground">
                            {t('Nurse-in-Charge')}: <strong className="text-foreground/90">{ward.inChargeNurse}</strong>
                            {ward.contactExt ? ` (Ext ${ward.contactExt})` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Ward Occupancy Progress */}
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <span className="text-xs font-bold text-foreground">
                          {ward.occupiedBedsCount} / {ward.totalBeds} {t('Beds Occupied')}
                        </span>
                        <div className="w-32 h-2 bg-surface-muted rounded-full overflow-hidden mt-1">
                          <div
                            className={`h-full rounded-full transition-all ${
                              occRate > 85 ? 'bg-rose-500' : occRate > 50 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${occRate}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-surface-muted text-foreground/90">
                        {occRate}%
                      </span>
                    </div>
                  </div>

                  {/* Bed Tiles Grid */}
                  <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {wardBeds.map((bed) => {
                      const isOccupied = bed.status === 'OCCUPIED';
                      const isVacant = bed.status === 'VACANT';
                      const isReserved = bed.status === 'RESERVED';

                      return (
                        <div
                          key={bed.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between transition-all shadow-xs ${
                            isOccupied
                              ? 'bg-rose-50/40 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800/70'
                              : isVacant
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70'
                              : isReserved
                              ? 'bg-sky-50/40 dark:bg-sky-950/25 border-sky-300 dark:border-sky-800/70'
                              : 'bg-amber-50/40 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800/70'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <FaBed
                                  className={`text-sm shrink-0 ${
                                    isOccupied
                                      ? 'text-rose-600'
                                      : isVacant
                                      ? 'text-emerald-600'
                                      : isReserved
                                      ? 'text-sky-600'
                                      : 'text-amber-600'
                                  }`}
                                />
                                <span
                                  title={bed.bedNumber}
                                  className="font-extrabold text-sm text-foreground truncate"
                                >
                                  {bed.bedNumber}
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                                  isOccupied
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200'
                                    : isVacant
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200'
                                    : isReserved
                                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200'
                                }`}
                              >
                                {bed.status === 'CLEANING_MAINTENANCE' ? 'CLEANING' : bed.status}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap mb-3 text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-surface/80 border border-border font-semibold text-muted-foreground">
                                {bed.bedType.replace(/_/g, ' ')}
                              </span>
                              {bed.roomNumber && (
                                <span className="px-1.5 py-0.5 rounded bg-surface/80 border border-border font-semibold text-muted-foreground">
                                  Rm {bed.roomNumber}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-surface-muted font-mono font-bold text-foreground/90">
                                NPR {bed.dailyRate}/d
                              </span>
                            </div>

                            {isOccupied && bed.patientName ? (
                              <div className="p-2.5 rounded-lg bg-surface/95 border border-rose-200/80 mb-3 space-y-0.5">
                                <p className="text-xs font-bold text-foreground uppercase truncate">
                                  {bed.patientName}
                                </p>
                                <p className="text-[10px] text-muted-foreground font-mono">
                                  {bed.patientMrn || `ADM-${bed.currentAdmissionId}`}
                                  {bed.patientAgeGender ? ` • ${bed.patientAgeGender}` : ''}
                                </p>
                                {bed.admittingDoctorName && (
                                  <p className="text-[10px] text-muted-foreground truncate">
                                    {bed.admittingDoctorName}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="p-2.5 rounded-lg bg-surface/50 border border-dashed border-input text-center mb-3 text-[11px] text-muted-foreground">
                                {isVacant
                                  ? t('Available for Admission')
                                  : isReserved
                                  ? t('Bed Reserved')
                                  : t('Bed Under Cleaning/Maint.')}
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-border flex items-center gap-1.5 flex-wrap">
                            {isOccupied && bed.currentAdmissionId ? (
                              <>
                                <button
                                  onClick={() => navigate(`/app/ipd/patient/${bed.currentAdmissionId}`)}
                                  className="flex-1 py-1 px-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shadow-xs text-center cursor-pointer"
                                >
                                  {t('Workstation')}
                                </button>
                                <button
                                  onClick={() => handleOpenTransferModal(bed)}
                                  title={t('Transfer Bed')}
                                  className="p-1.5 rounded-lg bg-surface hover:bg-surface-muted text-foreground/90 border border-border text-xs cursor-pointer"
                                >
                                  <FaArrowRightArrowLeft />
                                </button>
                                <button
                                  onClick={() => handleOpenWristband(bed)}
                                  title={t('Print Wristband')}
                                  className="p-1.5 rounded-lg bg-surface hover:bg-surface-muted text-foreground/90 border border-border text-xs cursor-pointer"
                                >
                                  <FaPrint />
                                </button>
                              </>
                            ) : isVacant ? (
                              <>
                                <button
                                  onClick={() => handleOpenAdmitModal(bed)}
                                  className="flex-1 py-1 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs text-center cursor-pointer"
                                >
                                  {t('Admit Here')}
                                </button>
                                <button
                                  onClick={() => handleBedStatusChange(bed.id, 'CLEANING_MAINTENANCE')}
                                  title={t('Mark Cleaning / Maintenance')}
                                  className="p-1.5 rounded-lg bg-surface hover:bg-surface-muted text-muted-foreground border border-border text-xs cursor-pointer"
                                >
                                  <FaWrench />
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => handleBedStatusChange(bed.id, 'VACANT')}
                                className="w-full py-1 px-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shadow-xs text-center cursor-pointer flex items-center justify-center gap-1"
                              >
                                <FaCircleCheck /> {t('Mark Ready')}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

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
                          activeClass: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
                        },
                        {
                          value: 'URGENT',
                          label: 'Urgent',
                          dot: 'bg-amber-500',
                          activeClass: 'border-amber-500/50 bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/20',
                        },
                        {
                          value: 'CRITICAL',
                          label: 'Critical',
                          dot: 'bg-rose-500',
                          activeClass: 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25',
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
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-all ${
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
                <strong className="text-danger">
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
              <label className="block text-[13px] font-medium text-foreground/90 mb-1.5">{t('Clinical Transfer Reason')} *</label>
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

      {/* WRISTBAND PRINT MODAL */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
    </div>
  );
}
