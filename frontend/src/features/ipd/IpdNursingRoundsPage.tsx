import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Pill,
  RefreshCw,
  ScanLine,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { AnimatedNumber, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { PharmacyCameraScannerModal } from '@/features/pharmacy/PharmacyCameraScannerModal';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { getNews2BadgeStyle } from './IpdVitalsTrendChart';
import type { IpdStats, IpdWard, NursingMedTask, NursingWorklistResponse } from './types';

type RoundsTab = 'MEDS' | 'VITALS';

const PILL_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };

export function IpdNursingRoundsPage() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const skipMotion = isTestEnv();
  const currentUserName = user?.fullName || user?.username || 'Nurse';

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [worklist, setWorklist] = useState<NursingWorklistResponse>({ dueMedications: [], patientTasks: [] });
  const [selectedWardId, setSelectedWardId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<RoundsTab>('MEDS');
  const [loading, setLoading] = useState(true);
  const [busyMedId, setBusyMedId] = useState<number | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadWorklist = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const [statsData, wardsData, wl] = await Promise.all([
          ipdApi.stats(),
          ipdApi.wards.list(),
          ipdApi.nursingWorklist(selectedWardId),
        ]);
        setStats(statsData);
        setWards(wardsData);
        setWorklist(wl);
      } catch (err) {
        console.error('Failed to load nursing worklist:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedWardId],
  );

  useEffect(() => {
    void loadWorklist();
  }, [loadWorklist]);

  // 30-second gentle background refresh for live ward station monitoring
  useEffect(() => {
    const id = window.setInterval(() => {
      void loadWorklist(true);
    }, 30000);
    return () => window.clearInterval(id);
  }, [loadWorklist]);

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return worklist.dueMedications;
    return worklist.dueMedications.filter(
      (m) =>
        m.patientName.toLowerCase().includes(q) ||
        m.bedNumber.toLowerCase().includes(q) ||
        m.medicationName.toLowerCase().includes(q) ||
        m.admissionNumber.toLowerCase().includes(q),
    );
  }, [worklist.dueMedications, search]);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return worklist.patientTasks;
    return worklist.patientTasks.filter(
      (p) =>
        p.patientName.toLowerCase().includes(q) ||
        p.bedNumber.toLowerCase().includes(q) ||
        p.admissionNumber.toLowerCase().includes(q) ||
        (p.admittingDiagnosis || '').toLowerCase().includes(q),
    );
  }, [worklist.patientTasks, search]);

  const overdueMedsCount = useMemo(
    () => worklist.dueMedications.filter((m) => m.overdue).length,
    [worklist.dueMedications],
  );
  const vitalsOverdueCount = useMemo(
    () => worklist.patientTasks.filter((p) => p.vitalsOverdue).length,
    [worklist.patientTasks],
  );
  const elevatedNews2Count = useMemo(
    () => worklist.patientTasks.filter((p) => (p.latestNews2Score ?? 0) >= 5).length,
    [worklist.patientTasks],
  );
  const pendingHandoverCount = useMemo(
    () => worklist.patientTasks.filter((p) => !p.hasRecentHandover).length,
    [worklist.patientTasks],
  );

  const handleAdminister = async (task: NursingMedTask, status: 'GIVEN' | 'WITHHELD') => {
    if (busyMedId !== null) return;
    const prevMeds = worklist.dueMedications;
    setBusyMedId(task.medId);
    setWorklist((prev) => ({
      ...prev,
      dueMedications: prev.dueMedications.filter((m) => m.medId !== task.medId),
    }));

    try {
      await ipdApi.medications.administer(task.medId, {
        medicationName: task.medicationName,
        dose: task.dose,
        route: task.route,
        frequency: task.frequency,
        status,
        administeredBy: currentUserName,
        administeredTime: new Date().toISOString(),
      });
      toast.success(
        status === 'GIVEN'
          ? t('Administered {med} to {patient} ({bed}).', {
              med: task.medicationName,
              patient: task.patientName,
              bed: task.bedNumber,
            })
          : t('Withheld {med} for {patient}.', { med: task.medicationName, patient: task.patientName }),
      );
      void loadWorklist(true);
    } catch {
      setWorklist((prev) => ({ ...prev, dueMedications: prevMeds }));
      toast.error(t('Could not update medication status.'));
    } finally {
      setBusyMedId(null);
    }
  };

  const handleWristbandDetected = (rawCode: string) => {
    const code = rawCode.trim().toLowerCase();
    setScannerOpen(false);
    if (!code) return;
    const match = worklist.patientTasks.find(
      (p) =>
        p.admissionNumber.toLowerCase() === code ||
        p.bedNumber.toLowerCase() === code ||
        p.patientName.toLowerCase().includes(code),
    );
    if (match) {
      toast.success(t('Verified wristband: {name} ({bed})', { name: match.patientName, bed: match.bedNumber }));
      navigate(`/app/ipd/patient/${match.admissionId}?tab=MAR`);
    } else {
      setSearch(rawCode.trim());
      toast.info(t('Filtered rounds worklist for "{code}".', { code: rawCode.trim() }));
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-5">
        {/* Executive Shift Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <button
            type="button"
            onClick={() => setTab('MEDS')}
            className={cn(
              'text-left rounded-xl border border-t-2 bg-surface px-4 py-3 transition-all cursor-pointer',
              overdueMedsCount > 0 ? 'border-border border-t-rose-600' : 'border-border border-t-primary',
              tab === 'MEDS' && 'ring-1 ring-primary/20',
            )}
          >
            <span className="text-[11px] font-medium text-muted-foreground block">{t('Due eMAR Doses')}</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-foreground">
                <AnimatedNumber value={worklist.dueMedications.length} duration={0.4} />
              </span>
              {overdueMedsCount > 0 && (
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {overdueMedsCount} {t('overdue')}
                </span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('VITALS')}
            className={cn(
              'text-left rounded-xl border border-t-2 bg-surface px-4 py-3 transition-all cursor-pointer',
              vitalsOverdueCount > 0 ? 'border-border border-t-amber-500' : 'border-border border-t-emerald-500',
              tab === 'VITALS' && 'ring-1 ring-primary/20',
            )}
          >
            <span className="text-[11px] font-medium text-muted-foreground block">{t('Vitals Due (>4h)')}</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-foreground">
                <AnimatedNumber value={vitalsOverdueCount} duration={0.4} />
              </span>
              <span className="text-xs text-muted-foreground">
                / {worklist.patientTasks.length} {t('inpatients')}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('VITALS')}
            className={cn(
              'text-left rounded-xl border border-t-2 bg-surface px-4 py-3 transition-all cursor-pointer',
              elevatedNews2Count > 0 ? 'border-border border-t-rose-600' : 'border-border border-t-border',
            )}
          >
            <span className="text-[11px] font-medium text-muted-foreground block">{t('Elevated NEWS2 (≥5)')}</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={cn(
                  'text-2xl font-semibold',
                  elevatedNews2Count > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground',
                )}
              >
                <AnimatedNumber value={elevatedNews2Count} duration={0.4} />
              </span>
              <span className="text-xs text-muted-foreground">{t('clinical watch')}</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('VITALS')}
            className="text-left rounded-xl border border-t-2 border-border bg-surface px-4 py-3 transition-all cursor-pointer"
          >
            <span className="text-[11px] font-medium text-muted-foreground block">{t('Pending Shift SBAR')}</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-foreground">
                <AnimatedNumber value={pendingHandoverCount} duration={0.4} />
              </span>
              <span className="text-xs text-muted-foreground">{t('no handoff <12h')}</span>
            </div>
          </button>
        </div>

        {/* Toolbar */}
        <div className="rounded-xl border border-border bg-surface p-3 sm:px-3.5 sm:py-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:flex-1 lg:min-w-0">
            <div className="flex items-center gap-2 w-full sm:w-auto sm:flex-1 lg:flex-none">
              <div className="relative flex-1 min-w-0 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('Search patient, bed, medication...')}
                  className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                />
              </div>

              <button
                type="button"
                onClick={() => void loadWorklist(true)}
                className="sm:hidden shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-lg border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                title={t('Refresh worklist')}
                aria-label={t('Refresh worklist')}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center">
              <select
                value={selectedWardId ?? ''}
                onChange={(e) => setSelectedWardId(e.target.value ? Number(e.target.value) : undefined)}
                className="w-full sm:w-auto h-9 px-2.5 text-xs rounded-lg border border-input bg-surface text-foreground focus:outline-none focus:border-primary"
              >
                <option value="">{t('All Wards')}</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                <ScanLine className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{t('Scan Wristband')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadWorklist(true)}
              className="hidden sm:inline-flex shrink-0 items-center justify-center h-9 w-9 rounded-lg border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              title={t('Refresh worklist')}
              aria-label={t('Refresh worklist')}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Animated Worklist Tab Switcher */}
          <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex shrink-0 items-center rounded-lg border border-border bg-surface-muted/70 p-0.5">
            {(
              [
                { id: 'MEDS' as const, label: t('Due eMAR ({count})', { count: filteredMeds.length }), icon: Pill },
                { id: 'VITALS' as const, label: t('Vitals & Rounds ({count})', { count: filteredPatients.length }), icon: Activity },
              ]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = tab === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTab(opt.id)}
                  className={cn(
                    'relative inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer',
                    active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {active &&
                    (skipMotion ? (
                      <span className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs" />
                    ) : (
                      <motion.span
                        layoutId="ipd-rounds-tab-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs"
                      />
                    ))}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Worklist Body */}
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-16 rounded-xl border border-border bg-surface animate-pulse" />
            ))}
          </div>
        ) : tab === 'MEDS' ? (
          filteredMeds.length === 0 ? (
            <div className="p-14 bg-surface rounded-xl border border-border text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-500/80 mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground">{t('All scheduled ward medications are caught up')}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {t('No pending eMAR doses across active inpatients.')}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMeds.map((task) => (
                <div
                  key={task.medId}
                  className={cn(
                    'rounded-xl border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors',
                    task.overdue ? 'border-rose-500/45' : 'border-border hover:border-foreground/20',
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="px-2 py-1 rounded-md border border-border bg-surface-muted font-mono text-xs font-semibold text-foreground shrink-0">
                      {task.bedNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-foreground uppercase">{task.medicationName}</span>
                        <span className="text-xs text-muted-foreground">
                          {task.dose} · {task.route.replace(/_/g, ' ')} · {task.frequency}
                        </span>
                        {task.overdue && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300">
                            {t('Overdue')}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => navigate(`/app/ipd/patient/${task.admissionId}?tab=MAR`)}
                          className="font-medium text-foreground hover:text-primary hover:underline cursor-pointer"
                        >
                          {task.patientName}
                        </button>
                        <span>· {task.wardName}</span>
                        {task.scheduledTime && (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="h-3 w-3" />
                            {new Date(task.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                        {task.allergies && (
                          <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                            <AlertTriangle className="h-3 w-3" />
                            {t('Allergy')}: {task.allergies}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyMedId === task.medId}
                      onClick={() => void handleAdminister(task, 'GIVEN')}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t('Give')}
                    </button>
                    <button
                      type="button"
                      disabled={busyMedId === task.medId}
                      onClick={() => void handleAdminister(task, 'WITHHELD')}
                      className="h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {t('Hold')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredPatients.length === 0 ? (
          <div className="p-14 bg-surface rounded-xl border border-border text-center text-xs text-muted-foreground">
            {t('No active inpatients match this filter.')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredPatients.map((p) => {
              const highNews2 = (p.latestNews2Score ?? 0) >= 5;
              return (
                <div
                  key={p.admissionId}
                  onClick={() => navigate(`/app/ipd/patient/${p.admissionId}?tab=VITALS`)}
                  className={cn(
                    'rounded-xl border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors cursor-pointer',
                    highNews2 ? 'border-rose-500/45' : 'border-border hover:border-foreground/25',
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="px-2 py-1 rounded-md border border-border bg-surface-muted font-mono text-xs font-semibold text-foreground shrink-0">
                      {p.bedNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-foreground">{p.patientName}</span>
                        <span className="text-[11px] text-muted-foreground">{p.wardName}</span>
                        {p.latestNews2Score != null && p.latestNews2Risk ? (
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums',
                              getNews2BadgeStyle(p.latestNews2Risk),
                            )}
                          >
                            NEWS2 {p.latestNews2Score}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-muted border border-border text-muted-foreground">
                            {t('No vitals yet')}
                          </span>
                        )}
                        {p.vitalsOverdue && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300">
                            {p.hoursSinceVital != null
                              ? t('Vitals {h}h ago', { h: p.hoursSinceVital })
                              : t('Baseline due')}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
                        {p.admittingDiagnosis || p.admissionNumber}
                        {p.pendingMedsCount > 0 ? ` · ${p.pendingMedsCount} ${t('eMAR due')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => navigate(`/app/ipd/patient/${p.admissionId}?tab=VITALS`)}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      {t('Vitals')}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/app/ipd/patient/${p.admissionId}?tab=HANDOVER`)}
                      className={cn(
                        'inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer',
                        p.hasRecentHandover
                          ? 'border-border bg-surface text-muted-foreground hover:bg-surface-muted'
                          : 'border-amber-500/40 bg-amber-500/8 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15',
                      )}
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      {p.hasRecentHandover ? t('SBAR') : t('Log SBAR')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <PharmacyCameraScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleWristbandDetected}
        title={t('Scan Patient Wristband')}
        subtitle={t('Point camera at the IPD wristband barcode to open or verify the patient chart')}
      />
    </div>
  );
}
