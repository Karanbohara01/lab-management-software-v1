import { FaHeartPulse, FaPlus, FaClock } from 'react-icons/fa6';
import { useT } from '@/i18n';
import { IpdVitalsTrendChart, getNews2BadgeStyle } from '../IpdVitalsTrendChart';
import { IPD_INPUT_CLASS } from '../ui';
import type { IpdVitalSign, VitalSignRequest } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface VitalsPanelProps {
  vitals: IpdVitalSign[];
  onRecord: () => void;
}

/** TAB 1: vitals observations with the NEWS2 trend chart and per-observation fluid balance cards. */
export function VitalsPanel({ vitals, onRecord }: VitalsPanelProps) {
  const t = useT();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t('Vitals Observations, NEWS2 & Fluid Balance')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Automated Royal College of Physicians NEWS2 early warning scoring & intake/output tracking')}
          </p>
        </div>
        <button
          onClick={onRecord}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <FaPlus />
          {t('Record Vitals & Fluids')}
        </button>
      </div>

      <IpdVitalsTrendChart vitals={vitals} />

      {vitals.length === 0 ? (
        <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
          <FaHeartPulse className="text-3xl text-border mx-auto mb-2" />
          <p className="font-semibold text-xs">{t('No vitals logged yet for this admission.')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vitals.map((v) => (
            <div
              key={v.id}
              className={`bg-surface rounded-xl border p-4 shadow-xs space-y-3 ${
                v.isAbnormal ? 'border-rose-400 dark:border-rose-700 bg-rose-50/20 dark:bg-rose-950/20' : 'border-border'
              }`}
            >
              <div className="flex items-center justify-between border-b border-border/70 pb-2 gap-2">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FaClock className="text-[10px]" />
                  <span>{new Date(v.recordedAt).toLocaleString()}</span>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${getNews2BadgeStyle(v.news2Risk)}`}>
                  NEWS2: {v.news2Score}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                  <span className="text-[10px] text-muted-foreground block">{t('Temp')}</span>
                  <strong className="text-sm font-bold text-foreground">{v.temperatureC ?? '--'} °C</strong>
                </div>
                <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                  <span className="text-[10px] text-muted-foreground block">{t('Pulse')}</span>
                  <strong className="text-sm font-bold text-foreground">{v.pulseBpm ?? '--'} bpm</strong>
                </div>
                <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                  <span className="text-[10px] text-muted-foreground block">SpO₂</span>
                  <strong className="text-sm font-bold text-teal-700 dark:text-teal-300">
                    {v.spo2Percent ?? '--'} %
                  </strong>
                </div>
                <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                  <span className="text-[10px] text-muted-foreground block">BP</span>
                  <strong className="text-sm font-bold text-foreground">
                    {v.bpSystolic ?? '--'}/{v.bpDiastolic ?? '--'}
                  </strong>
                </div>
                <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                  <span className="text-[10px] text-muted-foreground block">{t('Resp')}</span>
                  <strong className="text-sm font-bold text-foreground">{v.respiratoryRate ?? '--'} /m</strong>
                </div>
                <div className="p-2 rounded-lg bg-surface-muted border border-border/70">
                  <span className="text-[10px] text-muted-foreground block">{t('Glucose')}</span>
                  <strong className="text-sm font-bold text-foreground">{v.bloodGlucoseMgdl ?? '--'}</strong>
                </div>
              </div>

              <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-[11px] flex items-center justify-between">
                <span>
                  {t('In:')} <strong>{(v.ivIntakeMl ?? 0) + (v.oralIntakeMl ?? 0)} mL</strong>
                </span>
                <span>
                  {t('Out:')} <strong>{(v.urineOutputMl ?? 0) + (v.drainOutputMl ?? 0)} mL</strong>
                </span>
                <span>
                  GCS: <strong>{v.gcsScore ?? 15}</strong> • {t('Pain:')} <strong>{v.painScore ?? 0}/10</strong>
                </span>
              </div>

              <div className="text-[10px] text-muted text-right">
                {t('Logged by:')} <strong className="text-muted-foreground">{v.recordedBy}</strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * An emptied numeric field reads back as `undefined` — "not recorded" — never as `0`.
 *
 * <p>`Number('')` is `0`, so a nurse who typed a temperature and then cleared the box was writing a
 * real, recorded **0 °C / 0 bpm / 0 %**, which the server then scored as a genuine observation in
 * NEWS2 rather than as a blank. The field could not be un-entered either: `value={form.x ?? ''}`
 * can never see `undefined` again once a zero has been stored, so it redisplayed "0" forever.
 *
 * <p>A real zero stays a real zero — only an *empty* box becomes `undefined`. The request type has
 * every vital optional, and `JSON.stringify` drops the `undefined` keys, so a cleared field is
 * simply absent from the payload instead of being sent as a measured zero.
 */
function numberOrUndefined(raw: string): number | undefined {
  return raw === '' ? undefined : Number(raw);
}

/** The "Record Vitals & Fluid Intake/Output" dialog. */
export function RecordVitalsDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<VitalSignRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Record Vitals & Fluid Intake/Output')} maxWidth="max-w-xl" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Temperature (°C)')}</label>
            <input
              type="number"
              step="0.1"
              value={form.temperatureC ?? ''}
              onChange={(e) => onChange({ ...form, temperatureC: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Pulse (bpm)')}</label>
            <input
              type="number"
              value={form.pulseBpm ?? ''}
              onChange={(e) => onChange({ ...form, pulseBpm: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('SpO₂ (%)')}</label>
            <input
              type="number"
              value={form.spo2Percent ?? ''}
              onChange={(e) => onChange({ ...form, spo2Percent: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('BP Systolic')}</label>
            <input
              type="number"
              value={form.bpSystolic ?? ''}
              onChange={(e) => onChange({ ...form, bpSystolic: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('BP Diastolic')}</label>
            <input
              type="number"
              value={form.bpDiastolic ?? ''}
              onChange={(e) => onChange({ ...form, bpDiastolic: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Resp. Rate (/m)')}</label>
            <input
              type="number"
              value={form.respiratoryRate ?? ''}
              onChange={(e) => onChange({ ...form, respiratoryRate: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-surface-muted rounded-xl border border-border">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('IV In (mL)')}</label>
            <input
              type="number"
              value={form.ivIntakeMl ?? ''}
              onChange={(e) => onChange({ ...form, ivIntakeMl: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Oral In (mL)')}</label>
            <input
              type="number"
              value={form.oralIntakeMl ?? ''}
              onChange={(e) => onChange({ ...form, oralIntakeMl: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Urine Out (mL)')}</label>
            <input
              type="number"
              value={form.urineOutputMl ?? ''}
              onChange={(e) => onChange({ ...form, urineOutputMl: numberOrUndefined(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('GCS (3-15)')}</label>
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
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-surface-muted text-foreground/90 font-semibold cursor-pointer"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
          >
            {t('Save Vitals')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
