import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CheckCircle2, Clock, LayoutGrid, List, Pill, Plus, Slash } from 'lucide-react';
import { cn } from '@/lib/cn';
import { isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS } from '../ui';
import type { IpdMedicationAdmin, MedicationAdminRequest, MedicationRoute, MedicationFrequency } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export type MedicationAdminStatus = 'GIVEN' | 'WITHHELD' | 'REFUSED';

export interface MedicationAdminPanelProps {
  medications: IpdMedicationAdmin[];
  onSchedule: () => void;
  onAdminister: (mar: IpdMedicationAdmin, status: MedicationAdminStatus) => void;
}

type ShiftSlot = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

const PILL_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };

const SHIFT_SLOTS: Array<{ id: ShiftSlot; label: string; window: string }> = [
  { id: 'MORNING', label: 'Morning', window: '06:00–12:00' },
  { id: 'AFTERNOON', label: 'Afternoon', window: '12:00–17:00' },
  { id: 'EVENING', label: 'Evening', window: '17:00–21:00' },
  { id: 'NIGHT', label: 'Night', window: '21:00–06:00' },
];

function inferShiftSlot(mar: IpdMedicationAdmin): ShiftSlot {
  const ts = mar.scheduledTime || mar.administeredTime;
  if (ts) {
    const h = new Date(ts).getHours();
    if (h >= 6 && h < 12) return 'MORNING';
    if (h >= 12 && h < 17) return 'AFTERNOON';
    if (h >= 17 && h < 21) return 'EVENING';
    return 'NIGHT';
  }
  return 'MORNING';
}

function isOverdue(mar: IpdMedicationAdmin): boolean {
  if (mar.status !== 'SCHEDULED' || !mar.scheduledTime) return false;
  return new Date(mar.scheduledTime).getTime() < Date.now();
}

