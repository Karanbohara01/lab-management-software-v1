import { useState, useEffect } from 'react';
import {
  FaBookMedical,
  FaCirclePlus,
  FaXmark,
  FaServer,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import { radiologyApi } from './api';
import type { RadiologyModality, RadiologyProcedure } from './types';
import { RadiologyHeader } from './RadiologyHeader';

export function RadiologyCatalogPage() {
  const t = useT();
  const [modalities, setModalities] = useState<RadiologyModality[]>([]);
  const [procedures, setProcedures] = useState<RadiologyProcedure[]>([]);
  const [, setLoading] = useState(true);
  const [isProcModalOpen, setIsProcModalOpen] = useState(false);

  const [newProc, setNewProc] = useState({
    code: '',
    name: '',
    modalityCode: 'XRAY',
    bodyPart: 'CHEST',
    preparationNotes: '',
    isContrastRequired: false,
    estimatedRadiationDose: '0.05 mSv',
    standardDurationMinutes: 15,
    price: 1000,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [m, p] = await Promise.all([
        radiologyApi.modalities.list(),
        radiologyApi.procedures.list(),
      ]);
      setModalities(m || []);
      setProcedures(p || []);
    } catch (err) {
      console.error('Failed to load catalog:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProc.code || !newProc.name) {
      alert(t('Please fill procedure code and name.'));
      return;
    }

    try {
      await radiologyApi.procedures.create(newProc);
      setIsProcModalOpen(false);
      setNewProc({
        code: '',
        name: '',
        modalityCode: 'XRAY',
        bodyPart: 'CHEST',
        preparationNotes: '',
        isContrastRequired: false,
        estimatedRadiationDose: '0.05 mSv',
        standardDurationMinutes: 15,
        price: 1000,
      });
      loadData();
    } catch (err) {
      console.error('Error creating procedure:', err);
      alert(err instanceof ApiError ? err.message : t('Failed to save procedure.'));
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <RadiologyHeader />

      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
        {/* Modalities Section */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
            <FaServer className="text-cyan-600" />
            {t('Modality Infrastructure & PACS AE Titles')}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modalities.map((mod) => (
              <div
                key={mod.id}
                className="bg-white rounded-2xl border border-neutral-200 p-4 shadow-xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-900 text-white uppercase font-mono">
                      {mod.code}
                    </span>
                    <h3 className="font-bold text-neutral-900 text-sm mt-1">{mod.name}</h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    {t('Active')}
                  </span>
                </div>

                <div className="pt-2 border-t border-neutral-100 space-y-1 text-neutral-600 text-[11px]">
                  <div>{t('Location')}: <strong>{mod.roomNumber || t('Radiology Wing')}</strong></div>
                  <div>{t('Machine')}: <strong>{mod.machineModel || t('Standard')}</strong></div>
                  <div className="font-mono text-cyan-800">
                    {t('AE Title')}: <strong>{mod.aeTitle || 'LIMS_PACS'}</strong> • {t('Port')}: {mod.dicomPort || 11112}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Procedures Section */}
        <div className="space-y-3 pt-4 border-t border-neutral-200">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <FaBookMedical className="text-cyan-600" />
              {t('Radiology Examination Formulary & Pricing')} ({procedures.length})
            </h2>

            <button
              type="button"
              onClick={() => setIsProcModalOpen(true)}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
            >
              <FaCirclePlus />
              {t('Add New Examination Procedure')}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50/75 border-b border-neutral-200 text-neutral-500 font-semibold">
                  <th className="py-3 px-4">{t('Code')}</th>
                  <th className="py-3 px-4">{t('Procedure Name')}</th>
                  <th className="py-3 px-4">{t('Modality & Body Part')}</th>
                  <th className="py-3 px-4">{t('Est. Radiation Dose')}</th>
                  <th className="py-3 px-4">{t('Duration')}</th>
                  <th className="py-3 px-4 text-right">{t('Standard Price (NPR)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {procedures.map((p) => (
                  <tr key={p.id} className="hover:bg-neutral-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-cyan-800">{p.code}</td>
                    <td className="py-3 px-4 font-semibold text-neutral-900">{p.name}</td>
                    <td className="py-3 px-4">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-neutral-100 text-neutral-700 mr-1.5">
                        {p.modalityCode}
                      </span>
                      <span className="text-neutral-600 font-medium">{p.bodyPart}</span>
                    </td>
                    <td className="py-3 px-4 text-neutral-600 font-mono text-[11px]">
                      {p.estimatedRadiationDose || t('Non-ionizing')}
                    </td>
                    <td className="py-3 px-4 text-neutral-600">
                      {t('{n} mins', { n: p.standardDurationMinutes })}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-neutral-900">
                      NPR {p.price.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Modal */}
      {isProcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-neutral-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/80">
              <div className="flex items-center gap-2">
                <FaBookMedical className="text-cyan-600" />
                <h3 className="font-bold text-neutral-800 text-sm">{t('Add Examination Procedure')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsProcModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/50"
              >
                <FaXmark />
              </button>
            </div>

            <form onSubmit={handleCreateProcedure} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Procedure Code')} *</label>
                  <input
                    type="text"
                    required
                    value={newProc.code}
                    onChange={(e) => setNewProc({ ...newProc, code: e.target.value })}
                    placeholder={t('e.g. XR-PELVIS-AP')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Modality')}</label>
                  <select
                    value={newProc.modalityCode}
                    onChange={(e) => setNewProc({ ...newProc, modalityCode: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white font-semibold"
                  >
                    <option value="XRAY">{t('Digital X-Ray (DR)')}</option>
                    <option value="USG">{t('Ultrasound (USG)')}</option>
                    <option value="CT">{t('CT Scan')}</option>
                    <option value="MRI">MRI</option>
                    <option value="MAMMOGRAPHY">{t('Mammography')}</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Full Procedure Name')} *</label>
                  <input
                    type="text"
                    required
                    value={newProc.name}
                    onChange={(e) => setNewProc({ ...newProc, name: e.target.value })}
                    placeholder={t('e.g. Pelvis AP View (Digital)')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Body Part')}</label>
                  <input
                    type="text"
                    required
                    value={newProc.bodyPart}
                    onChange={(e) => setNewProc({ ...newProc, bodyPart: e.target.value })}
                    placeholder={t('e.g. PELVIS')}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">{t('Price (NPR)')} *</label>
                  <input
                    type="number"
                    required
                    value={newProc.price}
                    onChange={(e) => setNewProc({ ...newProc, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-1">{t('Preparation Notes for Patient')}</label>
                <textarea
                  rows={2}
                  value={newProc.preparationNotes}
                  onChange={(e) => setNewProc({ ...newProc, preparationNotes: e.target.value })}
                  placeholder={t('e.g. Empty bladder, remove metallic items...')}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsProcModalOpen(false)}
                  className="px-4 py-2 text-neutral-600 bg-neutral-100 rounded-xl font-semibold"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  {t('Save Procedure')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
