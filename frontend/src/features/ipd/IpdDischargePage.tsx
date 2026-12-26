import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  BedDouble,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Pill,
  Printer,
  Search,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';
import { useIsDirty, useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdDischargeSummaryPrint } from './IpdDischargeSummaryPrint';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from './ui';
import type {
  IpdAdmission,
  IpdDischargeSummary,
  IpdMedicationAdmin,
  IpdStats,
  IpdVitalSign,
  DischargeType,
  DischargeSummaryRequest,
} from './types';

function calcNetDue(adm: IpdAdmission): number {
  const paid = adm.totalDepositsPaid ?? adm.initialDepositAmount;
  const discount = adm.discountAmount ?? 0;
  return Math.max(0, adm.runningChargesTotal - discount - paid);
}

export function IpdDischargePage() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserName = user?.fullName || user?.username || 'Doctor';

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [admittedList, setAdmittedList] = useState<IpdAdmission[]>([]);
  const [dischargedList, setDischargedList] = useState<IpdAdmission[]>([]);
  const [queueFilter, setQueueFilter] = useState<'ADMITTED' | 'DISCHARGED'>('ADMITTED');
  const [queueSearch, setQueueSearch] = useState('');
  const [queueLoading, setQueueLoading] = useState(true);
  const [selectedAdmissionId, setSelectedAdmissionId] = useState<number | null>(null);
  const [admissionDetail, setAdmissionDetail] = useState<IpdAdmission | null>(null);
  const [dischargeSummary, setDischargeSummary] = useState<IpdDischargeSummary | null>(null);
  const [patientVitals, setPatientVitals] = useState<IpdVitalSign[]>([]);
  const [patientMeds, setPatientMeds] = useState<IpdMedicationAdmin[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isFinalizeDialogOpen, setIsFinalizeDialogOpen] = useState(false);
  const [pendingAdmissionId, setPendingAdmissionId] = useState<number | null>(null);
  const [pendingQueueFilter, setPendingQueueFilter] = useState<'ADMITTED' | 'DISCHARGED' | null>(null);

  const [summaryForm, setSummaryForm] = useState<DischargeSummaryRequest>({
    dischargeType: 'PLANNED_RECOVERY',
    finalDiagnosis: '',
    icd10Code: '',
    clinicalSummary: '',
    hospitalCourse: '',
    proceduresPerformed: '',
    conditionAtDischarge: '',
    labInvestigationsSummary: '',
    radiologySummary: '',
    dischargeMedications: '',
    followUpInstructions: '',
    warningSigns: '',
    verifiedByDoctor: currentUserName,
  });

  const [savedForm, setSavedForm] = useState<DischargeSummaryRequest | null>(null);
  const summaryDirty = useIsDirty(summaryForm, savedForm);
  const { dialog: unsavedDialog } = useUnsavedChanges(summaryDirty);

  const admissions = queueFilter === 'ADMITTED' ? admittedList : dischargedList;

  const requestSelectAdmission = (id: number) => {
    if (id === selectedAdmissionId) return;
    if (summaryDirty) {
      setPendingAdmissionId(id);
      return;
    }
    setSelectedAdmissionId(id);
  };

  const applyQueueFilter = (next: 'ADMITTED' | 'DISCHARGED') => {
    setQueueFilter(next);
    const list = next === 'ADMITTED' ? admittedList : dischargedList;
    if (list.length > 0) {
      setSelectedAdmissionId(list[0]?.id ?? null);
    } else {
      setSelectedAdmissionId(null);
      setAdmissionDetail(null);
      setDischargeSummary(null);
      setPatientVitals([]);
      setPatientMeds([]);
    }
  };

  const requestQueueFilter = (next: 'ADMITTED' | 'DISCHARGED') => {
    if (next === queueFilter) return;
    if (summaryDirty) {
      setPendingQueueFilter(next);
      return;
    }
    applyQueueFilter(next);
  };

  const loadInitial = async (preferFilter?: 'ADMITTED' | 'DISCHARGED') => {
    try {
      setQueueLoading(true);
      const [statsData, admittedPage, dischargedPage] = await Promise.all([
        ipdApi.stats(),
        ipdApi.admissions.list({ status: 'ADMITTED', size: 100 }),
        ipdApi.admissions.list({ status: 'DISCHARGED', size: 50 }).catch(() => ({ content: [] as IpdAdmission[] })),
      ]);
      setStats(statsData);
      setAdmittedList(admittedPage.content);
      setDischargedList(dischargedPage.content);

      const targetFilter = preferFilter ?? queueFilter;
      const targetList = targetFilter === 'ADMITTED' ? admittedPage.content : dischargedPage.content;
      if (targetList.length > 0) {
        setSelectedAdmissionId(targetList[0]?.id ?? null);
      } else {
        setSelectedAdmissionId(null);
        setAdmissionDetail(null);
        setDischargeSummary(null);
        setPatientVitals([]);
        setPatientMeds([]);
      }
    } catch (err) {
      console.error('Failed to load discharge page:', err);
    } finally {
      setQueueLoading(false);
    }
  };

  useEffect(() => {
    void loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedAdmissionId) return;

    let cancelled = false;
    setDetailLoading(true);
    Promise.all([
      ipdApi.admissions.get(selectedAdmissionId),
      ipdApi.discharge.getSummary(selectedAdmissionId).catch(() => null),
      ipdApi.vitals.list(selectedAdmissionId).catch(() => [] as IpdVitalSign[]),
      ipdApi.medications.list(selectedAdmissionId).catch(() => [] as IpdMedicationAdmin[]),
    ])
      .then(([detail, summary, vitalsData, medsData]) => {
        if (cancelled) return;
        setAdmissionDetail(detail);
        setDischargeSummary(summary);
        setPatientVitals(vitalsData);
        setPatientMeds(medsData);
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
          const fresh: DischargeSummaryRequest = {
            dischargeType: 'PLANNED_RECOVERY',
            finalDiagnosis: detail.admittingDiagnosis || '',
            icd10Code: '',
            clinicalSummary: '',
            hospitalCourse: '',
            proceduresPerformed: '',
            conditionAtDischarge: '',
            labInvestigationsSummary: '',
            radiologySummary: '',
            dischargeMedications: '',
            followUpInstructions: '',
            warningSigns: '',
            verifiedByDoctor: detail.attendingDoctorName || currentUserName,
          };
          setSummaryForm(fresh);
          setSavedForm(fresh);
        }
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedAdmissionId, currentUserName]);

  const filteredQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    if (!q) return admissions;
    return admissions.filter(
      (a) =>
        a.patientName.toLowerCase().includes(q) ||
        a.bedNumber.toLowerCase().includes(q) ||
        a.wardName.toLowerCase().includes(q) ||
        a.admissionNumber.toLowerCase().includes(q),
    );
  }, [admissions, queueSearch]);

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmissionId) return;
    try {
      const saved = await ipdApi.discharge.saveSummary(selectedAdmissionId, summaryForm);
      setDischargeSummary(saved);
      setSavedForm(summaryForm);
      toast.success(t('Discharge summary saved.'));
    } catch (err) {
      console.error(err);
      toast.error(t('Failed to save discharge summary.'));
    }
  };

  const handleRequestFinalize = () => {
    if (!selectedAdmissionId || !admissionDetail) return;
    if (!dischargeSummary) {
      toast.error(t('Save the discharge summary draft before finalizing discharge.'));
      return;
    }
    setIsFinalizeDialogOpen(true);
  };

  const handleFinalizeDischarge = async () => {
    if (!selectedAdmissionId || !admissionDetail) return;
    try {
      await ipdApi.discharge.finalize(selectedAdmissionId);
      toast.success(
        t('Discharged {name} & released bed {bed}.', {
          name: admissionDetail.patientName,
          bed: admissionDetail.bedNumber,
        }),
      );
      await loadInitial();
    } catch (err) {
      console.error(err);
      toast.error(t('Failed to finalize discharge.'));
    }
  };

  const latestVital = patientVitals[0] ?? null;
  const pendingMedsCount = patientMeds.filter((m) => m.status === 'SCHEDULED').length;
  const detailDue = admissionDetail ? calcNetDue(admissionDetail) : 0;
  const isBillSettled = admissionDetail ? admissionDetail.billingStatus === 'SETTLED' || detailDue <= 0 : false;
  const clinicalComplete = Boolean(
    summaryForm.finalDiagnosis.trim() && summaryForm.conditionAtDischarge.trim() && summaryForm.verifiedByDoctor.trim(),
  );

  const gates = [
    {
      step: '01',
      label: t('Summary Draft'),
      done: Boolean(dischargeSummary),
      detail: dischargeSummary ? dischargeSummary.dischargeNumber : t('Not saved yet'),
      icon: FileCheck2,
    },
    {
      step: '02',
      label: t('Clinical Sign-off'),
      done: clinicalComplete,
      detail: clinicalComplete ? t('Dx & condition ready') : t('Fill diagnosis & condition'),
      icon: Activity,
    },
    {
      step: '03',
      label: t('eMAR Reconciled'),
      done: pendingMedsCount === 0,
      detail:
        pendingMedsCount === 0 ? t('All doses logged') : t('{count} pending dose(s)', { count: pendingMedsCount }),
      icon: Pill,
    },
    {
      step: '04',
      label: t('Financial Folio'),
      done: isBillSettled,
      detail: isBillSettled ? t('Settled / Cleared') : `NPR ${detailDue.toLocaleString()} ${t('due')}`,
      icon: CreditCard,
    },
  ];
  const readinessPct = Math.round((gates.filter((g) => g.done).length / gates.length) * 100);

  const handlePullVitals = () => {
    if (!latestVital) return;
    const parts = [
      latestVital.bpSystolic != null ? `BP ${latestVital.bpSystolic}/${latestVital.bpDiastolic ?? '—'} mmHg` : null,
      latestVital.pulseBpm != null ? `HR ${latestVital.pulseBpm} bpm` : null,
      latestVital.spo2Percent != null ? `SpO2 ${latestVital.spo2Percent}%` : null,
      latestVital.temperatureC != null ? `Temp ${latestVital.temperatureC}°C` : null,
      `NEWS2 ${latestVital.news2Score}`,
    ].filter(Boolean);
    const line = `Latest vitals: ${parts.join(', ')}.`;
    setSummaryForm((prev) => ({
      ...prev,
      conditionAtDischarge: prev.conditionAtDischarge.trim()
        ? `${prev.conditionAtDischarge.trim()} — ${line}`
        : line,
    }));
  };

  const handlePullMeds = () => {
    if (patientMeds.length === 0) return;
    const seen = new Set<string>();
    const lines: string[] = [];
    for (const m of patientMeds) {
      const k = `${m.medicationName.toLowerCase()}|${m.dose.toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      lines.push(`${lines.length + 1}. ${m.medicationName} ${m.dose} (${m.route.replace(/_/g, ' ')}) — ${m.frequency}`);
    }
    const block = lines.join('\n');
    setSummaryForm((prev) => ({
      ...prev,
      dischargeMedications: prev.dischargeMedications?.trim()
        ? `${prev.dischargeMedications.trim()}\n${block}`
        : block,
    }));
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-5">
        {/* Mobile Patient Picker (< lg) */}
        <div className="lg:hidden rounded-xl border border-border bg-surface p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-muted/70 p-1">
            <button
              type="button"
              onClick={() => requestQueueFilter('ADMITTED')}
              className={cn(
                'h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                queueFilter === 'ADMITTED'
                  ? 'bg-surface text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t('Pending')} ({admittedList.length})
            </button>
            <button
              type="button"
              onClick={() => requestQueueFilter('DISCHARGED')}
              className={cn(
                'h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                queueFilter === 'DISCHARGED'
                  ? 'bg-surface text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t('Discharged')} ({dischargedList.length})
            </button>
          </div>
          {admissions.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground block">
                {queueFilter === 'ADMITTED'
                  ? t('Select Admitted Patient ({count})', { count: admissions.length })
                  : t('Select Discharged Patient ({count})', { count: admissions.length })}
              </label>
              <select
                value={selectedAdmissionId ?? ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  if (Number.isFinite(id) && id > 0) requestSelectAdmission(id);
                }}
                className={IPD_SELECT_CLASS}
              >
                {admissions.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.patientName} — {adm.wardName} ({adm.bedNumber})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Responsive Admitted / Discharged Queue (lg+) */}
          <aside className="hidden lg:flex lg:col-span-3 bg-surface rounded-xl border border-border p-3.5 flex-col sticky top-4 max-h-[calc(100vh-140px)]">
            <div className="mb-3 space-y-2">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-muted/70 p-1">
                <button
                  type="button"
                  onClick={() => requestQueueFilter('ADMITTED')}
                  className={cn(
                    'h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                    queueFilter === 'ADMITTED'
                      ? 'bg-surface text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t('Pending')} ({admittedList.length})
                </button>
                <button
                  type="button"
                  onClick={() => requestQueueFilter('DISCHARGED')}
                  className={cn(
                    'h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                    queueFilter === 'DISCHARGED'
                      ? 'bg-surface text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t('Discharged')} ({dischargedList.length})
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder={t('Filter patient or bed...')}
                  className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {queueLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 rounded-lg bg-surface-muted/60 animate-pulse" />
                ))
              ) : filteredQueue.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {queueFilter === 'ADMITTED'
                    ? t('No admitted patients awaiting discharge.')
                    : t('No discharged patients found.')}
                </p>
              ) : (
                filteredQueue.map((adm) => {
                  const isSelected = adm.id === selectedAdmissionId;
                  const due = calcNetDue(adm);
                  return (
                    <button
                      key={adm.id}
                      type="button"
                      onClick={() => requestSelectAdmission(adm.id)}
                      className={cn(
                        'w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer',
                        isSelected
                          ? 'bg-primary/8 border-primary/40 ring-1 ring-primary/15'
                          : 'bg-surface border-border hover:bg-surface-muted/50',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-xs text-foreground truncate">{adm.patientName}</span>
                        <span className="text-[10px] font-semibold font-mono bg-surface-muted border border-border px-1.5 py-0.5 rounded shrink-0">
                          {adm.bedNumber}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                        <span className="truncate">{adm.wardName}</span>
                        <span className="shrink-0">D{Math.max(1, adm.losDays)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-muted-foreground truncate">{adm.admittingDiagnosis || '—'}</span>
                        {due > 0 ? (
                          <span className="font-semibold font-mono text-amber-700 dark:text-amber-300 shrink-0">
                            {t('Due')} {due.toLocaleString()}
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {t('Cleared')}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Column: 4-Gate Readiness + Discharge Summary Workspace */}
          <div className="lg:col-span-9 space-y-4">
            {queueLoading || detailLoading ? (
              <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
                <div className="h-20 rounded-xl bg-surface-muted/60 animate-pulse" />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-16 rounded-lg bg-surface-muted/60 animate-pulse" />
                  ))}
                </div>
                <div className="h-64 rounded-xl bg-surface-muted/50 animate-pulse" />
              </div>
            ) : !admissionDetail ? (
              <div className="rounded-xl border border-border bg-surface px-6 py-12 text-center space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-muted/60 text-muted-foreground">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div className="space-y-1 max-w-sm mx-auto">
                  <h2 className="text-sm font-semibold text-foreground">
                    {queueFilter === 'ADMITTED'
                      ? t('No patients awaiting discharge')
                      : t('No discharged summaries yet')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {queueFilter === 'ADMITTED'
                      ? t('All inpatient beds are currently clear. You can review past discharge summaries or admit a patient from Bed Census.')
                      : t('Completed inpatient discharge summaries will appear here for review and A4 reprinting.')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {queueFilter === 'ADMITTED' && dischargedList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => applyQueueFilter('DISCHARGED')}
                      className="h-9 px-4 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {t('View Discharged Summaries ({count})', { count: dischargedList.length })}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/app/ipd')}
                    className="h-9 px-4 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <BedDouble className="h-3.5 w-3.5 text-muted-foreground" />
                    {t('Go to Bed Census')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 4-Gate Visual Readiness Strip */}
                <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm sm:text-base font-semibold text-foreground">
                          {admissionDetail.patientName}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold font-mono bg-surface-muted border border-border">
                          {admissionDetail.admissionNumber}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {admissionDetail.wardName} · {admissionDetail.bedNumber} · Day {Math.max(1, admissionDetail.losDays)}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t('Attending')}: <strong className="text-foreground">{admissionDetail.attendingDoctorName || '—'}</strong> ·{' '}
                        {t('Admitted')}: {new Date(admissionDetail.admissionDate).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => navigate(`/app/ipd/patient/${admissionDetail.id}?tab=FOLIO`)}
                        className="h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                        {t('Open Chart')}
                      </button>
                      <button
                        type="button"
                        disabled={!dischargeSummary}
                        onClick={() => setIsPrintModalOpen(true)}
                        className="h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 disabled:opacity-40 text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {t('Print A4 Card')}
                      </button>
                    </div>
                  </div>

                  {/* Readiness Progress */}
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-1.5 rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          readinessPct === 100 ? 'bg-emerald-500' : 'bg-primary',
                        )}
                        style={{ width: `${readinessPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums text-foreground">
                      {readinessPct}% {t('ready')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    {gates.map((gate) => (
                      <div
                        key={gate.step}
                        className={cn(
                          'rounded-lg border border-t-2 bg-surface-muted/30 p-2.5 flex items-start justify-between gap-2',
                          gate.done ? 'border-border border-t-emerald-500' : 'border-border border-t-amber-500',
                        )}
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono text-muted-foreground block">
                            {gate.step} · {gate.label}
                          </span>
                          <p className="mt-0.5 text-xs font-semibold text-foreground truncate">{gate.detail}</p>
                        </div>
                        {gate.done ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Discharge Form */}
                <form
                  onSubmit={handleSaveSummary}
                  className="bg-surface rounded-xl border border-border p-5 lg:p-6 space-y-5 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('Discharge Type')}</label>
                      <select
                        value={summaryForm.dischargeType}
                        onChange={(e) =>
                          setSummaryForm({ ...summaryForm, dischargeType: e.target.value as DischargeType })
                        }
                        className={IPD_SELECT_CLASS}
                      >
                        <option value="PLANNED_RECOVERY">Planned Recovery</option>
                        <option value="LAMA">LAMA (Left Against Medical Advice)</option>
                        <option value="DOR">DOR (Discharged on Request)</option>
                        <option value="REFERRED_HIGHER_CENTER">Referred to Higher Center</option>
                        <option value="DEATH">Deceased</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('Final Diagnosis')} *</label>
                      <input
                        type="text"
                        required
                        value={summaryForm.finalDiagnosis}
                        onChange={(e) => setSummaryForm({ ...summaryForm, finalDiagnosis: e.target.value })}
                        className={IPD_INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('ICD-10 Code')}</label>
                      <input
                        type="text"
                        placeholder="e.g. K35.80"
                        value={summaryForm.icd10Code || ''}
                        onChange={(e) => setSummaryForm({ ...summaryForm, icd10Code: e.target.value })}
                        className={IPD_INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('Clinical Summary')} *</label>
                      <textarea
                        rows={3}
                        required
                        placeholder={t('e.g. Patient presented with …')}
                        value={summaryForm.clinicalSummary}
                        onChange={(e) => setSummaryForm({ ...summaryForm, clinicalSummary: e.target.value })}
                        className={IPD_TEXTAREA_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('Hospital Course')} *</label>
                      <textarea
                        rows={3}
                        required
                        placeholder={t('e.g. Admitted under … Managed with … Recovery course was …')}
                        value={summaryForm.hospitalCourse}
                        onChange={(e) => setSummaryForm({ ...summaryForm, hospitalCourse: e.target.value })}
                        className={IPD_TEXTAREA_CLASS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-foreground/90">{t('Condition at Discharge')} *</label>
                        {latestVital && (
                          <button
                            type="button"
                            onClick={handlePullVitals}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                          >
                            <Sparkles className="h-3 w-3" />
                            {t('Pull latest vitals')}
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        placeholder={t('e.g. Hemodynamically stable, afebrile, ambulatory, tolerating oral diet.')}
                        value={summaryForm.conditionAtDischarge}
                        onChange={(e) => setSummaryForm({ ...summaryForm, conditionAtDischarge: e.target.value })}
                        className={IPD_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('Procedures Performed')}</label>
                      <input
                        type="text"
                        placeholder="e.g. Laparoscopic Appendectomy under General Anesthesia"
                        value={summaryForm.proceduresPerformed || ''}
                        onChange={(e) => setSummaryForm({ ...summaryForm, proceduresPerformed: e.target.value })}
                        className={IPD_INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-foreground/90">
                        {t('Discharge Medications & Take-home Regimen')}
                      </label>
                      {patientMeds.length > 0 && (
                        <button
                          type="button"
                          onClick={handlePullMeds}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3" />
                          {t('Pull from eMAR ({count})', { count: patientMeds.length })}
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={4}
                      placeholder="1. Tab Cefixime 200mg - 1 tab PO BD x 5 days&#10;2. Tab Paracetamol 500mg - 1 tab PO SOS for fever/pain"
                      value={summaryForm.dischargeMedications || ''}
                      onChange={(e) => setSummaryForm({ ...summaryForm, dischargeMedications: e.target.value })}
                      className={`${IPD_TEXTAREA_CLASS} font-mono`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-foreground/90 mb-1">{t('Follow-up Instructions')}</label>
                      <textarea
                        rows={2}
                        placeholder={t('e.g. Review in OPD after 7 days with follow-up reports.')}
                        value={summaryForm.followUpInstructions || ''}
                        onChange={(e) => setSummaryForm({ ...summaryForm, followUpInstructions: e.target.value })}
                        className={IPD_TEXTAREA_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-rose-600 dark:text-rose-400 mb-1">
                        {t('Warning Signs (Emergency)')}
                      </label>
                      <textarea
                        rows={2}
                        placeholder={t('e.g. Seek immediate emergency attention if high fever, worsening pain, shortness of breath, or bleeding occurs.')}
                        value={summaryForm.warningSigns || ''}
                        onChange={(e) => setSummaryForm({ ...summaryForm, warningSigns: e.target.value })}
                        className={IPD_TEXTAREA_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-foreground/90 mb-1">{t('Verified By Doctor')} *</label>
                    <input
                      type="text"
                      required
                      value={summaryForm.verifiedByDoctor}
                      onChange={(e) => setSummaryForm({ ...summaryForm, verifiedByDoctor: e.target.value })}
                      className={`${IPD_INPUT_CLASS} max-w-sm`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
                    <button
                      type="submit"
                      className="h-9 px-5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-semibold text-xs cursor-pointer transition-colors"
                    >
                      {admissionDetail.status === 'DISCHARGED'
                        ? t('Update Discharge Summary')
                        : t('Save Summary Draft')}
                    </button>

                    {admissionDetail.status === 'DISCHARGED' ? (
                      <span className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-border bg-surface-muted/60 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t('Discharged')}
                        {admissionDetail.dischargeDate
                          ? ` · ${new Date(admissionDetail.dischargeDate).toLocaleDateString()}`
                          : ''}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleRequestFinalize}
                        className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer shadow-xs inline-flex items-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t('Finalize Discharge & Release Bed')}
                      </button>
                    )}
                  </div>
                </form>
              </>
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
                detailDue > 0 ? ` Note: Outstanding balance is NPR ${detailDue.toLocaleString()}.` : ''
              }`
            : ''
        }
        confirmLabel={t('Finalize Discharge')}
        tone="primary"
      />

      <UnsavedChangesDialog
        open={pendingAdmissionId !== null || pendingQueueFilter !== null}
        onStay={() => {
          setPendingAdmissionId(null);
          setPendingQueueFilter(null);
        }}
        onDiscard={() => {
          if (pendingQueueFilter !== null) {
            applyQueueFilter(pendingQueueFilter);
            setPendingQueueFilter(null);
          } else if (pendingAdmissionId !== null) {
            setSelectedAdmissionId(pendingAdmissionId);
            setPendingAdmissionId(null);
          }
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
