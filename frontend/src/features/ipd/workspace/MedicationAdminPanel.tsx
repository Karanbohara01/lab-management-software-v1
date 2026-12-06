import { FaPills, FaPlus, FaCheck, FaCircleCheck } from 'react-icons/fa6';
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

/** TAB 3: the electronic medication administration record. */
export function MedicationAdminPanel({ medications, onSchedule, onAdminister }: MedicationAdminPanelProps) {
  const t = useT();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t('Electronic Medication Administration Record (eMAR)')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Scheduled IV, IM, and oral doses with bedside nurse verification')}
          </p>
        </div>
        <button
          onClick={onSchedule}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <FaPlus />
          {t('Schedule Medication')}
        </button>
      </div>

      {medications.length === 0 ? (
        <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
          <FaPills className="text-3xl text-border mx-auto mb-2" />
          <p className="font-semibold text-xs">{t('No medications scheduled in MAR.')}</p>
        </div>
      ) : (
        <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">{t('Medication & Dose')}</th>
                  <th className="py-3 px-3">{t('Route')}</th>
                  <th className="py-3 px-3">{t('Frequency')}</th>
                  <th className="py-3 px-3">{t('Scheduled Time')}</th>
                  <th className="py-3 px-3">{t('Status')}</th>
                  <th className="py-3 px-3">{t('Administered By / Time')}</th>
                  <th className="py-3 px-4 text-right">{t('Nurse Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {medications.map((mar) => (
                  <tr key={mar.id} className="hover:bg-surface-muted/60 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-bold text-foreground block uppercase">{mar.medicationName}</span>
                      <span className="text-[11px] text-muted-foreground">{mar.dose}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded font-black text-[10px] bg-surface-muted text-foreground">
                        {mar.route.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-foreground/90">{mar.frequency}</td>
                    <td className="py-3 px-3 font-mono text-foreground">
                      {mar.scheduledTime
                        ? new Date(mar.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '--'}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          mar.status === 'GIVEN'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : mar.status === 'SCHEDULED'
                            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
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
                        <span className="text-muted">{t('Pending dose')}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {mar.status === 'SCHEDULED' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onAdminister(mar, 'GIVEN')}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs cursor-pointer flex items-center gap-1"
                          >
                            <FaCheck /> {t('Give')}
                          </button>
                          <button
                            onClick={() => onAdminister(mar, 'WITHHELD')}
                            className="px-2 py-1 rounded-md bg-surface-muted hover:bg-surface-muted/80 text-foreground/90 font-medium text-[11px] cursor-pointer"
                          >
                            {t('Withhold')}
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-end gap-1">
                          <FaCircleCheck /> {t('Logged')}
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
          <label className="block font-bold text-foreground/90 mb-1">{t('Medication Name')} *</label>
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
            <label className="block font-bold text-foreground/90 mb-1">{t('Dose')} *</label>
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
            <label className="block font-bold text-foreground/90 mb-1">{t('Route')}</label>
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
          <label className="block font-bold text-foreground/90 mb-1">{t('Frequency')}</label>
          <select
            value={form.frequency}
            onChange={(e) => onChange({ ...form, frequency: e.target.value as MedicationFrequency })}
            className={IPD_SELECT_CLASS}
          >
            <option value="OD">{t('OD (Once Daily)')}</option>
            <option value="BD">{t('BD (Twice Daily)')}</option>
            <option value="TDS">{t('TDS (Three Times Daily)')}</option>
            <option value="QID">{t('QID (Four Times Daily)')}</option>
            <option value="SOS">{t('SOS (As Needed)')}</option>
            <option value="STAT">{t('STAT (Immediate)')}</option>
          </select>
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
            {t('Schedule Dose')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
