import React, { useEffect, useState } from 'react';
import {
  FaPlus,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import type {
  IpdWard,
  IpdBed,
  IpdStats,
  WardCategory,
  BedType,
  WardRequest,
  BedRequest,
} from './types';

export function IpdWardsPage() {
  const t = useT();

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [beds, setBeds] = useState<IpdBed[]>([]);

  // Modals
  const [isWardModalOpen, setIsWardModalOpen] = useState(false);
  const [isBedModalOpen, setIsBedModalOpen] = useState(false);

  // Create Ward Form
  const [wardForm, setWardForm] = useState<WardRequest>({
    code: '',
    name: '',
    category: 'GENERAL_MALE',
    floorNumber: '1st Floor',
    inChargeNurse: '',
    contactExt: '',
    totalBeds: 6,
  });

  // Create Bed Form
  const [bedForm, setBedForm] = useState<BedRequest>({
    wardId: 0,
    bedNumber: '',
    bedType: 'STANDARD',
    dailyRate: 1500,
  });

  const loadData = async () => {
    try {
      const [statsData, wardsData, bedsData] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
        ipdApi.beds.list(),
      ]);
      setStats(statsData);
      setWards(wardsData);
      setBeds(bedsData);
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
        code: '',
        name: '',
        category: 'GENERAL_MALE',
        floorNumber: '1st Floor',
        inChargeNurse: '',
        contactExt: '',
        totalBeds: 6,
      });
      await loadData();
      alert('Ward created successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to create ward.');
    }
  };

  const handleOpenBedModal = (wardId: number) => {
    setBedForm({
      wardId,
      bedNumber: '',
      bedType: 'STANDARD',
      dailyRate: 1500,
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
                    {ward.code}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">{ward.name}</h3>
                    <p className="text-xs text-neutral-500">
                      {ward.category.replace(/_/g, ' ')}
                      {ward.floorNumber ? ` • ${ward.floorNumber}` : ''}
                      {ward.contactExt ? ` • Ext ${ward.contactExt}` : ''}
                      {ward.inChargeNurse && <span> • In-Charge: {ward.inChargeNurse}</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-neutral-600">
                    {ward.occupiedBedsCount} / {ward.totalBeds} Beds Occupied
                  </span>
                  <button
                    onClick={() => handleOpenBedModal(ward.id)}
                    className="px-3 py-1.5 rounded-lg border border-teal-600 text-teal-700 hover:bg-teal-50 font-bold text-xs cursor-pointer flex items-center gap-1"
                  >
                    <FaPlus className="text-[10px]" /> {t('Add Bed')}
                  </button>
                </div>
              </div>

              {/* Beds Table */}
              <div className="p-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {beds.filter((b) => b.wardId === ward.id).map((b) => (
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
                          {b.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[10px] text-neutral-500 space-y-0.5">
                        <p>
                          {b.bedType.replace(/_/g, ' ')}
                          {b.roomNumber ? ` • Rm ${b.roomNumber}` : ''}
                        </p>
                        <p className="font-mono">NPR {b.dailyRate}/day</p>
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
                    value={wardForm.code}
                    onChange={(e) => setWardForm({ ...wardForm, code: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Ward Name')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Intensive Care Unit"
                    value={wardForm.name}
                    onChange={(e) => setWardForm({ ...wardForm, name: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Ward Category')}</label>
                  <select
                    value={wardForm.category}
                    onChange={(e) => setWardForm({ ...wardForm, category: e.target.value as WardCategory })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                  >
                    <option value="GENERAL_MALE">General Male Ward</option>
                    <option value="GENERAL_FEMALE">General Female Ward</option>
                    <option value="ICU">Intensive Care Unit (ICU)</option>
                    <option value="CCU">Coronary Care Unit (CCU)</option>
                    <option value="NICU">Neonatal ICU (NICU)</option>
                    <option value="POST_OP">Post-Operative Recovery</option>
                    <option value="SEMI_PRIVATE">Semi-Private Room</option>
                    <option value="DELUXE_CABIN">Deluxe Private Cabin</option>
                    <option value="EMERGENCY_OBSERVATION">Emergency Observation</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Total Beds')}</label>
                  <input
                    type="number"
                    min="0"
                    value={wardForm.totalBeds ?? 0}
                    onChange={(e) => setWardForm({ ...wardForm, totalBeds: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-neutral-300 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Floor / Level')}</label>
                  <input
                    type="text"
                    value={wardForm.floorNumber || ''}
                    onChange={(e) => setWardForm({ ...wardForm, floorNumber: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Nurse-in-Charge')}</label>
                  <input
                    type="text"
                    placeholder="Sr. Nurse Name"
                    value={wardForm.inChargeNurse || ''}
                    onChange={(e) => setWardForm({ ...wardForm, inChargeNurse: e.target.value })}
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
                    <option value="FOWLER">Fowler Bed</option>
                    <option value="ICU_VENTILATOR">ICU Ventilator Bed</option>
                    <option value="OXYGEN_ATTACHED">Oxygen Attached Bed</option>
                    <option value="ELECTRIC_CABIN">Electric Cabin Bed</option>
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
