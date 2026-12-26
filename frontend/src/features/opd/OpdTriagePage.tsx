import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, CornerDownLeft, Search, Stethoscope, Users, X } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { isTestEnv } from '@/components/ui/motion';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { opdApi } from './api';
import { computeNews2 } from './news2';
import { OpdHeader } from './OpdHeader';
import {
  FlatAllergyShieldIcon,
  FlatBloodDropSugarIcon,
  FlatBloodPressureIcon,
  FlatBodyScaleIcon,
  FlatCheckInIcon,
  FlatDoctorDeskIcon,
  FlatHeartPulseIcon,
  FlatLungsRespIcon,
  FlatPainGaugeIcon,
  FlatSpO2OximeterIcon,
  FlatThermometerIcon,
  FlatTriageVitalsIcon,
} from './OpdFlatIcons';
import {
  OpdAnimatedEcgWave,
  OpdEmptyState,
  OpdFilterPill,
  OpdNextStepBanner,
  OpdPageMotion,
  OpdPriorityBadge,
  OpdPulseLoader,
  OpdStatusBadge,
  OpdVisitJourneyBar,
  isVitalAbnormal,
} from './OpdUi';
import type { OpdTriagePriority, OpdVisit } from './types';

const TRIAGE_ACUITY_PILLS: {
  value: OpdTriagePriority;
  label: string;
  dot: string;
  activeClass: string;
}[] = [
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
    value: 'EMERGENCY',
    label: 'Emergency',
    dot: 'bg-rose-500',
    activeClass: 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25',
  },
];

type VitalFlag = { label: string; tone: 'normal' | 'warn' | 'danger' } | null;

function bpFlag(sysRaw: string, diaRaw: string): VitalFlag {
  const s = Number(sysRaw);
  const d = Number(diaRaw);
  if (!sysRaw && !diaRaw) return null;
  if ((sysRaw && s >= 180) || (diaRaw && d >= 120)) return { label: 'Crisis', tone: 'danger' };
  if ((sysRaw && s < 90) || (diaRaw && d < 60)) return { label: 'Low BP', tone: 'danger' };
  if ((sysRaw && s >= 140) || (diaRaw && d >= 90)) return { label: 'High BP', tone: 'warn' };
  if ((sysRaw && s >= 130) || (diaRaw && d >= 85)) return { label: 'Elevated', tone: 'warn' };
  return { label: 'Normal', tone: 'normal' };
}

function pulseFlag(raw: string): VitalFlag {
  if (!raw) return null;
  const v = Number(raw);
  if (v < 50 || v > 120) return { label: v < 50 ? 'Bradycardia' : 'Tachycardia', tone: 'danger' };
  if (v < 60 || v > 100) return { label: v < 60 ? 'Low HR' : 'High HR', tone: 'warn' };
  return { label: 'Normal', tone: 'normal' };
}

function tempFlag(tempC: number | null): VitalFlag {
  if (tempC == null || Number.isNaN(tempC)) return null;
  if (tempC >= 39.0) return { label: 'High Fever', tone: 'danger' };
  if (tempC < 35.5) return { label: 'Hypothermia', tone: 'danger' };
  if (tempC >= 37.8) return { label: 'Fever', tone: 'warn' };
  return { label: 'Normal', tone: 'normal' };
}

function spo2Flag(raw: string): VitalFlag {
  if (!raw) return null;
  const v = Number(raw);
  if (v < 90) return { label: 'Critical O₂', tone: 'danger' };
  if (v < 95) return { label: 'Low SpO₂', tone: 'warn' };
  return { label: 'Normal', tone: 'normal' };
}

function respFlag(raw: string): VitalFlag {
  if (!raw) return null;
  const v = Number(raw);
  if (v < 10 || v > 28) return { label: v < 10 ? 'Bradypnea' : 'Tachypnea', tone: 'danger' };
  if (v < 12 || v > 20) return { label: 'Abnormal', tone: 'warn' };
  return { label: 'Normal', tone: 'normal' };
}

function rbsFlag(raw: string): VitalFlag {
  if (!raw) return null;
  const v = Number(raw);
  if (v < 70) return { label: 'Hypoglycemia', tone: 'danger' };
  if (v >= 200) return { label: 'High Sugar', tone: 'danger' };
  if (v >= 140) return { label: 'Elevated', tone: 'warn' };
  return { label: 'Normal', tone: 'normal' };
}

function flagCardClasses(flag: VitalFlag): string {
  if (!flag || flag.tone === 'normal') {
    return 'border-border bg-surface-muted/25 focus-within:border-primary/50 focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/10';
  }
  if (flag.tone === 'danger') {
    return 'border-rose-500/45 bg-rose-500/[0.04] focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-500/15';
  }
  return 'border-amber-500/45 bg-amber-500/[0.04] focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/15';
}

