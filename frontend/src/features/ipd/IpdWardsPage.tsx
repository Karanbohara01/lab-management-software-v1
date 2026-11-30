import React, { useEffect, useState } from 'react';
import {
  FaPlus,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import type {
  IpdWard,
  IpdStats,
  WardType,
  BedType,
  CreateWardRequest,
  CreateBedRequest,
} from './types';

export function IpdWardsPage() {
  const t = useT();

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);

  // Modals
  const [isWardModalOpen, setIsWardModalOpen] = useState(false);
  const [isBedModalOpen, setIsBedModalOpen] = useState(false);

  // Create Ward Form
  const [wardForm, setWardForm] = useState<CreateWardRequest>({
    wardCode: '',
    wardName: '',
    wardType: 'GENERAL_MALE',
    floor: '1st Floor',
    building: 'Main Hospital Block',
    totalBeds: 6,
    chargePerDay: 1500,
    nurseInCharge: '',
    description: '',
  });

  // Create Bed Form
  const [bedForm, setBedForm] = useState<CreateBedRequest>({
    wardId: 0,
    bedNumber: '',
    bedType: 'STANDARD',
    dailyRate: 1500,
    hasOxygen: true,
    hasVentilator: false,
    hasMonitor: false,
  });

  const loadData = async () => {
    try {
      const [statsData, wardsData] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
      ]);
      setStats(statsData);
      setWards(wardsData);
    } catch (err) {
      console.error('Failed to load wards:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateWard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ipdApi.wards.create(wardForm);
      setIsWardModalOpen(false);
      setWardForm({
        wardCode: '',
        wardName: '',
        wardType: 'GENERAL_MALE',
        floor: '1st Floor',
        building: 'Main Hospital Block',
        totalBeds: 6,
        chargePerDay: 1500,
        nurseInCharge: '',
        description: '',
      });
      await loadData();
      alert('Ward created successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to create ward.');
    }
  };

  const handleOpenBedModal = (wardId: number, defaultRate: number) => {
    setBedForm({
      wardId,
      bedNumber: '',
      bedType: 'STANDARD',
      dailyRate: defaultRate,
      hasOxygen: true,
      hasVentilator: false,
      hasMonitor: false,
    });
    setIsBedModalOpen(true);
  };

  const handleCreateBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bedForm.wardId) return;

    try {
      await ipdApi.beds.create(bedForm);
      setIsBedModalOpen(false);
      await loadData();
      alert('Bed created successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to create bed.');
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50/50 flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {/* Actions Bar */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-neutral-900">{t('Hospital Wards & Bed Tariffs')}</h2>
            <p className="text-xs text-neutral-500">
              {t('Configure ward categories, daily bed tariffs, nurse assignments, and equipment specifications')}
            </p>
          </div>
          <button
            onClick={() => setIsWardModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-sm cursor-pointer flex items-center gap-1.5"
          >
            <FaPlus />
            {t('Add New Ward')}
          </button>
        </div>

        {/* Wards & Beds Directory */}
        <div className="space-y-6">
          {wards.map((ward) => (
            <div key={ward.id} className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 bg-neutral-50/80 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-md text-xs font-black bg-teal-100 text-teal-800 uppercase">
                    {ward.wardCode}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">{ward.wardName}</h3>
                    <p className="text-xs text-neutral-500">
                      {ward.floor} • {ward.building} • Daily Tariff:{' '}
                      <strong className="text-neutral-900 font-mono">NPR {ward.chargePerDay.toLocaleString()}</strong>
                      {ward.nurseInCharge && <span> • In-Charge: {ward.nurseInCharge}</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-neutral-600">
                    {ward.occupiedBeds} / {ward.totalBeds} Beds Occupied
                  </span>
                  <button
                    onClick={() => handleOpenBedModal(ward.id, ward.chargePerDay)}
                    className="px-3 py-1.5 rounded-lg border border-teal-600 text-teal-700 hover:bg-teal-50 font-bold text-xs cursor-pointer flex items-center gap-1"
                  >
                    <FaPlus className="text-[10px]" /> {t('Add Bed')}
                  </button>
                </div>
              </div>

              {/* Beds Table */}
              <div className="p-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {ward.beds.map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/50 flex flex-col justify-between space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-neutral-900">{b.bedNumber}</span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                            b.status === 'OCCUPIED'
                              ? 'bg-rose-100 text-rose-800'
                              : b.status === 'VACANT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <div className="text-[10px] text-neutral-500 space-y-0.5">
                        <p>{b.bedType}</p>
                        <p className="font-mono">NPR {b.dailyRate}/day</p>
                      </div>
                      <div className="flex items-center gap-1 text-[9px] font-bold text-neutral-600">
                        {b.hasOxygen && <span className="text-sky-700">O₂</span>}
                        {b.hasVentilator && <span className="text-purple-700">VENT</span>}
                        {b.hasMonitor && <span className="text-teal-700">MON</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* CREATE WARD MODAL */}
      {isWardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-neutral-200">
            <h3 className="text-base font-bold text-neutral-900 mb-4 pb-2 border-b border-neutral-200">
              {t('Create New Hospital Ward')}
            </h3>

            <form onSubmit={handleCreateWard} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Ward Code')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ICU-A / SURG-M"
                    value={wardForm.wardCode}
                    onChange={(e) => setWardForm({ ...wardForm, wardCode: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Ward Name')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Intensive Care Unit"
                    value={wardForm.wardName}
                    onChange={(e) => setWardForm({ ...wardForm, wardName: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Ward Type')}</label>
                  <select
                    value={wardForm.wardType}
                    onChange={(e) => setWardForm({ ...wardForm, wardType: e.target.value as WardType })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                  >
                    <option value="GENERAL_MALE">General Male Ward</option>
                    <option value="GENERAL_FEMALE">General Female Ward</option>
                    <option value="ICU">Intensive Care Unit (ICU)</option>
                    <option value="CCU">Coronary Care Unit (CCU)</option>
                    <option value="NICU">Neonatal ICU (NICU)</option>
                    <option value="PEDIATRIC">Pediatric Ward</option>
                    <option value="POST_OPERATIVE">Post-Operative Recovery</option>
                    <option value="DELUXE_CABIN">Deluxe Private Cabin</option>
                    <option value="EMERGENCY_OBSERVATION">Emergency Observation</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Daily Tariff (NPR)')} *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={wardForm.chargePerDay}
                    onChange={(e) => setWardForm({ ...wardForm, chargePerDay: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Floor / Level')}</label>
                  <input
                    type="text"
                    value={wardForm.floor}
                    onChange={(e) => setWardForm({ ...wardForm, floor: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Nurse-in-Charge')}</label>
                  <input
                    type="text"
                    placeholder="Sr. Nurse Name"
                    value={wardForm.nurseInCharge || ''}
                    onChange={(e) => setWardForm({ ...wardForm, nurseInCharge: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsWardModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 text-neutral-700 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Create Ward')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE BED MODAL */}
      {isBedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200">
            <h3 className="text-base font-bold text-neutral-900 mb-4 pb-2 border-b border-neutral-200">
              {t('Add Bed to Ward')}
            </h3>

            <form onSubmit={handleCreateBed} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-neutral-700 mb-1">{t('Bed Number / Identifier')} *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ICU-05 / BED-10"
                  value={bedForm.bedNumber}
                  onChange={(e) => setBedForm({ ...bedForm, bedNumber: e.target.value })}
                  className="w-full p-2 rounded-lg border border-neutral-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Bed Type')}</label>
                  <select
                    value={bedForm.bedType}
                    onChange={(e) => setBedForm({ ...bedForm, bedType: e.target.value as BedType })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                  >
                    <option value="STANDARD">Standard Ward Bed</option>
                    <option value="ICU_ELECTRIC">ICU Electric Motorized</option>
                    <option value="VENTILATOR">Ventilator Bed</option>
                    <option value="DELUXE">Deluxe Cabin Bed</option>
                    <option value="ISOLATION">Isolation Negative Pressure</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Daily Rate (NPR)')}</label>
                  <input
                    type="number"
                    min="0"
                    value={bedForm.dailyRate || 0}
                    onChange={(e) => setBedForm({ ...bedForm, dailyRate: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-bold"
                  />
                </div>
              </div>

              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2">
                <span className="font-bold text-neutral-700 block mb-1">Equipment Available:</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bedForm.hasOxygen || false}
                    onChange={(e) => setBedForm({ ...bedForm, hasOxygen: e.target.checked })}
                    className="rounded text-teal-600"
                  />
                  <span>Piped Medical Oxygen (O₂)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bedForm.hasVentilator || false}
                    onChange={(e) => setBedForm({ ...bedForm, hasVentilator: e.target.checked })}
                    className="rounded text-teal-600"
                  />
                  <span>Mechanical Ventilator</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bedForm.hasMonitor || false}
                    onChange={(e) => setBedForm({ ...bedForm, hasMonitor: e.target.checked })}
                    className="rounded text-teal-600"
                  />
                  <span>Multi-parameter Cardiac Monitor</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsBedModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-100 text-neutral-700 font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {t('Add Bed')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
