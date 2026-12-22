import React, { useEffect, useState } from 'react';
import { FaPrint, FaCircleCheck } from 'react-icons/fa6';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';
import { useIsDirty, useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdDischargeSummaryPrint } from './IpdDischargeSummaryPrint';
import type {
  IpdAdmission,
  IpdDischargeSummary,
  IpdStats,
  DischargeType,
  DischargeSummaryRequest,
} from './types';

export function IpdDischargePage() {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || 'Doctor';

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [admissions, setAdmissions] = useState<IpdAdmission[]>([]);
  const [selectedAdmissionId, setSelectedAdmissionId] = useState<number | null>(null);
  const [admissionDetail, setAdmissionDetail] = useState<IpdAdmission | null>(null);
  const [dischargeSummary, setDischargeSummary] = useState<IpdDischargeSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isFinalizeDialogOpen, setIsFinalizeDialogOpen] = useState(false);
  // A patient the doctor asked to switch to while the open summary still has unsaved edits. The
  // left-hand queue used to overwrite the form from the server the instant another name was
  // clicked, with no warning — a whole dictated discharge summary gone on one misclick.
  const [pendingAdmissionId, setPendingAdmissionId] = useState<number | null>(null);

  const [summaryForm, setSummaryForm] = useState<DischargeSummaryRequest>({
    dischargeType: 'PLANNED_RECOVERY',
    finalDiagnosis: '',
    icd10Code: '',
    clinicalSummary: '',
    hospitalCourse: '',
    proceduresPerformed: '',
    // Every clinical field starts empty. These used to open pre-written — "Hemodynamically stable,
    // afebrile, ambulatory, tolerating oral diet", a seven-day OPD review, a course of supportive
    // therapy with a satisfactory recovery — so a doctor who saved without rewriting signed
    // statements about a patient that the software, not a clinician, had made. The suggested
    // wording now lives in each field's placeholder, where it is visible but never saved.
    conditionAtDischarge: '',
    labInvestigationsSummary: '',
    radiologySummary: '',
    dischargeMedications: '',
    followUpInstructions: '',
    warningSigns: '',
    verifiedByDoctor: currentUserName,
  });
  /**
   * The summary exactly as it was last loaded from (or written to) the server. `useIsDirty`
   * compares by value against this, so a field edited and put back reports clean, and a successful
   * save clears the warning without a reload.
   */
  const [savedForm, setSavedForm] = useState<DischargeSummaryRequest | null>(null);
  const summaryDirty = useIsDirty(summaryForm, savedForm);
  // No `allowNextNavigation()` anywhere: this page never navigates away itself — finalizing
  // reloads the queue in place, by which time the form matches the server again.
  const { dialog: unsavedDialog } = useUnsavedChanges(summaryDirty);

  /** Switches patient, but never over unsaved clinical text. */
  const requestSelectAdmission = (id: number) => {
    if (id === selectedAdmissionId) return;
    if (summaryDirty) {
      setPendingAdmissionId(id);
      return;
    }
    setSelectedAdmissionId(id);
  };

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
      } else {
        setSelectedAdmissionId(null);
        setAdmissionDetail(null);
      }
    } catch (err) {
      console.error('Failed to load discharge page:', err);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedAdmissionId) return;

    setDetailLoading(true);
    Promise.all([
      ipdApi.admissions.get(selectedAdmissionId),
      ipdApi.discharge.getSummary(selectedAdmissionId).catch(() => null),
    ])
      .then(([detail, summary]) => {
        setAdmissionDetail(detail);
        setDischargeSummary(summary);
        if (summary) {
          const loaded: DischargeSummaryRequest = {
            dischargeType: summary.dischargeType || 'PLANNED_RECOVERY',
            finalDiagnosis: summary.finalDiagnosis || detail.admittingDiagnosis || '',
            icd10Code: summary.icd10Code || '',
            clinicalSummary: summary.clinicalSummary || '',
            hospitalCourse: summary.hospitalCourse || '',
            proceduresPerformed: summary.proceduresPerformed || '',
            conditionAtDischarge: summary.conditionAtDischarge || '',
            labInvestigationsSummary: summary.labInvestigationsSummary || '',
            radiologySummary: summary.radiologySummary || '',
            dischargeMedications: summary.dischargeMedications || '',
            followUpInstructions: summary.followUpInstructions || '',
            warningSigns: summary.warningSigns || '',
            verifiedByDoctor: summary.verifiedByDoctor || detail.attendingDoctorName || currentUserName,
          };
          setSummaryForm(loaded);
          setSavedForm(loaded);
        } else {
          setSummaryForm((prev) => {
            const fresh: DischargeSummaryRequest = {
              ...prev,
              dischargeType: 'PLANNED_RECOVERY',
              finalDiagnosis: detail.admittingDiagnosis || '',
              clinicalSummary: '',
              hospitalCourse: '',
              verifiedByDoctor: detail.attendingDoctorName || currentUserName,
            };
            // Nothing is on the server yet, so this prefill *is* the clean baseline.
            setSavedForm(fresh);
            return fresh;
          });
        }
      })
      .catch(console.error)
      .finally(() => setDetailLoading(false));
  }, [selectedAdmissionId]);

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmissionId) return;
    try {
      const saved = await ipdApi.discharge.saveSummary(selectedAdmissionId, summaryForm);
      setDischargeSummary(saved);
      // What is on screen is now what the server holds, so the form is no longer dirty.
      setSavedForm(summaryForm);
      toast.success('Discharge summary saved.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save discharge summary.');
    }
  };

  const handleRequestFinalize = () => {
    if (!selectedAdmissionId || !admissionDetail) return;
    if (!dischargeSummary) {
      toast.error('Save the discharge summary draft before finalizing discharge.');
      return;
    }
    setIsFinalizeDialogOpen(true);
  };

  const handleFinalizeDischarge = async () => {
    if (!selectedAdmissionId || !admissionDetail) return;
    try {
      await ipdApi.discharge.finalize(selectedAdmissionId);
      toast.success(`Discharged ${admissionDetail.patientName} & released bed ${admissionDetail.bedNumber}.`);
      await loadInitial();
    } catch (err) {
      console.error(err);
      toast.error('Failed to finalize discharge.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Column: Admitted Patients Queue */}
          <div className="bg-surface rounded-2xl border border-border shadow-xs p-4 flex flex-col h-[750px]">
            <h3 className="text-sm font-bold text-foreground mb-1">{t('Admitted Patients Queue')}</h3>
            <p className="text-xs text-muted-foreground mb-3">
              {t('Select patient to generate clinical discharge card')}
            </p>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {admissions.map((adm) => {
                const isSelected = adm.id === selectedAdmissionId;
                const due = adm.runningChargesTotal - adm.initialDepositAmount;
                return (
                  <button
                    key={adm.id}
                    onClick={() => requestSelectAdmission(adm.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-500/15 border-teal-500 shadow-xs'
                        : 'bg-surface border-border hover:bg-surface-muted'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-foreground uppercase truncate">
                        {adm.patientName}
                      </span>
                      <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-1.5 py-0.2 rounded">
                        {adm.bedNumber}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{adm.wardName}</span>
                      <span>{adm.losDays}d Stay</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px]">
                      <span className="text-muted-foreground truncate">{adm.admittingDiagnosis}</span>
                      {due > 0 && <span className="font-bold text-rose-600">Due: {due}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Discharge Workspace */}
          <div className="lg:col-span-3 bg-surface rounded-2xl border border-border shadow-xs p-6 space-y-6">
            {detailLoading || !admissionDetail ? (
              <div className="py-24 text-center text-muted-foreground text-sm">
                <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                {t('Loading patient clinical record...')}
              </div>
            ) : (
              <form onSubmit={handleSaveSummary} className="space-y-6 text-xs">
                {/* Patient Header & Financial Clearance Strip */}
                <div className="p-4 bg-surface-muted rounded-xl border border-border flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-foreground uppercase">
                        {admissionDetail.patientName}
                      </h2>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                        {admissionDetail.admissionNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-muted text-foreground">
                        {admissionDetail.wardName} - Bed {admissionDetail.bedNumber}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Admitted: {new Date(admissionDetail.admissionDate).toLocaleDateString()} • Stay:{' '}
                      {admissionDetail.losDays} Days • Attending:{' '}
                      <strong>{admissionDetail.attendingDoctorName || 'Doctor'}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                        Billing Ledger Balance
                      </span>
                      {(() => {
                        const netBalance =
                          admissionDetail.runningChargesTotal - admissionDetail.initialDepositAmount;
                        return (
                          <span
                            className={`text-sm font-black font-mono ${
                              netBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                            }`}
                          >
                            {netBalance > 0
                              ? `Due: NPR ${netBalance.toLocaleString()}`
                              : 'Cleared & Settled'}
                          </span>
                        );
                      })()}
                    </div>

                    <button
                      type="button"
                      disabled={!dischargeSummary}
                      onClick={() => setIsPrintModalOpen(true)}
                      className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <FaPrint />
                      {t('Print A4 Discharge Card')}
                    </button>
                  </div>
                </div>

                {/* Form Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Discharge Type')}</label>
                    <select
                      value={summaryForm.dischargeType}
                      onChange={(e) =>
                        setSummaryForm({ ...summaryForm, dischargeType: e.target.value as DischargeType })
                      }
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground font-semibold focus:outline-none focus:border-teal-500"
                    >
                      <option value="PLANNED_RECOVERY">Planned Recovery</option>
                      <option value="LAMA">LAMA (Left Against Medical Advice)</option>
                      <option value="DOR">DOR (Discharged on Request)</option>
                      <option value="REFERRED_HIGHER_CENTER">Referred to Higher Center</option>
                      <option value="DEATH">Deceased</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Final Diagnosis')} *</label>
                    <input
                      type="text"
                      required
                      value={summaryForm.finalDiagnosis}
                      onChange={(e) => setSummaryForm({ ...summaryForm, finalDiagnosis: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('ICD-10 Code')}</label>
                    <input
                      type="text"
                      placeholder="e.g. K35.80"
                      value={summaryForm.icd10Code || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, icd10Code: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Clinical Summary')} *</label>
                    <textarea
                      rows={3}
                      required
                      placeholder={t('e.g. Patient presented with …')}
                      value={summaryForm.clinicalSummary}
                      onChange={(e) => setSummaryForm({ ...summaryForm, clinicalSummary: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Hospital Course')} *</label>
                    <textarea
                      rows={3}
                      required
                      placeholder={t('e.g. Admitted under … Managed with … Recovery course was …')}
                      value={summaryForm.hospitalCourse}
                      onChange={(e) => setSummaryForm({ ...summaryForm, hospitalCourse: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Condition at Discharge')} *</label>
                    <input
                      type="text"
                      required
                      placeholder={t('e.g. Hemodynamically stable, afebrile, ambulatory, tolerating oral diet.')}
                      value={summaryForm.conditionAtDischarge}
                      onChange={(e) => setSummaryForm({ ...summaryForm, conditionAtDischarge: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Procedures Performed')}</label>
                    <input
                      type="text"
                      placeholder="e.g. Laparoscopic Appendectomy under General Anesthesia"
                      value={summaryForm.proceduresPerformed || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, proceduresPerformed: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">
                    {t('Discharge Medications & Take-home Regimen')}
                  </label>
                  <textarea
                    rows={4}
                    placeholder="1. Tab Cefixime 200mg - 1 tab PO BD x 5 days&#10;2. Tab Paracetamol 500mg - 1 tab PO SOS for fever/pain"
                    value={summaryForm.dischargeMedications || ''}
                    onChange={(e) => setSummaryForm({ ...summaryForm, dischargeMedications: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted font-mono text-xs focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-foreground/90 mb-1">{t('Follow-up Instructions')}</label>
                    <textarea
                      rows={2}
                      placeholder={t('e.g. Review in OPD after 7 days with follow-up reports.')}
                      value={summaryForm.followUpInstructions || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, followUpInstructions: e.target.value })}
                      className="w-full p-2 rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-red-700 mb-1">{t('Warning Signs (Emergency)')}</label>
                    <textarea
                      rows={2}
                      placeholder={t('e.g. Seek immediate emergency attention if high fever, worsening pain, shortness of breath, or bleeding occurs.')}
                      value={summaryForm.warningSigns || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, warningSigns: e.target.value })}
                      className="w-full p-2 rounded-lg border border-red-300 bg-rose-500/10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-foreground/90 mb-1">{t('Verified By Doctor')} *</label>
                  <input
                    type="text"
                    required
                    value={summaryForm.verifiedByDoctor}
                    onChange={(e) => setSummaryForm({ ...summaryForm, verifiedByDoctor: e.target.value })}
                    className="w-full max-w-sm p-2 rounded-lg border border-input bg-surface text-foreground focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-border">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs cursor-pointer shadow-sm"
                  >
                    {t('Save Summary Draft')}
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestFinalize}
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

      <ConfirmDialog
        open={isFinalizeDialogOpen}
        onClose={() => setIsFinalizeDialogOpen(false)}
        onConfirm={handleFinalizeDischarge}
        title={t('Finalize Inpatient Discharge')}
        message={
          admissionDetail
            ? `Finalize discharge for ${admissionDetail.patientName} (${admissionDetail.admissionNumber})? Bed ${admissionDetail.bedNumber} will be released for cleaning.${
                admissionDetail.runningChargesTotal - (admissionDetail.totalDepositsPaid ?? admissionDetail.initialDepositAmount) > 0
                  ? ` Note: Outstanding balance is NPR ${(
                      admissionDetail.runningChargesTotal -
                      (admissionDetail.totalDepositsPaid ?? admissionDetail.initialDepositAmount)
                    ).toLocaleString()}.`
                  : ''
              }`
            : ''
        }
        confirmLabel={t('Finalize Discharge')}
        tone="primary"
      />

      <UnsavedChangesDialog
        open={pendingAdmissionId !== null}
        onStay={() => setPendingAdmissionId(null)}
        onDiscard={() => {
          setSelectedAdmissionId(pendingAdmissionId);
          setPendingAdmissionId(null);
        }}
      />
      {unsavedDialog}

      {isPrintModalOpen && (
        <IpdDischargeSummaryPrint
          admission={admissionDetail}
          summary={dischargeSummary}
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}
    </div>
  );
}