function FlagBadge({ flag, t }: { flag: VitalFlag; t: (k: string) => string }) {
  if (!flag) return null;
  const cls =
    flag.tone === 'danger'
      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
      : flag.tone === 'warn'
        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${cls}`}>
      {t(flag.label)}
    </span>
  );
}

const PAIN_SCORE_LABELS = ['No Pain', 'Mild', 'Moderate', 'Severe'] as const;

function painScoreTier(n: number): typeof PAIN_SCORE_LABELS[number] {
  if (n === 0) return 'No Pain';
  if (n >= 7) return 'Severe';
  if (n >= 4) return 'Moderate';
  return 'Mild';
}

function bmiCategory(bmi: number): { label: string; className: string } {
  if (bmi < 18.5) return { label: 'Underweight', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' };
  if (bmi < 25) return { label: 'Normal', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' };
  if (bmi < 30) return { label: 'Overweight', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' };
  return { label: 'Obese', className: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' };
}

/** Ordered keyboard-navigation slots for Enter / Shift+Enter progression. */
const FIELD_ORDER = [
  'bpSys',
  'bpDia',
  'pulse',
  'temp',
  'spo2',
  'resp',
  'rbs',
  'weight',
  'height',
  'allergies',
  'notes',
] as const;

type FieldKey = (typeof FIELD_ORDER)[number];

export function OpdTriagePage() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const skipMotion = isTestEnv();
  const [searchParams] = useSearchParams();
  const initialVisitId = searchParams.get('visitId');

  const { data: queue = [], loading, refetch } = useQuery(() => opdApi.visits.queue(), []);
  const [filterMode, setFilterMode] = useState<'AWAITING' | 'ALL'>('AWAITING');
  const [queueSearch, setQueueSearch] = useState('');
  const [mobilePane, setMobilePane] = useState<'queue' | 'vitals'>(initialVisitId ? 'vitals' : 'queue');
  const [selectedId, setSelectedId] = useState<number | null>(initialVisitId ? Number(initialVisitId) : null);

  const [bpSystolic, setBpSystolic] = useState('');
  const [bpDiastolic, setBpDiastolic] = useState('');
  const [pulseBpm, setPulseBpm] = useState('');
  const [tempUnit, setTempUnit] = useState<'C' | 'F'>('C');
  const [tempInput, setTempInput] = useState('');
  const [spo2Percent, setSpo2Percent] = useState('');
  const [respiratoryRate, setRespiratoryRate] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [bloodSugarMgdl, setBloodSugarMgdl] = useState('');
  const [painScore, setPainScore] = useState('0');
  const [allergies, setAllergies] = useState('');
  const [triagePriority, setTriagePriority] = useState<OpdTriagePriority>('ROUTINE');
  const [triageNotes, setTriageNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const fieldRefs = useRef<Partial<Record<FieldKey, HTMLInputElement | HTMLTextAreaElement | null>>>({});

  const focusField = useCallback((key: FieldKey) => {
    const el = fieldRefs.current[key];
    if (!el) return;
    el.focus();
    if ('select' in el && typeof el.select === 'function') {
      el.select();
    }
    el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, []);

  const handleFieldKeyDown = useCallback(
    (key: FieldKey) => (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key !== 'Enter') return;
      // Ctrl+Enter / Cmd+Enter submits immediately from any field (including textarea)
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const form = e.currentTarget.closest('form');
        form?.requestSubmit();
        return;
      }
      // Inside textarea, plain Enter inserts a newline; Shift+Enter goes back to previous field
      if (key === 'notes' && !e.shiftKey) return;

      e.preventDefault();
      const idx = FIELD_ORDER.indexOf(key);
      const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
      if (nextIdx >= 0 && nextIdx < FIELD_ORDER.length) {
        focusField(FIELD_ORDER[nextIdx]!);
      }
    },
    [focusField],
  );

  // Convert displayed temperature (°C or °F) to canonical °C for clinical flags & API payload
  const temperatureCNum = useMemo<number | null>(() => {
    if (!tempInput.trim()) return null;
    const raw = Number(tempInput);
    if (!Number.isFinite(raw)) return null;
    if (tempUnit === 'F') {
      return Math.round(((raw - 32) * (5 / 9)) * 10) / 10;
    }
    return raw;
  }, [tempInput, tempUnit]);

  const toggleTempUnit = (nextUnit: 'C' | 'F') => {
    if (nextUnit === tempUnit) return;
    if (tempInput.trim() && Number.isFinite(Number(tempInput))) {
      const val = Number(tempInput);
      const converted = nextUnit === 'F' ? val * (9 / 5) + 32 : (val - 32) * (5 / 9);
      setTempInput(converted.toFixed(1));
    }
    setTempUnit(nextUnit);
  };

  const filteredQueue = useMemo(() => {
    const base =
      filterMode === 'ALL'
        ? queue
        : queue.filter((v) => v.status === 'WAITING' || v.status === 'VITALS_DONE');
    const q = queueSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (v) =>
        v.patientName.toLowerCase().includes(q) ||
        v.tokenDisplay.toLowerCase().includes(q) ||
        (v.patientMrn && v.patientMrn.toLowerCase().includes(q)) ||
        (v.doctorName && v.doctorName.toLowerCase().includes(q)),
    );
  }, [queue, filterMode, queueSearch]);

  useEffect(() => {
    if (!selectedId && filteredQueue.length > 0) {
      const first = filteredQueue[0];
      if (first) setSelectedId(first.id);
    }
  }, [filteredQueue, selectedId]);

  const selectedVisit: OpdVisit | null = useMemo(
    () => queue.find((v) => v.id === selectedId) ?? null,
    [queue, selectedId],
  );

  useEffect(() => {
    if (!selectedVisit) return;
    const v = selectedVisit.latestVital;
    setBpSystolic(v?.bpSystolic != null ? String(v.bpSystolic) : '');
    setBpDiastolic(v?.bpDiastolic != null ? String(v.bpDiastolic) : '');
    setPulseBpm(v?.pulseBpm != null ? String(v.pulseBpm) : '');
    if (v?.temperatureC != null) {
      const displayVal = tempUnit === 'F' ? (v.temperatureC * (9 / 5) + 32).toFixed(1) : String(v.temperatureC);
      setTempInput(displayVal);
    } else {
      setTempInput('');
    }
    setSpo2Percent(v?.spo2Percent != null ? String(v.spo2Percent) : '');
    setRespiratoryRate(v?.respiratoryRate != null ? String(v.respiratoryRate) : '');
    setWeightKg(v?.weightKg != null ? String(v.weightKg) : '');
    setHeightCm(v?.heightCm != null ? String(v.heightCm) : '');
    setBloodSugarMgdl(v?.bloodSugarMgdl != null ? String(v.bloodSugarMgdl) : '');
    setPainScore(v?.painScore != null ? String(v.painScore) : '0');
    setAllergies(v?.allergies ?? '');
    setTriagePriority(selectedVisit.triagePriority);
    setTriageNotes(v?.triageNotes ?? '');

    // Auto-focus first vital input on desktop for immediate keyboard triage
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      window.setTimeout(() => fieldRefs.current.bpSys?.focus(), 60);
    }
  }, [selectedVisit]); // eslint-disable-line react-hooks/exhaustive-deps

  const computedBmi = useMemo(() => {
    const w = Number(weightKg);
    const h = Number(heightCm);
    if (w > 0 && h > 0) {
      const hm = h / 100;
      return (w / (hm * hm)).toFixed(1);
    }
    return null;
  }, [weightKg, heightCm]);

  const flags = useMemo(
    () => ({
      bp: bpFlag(bpSystolic, bpDiastolic),
      pulse: pulseFlag(pulseBpm),
      temp: tempFlag(temperatureCNum),
      spo2: spo2Flag(spo2Percent),
      resp: respFlag(respiratoryRate),
      rbs: rbsFlag(bloodSugarMgdl),
    }),
    [bpSystolic, bpDiastolic, pulseBpm, temperatureCNum, spo2Percent, respiratoryRate, bloodSugarMgdl],
  );

  const liveAbnormal = useMemo(() => {
    return isVitalAbnormal({
      bpSystolic: bpSystolic ? Number(bpSystolic) : null,
      bpDiastolic: bpDiastolic ? Number(bpDiastolic) : null,
      pulseBpm: pulseBpm ? Number(pulseBpm) : null,
      temperatureC: temperatureCNum,
      spo2Percent: spo2Percent ? Number(spo2Percent) : null,
      respiratoryRate: respiratoryRate ? Number(respiratoryRate) : null,
    });
  }, [bpSystolic, bpDiastolic, pulseBpm, temperatureCNum, spo2Percent, respiratoryRate]);

  const nextWaitingVisit = useMemo(
    () => queue.find((v) => v.status === 'WAITING' && v.id !== selectedId) ?? null,
    [queue, selectedId],
  );

  const saveVitals = useCallback(
    async (advanceToNext = false) => {
      if (!selectedVisit || saving) return;
      setSaving(true);
      try {
        await opdApi.vitals.record(selectedVisit.id, {
          bpSystolic: bpSystolic ? Number(bpSystolic) : null,
          bpDiastolic: bpDiastolic ? Number(bpDiastolic) : null,
          pulseBpm: pulseBpm ? Number(pulseBpm) : null,
          temperatureC: temperatureCNum,
          spo2Percent: spo2Percent ? Number(spo2Percent) : null,
          respiratoryRate: respiratoryRate ? Number(respiratoryRate) : null,
          weightKg: weightKg ? Number(weightKg) : null,
          heightCm: heightCm ? Number(heightCm) : null,
          bloodSugarMgdl: bloodSugarMgdl ? Number(bloodSugarMgdl) : null,
          painScore: painScore ? Number(painScore) : null,
          allergies: allergies.trim() || undefined,
          triagePriority,
          triageNotes: triageNotes.trim() || undefined,
        });
        toast.success(t('Vitals saved for {token} — ready for consultation', { token: selectedVisit.tokenDisplay }));
        refetch();
        if (advanceToNext && nextWaitingVisit) {
          setSelectedId(nextWaitingVisit.id);
        }
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : t('Failed to record vitals'));
      } finally {
        setSaving(false);
      }
    },
    [
      selectedVisit,
      saving,
      bpSystolic,
      bpDiastolic,
      pulseBpm,
      temperatureCNum,
      spo2Percent,
      respiratoryRate,
      weightKg,
      heightCm,
      bloodSugarMgdl,
      painScore,
      allergies,
      triagePriority,
      triageNotes,
      toast,
      t,
      refetch,
      nextWaitingVisit,
    ],
  );

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveVitals(false);
  };

  // Global Ctrl+S / Cmd+S shortcut to save vitals rapidly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveVitals(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveVitals]);

  const handleCallToDoctor = async () => {
    if (!selectedVisit) return;
    if (selectedVisit.status === 'VITALS_DONE' || selectedVisit.status === 'WAITING') {
      try {
        await opdApi.visits.updateStatus(selectedVisit.id, { status: 'IN_CONSULTATION' });
      } catch {
        // Proceed into consult view
      }
    }
    navigate(`/app/opd/consult/${selectedVisit.id}`);
  };

  const selectPatient = (id: number) => {
    setSelectedId(id);
    setMobilePane('vitals');
  };

  const waitingCount = useMemo(() => queue.filter((v) => v.status === 'WAITING').length, [queue]);

  return (
    <OpdPageMotion>
      <OpdHeader />

      {/* Mobile / Tablet Pane Switcher (< lg): 1-tap toggle between Triage Queue and Record Vitals */}
      <div className="sticky top-14 z-20 grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-surface/95 p-1.5 shadow-card backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('queue')}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-all ${
            mobilePane === 'queue'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
          }`}
        >
          <Users className="h-4 w-4" aria-hidden />
          <span>{t('Queue')} ({filteredQueue.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('vitals')}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-all ${
            mobilePane === 'vitals'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
          }`}
        >
          <Stethoscope className="h-4 w-4" aria-hidden />
          <span className="truncate">
            {selectedVisit ? `${selectedVisit.tokenDisplay} · ${selectedVisit.patientName.split(' ')[0]}` : t('Vitals')}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Left: Triage Queue List */}
        <div
          className={`lg:col-span-4 xl:col-span-4 space-y-3 lg:sticky lg:top-4 ${
            mobilePane === 'vitals' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="rounded-xl border border-border bg-surface p-3 shadow-card space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlatTriageVitalsIcon className="h-5 w-5 shrink-0" />
                <span className="text-sm font-bold text-foreground">
                  {t('Triage Queue')}
                </span>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary tabular-nums">
                  {filteredQueue.length}
                </span>
                {waitingCount > 0 && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                    {waitingCount} {t('waiting')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <OpdFilterPill active={filterMode === 'AWAITING'} onClick={() => setFilterMode('AWAITING')}>
                  {t('Waiting / Triaged')}
                </OpdFilterPill>
                <OpdFilterPill active={filterMode === 'ALL'} onClick={() => setFilterMode('ALL')}>
                  {t('All')}
                </OpdFilterPill>
              </div>
            </div>

            {/* Compact Queue Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" aria-hidden />
              <input
                type="text"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder={t('Filter by token, patient, MRN, or doctor…')}
                className="h-8.5 w-full rounded-lg border border-border bg-surface-muted/40 pl-8 pr-7 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
              {queueSearch && (
                <button
                  type="button"
                  onClick={() => setQueueSearch('')}
                  aria-label={t('Clear search')}
                  className="absolute right-2 top-2 rounded p-0.5 text-muted hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden">
            {loading && queue.length === 0 ? (
              <OpdPulseLoader label={t('Loading OPD triage queue...')} />
            ) : filteredQueue.length === 0 ? (
              <OpdEmptyState
                icon={<FlatTriageVitalsIcon className="h-7 w-7" />}
                title={t('No patients awaiting triage')}
                description={t('All checked-in OPD patients have completed triage vitals.')}
              />
            ) : (
              <ul className="divide-y divide-border/70 max-h-[65vh] lg:max-h-[calc(100vh-15rem)] overflow-y-auto">
                {filteredQueue.map((v) => {
                  const active = v.id === selectedId;
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => selectPatient(v.id)}
                        className={`w-full px-3.5 py-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary/[0.06] border-l-4 border-l-primary'
                            : 'hover:bg-surface-muted/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 whitespace-nowrap rounded-md bg-primary px-2 py-0.5 font-mono text-[11px] font-bold text-primary-foreground">
                              {v.tokenDisplay}
                            </span>
                            <span className="truncate text-sm font-bold text-foreground">{v.patientName}</span>
                          </div>
                          <OpdPriorityBadge priority={v.triagePriority} />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                          <span className="truncate">
                            {v.patientAgeGender || t('Walk-in')} · {v.doctorName}
                          </span>
                          <OpdStatusBadge status={v.status} />
                        </div>
                        {v.chiefComplaint && (
                          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{v.chiefComplaint}</p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Nursing Vitals Entry Form */}
        <div
          className={`lg:col-span-8 xl:col-span-8 ${
            mobilePane === 'queue' ? 'hidden lg:block' : 'block'
          }`}
        >
          {!selectedVisit ? (
            <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
              <OpdEmptyState
                icon={<FlatTriageVitalsIcon className="h-7 w-7" />}
                title={t('Select a patient from the queue')}
                description={t('Choose any waiting patient on the left to record baseline vitals, BMI, allergies, and triage priority.')}
              />
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.form
                key={selectedVisit.id}
                initial={skipMotion ? false : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={skipMotion ? undefined : { opacity: 0, x: -10 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleSaveVitals}
                className="rounded-xl border border-border bg-surface p-4 sm:p-5 shadow-card space-y-4"
              >
                {/* Patient Header + Live ECG */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-primary px-3 font-mono text-xs font-black tracking-wide text-primary-foreground shadow-xs">
                      {selectedVisit.tokenDisplay}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-bold text-foreground">{selectedVisit.patientName}</h2>
                        <OpdStatusBadge status={selectedVisit.status} />
                      </div>
                      <p className="truncate text-xs text-muted">
                        {selectedVisit.patientMrn || t('WALK-IN')}
                        {selectedVisit.patientAgeGender ? ` · ${selectedVisit.patientAgeGender}` : ''}
                        {' · '}
                        {selectedVisit.doctorName} ({selectedVisit.roomNumber || 'OPD'})
                      </p>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-3">
                    <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted/40 px-2.5 py-1 text-[11px] text-muted">
                      <CornerDownLeft className="h-3 w-3 text-primary" aria-hidden />
                      <span>{t('Enter: next field')}</span>
                      <span className="text-border">·</span>
                      <span className="font-mono font-semibold text-foreground">Ctrl+S</span>
                      <span>{t('save')}</span>
                    </div>
                    <OpdAnimatedEcgWave className="h-7 w-20" />
                  </div>
                </div>

                {/* Patient Journey Bar */}
                <OpdVisitJourneyBar status={selectedVisit.status} variant="full" />

                {selectedVisit.status === 'VITALS_DONE' && (
                  <OpdNextStepBanner
                    title={t('Triage Vitals Complete — Ready for Doctor')}
                    description={t('Proceed to send {patient} ({token}) into consultation with {doctor}.', {
                      patient: selectedVisit.patientName,
                      token: selectedVisit.tokenDisplay,
                      doctor: selectedVisit.doctorName,
                    })}
                    icon={<FlatDoctorDeskIcon className="h-5 w-5" />}
                    action={
                      <>
                        {nextWaitingVisit && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => selectPatient(nextWaitingVisit.id)}
                            className="text-xs"
                          >
                            {t('Next Waiting ({token})', { token: nextWaitingVisit.tokenDisplay })}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleCallToDoctor}
                          className="gap-1.5 text-xs"
                        >
                          {t('Send to Doctor EMR')}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      </>
                    }
                  />
                )}

                {selectedVisit.chiefComplaint && (
                  <div className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs">
                    <span className="font-bold uppercase tracking-wider text-muted">{t('Chief Complaint:')} </span>
                    <span className="font-medium text-foreground">{selectedVisit.chiefComplaint}</span>
                  </div>
                )}

                {liveAbnormal && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-semibold text-danger">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                      <span>
                        {t('Abnormal vital sign detected. Consider escalating triage priority.')}
                      </span>
                    </div>
                    {triagePriority === 'ROUTINE' && (
                      <button
                        type="button"
                        onClick={() => setTriagePriority('URGENT')}
                        className="shrink-0 rounded-md border border-danger/40 bg-surface px-2.5 py-1 text-[11px] font-bold text-danger hover:bg-danger/10 cursor-pointer"
                      >
                        {t('Mark Urgent')}
                      </button>
                    )}
                  </div>
                )}

                {/* Primary Vitals Grid — responsive 1 -> 2 -> 3 cols with live per-vital badges & Enter progression */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {/* Blood Pressure */}
                  <div className={`rounded-xl border p-3 space-y-2 transition-colors ${flagCardClasses(flags.bp)}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                        <FlatBloodPressureIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('Blood Pressure')}</span>
                        <span className="shrink-0 text-[10px] font-medium text-muted">mmHg</span>
                      </div>
                      <FlagBadge flag={flags.bp} t={t} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="min-w-0 flex-1">
                        <input
                          ref={(el) => { fieldRefs.current.bpSys = el; }}
                          type="number"
                          inputMode="numeric"
                          placeholder="120"
                          aria-label={t('Systolic blood pressure')}
                          value={bpSystolic}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={handleFieldKeyDown('bpSys')}
                          onChange={(e) => setBpSystolic(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                        />
                        <span className="mt-0.5 block text-[10px] text-muted">{t('Systolic')}</span>
                      </div>
                      <span className="pb-4 text-sm font-bold text-muted" aria-hidden>/</span>
                      <div className="min-w-0 flex-1">
                        <input
                          ref={(el) => { fieldRefs.current.bpDia = el; }}
                          type="number"
                          inputMode="numeric"
                          placeholder="80"
                          aria-label={t('Diastolic blood pressure')}
                          value={bpDiastolic}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={handleFieldKeyDown('bpDia')}
                          onChange={(e) => setBpDiastolic(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                        />
                        <span className="mt-0.5 block text-[10px] text-muted">{t('Diastolic')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Pulse / HR */}
                  <div className={`rounded-xl border p-3 space-y-2 transition-colors ${flagCardClasses(flags.pulse)}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                        <FlatHeartPulseIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('Pulse / HR')}</span>
                        <span className="shrink-0 text-[10px] font-medium text-muted">bpm</span>
                      </div>
                      <FlagBadge flag={flags.pulse} t={t} />
                    </div>
                    <input
                      ref={(el) => { fieldRefs.current.pulse = el; }}
                      type="number"
                      inputMode="numeric"
                      placeholder="76"
                      aria-label={t('Pulse / HR (bpm)')}
                      value={pulseBpm}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('pulse')}
                      onChange={(e) => setPulseBpm(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-surface px-3 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                    />
                    <span className="block text-[10px] text-muted">{t('Normal: 60–100 bpm')}</span>
                  </div>

                  {/* Temperature with °C / °F toggle */}
                  <div className={`rounded-xl border p-3 space-y-2 transition-colors ${flagCardClasses(flags.temp)}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                        <FlatThermometerIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('Temperature')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <FlagBadge flag={flags.temp} t={t} />
                        <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => toggleTempUnit('C')}
                            className={`rounded px-1.5 py-0.5 transition-colors cursor-pointer ${
                              tempUnit === 'C' ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground'
                            }`}
                          >
                            °C
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleTempUnit('F')}
                            className={`rounded px-1.5 py-0.5 transition-colors cursor-pointer ${
                              tempUnit === 'F' ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground'
                            }`}
                          >
                            °F
                          </button>
                        </div>
                      </div>
                    </div>
                    <input
                      ref={(el) => { fieldRefs.current.temp = el; }}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      placeholder={tempUnit === 'F' ? '98.6' : '37.0'}
                      aria-label={t('Temperature')}
                      value={tempInput}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('temp')}
                      onChange={(e) => setTempInput(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-surface px-3 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                    />
                    <span className="block text-[10px] text-muted tabular-nums">
                      {temperatureCNum != null
                        ? tempUnit === 'F'
                          ? `= ${temperatureCNum.toFixed(1)} °C`
                          : `= ${(temperatureCNum * (9 / 5) + 32).toFixed(1)} °F`
                        : tempUnit === 'F'
                          ? t('Normal: 97.7–99.5 °F')
                          : t('Normal: 36.5–37.5 °C')}
                    </span>
                  </div>

                  {/* Oxygen SpO2 */}
                  <div className={`rounded-xl border p-3 space-y-2 transition-colors ${flagCardClasses(flags.spo2)}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                        <FlatSpO2OximeterIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('Oxygen SpO₂')}</span>
                        <span className="shrink-0 text-[10px] font-medium text-muted">%</span>
                      </div>
                      <FlagBadge flag={flags.spo2} t={t} />
                    </div>
                    <input
                      ref={(el) => { fieldRefs.current.spo2 = el; }}
                      type="number"
                      inputMode="numeric"
                      min="50"
                      max="100"
                      placeholder="98"
                      aria-label={t('Oxygen SpO₂ (%)')}
                      value={spo2Percent}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('spo2')}
                      onChange={(e) => setSpo2Percent(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-surface px-3 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                    />
                    <span className="block text-[10px] text-muted">{t('Normal: 95–100%')}</span>
                  </div>

                  {/* Resp. Rate */}
                  <div className={`rounded-xl border p-3 space-y-2 transition-colors ${flagCardClasses(flags.resp)}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                        <FlatLungsRespIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('Resp. Rate')}</span>
                        <span className="shrink-0 text-[10px] font-medium text-muted">/min</span>
                      </div>
                      <FlagBadge flag={flags.resp} t={t} />
                    </div>
                    <input
                      ref={(el) => { fieldRefs.current.resp = el; }}
                      type="number"
                      inputMode="numeric"
                      placeholder="18"
                      aria-label={t('Resp. Rate (/min)')}
                      value={respiratoryRate}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('resp')}
                      onChange={(e) => setRespiratoryRate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-surface px-3 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                    />
                    <span className="block text-[10px] text-muted">{t('Normal: 12–20 /min')}</span>
                  </div>

                  {/* RBS / Blood Sugar */}
                  <div className={`rounded-xl border p-3 space-y-2 transition-colors ${flagCardClasses(flags.rbs)}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                        <FlatBloodDropSugarIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('RBS / Sugar')}</span>
                        <span className="shrink-0 text-[10px] font-medium text-muted">mg/dL</span>
                      </div>
                      <FlagBadge flag={flags.rbs} t={t} />
                    </div>
                    <input
                      ref={(el) => { fieldRefs.current.rbs = el; }}
                      type="number"
                      inputMode="numeric"
                      placeholder="105"
                      aria-label={t('RBS / Sugar (mg/dL)')}
                      value={bloodSugarMgdl}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('rbs')}
                      onChange={(e) => setBloodSugarMgdl(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-surface px-3 text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                    />
                    <span className="block text-[10px] text-muted">{t('Random normal: 70–140')}</span>
                  </div>
                </div>

                {/* Anthropometry & Auto BMI */}
                <div className="rounded-xl border border-border bg-surface-muted/25 p-3.5">
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-foreground">
                    <FlatBodyScaleIcon className="h-4 w-4 shrink-0" />
                    <span>{t('Anthropometry & Auto-Calculated BMI')}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
                    <Input
                      ref={(el) => { fieldRefs.current.weight = el; }}
                      label={t('Weight (kg)')}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      placeholder="65.0"
                      value={weightKg}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('weight')}
                      onChange={(e) => setWeightKg(e.target.value)}
                    />
                    <Input
                      ref={(el) => { fieldRefs.current.height = el; }}
                      label={t('Height (cm)')}
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      placeholder="170"
                      value={heightCm}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('height')}
                      onChange={(e) => setHeightCm(e.target.value)}
                    />
                    <div className="rounded-lg border border-border bg-surface px-3 py-2">
                      <span className="block text-[10px] font-bold uppercase text-muted">{t('Calculated BMI')}</span>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-primary tabular-nums">
                          {computedBmi ? t('{bmi} kg/m²', { bmi: computedBmi }) : '—'}
                        </span>
                        {computedBmi && (() => {
                          const cat = bmiCategory(Number(computedBmi));
                          return (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cat.className}`}>
                              {t(cat.label)}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live NEWS2 Early Warning Score Banner */}
                {(() => {
                  const parsedTempC = tempInput
                    ? tempUnit === 'F'
                      ? Number((((Number(tempInput) - 32) * 5) / 9).toFixed(1))
                      : Number(tempInput)
                    : null;
                  const news2 = computeNews2({
                    respiratoryRate: respiratoryRate ? Number(respiratoryRate) : null,
                    spo2Percent: spo2Percent ? Number(spo2Percent) : null,
                    temperatureC: parsedTempC,
                    bpSystolic: bpSystolic ? Number(bpSystolic) : null,
                    pulseBpm: pulseBpm ? Number(pulseBpm) : null,
                  });
                  if (!news2) return null;
                  const tone =
                    news2.risk === 'HIGH'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                      : news2.risk === 'MEDIUM' || news2.risk === 'LOW_MEDIUM'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                        : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:text-emerald-200';
                  return (
                    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${tone}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-background/80 px-2 py-0.5 font-mono font-black">
                          NEWS2: {news2.score}
                        </span>
                        <span className="font-semibold">{news2.label}</span>
                        {news2.triggered.length > 0 && (
                          <span className="text-[11px] opacity-80">({news2.triggered.join(' · ')})</span>
                        )}
                      </div>
                      {news2.suggestedPriority !== triagePriority && (
                        <Button
                          size="sm"
                          variant="secondary"
                          type="button"
                          onClick={() => setTriagePriority(news2.suggestedPriority)}
                          className="h-7 text-[11px]"
                        >
                          Set {news2.suggestedPriority}
                        </Button>
                      )}
                    </div>
                  );
                })()}

                {/* Priority & Allergies */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">{t('Triage Acuity')}</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {TRIAGE_ACUITY_PILLS.map((lvl) => {
                        const active = triagePriority === lvl.value;
                        return (
                          <button
                            key={lvl.value}
                            type="button"
                            onClick={() => setTriagePriority(lvl.value)}
                            aria-pressed={active}
                            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-all cursor-pointer ${
                              active
                                ? lvl.activeClass
                                : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground'
                            }`}
                          >
                            <span className={`h-2 w-2 shrink-0 rounded-full ${lvl.dot}`} aria-hidden />
                            <span className="truncate">{t(lvl.label)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <FlatAllergyShieldIcon className="h-4 w-4" />
                        {t('Known Allergies')}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAllergies('NKDA');
                          focusField('notes');
                        }}
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                          allergies.trim().toUpperCase() === 'NKDA'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-border bg-surface-muted/50 text-muted-foreground hover:border-primary/40 hover:text-primary'
                        }`}
                      >
                        {t('NKDA (None)')}
                      </button>
                    </div>
                    <Input
                      ref={(el) => { fieldRefs.current.allergies = el; }}
                      placeholder={t('e.g., NKDA, Penicillin, Sulfa...')}
                      value={allergies}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={handleFieldKeyDown('allergies')}
                      onChange={(e) => setAllergies(e.target.value)}
                    />
                  </div>
                </div>

                {/* Pain Score (responsive 6-col on mobile, 11-col on sm+) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <FlatPainGaugeIcon className="h-4 w-4" />
                      {t('Pain Score (0–10)')}
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        Number(painScore) >= 7
                          ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          : Number(painScore) >= 4
                            ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {painScore}/10 · {t(painScoreTier(Number(painScore)))}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11 sm:gap-1">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                      const active = Number(painScore) === n;
                      const activeStyle =
                        n >= 7
                          ? 'border-rose-500 bg-rose-500 text-white'
                          : n >= 4
                            ? 'border-amber-500 bg-amber-500 text-white'
                            : 'border-emerald-600 bg-emerald-600 text-white';
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setPainScore(String(n))}
                          aria-pressed={active}
                          className={`h-9 sm:h-8 rounded-md border text-xs font-bold tabular-nums transition-all cursor-pointer ${
                            active
                              ? activeStyle
                              : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground'
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Nursing Triage Observations */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-foreground">{t('Nursing Triage Observations')}</label>
                    <span className="hidden sm:inline text-[10px] text-muted">{t('Ctrl+Enter to save')}</span>
                  </div>
                  <textarea
                    ref={(el) => { fieldRefs.current.notes = el; }}
                    rows={2}
                    value={triageNotes}
                    onKeyDown={handleFieldKeyDown('notes')}
                    onChange={(e) => setTriageNotes(e.target.value)}
                    placeholder={t('Airway, breathing, consciousness, acute distress notes...')}
                    className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                  />
                </div>

                {/* Sticky-friendly Action Footer */}
                <div className="sticky bottom-0 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-border bg-surface/95 px-4 py-3 sm:px-5 backdrop-blur-sm">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleCallToDoctor}
                    className="gap-1.5 text-xs"
                  >
                    <FlatDoctorDeskIcon className="h-4 w-4" />
                    <span className="hidden sm:inline">{t('Skip / Open Consult EMR')}</span>
                    <span className="sm:hidden">{t('Consult EMR')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <div className="flex flex-1 sm:flex-none flex-wrap items-center justify-end gap-2">
                    {nextWaitingVisit && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={saving}
                        onClick={() => void saveVitals(true)}
                        className="text-xs"
                      >
                        {t('Save & Next ({token})', { token: nextWaitingVisit.tokenDisplay })}
                      </Button>
                    )}
                    <Button type="submit" disabled={saving} className="gap-1.5 flex-1 sm:flex-none">
                      <FlatCheckInIcon className="h-4 w-4" />
                      {saving
                        ? t('Saving Vitals…')
                        : selectedVisit.status === 'WAITING'
                          ? t('Save Vitals & Ready for Doctor')
                          : t('Update Vitals')}
                    </Button>
                  </div>
                </div>
              </motion.form>
            </AnimatePresence>
          )}
        </div>
      </div>
    </OpdPageMotion>
  );
}
