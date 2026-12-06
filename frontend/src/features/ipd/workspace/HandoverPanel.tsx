import { FaPlus, FaClipboardList } from 'react-icons/fa6';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type { IpdHandover, HandoverRequest, ShiftName } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface HandoverPanelProps {
  handovers: IpdHandover[];
  onLog: () => void;
}

/** TAB 5: the SBAR nurse shift handover log. */
export function HandoverPanel({ handovers, onLog }: HandoverPanelProps) {
  const t = useT();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t('Nurse Shift Handover Log (SBAR Protocol)')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Structured Situation, Background, Assessment, Recommendation handoff between nursing shifts')}
          </p>
        </div>
        <button
          onClick={onLog}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <FaPlus />
          {t('Log Shift Handover')}
        </button>
      </div>

      {handovers.length === 0 ? (
        <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
          <FaClipboardList className="text-3xl text-border mx-auto mb-2" />
          <p className="font-semibold text-xs">{t('No SBAR shift handovers logged yet.')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {handovers.map((h) => (
            <div key={h.id} className="bg-surface rounded-2xl border border-border p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-sky-500/15 text-sky-700 dark:text-sky-300">
                    {h.shiftName} {t('SHIFT')}
                  </span>
                  <span className="text-xs text-foreground">
                    <strong>{h.handedOverBy}</strong> → <strong>{h.receivedBy}</strong>
                  </span>
                </div>
                <span className="text-xs text-muted-foreground font-mono">
                  {new Date(h.handedOverAt).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-surface-muted border border-border">
                  <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(S) Situation')}
                  </span>
                  <p className="text-foreground whitespace-pre-line">{h.situation}</p>
                </div>
                <div className="p-3 rounded-xl bg-surface-muted border border-border">
                  <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(B) Background')}
                  </span>
                  <p className="text-foreground whitespace-pre-line">{h.background || t('See admission record.')}</p>
                </div>
                <div className="p-3 rounded-xl bg-surface-muted border border-border">
                  <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(A) Assessment')}
                  </span>
                  <p className="text-foreground whitespace-pre-line">{h.assessment || t('Stable on current regimen.')}</p>
                </div>
                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/30">
                  <span className="text-[10px] uppercase font-black text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(R) Recommendation & Pending Tasks')}
                  </span>
                  <p className="text-foreground whitespace-pre-line font-medium">{h.recommendation}</p>
                  {h.pendingTasks && (
                    <p className="text-amber-700 dark:text-amber-300 mt-1.5 font-semibold">
                      {t('Pending:')} {h.pendingTasks}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The "Log Nurse Shift Handover (SBAR)" dialog. */
export function HandoverDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<HandoverRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Log Nurse Shift Handover (SBAR)')} maxWidth="max-w-2xl" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Shift')}</label>
            <select
              value={form.shiftName || 'EVENING'}
              onChange={(e) => onChange({ ...form, shiftName: e.target.value as ShiftName })}
              className={IPD_SELECT_CLASS}
            >
              <option value="MORNING">{t('Morning Shift')}</option>
              <option value="EVENING">{t('Evening Shift')}</option>
              <option value="NIGHT">{t('Night Shift')}</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Handed Over By')} *</label>
            <input
              type="text"
              required
              value={form.handedOverBy}
              onChange={(e) => onChange({ ...form, handedOverBy: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Received By')} *</label>
            <input
              type="text"
              required
              placeholder={t('Incoming Nurse Name')}
              value={form.receivedBy}
              onChange={(e) => onChange({ ...form, receivedBy: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>
        <div>
          <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(S) Situation')} *</label>
          <textarea
            rows={2}
            required
            placeholder={t('Current status, vitals stability, active drips...')}
            value={form.situation}
            onChange={(e) => onChange({ ...form, situation: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(B) Background')}</label>
            <textarea
              rows={2}
              value={form.background || ''}
              onChange={(e) => onChange({ ...form, background: e.target.value })}
              className={IPD_TEXTAREA_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(A) Assessment')}</label>
            <textarea
              rows={2}
              value={form.assessment || ''}
              onChange={(e) => onChange({ ...form, assessment: e.target.value })}
              className={IPD_TEXTAREA_CLASS}
            />
          </div>
        </div>
        <div>
          <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(R) Recommendation')} *</label>
          <textarea
            rows={2}
            required
            placeholder={t('Key watch items, next antibiotic dose, repeat lab...')}
            value={form.recommendation}
            onChange={(e) => onChange({ ...form, recommendation: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>
        <div>
          <label className="block font-bold text-foreground/90 mb-1">{t('Pending Tasks for Incoming Shift')}</label>
          <input
            type="text"
            placeholder={t('e.g. Repeat CBC at 06:00, dressing change, evening IV Ceftriaxone')}
            value={form.pendingTasks || ''}
            onChange={(e) => onChange({ ...form, pendingTasks: e.target.value })}
            className={IPD_INPUT_CLASS}
          />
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
            {t('Sign & Save Handover')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
