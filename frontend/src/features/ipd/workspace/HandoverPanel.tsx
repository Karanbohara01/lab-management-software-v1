import { ArrowRight, ClipboardList, Plus, Sparkles } from 'lucide-react';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type {
  IpdAdmission,
  IpdHandover,
  IpdMedicationAdmin,
  IpdVitalSign,
  HandoverRequest,
  ShiftName,
} from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface HandoverPanelProps {
  handovers: IpdHandover[];
  onLog: () => void;
}

/** TAB 5: Structured SBAR nurse shift handover timeline. */
export function HandoverPanel({ handovers, onLog }: HandoverPanelProps) {
  const t = useT();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Nurse Shift Handover Log (SBAR Protocol)')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Structured Situation, Background, Assessment & Recommendation handoff between nursing shifts')}
          </p>
        </div>
        <button
          type="button"
          onClick={onLog}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs cursor-pointer transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('Log Shift Handover')}
        </button>
      </div>

      {handovers.length === 0 ? (
        <div className="p-12 bg-surface rounded-xl border border-border text-center text-muted-foreground">
          <ClipboardList className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
          <p className="font-semibold text-xs text-foreground">{t('No SBAR shift handovers logged yet.')}</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {handovers.map((h) => (
            <article key={h.id} className="bg-surface rounded-xl border border-border p-4 lg:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-surface-muted border border-border text-foreground">
                    {h.shiftName} {t('Shift')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-foreground">
                    <strong className="font-semibold">{h.handedOverBy}</strong>
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <strong className="font-semibold">{h.receivedBy}</strong>
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {new Date(h.handedOverAt).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-surface-muted/40 border border-border/70">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground block mb-1">
                    {t('S · Situation')}
                  </span>
                  <p className="text-foreground whitespace-pre-line leading-relaxed">{h.situation}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-muted/40 border border-border/70">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground block mb-1">
                    {t('B · Background')}
                  </span>
                  <p className="text-foreground whitespace-pre-line leading-relaxed">
                    {h.background || t('Not recorded')}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-surface-muted/40 border border-border/70">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground block mb-1">
                    {t('A · Assessment')}
                  </span>
                  <p className="text-foreground whitespace-pre-line leading-relaxed">
                    {h.assessment || t('Not recorded')}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-primary/[0.04] border border-primary/20 space-y-1.5">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-primary block">
                    {t('R · Recommendation & Pending Tasks')}
                  </span>
                  <p className="text-foreground whitespace-pre-line font-medium leading-relaxed">{h.recommendation}</p>
                  {h.pendingTasks && (
                    <p className="text-[11px] rounded-md bg-amber-500/10 border border-amber-500/25 px-2 py-1 text-amber-800 dark:text-amber-300 font-medium">
                      {t('Pending')}: {h.pendingTasks}
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export interface HandoverDialogProps extends FormDialogProps<HandoverRequest> {
  admission?: IpdAdmission | null;
  latestVital?: IpdVitalSign | null;
  medications?: IpdMedicationAdmin[];
}

/** The "Log Nurse Shift Handover (SBAR)" dialog with 1-click clinical Auto-Draft. */
export function HandoverDialog({
  form,
  admission,
  latestVital,
  medications = [],
  onChange,
  onSubmit,
  onClose,
}: HandoverDialogProps) {
  const t = useT();

  const handleAutoDraft = () => {
    if (!admission) return;
    const vitalsStr = latestVital
      ? `Latest vitals: BP ${latestVital.bpSystolic ?? '—'}/${latestVital.bpDiastolic ?? '—'}, HR ${
          latestVital.pulseBpm ?? '—'
        }, SpO2 ${latestVital.spo2Percent ?? '—'}%, T ${latestVital.temperatureC ?? '—'}°C (NEWS2 ${
          latestVital.news2Score
        } - ${latestVital.news2Risk}).`
      : 'Baseline vitals pending.';

    const pendingMeds = medications.filter((m) => m.status === 'SCHEDULED');
    const pendingList =
      pendingMeds.length > 0
        ? pendingMeds
            .slice(0, 4)
            .map((m) => `${m.medicationName} ${m.dose} (${m.route.replace(/_/g, ' ')})`)
            .join('; ')
        : 'No pending scheduled eMAR doses';

    onChange({
      ...form,
      situation: `${admission.patientName} in ${admission.wardName} Bed ${admission.bedNumber} (Day ${Math.max(
        1,
        admission.losDays,
      )}), triage ${admission.triageLevel}. ${vitalsStr}`,
      background: `Admitted for ${admission.admittingDiagnosis || 'inpatient care'} under ${
        admission.attendingDoctorName || 'attending team'
      }. Allergies: ${admission.allergies || 'NKDA'}. Diet: ${admission.dietOrder || 'Not specified'}. Code: ${
        (admission.codeStatus || 'FULL_CODE').replace(/_/g, ' ')
      }.`,
      assessment:
        latestVital && (latestVital.news2Risk === 'HIGH' || latestVital.news2Risk === 'MEDIUM')
          ? `Elevated NEWS2 (${latestVital.news2Score}) — requires closer observation and medical team review.`
          : 'Currently hemodynamically stable on inpatient ward care.',
      recommendation:
        latestVital && (latestVital.news2Risk === 'HIGH' || latestVital.news2Risk === 'MEDIUM')
          ? 'Monitor vitals q1h, escalate promptly for deterioration, and verify scheduled doses.'
          : 'Continue routine q4h vitals, monitor intake/output, and administer due medications on schedule.',
      pendingTasks: pendingList,
    });
  };

  return (
    <WorkspaceModal title={t('Log Nurse Shift Handover (SBAR)')} maxWidth="max-w-2xl" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        {admission && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2">
            <span className="text-[11px] text-muted-foreground">
              {t('Pre-fill editable SBAR draft from latest vitals, diagnosis & pending eMAR doses')}
            </span>
            <button
              type="button"
              onClick={handleAutoDraft}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface hover:bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-primary cursor-pointer transition-colors"
            >
              <Sparkles className="h-3 w-3" />
              {t('Auto-Draft SBAR')}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Shift')}</label>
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
            <label className="block font-semibold text-foreground/90 mb-1">{t('Handed Over By')} *</label>
            <input
              type="text"
              required
              value={form.handedOverBy}
              onChange={(e) => onChange({ ...form, handedOverBy: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Received By')} *</label>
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
          <label className="block font-semibold text-foreground/90 mb-1">{t('(S) Situation')} *</label>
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
            <label className="block font-semibold text-foreground/90 mb-1">{t('(B) Background')}</label>
            <textarea
              rows={2}
              value={form.background || ''}
              onChange={(e) => onChange({ ...form, background: e.target.value })}
              className={IPD_TEXTAREA_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('(A) Assessment')}</label>
            <textarea
              rows={2}
              value={form.assessment || ''}
              onChange={(e) => onChange({ ...form, assessment: e.target.value })}
              className={IPD_TEXTAREA_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('(R) Recommendation')} *</label>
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
          <label className="block font-semibold text-foreground/90 mb-1">{t('Pending Tasks for Incoming Shift')}</label>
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
            className="px-4 py-2 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-medium cursor-pointer"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer"
          >
            {t('Sign & Save Handover')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
