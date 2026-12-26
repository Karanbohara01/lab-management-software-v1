import type React from 'react';
import { Activity, AlertTriangle, Clock, Droplets, Plus, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { IpdVitalsTrendChart, calculateLiveNews2, getNews2BadgeStyle } from '../IpdVitalsTrendChart';
import { IPD_INPUT_CLASS } from '../ui';
import type { IpdVitalSign, VitalSignRequest } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface VitalsPanelProps {
  vitals: IpdVitalSign[];
  onRecord: () => void;
}

/** TAB 1: Multi-vital trend monitor, cumulative fluid balance bar, and structured observation cards. */
export function VitalsPanel({ vitals, onRecord }: VitalsPanelProps) {
  const t = useT();

  const totalIv = vitals.reduce((acc, v) => acc + (v.ivIntakeMl ?? 0), 0);
  const totalOral = vitals.reduce((acc, v) => acc + (v.oralIntakeMl ?? 0), 0);
  const totalIn = totalIv + totalOral;
  const totalUrine = vitals.reduce((acc, v) => acc + (v.urineOutputMl ?? 0), 0);
  const totalDrain = vitals.reduce((acc, v) => acc + (v.drainOutputMl ?? 0), 0);
  const totalOut = totalUrine + totalDrain;
  const netFluid = totalIn - totalOut;
  const fluidTotalVolume = Math.max(totalIn + totalOut, 1);
  const intakeSharePct = Math.round((totalIn / fluidTotalVolume) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Vitals Observations, NEWS2 & Fluid Balance')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Automated Royal College of Physicians NEWS2 early warning scoring & intake/output tracking')}
          </p>
        </div>
        <button
          type="button"
          onClick={onRecord}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('Record Vitals & Fluids')}
        </button>
      </div>

      <IpdVitalsTrendChart vitals={vitals} />

      {/* Cumulative Fluid Balance Summary Bar */}
      {vitals.length > 0 && (totalIn > 0 || totalOut > 0) && (
        <div className="rounded-xl border border-border bg-surface px-4 py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Droplets className="h-4 w-4 text-sky-500" />
              <span>{t('Cumulative Fluid Intake / Output')}</span>
            </div>
            <div className="flex items-center gap-4 tabular-nums">
              <span className="text-muted-foreground">
                {t('In')}: <strong className="text-foreground">{totalIn.toLocaleString()} mL</strong>{' '}
                <span className="text-[11px]">(IV {totalIv} · Oral {totalOral})</span>
              </span>
              <span className="text-muted-foreground">
                {t('Out')}: <strong className="text-foreground">{totalOut.toLocaleString()} mL</strong>
              </span>
              <span
                className={cn(
                  'rounded-md border px-2 py-0.5 font-mono font-semibold',
                  Math.abs(netFluid) > 1500
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-border bg-surface-muted text-foreground',
                )}
              >
                {t('Net')} {netFluid > 0 ? `+${netFluid}` : netFluid} mL
              </span>
            </div>
          </div>

          <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="bg-sky-500 transition-all duration-300"
              style={{ width: `${intakeSharePct}%` }}
              title={`${t('Intake')}: ${totalIn} mL`}
            />
            <div
              className="bg-amber-500/80 transition-all duration-300"
              style={{ width: `${100 - intakeSharePct}%` }}
              title={`${t('Output')}: ${totalOut} mL`}
            />
          </div>
        </div>
      )}

      {vitals.length === 0 ? (
        <div className="p-12 bg-surface rounded-xl border border-border text-center text-muted-foreground">
          <Activity className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
          <p className="font-semibold text-xs text-foreground">{t('No vitals logged yet for this admission.')}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {t('Press V or click Record Vitals to log the baseline observation set.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {vitals.map((v) => {
            const highRisk = v.isAbnormal || v.news2Risk === 'HIGH' || v.news2Risk === 'MEDIUM';
            return (
              <div
                key={v.id}
                className={cn(
                  'relative overflow-hidden bg-surface rounded-xl border p-4 pl-5 space-y-3 transition-colors',
                  highRisk ? 'border-rose-500/40' : 'border-border',
                )}
              >
                <span
                  className={cn(
                    'absolute inset-y-0 left-0 w-[3px]',
                    v.news2Risk === 'HIGH'
                      ? 'bg-rose-600'
                      : v.news2Risk === 'MEDIUM'
                      ? 'bg-amber-500'
                      : 'bg-primary/60',
                  )}
                  aria-hidden
                />

                <div className="flex items-center justify-between border-b border-border/70 pb-2 gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                    <Clock className="h-3 w-3" />
                    <span>{new Date(v.recordedAt).toLocaleString()}</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums',
                      getNews2BadgeStyle(v.news2Risk),
                    )}
                  >
                    NEWS2 {v.news2Score}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                  <div className="p-2 rounded-lg bg-surface-muted/50 border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t('Temp')}</span>
                    <strong className="text-xs font-semibold text-foreground">{v.temperatureC ?? '--'} °C</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-surface-muted/50 border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t('Pulse')}</span>
                    <strong className="text-xs font-semibold text-foreground">{v.pulseBpm ?? '--'} bpm</strong>
                  </div>
                  <div
                    className={cn(
                      'p-2 rounded-lg border',
                      (v.spo2Percent ?? 100) < 94
                        ? 'bg-rose-500/10 border-rose-500/30'
                        : 'bg-surface-muted/50 border-border/60',
                    )}
                  >
                    <span className="text-[10px] text-muted-foreground block">SpO₂</span>
                    <strong
                      className={cn(
                        'text-xs font-semibold',
                        (v.spo2Percent ?? 100) < 94 ? 'text-rose-700 dark:text-rose-300' : 'text-foreground',
                      )}
                    >
                      {v.spo2Percent ?? '--'} %
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-surface-muted/50 border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">BP</span>
                    <strong className="text-xs font-semibold text-foreground">
                      {v.bpSystolic ?? '--'}/{v.bpDiastolic ?? '--'}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-surface-muted/50 border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t('Resp')}</span>
                    <strong className="text-xs font-semibold text-foreground">{v.respiratoryRate ?? '--'} /m</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-surface-muted/50 border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t('Glucose')}</span>
                    <strong className="text-xs font-semibold text-foreground">{v.bloodGlucoseMgdl ?? '--'}</strong>
                  </div>
                </div>

                <div className="px-2.5 py-1.5 rounded-lg bg-surface-muted/40 border border-border/70 text-[11px] flex items-center justify-between tabular-nums text-muted-foreground">
                  <span>
                    {t('In:')} <strong className="text-foreground">{(v.ivIntakeMl ?? 0) + (v.oralIntakeMl ?? 0)} mL</strong>
                  </span>
                  <span>
                    {t('Out:')} <strong className="text-foreground">{(v.urineOutputMl ?? 0) + (v.drainOutputMl ?? 0)} mL</strong>
                  </span>
                  <span>
                    GCS <strong className="text-foreground">{v.gcsScore ?? 15}</strong> · {t('Pain')}{' '}
                    <strong className="text-foreground">{v.painScore ?? 0}/10</strong>
                  </span>
                </div>

                <div className="text-[10px] text-muted-foreground text-right">
                  {t('Logged by:')} <strong className="text-foreground/85">{v.recordedBy}</strong>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * An emptied numeric field reads back as `undefined` — "not recorded" — never as `0`.
 */