/** TAB 3: Electronic Medication Administration Record with 24-hour Shift Matrix & Mobile Cards. */
export function MedicationAdminPanel({ medications, onSchedule, onAdminister }: MedicationAdminPanelProps) {
  const t = useT();
  const skipMotion = isTestEnv();
  const [view, setView] = useState<'MATRIX' | 'LIST'>('MATRIX');

  const counts = useMemo(() => {
    const pending = medications.filter((m) => m.status === 'SCHEDULED').length;
    const given = medications.filter((m) => m.status === 'GIVEN').length;
    const held = medications.filter((m) => m.status === 'WITHHELD' || m.status === 'REFUSED' || m.status === 'MISSED').length;
    const overdue = medications.filter(isOverdue).length;
    return { total: medications.length, pending, given, held, overdue };
  }, [medications]);

  return (
    <div className="space-y-5">
      {/* Header + Animated View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Electronic Medication Administration Record (eMAR)')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('24-hour shift timeline & bedside nurse sign-off for IV, IM, and oral orders')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden md:inline-flex items-center rounded-lg border border-border bg-surface-muted/70 p-0.5">
            {(
              [
                { id: 'MATRIX' as const, label: t('Shift Matrix'), icon: LayoutGrid },
                { id: 'LIST' as const, label: t('Table'), icon: List },
              ]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = view === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setView(opt.id)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                    active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {active &&
                    (skipMotion ? (
                      <span className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs" />
                    ) : (
                      <motion.span
                        layoutId="ipd-emar-view-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs"
                      />
                    ))}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onSchedule}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('Schedule Medication')}
          </button>
        </div>
      </div>

      {/* Compact Shift Compliance Strip */}
      {medications.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
          <div className="rounded-xl border border-border bg-surface px-3.5 py-2.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground block">
              {t('Total Doses')}
            </span>
            <span className="text-lg font-semibold text-foreground">{counts.total}</span>
          </div>
          <div
            className={cn(
              'rounded-xl border border-t-2 bg-surface px-3.5 py-2.5',
              counts.overdue > 0 ? 'border-border border-t-rose-600' : 'border-border border-t-amber-500',
            )}
          >
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground block">
              {t('Pending / Due')}
            </span>
            <span className="text-lg font-semibold text-foreground">
              {counts.pending}
              {counts.overdue > 0 && (
                <span className="ml-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  ({counts.overdue} {t('overdue')})
                </span>
              )}
            </span>
          </div>
          <div className="rounded-xl border border-border border-t-2 border-t-emerald-500 bg-surface px-3.5 py-2.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground block">
              {t('Administered')}
            </span>
            <span className="text-lg font-semibold text-emerald-700 dark:text-emerald-400">{counts.given}</span>
          </div>
          <div className="rounded-xl border border-border bg-surface px-3.5 py-2.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground block">
              {t('Withheld / Refused')}
            </span>
            <span className="text-lg font-semibold text-muted-foreground">{counts.held}</span>
          </div>
        </div>
      )}

      {medications.length === 0 ? (
        <div className="p-12 bg-surface rounded-xl border border-border text-center text-muted-foreground">
          <Pill className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
          <p className="font-semibold text-xs text-foreground">{t('No medications scheduled in eMAR.')}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {t('Press M or click Schedule Medication to add inpatient IV, IM, or oral orders.')}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Native Touch Cards (< md) */}
          <div className="md:hidden space-y-2.5">
            {medications.map((mar) => {
              const overdue = isOverdue(mar);
              return (
                <div
                  key={mar.id}
                  className={cn(
                    'relative overflow-hidden rounded-xl border bg-surface p-3.5 pl-4 space-y-2.5',
                    overdue ? 'border-rose-500/45' : 'border-border',
                  )}
                >
                  <span
                    className={cn(
                      'absolute inset-y-0 left-0 w-[3px]',
                      mar.status === 'GIVEN'
                        ? 'bg-emerald-500'
                        : overdue
                        ? 'bg-rose-600'
                        : mar.status === 'SCHEDULED'
                        ? 'bg-primary'
                        : 'bg-amber-500',
                    )}
                    aria-hidden
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground uppercase truncate">{mar.medicationName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {mar.dose} · {mar.route.replace(/_/g, ' ')} · {mar.frequency}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0',
                        mar.status === 'GIVEN'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : overdue
                          ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          : mar.status === 'SCHEDULED'
                          ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          : 'bg-surface-muted text-muted-foreground',
                      )}
                    >
                      {overdue ? t('Overdue') : mar.status}
                    </span>
                  </div>

                  {mar.status === 'SCHEDULED' ? (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onAdminister(mar, 'GIVEN')}
                        className="col-span-2 h-8 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold active:scale-[0.98]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t('Give Dose')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdminister(mar, 'WITHHELD')}
                        className="h-8 rounded-lg border border-border bg-surface-muted/60 text-foreground text-xs font-medium active:scale-[0.98]"
                      >
                        {t('Hold')}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      {mar.administeredBy || t('Logged')}
                      {mar.administeredTime
                        ? ` · ${new Date(mar.administeredTime).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop 24-Hour Shift Matrix View */}
          {view === 'MATRIX' ? (
            <div className="hidden md:block bg-surface rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-muted/50 border-b border-border text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="py-2.5 px-4 w-[260px]">{t('Medication Order')}</th>
                      {SHIFT_SLOTS.map((slot) => (
                        <th key={slot.id} className="py-2.5 px-3 text-center border-l border-border/60">
                          <span className="block text-foreground">{t(slot.label)}</span>
                          <span className="font-mono text-[9px] font-normal text-muted-foreground">{slot.window}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {medications.map((mar) => {
                      const slotId = inferShiftSlot(mar);
                      const overdue = isOverdue(mar);
                      return (
                        <tr key={mar.id} className="hover:bg-surface-muted/30 transition-colors">
                          <td className="py-3 px-4 align-top">
                            <span className="font-semibold text-foreground block uppercase">{mar.medicationName}</span>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] text-muted-foreground">
                              <span className="font-medium text-foreground/85">{mar.dose}</span>
                              <span>·</span>
                              <span className="px-1.5 py-0.2 rounded bg-surface-muted border border-border text-[10px] font-medium">
                                {mar.route.replace(/_/g, ' ')}
                              </span>
                              <span>·</span>
                              <span className="font-mono font-semibold">{mar.frequency}</span>
                            </div>
                          </td>

                          {SHIFT_SLOTS.map((slot) => {
                            if (slot.id !== slotId) {
                              return (
                                <td
                                  key={slot.id}
                                  className="py-3 px-3 border-l border-border/60 text-center text-muted-foreground/30"
                                >
                                  —
                                </td>
                              );
                            }

                            return (
                              <td key={slot.id} className="py-2.5 px-3 border-l border-border/60 align-middle">
                                {mar.status === 'SCHEDULED' ? (
                                  <div
                                    className={cn(
                                      'rounded-lg border p-2 space-y-1.5',
                                      overdue
                                        ? 'border-rose-500/40 bg-rose-500/[0.06]'
                                        : 'border-border bg-surface-muted/35',
                                    )}
                                  >
                                    <div className="flex items-center justify-between text-[10px] tabular-nums">
                                      <span className="inline-flex items-center gap-1 font-mono text-muted-foreground">
                                        <Clock className="h-3 w-3" />
                                        {mar.scheduledTime
                                          ? new Date(mar.scheduledTime).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                            })
                                          : t('Due')}
                                      </span>
                                      {overdue && (
                                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                                          {t('Overdue')}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => onAdminister(mar, 'GIVEN')}
                                        className="flex-1 h-6 inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                      >
                                        <Check className="h-3 w-3" />
                                        {t('Give')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onAdminister(mar, 'WITHHELD')}
                                        title={t('Withhold dose')}
                                        className="h-6 px-1.5 rounded-md border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground text-[10px] font-medium cursor-pointer"
                                      >
                                        {t('Hold')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onAdminister(mar, 'REFUSED')}
                                        title={t('Patient refused')}
                                        className="h-6 w-6 inline-flex items-center justify-center rounded-md border border-border bg-surface hover:bg-rose-500/10 text-muted-foreground hover:text-rose-600 cursor-pointer"
                                      >
                                        <Slash className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                ) : mar.status === 'GIVEN' ? (
                                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-2.5 py-2 text-left">
                                    <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                      <span>{t('Given')}</span>
                                      <span className="ml-auto font-mono text-[10px] tabular-nums">
                                        {mar.administeredTime
                                          ? new Date(mar.administeredTime).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                            })
                                          : ''}
                                      </span>
                                    </div>
                                    {mar.administeredBy && (
                                      <p className="mt-0.5 text-[10px] text-muted-foreground truncate">
                                        {mar.administeredBy}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <div className="rounded-lg border border-border bg-surface-muted/50 px-2.5 py-2 text-left">
                                    <span className="text-[11px] font-semibold text-muted-foreground block">
                                      {mar.status}
                                    </span>
                                    {mar.administeredBy && (
                                      <span className="text-[10px] text-muted-foreground truncate block">
                                        {mar.administeredBy}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Desktop Traditional Table View */
            <div className="hidden md:block bg-surface rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-muted/50 border-b border-border text-muted-foreground font-semibold uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 px-4">{t('Medication & Dose')}</th>
                      <th className="py-2.5 px-3">{t('Route')}</th>
                      <th className="py-2.5 px-3">{t('Frequency')}</th>
                      <th className="py-2.5 px-3">{t('Scheduled Time')}</th>
                      <th className="py-2.5 px-3">{t('Status')}</th>
                      <th className="py-2.5 px-3">{t('Administered By / Time')}</th>
                      <th className="py-2.5 px-4 text-right">{t('Nurse Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {medications.map((mar) => (
                      <tr key={mar.id} className="hover:bg-surface-muted/40 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-semibold text-foreground block uppercase">{mar.medicationName}</span>
                          <span className="text-[11px] text-muted-foreground">{mar.dose}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-surface-muted border border-border text-foreground">
                            {mar.route.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-foreground/90">{mar.frequency}</td>
                        <td className="py-3 px-3 font-mono text-foreground tabular-nums">
                          {mar.scheduledTime
                            ? new Date(mar.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '--'}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                              mar.status === 'GIVEN'
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : mar.status === 'SCHEDULED'
                                ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
                            )}
                          >
                            {mar.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-[11px]">
                          {mar.administeredBy ? (
                            <span>
                              {mar.administeredBy} {t('at')}{' '}
                              {mar.administeredTime ? new Date(mar.administeredTime).toLocaleTimeString() : ''}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/70">{t('Pending dose')}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {mar.status === 'SCHEDULED' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onAdminister(mar, 'GIVEN')}
                                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer inline-flex items-center gap-1"
                              >
                                <Check className="h-3 w-3" /> {t('Give')}
                              </button>
                              <button
                                type="button"
                                onClick={() => onAdminister(mar, 'WITHHELD')}
                                className="px-2 py-1 rounded-md border border-border bg-surface hover:bg-surface-muted text-foreground font-medium text-[11px] cursor-pointer"
                              >
                                {t('Withhold')}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center justify-end gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" /> {t('Logged')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** The "Schedule Inpatient Medication (eMAR)" dialog. */
export function ScheduleMedicationDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<MedicationAdminRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Schedule Inpatient Medication (eMAR)')} maxWidth="max-w-md" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('Medication Name')} *</label>
          <input
            type="text"
            required
            placeholder={t('e.g. Inj. Ceftriaxone')}
            value={form.medicationName}
            onChange={(e) => onChange({ ...form, medicationName: e.target.value })}
            className={IPD_INPUT_CLASS}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Dose')} *</label>
            <input
              type="text"
              required
              placeholder={t('e.g. 1g')}
              value={form.dose}
              onChange={(e) => onChange({ ...form, dose: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Route')}</label>
            <select
              value={form.route}
              onChange={(e) => onChange({ ...form, route: e.target.value as MedicationRoute })}
              className={IPD_SELECT_CLASS}
            >
              <option value="IV_BOLUS">{t('IV Bolus')}</option>
              <option value="IV_INFUSION">{t('IV Infusion')}</option>
              <option value="ORAL">{t('Oral')}</option>
              <option value="IM">IM</option>
              <option value="SC">SC</option>
              <option value="NEBULIZATION">{t('Nebulization')}</option>
              <option value="TOPICAL">{t('Topical')}</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('Frequency')}</label>
          <select
            value={form.frequency}
            onChange={(e) => onChange({ ...form, frequency: e.target.value as MedicationFrequency })}
            className={IPD_SELECT_CLASS}
          >
            <option value="OD">{t('OD (Once daily)')}</option>
            <option value="BD">{t('BD (Twice daily)')}</option>
            <option value="TDS">{t('TDS (Three times daily)')}</option>
            <option value="QID">{t('QID (Four times daily)')}</option>
            <option value="SOS">{t('SOS (As needed)')}</option>
            <option value="STAT">{t('STAT (Immediately)')}</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('Administration Notes')}</label>
          <input
            type="text"
            placeholder={t('e.g. Slow IV over 10 mins after sensitivity test')}
            value={form.notes || ''}
            onChange={(e) => onChange({ ...form, notes: e.target.value })}
            className={IPD_INPUT_CLASS}
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-medium cursor-pointer"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer"
          >
            {t('Schedule Dose')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
