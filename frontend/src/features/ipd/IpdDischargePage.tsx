import React, { useEffect, useState } from 'react';
import {
  FaPrint,
  FaCircleCheck,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdDischargeSummaryPrint } from './IpdDischargeSummaryPrint';
import type {
  IpdAdmissionListItem,
  IpdAdmissionDetail,
  IpdStats,
  DischargeType,
  DischargeSummaryRequest,
} from './types';

export function IpdDischargePage() {
  const t = useT();

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [admissions, setAdmissions] = useState<IpdAdmissionListItem[]>([]);
  const [selectedAdmissionId, setSelectedAdmissionId] = useState<number | null>(null);
  const [admissionDetail, setAdmissionDetail] = useState<IpdAdmissionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Print Modal
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Summary Form State
  const [summaryForm, setSummaryForm] = useState<DischargeSummaryRequest>({
    dischargeType: 'ROUTINE',
    hospitalCourse: '',
    finalDiagnosis: '',
    secondaryDiagnosis: '',
    proceduresPerformed: '',
    dischargeCondition: 'Hemodynamically stable, afebrile, ambulatory, tolerating oral diet.',
    dischargeMedications: '',
    dietaryAdvice: 'Normal nutritious diet. Maintain adequate fluid intake.',
    activityRestrictions: 'Avoid heavy lifting or strenuous exercise for 2 weeks.',
    followUpDate: '',
    followUpInstructions: 'Review in Surgical OPD after 7 days with pathology biopsy report.',
    emergencyRedFlags: 'Seek immediate emergency attention if high fever, worsening wound pain, shortness of breath, or bleeding occurs.',
  });

  const loadInitial = async () => {
    try {
      const [statsData, admPage] = await Promise.all([
        ipdApi.stats(),
        ipdApi.admissions.list({ status: 'ADMITTED', size: 100 }),
      ]);
      setStats(statsData);
      setAdmissions(admPage.content);
      if (admPage.content.length > 0) {
        setSelectedAdmissionId(admPage.content[0]?.id ?? null);
      }
    } catch (err) {
      console.error('Failed to load discharge page:', err);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  // When selected patient changes, load their detail & existing summary
  useEffect(() => {
    if (!selectedAdmissionId) return;

    setDetailLoading(true);
    ipdApi.admissions
      .get(selectedAdmissionId)
      .then((detail) => {
        setAdmissionDetail(detail);
        if (detail.dischargeSummary) {
          const s = detail.dischargeSummary;
          setSummaryForm({
            dischargeType: s.dischargeType || 'ROUTINE',
            hospitalCourse: s.hospitalCourse || '',
            finalDiagnosis: s.finalDiagnosis || detail.provisionalDiagnosis || '',
            secondaryDiagnosis: s.secondaryDiagnosis || '',
            proceduresPerformed: s.proceduresPerformed || '',
            dischargeCondition: s.dischargeCondition || 'Hemodynamically stable, afebrile, ambulatory.',
            dischargeMedications: s.dischargeMedications || '',
            dietaryAdvice: s.dietaryAdvice || '',
            activityRestrictions: s.activityRestrictions || '',
            followUpDate: s.followUpDate ? s.followUpDate.substring(0, 10) : '',
            followUpInstructions: s.followUpInstructions || '',
            emergencyRedFlags: s.emergencyRedFlags || '',
          });
        } else {
          // Pre-populate with diagnosis
          setSummaryForm((prev) => ({
            ...prev,
            finalDiagnosis: detail.provisionalDiagnosis || '',
            hospitalCourse: `Patient admitted under ${detail.attendingDoctorName || 'attending consultant'} for ${detail.provisionalDiagnosis || 'inpatient care'}. Evaluated and managed with intravenous antibiotics, supportive fluid therapy and regular nursing monitoring. Recovery course was satisfactory.`,
          }));
        }
      })
      .catch(console.error)
      .finally(() => setDetailLoading(false));
  }, [selectedAdmissionId]);

  // Handlers
  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmissionId) return;

    try {
      await ipdApi.discharge.saveSummary(selectedAdmissionId, summaryForm);
      const updated = await ipdApi.admissions.get(selectedAdmissionId);
      setAdmissionDetail(updated);
      alert('Discharge summary successfully saved!');
    } catch (err) {
      console.error(err);
      alert('Failed to save discharge summary.');
    }
  };

  const handleFinalizeDischarge = async () => {
    if (!selectedAdmissionId || !admissionDetail) return;

    if (admissionDetail.netBalance > 0) {
      const confirmDue = window.confirm(
        `Patient still has an outstanding folio balance of NPR ${admissionDetail.netBalance.toLocaleString()}. Proceed with discharge anyway?`
      );
      if (!confirmDue) return;
    }

    const confirmAction = window.confirm(
      `Finalize discharge for ${admissionDetail.patientName}? This will vacate bed ${admissionDetail.bedNumber} and mark it for cleaning.`
    );
    if (!confirmAction) return;

    try {
      await ipdApi.discharge.finalize(selectedAdmissionId);
      alert('Patient discharge finalized successfully!');
      await loadInitial();
    } catch (err) {
      console.error(err);
      alert('Failed to finalize discharge.');
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50/50 flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Column: Admitted Patients Queue */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs p-4 flex flex-col h-[750px]">
            <h3 className="text-sm font-bold text-neutral-900 mb-1">
              {t('Admitted Patients Queue')}
            </h3>
            <p className="text-xs text-neutral-500 mb-3">
              {t('Select patient to generate clinical discharge card')}
            </p>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {admissions.map((adm) => {
                const isSelected = adm.id === selectedAdmissionId;
                return (
                  <button
                    key={adm.id}
                    onClick={() => setSelectedAdmissionId(adm.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50/80 border-teal-500 shadow-xs'
                        : 'bg-white border-neutral-200 hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-neutral-900 uppercase truncate">
                        {adm.patientName}
                      </span>
                      <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-1.5 py-0.2 rounded">
                        {adm.bedNumber}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-neutral-500">
                      <span>{adm.wardName}</span>
                      <span>{adm.lengthOfStayDays}d Stay</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px]">
                      <span className="text-neutral-600 truncate">{adm.provisionalDiagnosis}</span>
                      {adm.netBalance > 0 && (
                        <span className="font-bold text-rose-600">Due: {adm.netBalance}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Discharge Workspace */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-neutral-200 shadow-xs p-6 space-y-6">
            {detailLoading || !admissionDetail ? (
              <div className="py-24 text-center text-neutral-500 text-sm">
                <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                {t('Loading patient clinical record...')}
              </div>
            ) : (
              <form onSubmit={handleSaveSummary} className="space-y-6 text-xs">
                {/* Patient Header & Financial Clearance Strip */}
                <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-neutral-950 uppercase">
                        {admissionDetail.patientName}
                      </h2>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800">
                        {admissionDetail.ipdNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-200 text-neutral-800">
                        {admissionDetail.wardName} - Bed {admissionDetail.bedNumber}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">
                      Admitted: {new Date(admissionDetail.admittedAt).toLocaleDateString()} • Stay:{' '}
                      {admissionDetail.lengthOfStayDays} Days • Attending:{' '}
                      <strong>{admissionDetail.attendingDoctorName || 'Doctor'}</strong>
                    </p>
                  </div>

                  {/* Financial Clearance Badge */}
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                        Billing Ledger Balance
                      </span>
                      <span
                        className={`text-sm font-black font-mono ${
                          admissionDetail.netBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {admissionDetail.netBalance > 0
                          ? `Due: NPR ${admissionDetail.netBalance.toLocaleString()}`
                          : 'Cleared & Settled'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsPrintModalOpen(true)}
                      className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <FaPrint />
                      {t('Print A4 Discharge Card')}
                    </button>
                  </div>
                </div>

                {/* Form Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">{t('Discharge Type')}</label>
                    <select
                      value={summaryForm.dischargeType}
                      onChange={(e) =>
                        setSummaryForm({ ...summaryForm, dischargeType: e.target.value as DischargeType })
                      }
                      className="w-full p-2 rounded-lg border border-neutral-300 font-semibold"
                    >
                      <option value="ROUTINE">Routine / Standard Discharge</option>
                      <option value="LAMA">LAMA (Left Against Medical Advice)</option>
                      <option value="TRANSFERRED_OUT">Transferred to Higher Center</option>
                      <option value="HOME_CARE">Home Palliative / Nursing Care</option>
                      <option value="DEATH">Deceased</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">{t('Final Clinical Diagnosis')} *</label>
                    <input
                      type="text"
                      required
                      value={summaryForm.finalDiagnosis || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, finalDiagnosis: e.target.value })}
                      className="w-full p-2 rounded-lg border border-neutral-300"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">{t('Secondary Comorbidities')}</label>
                    <input
                      type="text"
                      placeholder="e.g. Hypertension, Type 2 DM"
                      value={summaryForm.secondaryDiagnosis || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, secondaryDiagnosis: e.target.value })}
                      className="w-full p-2 rounded-lg border border-neutral-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Hospital Clinical Course & Summary')}</label>
                  <textarea
                    rows={3}
                    value={summaryForm.hospitalCourse || ''}
                    onChange={(e) => setSummaryForm({ ...summaryForm, hospitalCourse: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>

                <div>
                  <label className="block font-bold text-neutral-700 mb-1">{t('Procedures & Surgical Interventions')}</label>
                  <input
                    type="text"
                    placeholder="e.g. Laparoscopic Appendectomy on 2026-11-28 under General Anesthesia"
                    value={summaryForm.proceduresPerformed || ''}
                    onChange={(e) => setSummaryForm({ ...summaryForm, proceduresPerformed: e.target.value })}
                    className="w-full p-2 rounded-lg border border-neutral-300"
                  />
                </div>

                {/* Discharge Medications */}
                <div>
                  <label className="block font-bold text-teal-900 mb-1">
                    {t('Discharge Medications & Take-home Regimen')} *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="1. Tab Cefixime 200mg - 1 tab PO BD x 5 days&#10;2. Tab Paracetamol 500mg - 1 tab PO SOS for fever/pain&#10;3. Cap Omeprazole 20mg - 1 cap PO OD 30min before breakfast x 7 days"
                    value={summaryForm.dischargeMedications || ''}
                    onChange={(e) => setSummaryForm({ ...summaryForm, dischargeMedications: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-neutral-300 font-mono text-xs"
                  />
                </div>

                {/* Dietary Advice & Emergency Red Flags */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">{t('Dietary & Activity Advice')}</label>
                    <textarea
                      rows={2}
                      value={summaryForm.dietaryAdvice || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, dietaryAdvice: e.target.value })}
                      className="w-full p-2 rounded-lg border border-neutral-300"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-red-700 mb-1">{t('Warning Red Flags (Emergency)')}</label>
                    <textarea
                      rows={2}
                      value={summaryForm.emergencyRedFlags || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, emergencyRedFlags: e.target.value })}
                      className="w-full p-2 rounded-lg border border-red-300 bg-red-50/20"
                    />
                  </div>
                </div>

                {/* Follow-up Appointment */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">{t('Follow-up Date')}</label>
                    <input
                      type="date"
                      value={summaryForm.followUpDate || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, followUpDate: e.target.value })}
                      className="w-full p-2 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">{t('Follow-up Instructions')}</label>
                    <input
                      type="text"
                      placeholder="Review in OPD for stitch removal and biopsy results"
                      value={summaryForm.followUpInstructions || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, followUpInstructions: e.target.value })}
                      className="w-full p-2 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs cursor-pointer shadow-sm"
                  >
                    {t('Save Summary Draft')}
                  </button>

                  <button
                    type="button"
                    onClick={handleFinalizeDischarge}
                    className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-sm flex items-center gap-2"
                  >
                    <FaCircleCheck />
                    {t('Finalize Discharge & Release Bed')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Printable A4 Letterhead Modal */}
      {isPrintModalOpen && (
        <IpdDischargeSummaryPrint
          admission={admissionDetail}
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}
    </div>
  );
}
