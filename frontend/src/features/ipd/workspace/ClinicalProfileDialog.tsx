import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS } from '../ui';
import type { ClinicalProfileRequest, CodeStatus } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

/** The "Clinical Safety, Diet & Insurance Profile" dialog: allergies, code status, diet, insurance, credit limit. */
export function ClinicalProfileDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<ClinicalProfileRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Clinical Safety, Diet & Insurance Profile')} maxWidth="max-w-lg" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block font-bold text-rose-600 mb-1.5">{t('Known Drug / Food Allergies')}</label>
          <input
            type="text"
            placeholder={t('e.g. Penicillin (Anaphylaxis), Sulfa, Peanuts (leave blank for NKDA)')}
            value={form.allergies || ''}
            onChange={(e) => onChange({ ...form, allergies: e.target.value })}
            className={IPD_INPUT_CLASS}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1.5">{t('Code Status')}</label>
            <select
              value={form.codeStatus || 'FULL_CODE'}
              onChange={(e) => onChange({ ...form, codeStatus: e.target.value as CodeStatus })}
              className={IPD_SELECT_CLASS}
            >
              <option value="FULL_CODE">{t('Full Code')}</option>
              <option value="DNR">{t('DNR (Do Not Resuscitate)')}</option>
              <option value="DNI">{t('DNI (Do Not Intubate)')}</option>
              <option value="COMFORT_CARE">{t('Comfort Care Only')}</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1.5">{t('Diet Order')}</label>
            <input
              type="text"
              placeholder={t('e.g. NPO / Soft Diet / Diabetic Low-Salt')}
              value={form.dietOrder || ''}
              onChange={(e) => onChange({ ...form, dietOrder: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1.5">{t('Insurance / SSF')}</label>
            <input
              type="text"
              placeholder={t('e.g. SSF / Shikhar')}
              value={form.insuranceProvider || ''}
              onChange={(e) => onChange({ ...form, insuranceProvider: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1.5">{t('Policy Number')}</label>
            <input
              type="text"
              value={form.insurancePolicyNo || ''}
              onChange={(e) => onChange({ ...form, insurancePolicyNo: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1.5">{t('Credit Limit (NPR)')}</label>
            <input
              type="number"
              min="0"
              value={form.creditLimit ?? 0}
              onChange={(e) => onChange({ ...form, creditLimit: Number(e.target.value) })}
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
            {t('Save Profile')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
