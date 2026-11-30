import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaBedPulse,
  FaBed,
  FaHospitalUser,
  FaArrowRightArrowLeft,
  FaPrint,
  FaMagnifyingGlass,
  FaXmark,
  FaCircleCheck,
  FaWrench,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ipdApi } from './api';
import { patientsApi } from '@/features/patients/api';
import { doctorsApi } from '@/features/doctors/api';
import { IpdHeader } from './IpdHeader';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import type {
  IpdWard,
  IpdBed,
  IpdStats,
  BedStatus,
  TriageCategory,
  AdmitPatientRequest,
  BedTransferRequest,
} from './types';
import type { PatientListItem } from '@/features/patients/types';
import type { Doctor } from '@/features/doctors/types';

export function IpdBedCensusPage() {
  const t = useT();
  const navigate = useNavigate();

  // Core Data
  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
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
  const [admitForm, setAdmitForm] = useState<AdmitPatientRequest>({
    patientId: 0,
    bedId: 0,
    admittingDoctorId: undefined,
    attendingDoctorId: undefined,
    admissionType: 'EMERGENCY',
    triageCategory: 'YELLOW',
    provisionalDiagnosis: '',
    chiefComplaints: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    advanceDeposit: 5000,
  });

  // Transfer Form State
  const [transferForm, setTransferForm] = useState<BedTransferRequest>({
    toBedId: 0,
    transferReason: '',
  });

  // Load Data
  const loadCensus = async () => {
    try {
      setLoading(true);
      const [statsData, wardsData] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
      ]);
      setStats(statsData);
      setWards(wardsData);
    } catch (err) {
      console.error('Failed to load IPD census:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCensus();
    doctorsApi.list({ size: 100, activeOnly: true }).then((res) => {
      setDoctorsList(res.content || []);
    }).catch(console.error);

    patientsApi.list({ size: 100, activeOnly: true }).then((res) => {
      setPatientsList(res.content || []);
    }).catch(console.error);
  }, []);

  // Filtered Wards & Beds
  const filteredWards = useMemo(() => {
    return wards
      .filter((w) => {
        if (selectedWardFilter === 'ALL') return true;
        return w.id.toString() === selectedWardFilter;
      })
      .map((w) => {
        const filteredBeds = w.beds.filter((b) => {
          if (selectedStatusFilter !== 'ALL' && b.status !== selectedStatusFilter) {
            return false;
          }
          if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const matchBed = b.bedNumber.toLowerCase().includes(query);
            const matchPatient = b.patientName ? b.patientName.toLowerCase().includes(query) : false;
            const matchIpd = b.ipdNumber ? b.ipdNumber.toLowerCase().includes(query) : false;
            return matchBed || matchPatient || matchIpd;
          }
          return true;
        });

        return {
          ...w,
          beds: filteredBeds,
        };
      })
      .filter((w) => w.beds.length > 0 || selectedStatusFilter === 'ALL');
  }, [wards, selectedWardFilter, selectedStatusFilter, searchQuery]);

  // Vacant Beds for Dropdown
  const vacantBeds = useMemo(() => {
    const list: { bed: IpdBed; wardName: string }[] = [];
    wards.forEach((w) => {
      w.beds.forEach((b) => {
        if (b.status === 'VACANT') {
          list.push({ bed: b, wardName: w.wardName });
        }
      });
    });
    return list;
  }, [wards]);

  // Handlers
  const handleOpenAdmitModal = (bed?: IpdBed) => {
    if (bed) {
      setAdmitForm((prev) => ({ ...prev, bedId: bed.id }));
    } else {
      setAdmitForm((prev) => ({
        ...prev,
        bedId: vacantBeds[0]?.bed.id ?? 0,
      }));
    }
    setIsAdmitModalOpen(true);
  };

  const handleOpenTransferModal = (bed: IpdBed) => {
    setSelectedBedForTransfer(bed);
    setTransferForm({
      toBedId: vacantBeds[0]?.bed.id ?? 0,
      transferReason: '',
    });
    setIsTransferModalOpen(true);
  };

  const handleBedStatusChange = async (bedId: number, status: BedStatus) => {
    try {
      await ipdApi.beds.updateStatus(bedId, { status });
      await loadCensus();
    } catch (err) {
      console.error('Failed to change bed status:', err);
      alert('Failed to update bed status.');
    }
  };

  const handleSubmitAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admitForm.patientId) {
      alert('Please select a patient to admit.');
      return;
    }
    if (!admitForm.bedId) {
      alert('Please select an available bed.');
      return;
    }

    try {
      await ipdApi.admissions.admit(admitForm);
      setIsAdmitModalOpen(false);
      await loadCensus();
      alert('Patient admitted successfully!');
    } catch (err) {
      console.error('Admission failed:', err);
      alert('Failed to admit patient.');
    }
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBedForTransfer || !selectedBedForTransfer.admissionId) return;
    if (!transferForm.toBedId) {
      alert('Please select a destination bed.');
      return;
    }

    try {
      await ipdApi.admissions.transfer(selectedBedForTransfer.admissionId, transferForm);
      setIsTransferModalOpen(false);
      await loadCensus();
      alert('Bed transfer completed successfully!');
    } catch (err) {
      console.error('Transfer failed:', err);
      alert('Failed to transfer patient.');
    }
  };

  const handleOpenWristband = (bed: IpdBed) => {
    if (!bed.admissionId || !bed.patientName || !bed.ipdNumber) return;
    setWristbandData({
      patientName: bed.patientName,
      patientCode: 'MRN-' + bed.admissionId,
      ipdNumber: bed.ipdNumber,
      gender: 'MALE',
      age: 42,
      bloodGroup: 'B+',
      wardName: bed.wardName,
      bedNumber: bed.bedNumber,
      admittedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-screen bg-neutral-50/50 flex flex-col">
      <IpdHeader stats={stats} onAdmitClick={() => handleOpenAdmitModal()} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {/* KPI Cards Row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                Total Capacity
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-neutral-900">{stats.totalBeds}</span>
                <span className="text-xs text-neutral-500 font-medium">Beds</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-rose-200 bg-rose-50/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 block">
                Occupied Beds
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-rose-900">{stats.occupiedBeds}</span>
                <span className="text-xs font-bold text-rose-700">({stats.occupancyRate}%)</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                Vacant Available
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-emerald-900">{stats.vacantBeds}</span>
                <span className="text-xs text-emerald-700 font-semibold">Ready</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
                Cleaning / Maint.
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-amber-900">{stats.maintenanceBeds}</span>
                <span className="text-xs text-amber-700 font-semibold">Beds</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-teal-200 bg-teal-50/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 block">
                Active Admissions
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-teal-900">{stats.activeAdmissions}</span>
                <span className="text-xs text-teal-700 font-semibold">Patients</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-purple-200 bg-purple-50/30 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700 block">
                Pending Discharge
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-purple-900">{stats.pendingDischarges}</span>
                <span className="text-xs text-purple-700 font-semibold">Clearances</span>
              </div>
            </div>
          </div>
        )}

        {/* Filters & Search Toolbar */}
        <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap flex-1">
            {/* Search */}
            <div className="relative min-w-[240px] flex-1 max-w-sm">
              <FaMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
              <input
                type="text"
                placeholder={t('Search bed #, patient name, IPD #...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-neutral-300 focus:outline-none focus:border-teal-500"
              />
            </div>

            {/* Ward Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-neutral-500">{t('Ward')}:</span>
              <select
                value={selectedWardFilter}
                onChange={(e) => setSelectedWardFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 bg-white focus:outline-none focus:border-teal-500"
              >
                <option value="ALL">{t('All Wards')}</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id.toString()}>
                    {w.wardName} ({w.occupiedBeds}/{w.totalBeds})
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-neutral-500">{t('Status')}:</span>
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 bg-white focus:outline-none focus:border-teal-500"
              >
                <option value="ALL">{t('All Statuses')}</option>
                <option value="VACANT">{t('Vacant Available')}</option>
                <option value="OCCUPIED">{t('Occupied')}</option>
                <option value="CLEANING">{t('Cleaning')}</option>
                <option value="MAINTENANCE">{t('Maintenance')}</option>
              </select>
            </div>
          </div>

          {/* Color Legend Indicators */}
          <div className="flex items-center gap-4 text-xs font-medium text-neutral-600 flex-wrap">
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
          <div className="p-12 text-center text-neutral-500 text-sm">
            <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            {t('Loading ward census matrix...')}
          </div>
        ) : filteredWards.length === 0 ? (
          <div className="p-12 bg-white rounded-xl border border-neutral-200 text-center text-neutral-500">
            <FaBedPulse className="text-4xl text-neutral-300 mx-auto mb-2" />
            <p className="text-sm font-semibold">{t('No beds found matching your filters.')}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredWards.map((ward) => {
              const occRate = ward.totalBeds > 0 ? Math.round((ward.occupiedBeds / ward.totalBeds) * 100) : 0;

              return (
                <div
                  key={ward.id}
                  className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden"
                >
                  {/* Ward Header */}
                  <div className="px-5 py-3.5 bg-neutral-50/80 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black tracking-wider bg-teal-100 text-teal-800 border border-teal-200 uppercase">
                        {ward.wardCode}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-neutral-900">{ward.wardName}</h3>
                          <span className="text-[11px] text-neutral-500 font-medium">
                            • {ward.floor} {ward.building ? `(${ward.building})` : ''}
                          </span>
                        </div>
                        {ward.nurseInCharge && (
                          <p className="text-[11px] text-neutral-500">
                            {t('Nurse-in-Charge')}: <strong className="text-neutral-700">{ward.nurseInCharge}</strong>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Ward Occupancy Progress */}
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <span className="text-xs font-bold text-neutral-900">
                          {ward.occupiedBeds} / {ward.totalBeds} {t('Beds Occupied')}
                        </span>
                        <div className="w-32 h-2 bg-neutral-200 rounded-full overflow-hidden mt-1">
                          <div
                            className={`h-full rounded-full transition-all ${
                              occRate > 85 ? 'bg-rose-500' : occRate > 50 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${occRate}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-neutral-200/60 text-neutral-700">
                        {occRate}%
                      </span>
                    </div>
                  </div>

                  {/* Bed Tiles Grid */}
                  <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {ward.beds.map((bed) => {
                      const isOccupied = bed.status === 'OCCUPIED';
                      const isVacant = bed.status === 'VACANT';

                      return (
                        <div
                          key={bed.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between transition-all shadow-xs ${
                            isOccupied
                              ? 'bg-rose-50/40 border-rose-300'
                              : isVacant
                              ? 'bg-emerald-50/40 border-emerald-300'
                              : 'bg-amber-50/40 border-amber-300'
                          }`}
                        >
                          <div>
                            {/* Bed Top Meta */}
                            <div className="flex items-start justify-between gap-1 mb-2">
                              <div className="flex items-center gap-1.5">
                                <FaBed
                                  className={`text-sm ${
                                    isOccupied
                                      ? 'text-rose-600'
                                      : isVacant
                                      ? 'text-emerald-600'
                                      : 'text-amber-600'
                                  }`}
                                />
                                <span className="font-extrabold text-sm text-neutral-900">
                                  {bed.bedNumber}
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  isOccupied
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : isVacant
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {bed.status}
                              </span>
                            </div>

                            {/* Bed Type & Equipment Badges */}
                            <div className="flex items-center gap-1.5 flex-wrap mb-3 text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-white/80 border border-neutral-200 font-semibold text-neutral-600">
                                {bed.bedType}
                              </span>
                              {bed.hasOxygen && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">
                                  O₂
                                </span>
                              )}
                              {bed.hasVentilator && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold">
                                  VENT
                                </span>
                              )}
                              {bed.hasMonitor && (
                                <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-bold">
                                  MON
                                </span>
                              )}
                            </div>

                            {/* Occupant Detail */}
                            {isOccupied && bed.patientName ? (
                              <div className="p-2.5 rounded-lg bg-white/90 border border-rose-200/80 mb-3 space-y-1">
                                <p className="text-xs font-bold text-neutral-950 uppercase truncate">
                                  {bed.patientName}
                                </p>
                                <p className="text-[10px] text-neutral-600 font-mono">
                                  {bed.ipdNumber}
                                </p>
                              </div>
                            ) : (
                              <div className="p-2.5 rounded-lg bg-white/50 border border-dashed border-neutral-300 text-center mb-3 text-[11px] text-neutral-500">
                                {isVacant ? t('Available for Admission') : t('Bed Under Cleaning/Maint.')}
                              </div>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div className="pt-2 border-t border-neutral-200/60 flex items-center gap-1.5 flex-wrap">
                            {isOccupied && bed.admissionId ? (
                              <>
                                <button
                                  onClick={() => navigate(`/app/ipd/patient/${bed.admissionId}`)}
                                  className="flex-1 py-1 px-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shadow-xs text-center cursor-pointer"
                                >
                                  {t('Workstation')}
                                </button>
                                <button
                                  onClick={() => handleOpenTransferModal(bed)}
                                  title={t('Transfer Bed')}
                                  className="p-1.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-200 text-xs cursor-pointer"
                                >
                                  <FaArrowRightArrowLeft />
                                </button>
                                <button
                                  onClick={() => handleOpenWristband(bed)}
                                  title={t('Print Wristband')}
                                  className="p-1.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-200 text-xs cursor-pointer"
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
                                  onClick={() => handleBedStatusChange(bed.id, 'MAINTENANCE')}
                                  title={t('Mark for Maintenance')}
                                  className="p-1.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-600 border border-neutral-200 text-xs cursor-pointer"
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
      {isAdmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-neutral-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center text-lg">
                  <FaHospitalUser />
                </div>
                <div>
                  <h3 className="text-base font-bold text-neutral-900">{t('Admit Inpatient')}</h3>
                  <p className="text-xs text-neutral-500">{t('Allocate bed, assign doctor and triage status')}</p>
                </div>
              </div>
              <button
                onClick={() => setIsAdmitModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 text-sm cursor-pointer p-1"
              >
                <FaXmark />
              </button>
            </div>

            <form onSubmit={handleSubmitAdmit} className="space-y-4 pt-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Patient Selector */}
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Select Patient')} *</label>
                  <select
                    value={admitForm.patientId}
                    onChange={(e) => setAdmitForm({ ...admitForm, patientId: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 focus:outline-none focus:border-teal-500"
                    required
                  >
                    <option value="">{t('-- Choose Registered Patient --')}</option>
                    {patientsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.mrn || 'ID:' + p.id})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bed Allocation */}
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Allocate Bed')} *</label>
                  <select
                    value={admitForm.bedId}
                    onChange={(e) => setAdmitForm({ ...admitForm, bedId: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 focus:outline-none focus:border-teal-500"
                    required
                  >
                    <option value="">{t('-- Select Vacant Bed --')}</option>
                    {vacantBeds.map(({ bed, wardName }) => (
                      <option key={bed.id} value={bed.id}>
                        {wardName} - {bed.bedNumber} ({bed.bedType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Admission Type */}
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Admission Type')}</label>
                  <select
                    value={admitForm.admissionType}
                    onChange={(e) => setAdmitForm({ ...admitForm, admissionType: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  >
                    <option value="EMERGENCY">{t('Emergency')}</option>
                    <option value="ELECTIVE">{t('Elective / Planned')}</option>
                    <option value="TRANSFER">{t('Inter-hospital Transfer')}</option>
                    <option value="DAY_CARE">{t('Day Care Surgery')}</option>
                  </select>
                </div>

                {/* Triage Priority */}
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Triage Priority')}</label>
                  <select
                    value={admitForm.triageCategory}
                    onChange={(e) => setAdmitForm({ ...admitForm, triageCategory: e.target.value as TriageCategory })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                  >
                    <option value="RED">🔴 {t('RED - Resuscitation / Immediate')}</option>
                    <option value="ORANGE">🟠 {t('ORANGE - Emergent < 15 min')}</option>
                    <option value="YELLOW">🟡 {t('YELLOW - Urgent < 60 min')}</option>
                    <option value="GREEN">🟢 {t('GREEN - Standard Inpatient')}</option>
                    <option value="BLUE">🔵 {t('BLUE - Non-urgent')}</option>
                  </select>
                </div>

                {/* Attending Doctor */}
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Attending Doctor')}</label>
                  <select
                    value={admitForm.attendingDoctorId || ''}
                    onChange={(e) => setAdmitForm({ ...admitForm, attendingDoctorId: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  >
                    <option value="">{t('-- Select Attending Doctor --')}</option>
                    {doctorsList.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} ({d.specialization || 'General'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Provisional Diagnosis & Chief Complaints */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Provisional Diagnosis')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acute Appendicitis / COPD Exacerbation"
                    value={admitForm.provisionalDiagnosis || ''}
                    onChange={(e) => setAdmitForm({ ...admitForm, provisionalDiagnosis: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300 focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Chief Complaints')}</label>
                  <input
                    type="text"
                    placeholder="e.g. Severe RLQ abdominal pain x 2 days, vomiting"
                    value={admitForm.chiefComplaints || ''}
                    onChange={(e) => setAdmitForm({ ...admitForm, chiefComplaints: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Emergency Contact & Deposit */}
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Emergency Contact Name')}</label>
                  <input
                    type="text"
                    placeholder="Next of Kin"
                    value={admitForm.emergencyContactName || ''}
                    onChange={(e) => setAdmitForm({ ...admitForm, emergencyContactName: e.target.value })}
                    className="w-full p-1.5 rounded-lg border border-neutral-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Emergency Phone')}</label>
                  <input
                    type="text"
                    placeholder="98XXXXXXXX"
                    value={admitForm.emergencyContactPhone || ''}
                    onChange={(e) => setAdmitForm({ ...admitForm, emergencyContactPhone: e.target.value })}
                    className="w-full p-1.5 rounded-lg border border-neutral-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Advance Deposit (NPR)')}</label>
                  <input
                    type="number"
                    min="0"
                    value={admitForm.advanceDeposit || 0}
                    onChange={(e) => setAdmitForm({ ...admitForm, advanceDeposit: Number(e.target.value) })}
                    className="w-full p-1.5 rounded-lg border border-neutral-300 bg-white font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsAdmitModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-sm cursor-pointer"
                >
                  {t('Confirm Admission')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TRANSFER BED MODAL */}
      {isTransferModalOpen && selectedBedForTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <h3 className="text-base font-bold text-neutral-900">{t('Bed / Ward Transfer')}</h3>
              <button
                onClick={() => setIsTransferModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 text-sm cursor-pointer p-1"
              >
                <FaXmark />
              </button>
            </div>

            <form onSubmit={handleSubmitTransfer} className="space-y-4 pt-4 text-xs">
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 space-y-1">
                <p className="text-neutral-500">{t('Patient')}: <strong className="text-neutral-900 uppercase">{selectedBedForTransfer.patientName}</strong></p>
                <p className="text-neutral-500">{t('Current Bed')}: <strong className="text-rose-700">{selectedBedForTransfer.wardName} - {selectedBedForTransfer.bedNumber}</strong></p>
              </div>

              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Destination Bed')} *</label>
                <select
                  value={transferForm.toBedId}
                  onChange={(e) => setTransferForm({ ...transferForm, toBedId: Number(e.target.value) })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                  required
                >
                  <option value="">{t('-- Choose Vacant Destination Bed --')}</option>
                  {vacantBeds.map(({ bed, wardName }) => (
                    <option key={bed.id} value={bed.id}>
                      {wardName} - {bed.bedNumber} ({bed.bedType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Clinical Transfer Reason')}</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Stepped down from ICU to General Ward following stabilization"
                  value={transferForm.transferReason || ''}
                  onChange={(e) => setTransferForm({ ...transferForm, transferReason: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-sm cursor-pointer"
                >
                  {t('Execute Transfer')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WRISTBAND PRINT MODAL */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
    </div>
  );
}
