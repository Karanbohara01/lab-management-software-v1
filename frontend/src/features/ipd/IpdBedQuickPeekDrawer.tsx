import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Check,
  Clock,
  CreditCard,
  Pill,
  Printer,
  ShieldAlert,
  Stethoscope,
  Utensils,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/useAuth';
import { ipdApi } from './api';
import { getNews2BadgeStyle } from './IpdVitalsTrendChart';
import type { IpdAdmission, IpdBed, IpdMedicationAdmin, IpdVitalSign } from './types';

interface IpdBedQuickPeekDrawerProps {
  bed: IpdBed | null;
  admission: IpdAdmission | null;
  onClose: () => void;
  onOpenWorkstation: (admissionId: number, tab?: string) => void;
  onTransferBed: (bed: IpdBed) => void;
  onPrintWristband: (bed: IpdBed) => void;
}

const DRAWER_SPRING = { type: 'spring' as const, stiffness: 420, damping: 36, mass: 0.75 };

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const w = 112;
  const h = 28;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 6) + 3;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-28 shrink-0 overflow-visible" aria-hidden>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

export function IpdBedQuickPeekDrawer({
  bed,
  admission,
  onClose,
  onOpenWorkstation,
  onTransferBed,
  onPrintWristband,
}: IpdBedQuickPeekDrawerProps) {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const skipMotion = isTestEnv();

  const admissionId = bed?.currentAdmissionId ?? admission?.id ?? null;
  const [vitals, setVitals] = useState<IpdVitalSign[]>([]);
  const [meds, setMeds] = useState<IpdMedicationAdmin[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [givingMedId, setGivingMedId] = useState<number | null>(null);

  useEffect(() => {
    if (!bed || !admissionId) return;
    let cancelled = false;
    setDetailLoading(true);
    setVitals([]);
    setMeds([]);

    Promise.all([
      ipdApi.vitals.list(admissionId).catch(() => [] as IpdVitalSign[]),
      ipdApi.medications.list(admissionId).catch(() => [] as IpdMedicationAdmin[]),
    ])
      .then(([v, m]) => {
        if (cancelled) return;
        setVitals(v);
        setMeds(m);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bed, admissionId]);

  useEffect(() => {
    if (!bed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bed, onClose]);

  const latestVital = vitals[0] ?? null;
  const pulseTrend = useMemo(
    () =>
      [...vitals]
        .reverse()
        .slice(-10)
        .map((v) => v.pulseBpm)
        .filter((n): n is number => typeof n === 'number'),
    [vitals],
  );

  const scheduledMeds = useMemo(() => meds.filter((m) => m.status === 'SCHEDULED'), [meds]);
  const givenMedsCount = useMemo(() => meds.filter((m) => m.status === 'GIVEN').length, [meds]);

  const handleQuickGiveMed = async (med: IpdMedicationAdmin) => {
    if (givingMedId !== null) return;
    const staffName = user?.fullName || user?.username || 'Nurse';
    const nowIso = new Date().toISOString();

    // Optimistic update for instantaneous bedside feel
    setGivingMedId(med.id);
    setMeds((prev) =>
      prev.map((item) =>
        item.id === med.id
          ? { ...item, status: 'GIVEN', administeredBy: staffName, administeredTime: nowIso }
          : item,
      ),
    );

    try {
      const updated = await ipdApi.medications.administer(med.id, {
        medicationName: med.medicationName,
        dose: med.dose,
        route: med.route,
        frequency: med.frequency,
        status: 'GIVEN',
        administeredBy: staffName,
        notes: med.notes || undefined,
      });
      setMeds((prev) => prev.map((item) => (item.id === med.id ? updated : item)));
      toast.success(t('Marked {name} as given.', { name: med.medicationName }));
    } catch {
      // Revert optimistic update on failure
      setMeds((prev) => prev.map((item) => (item.id === med.id ? med : item)));
      toast.error(t('Could not log medication administration.'));
    } finally {
      setGivingMedId(null);
    }
  };

  const paid = admission ? admission.totalDepositsPaid ?? admission.initialDepositAmount : 0;
  const charges = admission ? admission.runningChargesTotal : 0;
  const discount = admission ? admission.discountAmount ?? 0 : 0;
  const netBalance = Math.max(0, charges - discount - paid);
  const coveragePct = charges > 0 ? Math.min(100, Math.round(((paid + discount) / charges) * 100)) : 100;

  return (
    <AnimatePresence>
      {bed && admissionId && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={t('Bed Quick-Peek')}>
          {/* Backdrop */}
          <motion.button
            type="button"
            aria-label={t('Close quick peek')}
            initial={skipMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={skipMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[2px] cursor-default"
          />

          {/* Slide-Over Panel */}
          <motion.aside
            initial={skipMotion ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={skipMotion ? undefined : { x: '100%' }}
            transition={DRAWER_SPRING}
            className="relative z-10 flex h-full w-full max-w-[460px] flex-col border-l border-border bg-surface shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-foreground tabular-nums">
                    {bed.wardName} · {bed.bedNumber}
                  </span>
                  {admission?.triageLevel === 'CRITICAL' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      {t('Critical')}
                    </span>
                  )}
                  {admission?.triageLevel === 'URGENT' && (
                    <span className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                      {t('Urgent')}
                    </span>
                  )}
                  {admission && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground tabular-nums">
                      <Clock className="h-3 w-3" />
                      {t('Day {count}', { count: Math.max(1, admission.losDays) })}
                    </span>
                  )}
                </div>

                <h2 className="mt-2 truncate text-base font-semibold tracking-tight text-foreground">
                  {bed.patientName || admission?.patientName}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground font-mono">
                  {admission?.admissionNumber || `ADM-${admissionId}`}
                  {bed.patientMrn ? ` · ${bed.patientMrn}` : ''}
                  {bed.patientAgeGender ? ` · ${bed.patientAgeGender}` : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
                aria-label={t('Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Clinical Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Clinical Safety & Diagnosis Card */}
              <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                      {t('Admitting Diagnosis')}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {admission?.admittingDiagnosis || t('Not documented yet')}
                    </p>
                  </div>
                  {(admission?.attendingDoctorName || bed.admittingDoctorName) && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-muted-foreground shrink-0">
                      <Stethoscope className="h-3 w-3 text-primary" />
                      <span className="max-w-[130px] truncate">
                        {admission?.attendingDoctorName || bed.admittingDoctorName}
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/70">
                  {admission?.allergies ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      {t('Allergy')}: {admission.allergies}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
                      {t('Allergies: NKDA / None recorded')}
                    </span>
                  )}

                  {admission?.codeStatus && admission.codeStatus !== 'FULL_CODE' && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldAlert className="h-3 w-3" />
                      {admission.codeStatus.replace(/_/g, ' ')}
                    </span>
                  )}

                  {admission?.dietOrder && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-foreground">
                      <Utensils className="h-3 w-3 text-muted-foreground" />
                      {admission.dietOrder}
                    </span>
                  )}
                </div>
              </div>

              {/* Latest Vitals & NEWS2 Telemetry */}
              <div className="rounded-xl border border-border bg-surface p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    <span className="text-xs font-semibold text-foreground">{t('Latest Vitals & NEWS2')}</span>
                  </div>
                  {latestVital ? (
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums',
                        getNews2BadgeStyle(latestVital.news2Risk),
                      )}
                    >
                      NEWS2 {latestVital.news2Score} · {latestVital.news2Risk.replace('_', '-')}
                    </span>
                  ) : !detailLoading ? (
                    <button
                      type="button"
                      onClick={() => onOpenWorkstation(admissionId, 'VITALS')}
                      className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      + {t('Record first vitals')}
                    </button>
                  ) : null}
                </div>

                {detailLoading ? (
                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="h-12 animate-pulse rounded-lg bg-surface-muted" />
                    ))}
                  </div>
                ) : latestVital ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 tabular-nums">
                      {[
                        { label: t('Temp'), value: latestVital.temperatureC != null ? `${latestVital.temperatureC}°C` : '—' },
                        { label: t('Pulse'), value: latestVital.pulseBpm != null ? `${latestVital.pulseBpm} bpm` : '—' },
                        { label: 'SpO₂', value: latestVital.spo2Percent != null ? `${latestVital.spo2Percent}%` : '—', highlight: (latestVital.spo2Percent ?? 100) < 94 },
                        {
                          label: 'BP',
                          value:
                            latestVital.bpSystolic != null
                              ? `${latestVital.bpSystolic}/${latestVital.bpDiastolic ?? '—'}`
                              : '—',
                        },
                        { label: t('Resp'), value: latestVital.respiratoryRate != null ? `${latestVital.respiratoryRate}/m` : '—' },
                        { label: 'GCS', value: latestVital.gcsScore != null ? `${latestVital.gcsScore}/15` : '15/15' },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className={cn(
                            'rounded-lg border px-2.5 py-1.5',
                            item.highlight
                              ? 'border-rose-500/35 bg-rose-500/8'
                              : 'border-border/70 bg-surface-muted/40',
                          )}
                        >
                          <span className="block text-[10px] text-muted-foreground">{item.label}</span>
                          <span
                            className={cn(
                              'text-xs font-semibold',
                              item.highlight ? 'text-rose-700 dark:text-rose-300' : 'text-foreground',
                            )}
                          >
                            {item.value}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                      <span>
                        {t('Logged')} {new Date(latestVital.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {latestVital.recordedBy}
                      </span>
                      <MiniSparkline values={pulseTrend} color="currentColor" />
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground py-2">
                    {t('No bedside vitals recorded yet for this admission.')}
                  </p>
                )}
              </div>

              {/* Pending eMAR Doses (1-Tap Bedside Sign-Off) */}
              <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Pill className="h-4 w-4 text-primary" />
                    <span className="text-xs font-semibold text-foreground">{t('Bedside eMAR Queue')}</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {scheduledMeds.length} {t('due')} · {givenMedsCount} {t('given')}
                  </span>
                </div>

                {detailLoading ? (
                  <div className="space-y-2">
                    <div className="h-11 animate-pulse rounded-lg bg-surface-muted" />
                    <div className="h-11 animate-pulse rounded-lg bg-surface-muted" />
                  </div>
                ) : scheduledMeds.length === 0 ? (
                  <div className="flex items-center justify-between py-1.5 text-xs text-muted-foreground">
                    <span>{t('No pending scheduled doses.')}</span>
                    <button
                      type="button"
                      onClick={() => onOpenWorkstation(admissionId, 'MAR')}
                      className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      {t('Open eMAR')}
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-border/60">
                    {scheduledMeds.slice(0, 4).map((med) => (
                      <div key={med.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">{med.medicationName}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {med.dose} · {med.route.replace(/_/g, ' ')} · {med.frequency}
                            {med.scheduledTime
                              ? ` · ${new Date(med.scheduledTime).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={givingMedId === med.id}
                          onClick={() => void handleQuickGiveMed(med)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white dark:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" />
                          {t('Give')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Financial Folio Summary */}
              {admission && (
                <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-primary" />
                      <span className="text-xs font-semibold text-foreground">{t('Inpatient Folio')}</span>
                    </div>
                    <span
                      className={cn(
                        'text-xs font-semibold tabular-nums',
                        netBalance > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300',
                      )}
                    >
                      {netBalance > 0
                        ? `${t('Due')}: NPR ${netBalance.toLocaleString()}`
                        : t('Cleared / Credit')}
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${coveragePct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                    <span>
                      {t('Charges')}: <strong className="text-foreground">NPR {charges.toLocaleString()}</strong>
                    </span>
                    <span>
                      {t('Deposits')}: <strong className="text-foreground">NPR {paid.toLocaleString()}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Bedside Action Footer */}
            <div className="border-t border-border bg-surface-muted/30 px-5 py-3.5 space-y-2">
              <button
                type="button"
                onClick={() => onOpenWorkstation(admissionId)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-colors cursor-pointer"
              >
                {t('Open Inpatient Workstation')}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenWorkstation(admissionId, 'VITALS')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-[11px] font-medium text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  {t('Vitals')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTransferBed(bed);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-[11px] font-medium text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 text-muted-foreground" />
                  {t('Transfer')}
                </button>
                <button
                  type="button"
                  onClick={() => onPrintWristband(bed)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-[11px] font-medium text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                  {t('Wristband')}
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