function numberOrUndefined(raw: string): number | undefined {
  return raw === '' ? undefined : Number(raw);
}

/** Enter-to-next-field keyboard handler for rapid bedside vitals rounds. */
function handleEnterAdvance(e: React.KeyboardEvent<HTMLFormElement>) {
  if (e.key !== 'Enter') return;
  const target = e.target as HTMLElement | null;
  if (!target || target.tagName !== 'INPUT') return;
  const inputs = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>('input:not([disabled])'));
  const idx = inputs.indexOf(target as HTMLInputElement);
  if (idx >= 0 && idx < inputs.length - 1) {
    e.preventDefault();
    inputs[idx + 1]?.focus();
    inputs[idx + 1]?.select();
  }
}

/** The "Record Vitals & Fluid Intake/Output" dialog with real-time NEWS2 preview & Enter-to-next flow. */
export function RecordVitalsDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<VitalSignRequest>) {
  const t = useT();
  const liveNews2 = calculateLiveNews2(form);

  return (
    <WorkspaceModal title={t('Record Vitals & Fluid Intake/Output')} maxWidth="max-w-xl" onClose={onClose}>
      <form onSubmit={onSubmit} onKeyDown={handleEnterAdvance} className="space-y-4 text-xs">
        {/* Real-Time RCP NEWS2 Preview Bar */}
        <div
          className={cn(
            'rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors',
            liveNews2.risk === 'HIGH'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
              : liveNews2.risk === 'MEDIUM'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : liveNews2.risk === 'LOW_MEDIUM'
              ? 'border-amber-500/30 bg-amber-500/8 text-amber-900 dark:text-amber-200'
              : 'border-border bg-surface-muted/50 text-foreground',
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {liveNews2.risk === 'HIGH' || liveNews2.risk === 'MEDIUM' ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold">
                {t('Live NEWS2 Preview')}: <span className="tabular-nums">{liveNews2.score}</span> ({liveNews2.risk.replace('_', '-')})
              </p>
              <p className="text-[10px] opacity-85 truncate">{liveNews2.guidance}</p>
            </div>
          </div>
          <span
            className={cn(
              'px-2.5 py-1 rounded-full text-[11px] font-bold border tabular-nums shrink-0',
              getNews2BadgeStyle(liveNews2.risk),
            )}
          >
            {liveNews2.score}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Temperature (°C)')}</label>
            <input
              type="number"
              step="0.1"
              value={form.temperatureC ?? ''}
              onChange={(e) => onChange({ ...form, temperatureC: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Pulse (bpm)')}</label>
            <input
              type="number"
              value={form.pulseBpm ?? ''}
              onChange={(e) => onChange({ ...form, pulseBpm: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('SpO₂ (%)')}</label>
            <input
              type="number"
              value={form.spo2Percent ?? ''}
              onChange={(e) => onChange({ ...form, spo2Percent: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('BP Systolic')}</label>
            <input
              type="number"
              value={form.bpSystolic ?? ''}
              onChange={(e) => onChange({ ...form, bpSystolic: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('BP Diastolic')}</label>
            <input
              type="number"
              value={form.bpDiastolic ?? ''}
              onChange={(e) => onChange({ ...form, bpDiastolic: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Resp. Rate (/m)')}</label>
            <input
              type="number"
              value={form.respiratoryRate ?? ''}
              onChange={(e) => onChange({ ...form, respiratoryRate: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-surface-muted/60 rounded-xl border border-border">
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('IV In (mL)')}</label>
            <input
              type="number"
              value={form.ivIntakeMl ?? ''}
              onChange={(e) => onChange({ ...form, ivIntakeMl: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Oral In (mL)')}</label>
            <input
              type="number"
              value={form.oralIntakeMl ?? ''}
              onChange={(e) => onChange({ ...form, oralIntakeMl: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Urine Out (mL)')}</label>
            <input
              type="number"
              value={form.urineOutputMl ?? ''}
              onChange={(e) => onChange({ ...form, urineOutputMl: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('GCS (3-15)')}</label>
            <input
              type="number"
              min="3"
              max="15"
              value={form.gcsScore ?? ''}
              onChange={(e) => onChange({ ...form, gcsScore: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
          <span className="text-[11px] text-muted-foreground hidden sm:inline">
            {t('Tip: press Enter to jump to the next vital field')}
          </span>
          <div className="flex items-center gap-2 ml-auto">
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
              {t('Save Vitals')}
            </button>
          </div>
        </div>
      </form>
    </WorkspaceModal>
  );
}
