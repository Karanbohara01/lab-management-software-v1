import { FaNotesMedical, FaPlus } from 'react-icons/fa6';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type { IpdClinicalNote, ClinicalNoteRequest, NoteType } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface NotesPanelProps {
  notes: IpdClinicalNote[];
  onAdd: () => void;
}

/** TAB 2: doctor rounds and SOAP progress notes. */
export function NotesPanel({ notes, onAdd }: NotesPanelProps) {
  const t = useT();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t('Clinical Rounds & Progress Notes (SOAP)')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Subjective, Objective, Assessment, Plan documentation by attending medical staff')}
          </p>
        </div>
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <FaPlus />
          {t('Add Doctor Round Note')}
        </button>
      </div>

      {notes.length === 0 ? (
        <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
          <FaNotesMedical className="text-3xl text-border mx-auto mb-2" />
          <p className="font-semibold text-xs">{t('No clinical notes logged yet.')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {notes.map((note) => (
            <div
              key={note.id}
              className={`bg-surface rounded-2xl border p-5 shadow-xs space-y-4 ${
                note.isConfidential ? 'border-amber-400 bg-amber-50/10' : 'border-border'
              }`}
            >
              <div className="flex items-center justify-between border-b border-border/70 pb-3">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-teal-500/15 text-teal-700 dark:text-teal-300">
                    {note.noteType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs font-bold text-foreground">{note.doctorName}</span>
                  {note.isConfidential && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-600 text-white">
                      {t('CONFIDENTIAL')}
                    </span>
                  )}
                </div>
                <span className="text-xs text-muted-foreground font-mono">
                  {new Date(note.recordedAt).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3 bg-surface-muted rounded-xl border border-border">
                  <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(S) Subjective')}
                  </span>
                  <p className="text-foreground whitespace-pre-line">{note.subjective || t('No complaints elicited.')}</p>
                </div>
                <div className="p-3 bg-surface-muted rounded-xl border border-border">
                  <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(O) Objective')}
                  </span>
                  <p className="text-foreground whitespace-pre-line">{note.objective || t('Examination unremarkable.')}</p>
                </div>
                <div className="p-3 bg-surface-muted rounded-xl border border-border">
                  <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(A) Assessment')}
                  </span>
                  <p className="text-foreground whitespace-pre-line">{note.assessment || t('Progressing favorably.')}</p>
                </div>
                <div className="p-3 bg-teal-500/10 rounded-xl border border-teal-500/30">
                  <span className="text-[10px] uppercase font-black tracking-wider text-teal-700 dark:text-teal-300 block mb-1">
                    {t('(P) Plan')}
                  </span>
                  <p className="text-foreground whitespace-pre-line font-medium">{note.plan || t('Continue management.')}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The "Doctor Rounds & SOAP Progress Note" dialog. */
export function SoapNoteDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<ClinicalNoteRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Doctor Rounds & SOAP Progress Note')} maxWidth="max-w-2xl" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Note Category')}</label>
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
            <label className="block font-bold text-foreground/90 mb-1">{t('Clinician Name')} *</label>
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
          <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(S) Subjective')}</label>
          <textarea
            rows={2}
            value={form.subjective || ''}
            onChange={(e) => onChange({ ...form, subjective: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>
        <div>
          <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(O) Objective')}</label>
          <textarea
            rows={2}
            value={form.objective || ''}
            onChange={(e) => onChange({ ...form, objective: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>
        <div>
          <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(A) Assessment')} *</label>
          <textarea
            rows={2}
            required
            value={form.assessment}
            onChange={(e) => onChange({ ...form, assessment: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
          />
        </div>
        <div>
          <label className="block font-bold text-teal-700 dark:text-teal-300 mb-1">{t('(P) Plan')} *</label>
          <textarea
            rows={2}
            required
            value={form.plan}
            onChange={(e) => onChange({ ...form, plan: e.target.value })}
            className={IPD_TEXTAREA_CLASS}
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
            {t('Save Note')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
