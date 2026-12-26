import { FileText, Lock, Plus, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type { IpdClinicalNote, IpdVitalSign, ClinicalNoteRequest, NoteType } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface NotesPanelProps {
  notes: IpdClinicalNote[];
  onAdd: () => void;
}

const SOAP_TEMPLATES: Array<{
  id: string;
  label: string;
  noteType: NoteType;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}> = [
  {
    id: 'morning',
    label: 'Morning Round',
    noteType: 'DOCTOR_ROUND',
    subjective: 'Slept comfortably overnight. No new acute complaints, chest pain, or dyspnea.',
    objective: 'Alert, oriented x3. Afebrile, hemodynamically stable. Chest clear, abdomen soft and non-tender.',
    assessment: 'Clinically stable, responding appropriately to current inpatient management.',
    plan: 'Continue current IV/PO regimen. Review morning lab results. Encourage oral intake and ambulation.',
  },
  {
    id: 'icu',
    label: 'ICU Review',
    noteType: 'CONSULTANT_REVIEW',
    subjective: 'Reviewed overnight ICU nursing chart and event log.',
    objective: 'Airway patent; hemodynamics and oxygen saturation reviewed. Strict I/O monitoring ongoing.',
    assessment: 'Requires ongoing high-dependency monitoring and titrated supportive care.',
    plan: 'Continue q1h vitals & NEWS2 tracking. Review ABG/electrolytes. Reassess step-down readiness.',
  },
  {
    id: 'postop',
    label: 'Post-Op Check',
    noteType: 'DOCTOR_ROUND',
    subjective: 'Post-operative pain controlled with analgesia. Passing flatus / tolerating sips.',
    objective: 'Surgical dressing clean, dry, and intact. No active soakage or erythema. Distal pulses intact.',
    assessment: 'Satisfactory post-operative recovery without immediate surgical complications.',
    plan: 'Continue analgesia and prophylactic antibiotics. Advance diet as tolerated. Mobilize with assistance.',
  },
  {
    id: 'nursing',
    label: 'Nursing Note',
    noteType: 'NURSE_NOTE',
    subjective: 'Patient resting comfortably in bed with side rails raised and call bell within reach.',
    objective: 'IV cannula site clean and patent with no signs of phlebitis. Scheduled eMAR doses verified.',
    assessment: 'Stable on ward floor; safety precautions maintained.',
    plan: 'Continue routine bedside observations, turn/position as indicated, and monitor intake/output.',
  },
];

/** TAB 2: Doctor rounds and SOAP progress notes timeline. */
export function NotesPanel({ notes, onAdd }: NotesPanelProps) {
  const t = useT();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Clinical Rounds & Progress Notes (SOAP)')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Chronological Subjective, Objective, Assessment & Plan documentation by medical staff')}
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs cursor-pointer transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('Add Round Note')}
        </button>
      </div>

      {notes.length === 0 ? (
        <div className="p-12 bg-surface rounded-xl border border-border text-center text-muted-foreground">
          <FileText className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
          <p className="font-semibold text-xs text-foreground">{t('No clinical notes logged yet.')}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {t('Press N or click Add Round Note to record a SOAP progress note.')}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {notes.map((note) => (
            <article
              key={note.id}
              className={cn(
                'bg-surface rounded-xl border p-4 lg:p-5 space-y-3.5',
                note.isConfidential ? 'border-amber-500/45' : 'border-border',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-surface-muted border border-border text-foreground">
                    {note.noteType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs font-semibold text-foreground">{note.doctorName}</span>
                  {note.isConfidential && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/12 border border-amber-500/35 text-amber-800 dark:text-amber-300">
                      <Lock className="h-2.5 w-2.5" />
                      {t('Confidential')}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {new Date(note.recordedAt).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-surface-muted/40 rounded-lg border border-border/70">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground block mb-1">
                    {t('S · Subjective')}
                  </span>
                  <p className="text-foreground whitespace-pre-line leading-relaxed">
                    {note.subjective || t('Not recorded')}
                  </p>
                </div>
                <div className="p-3 bg-surface-muted/40 rounded-lg border border-border/70">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground block mb-1">
                    {t('O · Objective')}
                  </span>
                  <p className="text-foreground whitespace-pre-line leading-relaxed">
                    {note.objective || t('Not recorded')}
                  </p>
                </div>
                <div className="p-3 bg-surface-muted/40 rounded-lg border border-border/70">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground block mb-1">
                    {t('A · Assessment')}
                  </span>
                  <p className="text-foreground whitespace-pre-line leading-relaxed">
                    {note.assessment || t('Not recorded')}
                  </p>
                </div>
                <div className="p-3 bg-primary/[0.04] rounded-lg border border-primary/20">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-primary block mb-1">
                    {t('P · Plan')}
                  </span>
                  <p className="text-foreground whitespace-pre-line font-medium leading-relaxed">
                    {note.plan || t('Not recorded')}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export interface SoapNoteDialogProps extends FormDialogProps<ClinicalNoteRequest> {
  latestVital?: IpdVitalSign | null;
}

/** The "Doctor Rounds & SOAP Progress Note" dialog with clinical templates & 1-click vital pull. */
export function SoapNoteDialog({ form, latestVital, onChange, onSubmit, onClose }: SoapNoteDialogProps) {
  const t = useT();

  const applyTemplate = (tpl: (typeof SOAP_TEMPLATES)[number]) => {
    onChange({
      ...form,
      noteType: tpl.noteType,
      subjective: tpl.subjective,
      objective: tpl.objective,
      assessment: tpl.assessment,
      plan: tpl.plan,
    });
  };

  const pullLatestVitals = () => {
    if (!latestVital) return;
    const parts = [
      latestVital.bpSystolic != null ? `BP ${latestVital.bpSystolic}/${latestVital.bpDiastolic ?? '—'}` : null,
      latestVital.pulseBpm != null ? `HR ${latestVital.pulseBpm} bpm` : null,
      latestVital.spo2Percent != null ? `SpO2 ${latestVital.spo2Percent}%` : null,
      latestVital.temperatureC != null ? `Temp ${latestVital.temperatureC}°C` : null,
      latestVital.respiratoryRate != null ? `RR ${latestVital.respiratoryRate}/m` : null,
      `GCS ${latestVital.gcsScore ?? 15}/15`,
      `NEWS2 ${latestVital.news2Score}`,
    ].filter(Boolean);
    const line = `Vitals: ${parts.join(', ')}.`;
    onChange({
      ...form,
      objective: form.objective?.trim() ? `${line}\n${form.objective.trim()}` : line,
    });
  };

  return (
    <WorkspaceModal title={t('Doctor Rounds & SOAP Progress Note')} maxWidth="max-w-2xl" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        {/* Quick Clinical Templates Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-border/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            {t('Templates')}:
          </span>
          {SOAP_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="px-2.5 py-1 rounded-md border border-border bg-surface hover:bg-surface-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer"
            >
              {t(tpl.label)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Note Category')}</label>
            <select
              value={form.noteType}
              onChange={(e) => onChange({ ...form, noteType: e.target.value as NoteType })}
              className={IPD_SELECT_CLASS}
            >
              <option value="DOCTOR_ROUND">{t('Doctor Round')}</option>
              <option value="CONSULTANT_REVIEW">{t('Consultant Review')}</option>
              <option value="NURSE_NOTE">{t('Nurse Note')}</option>
              <option value="ANESTHESIA_NOTE">{t('Anesthesia Note')}</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Clinician Name')} *</label>
            <input
              type="text"
              required
              value={form.doctorName}
              onChange={(e) => onChange({ ...form, doctorName: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('(S) Subjective')}</label>
          <textarea
            rows={2}
            placeholder={t('Patient complaints, symptoms, overnight sleep/pain...')}
            value={form.subjective || ''}
            onChange={(e) => onChange({ ...form, subjective: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-foreground/90">{t('(O) Objective')}</label>
            {latestVital && (
              <button
                type="button"
                onClick={pullLatestVitals}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                {t('Pull latest vitals')}
              </button>
            )}
          </div>
          <textarea
            rows={2}
            placeholder={t('Physical exam findings, vital signs, wound/drain status...')}
            value={form.objective || ''}
            onChange={(e) => onChange({ ...form, objective: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>

        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('(A) Assessment')} *</label>
          <textarea
            rows={2}
            required
            placeholder={t('Clinical impression, stability, differential or progress...')}
            value={form.assessment}
            onChange={(e) => onChange({ ...form, assessment: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>

        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('(P) Plan')} *</label>
          <textarea
            rows={2}
            required
            placeholder={t('Medication adjustments, investigations, diet, mobilization...')}
            value={form.plan}
            onChange={(e) => onChange({ ...form, plan: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(form.isConfidential)}
              onChange={(e) => onChange({ ...form, isConfidential: e.target.checked })}
              className="rounded border-input accent-primary"
            />
            {t('Mark as confidential note')}
          </label>
          <div className="flex items-center gap-2">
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
              {t('Save Note')}
            </button>
          </div>
        </div>
      </form>
    </WorkspaceModal>
  );
}
