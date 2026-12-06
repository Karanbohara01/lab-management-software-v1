import { useT } from '@/i18n';
import { IPD_SELECT_CLASS, IPD_TEXTAREA_CLASS } from '../ui';
import type { IpdAdmission, IpdBed, BedTransferRequest } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface TransferBedDialogProps extends FormDialogProps<BedTransferRequest> {
  admission: IpdAdmission;
  vacantBeds: IpdBed[];
}

/** The "Transfer Patient to Another Bed / Ward" dialog, centralised in the workstation. */
export function TransferBedDialog({ admission, vacantBeds, form, onChange, onSubmit, onClose }: TransferBedDialogProps) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Transfer Patient to Another Bed / Ward')} maxWidth="max-w-md" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div className="p-3 rounded-lg bg-surface-muted border border-border">
          {t('Current Allocation:')}{' '}
          <strong className="text-foreground">
            {admission.wardName} — {admission.bedNumber}
          </strong>
        </div>
        <div>
          <label className="block font-bold text-foreground/90 mb-1">{t('Destination Vacant Bed')} *</label>
          <select
            required
            value={form.toBedId || ''}
            onChange={(e) => {
              const id = Number(e.target.value);
              const b = vacantBeds.find((x) => x.id === id);
              onChange({ ...form, toBedId: id, toWardId: b ? b.wardId : 0 });
            }}
            className={IPD_SELECT_CLASS}
          >
            <option value="">{t('-- Select Vacant Bed --')}</option>
            {vacantBeds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.wardName} - {b.bedNumber} (NPR {b.dailyRate}/d)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-foreground/90 mb-1">{t('Clinical Reason')} *</label>
          <textarea
            rows={2}
            required
            placeholder={t('e.g. Step-down from ICU to Deluxe Cabin after stabilization')}
            value={form.transferReason}
            onChange={(e) => onChange({ ...form, transferReason: e.target.value })}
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
            {t('Execute Transfer')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
