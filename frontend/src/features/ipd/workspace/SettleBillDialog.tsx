import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS } from '../ui';
import type { IpdAdmission, SettleBillRequest, PaymentMethod } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface SettleBillDialogProps extends FormDialogProps<SettleBillRequest> {
  admission: IpdAdmission;
  totalDeposits: number;
}

/** The "Pay & Settle IPD Hospital Bill" dialog: discount, payment collected now and its method. */
export function SettleBillDialog({ admission, totalDeposits, form, onChange, onSubmit, onClose }: SettleBillDialogProps) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Pay & Settle IPD Hospital Bill')} maxWidth="max-w-lg" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div className="p-3.5 rounded-xl bg-surface-muted border border-border space-y-1.5">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{t('Gross Running Charges:')}</span>
            <strong className="font-mono text-foreground shrink-0">
              NPR {admission.runningChargesTotal.toLocaleString()}
            </strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{t('Already Paid / Deposits:')}</span>
            <strong className="font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
              - NPR {totalDeposits.toLocaleString()}
            </strong>
          </div>
          <div className="flex justify-between gap-2 border-t border-border pt-1.5 font-bold">
            <span>{t('Remaining After Discount:')}</span>
            <span className="font-mono text-rose-600 dark:text-rose-400 shrink-0">
              NPR{' '}
              {Math.max(
                0,
                admission.runningChargesTotal - (form.discountAmount || 0) - totalDeposits,
              ).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Discount (NPR)')}</label>
            <input
              type="number"
              min="0"
              max={admission.runningChargesTotal}
              value={form.discountAmount ?? 0}
              onChange={(e) => {
                const disc = Number(e.target.value);
                const rem = Math.max(0, admission.runningChargesTotal - disc - totalDeposits);
                onChange({ ...form, discountAmount: disc, paymentAmount: rem });
              }}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Discount Reason')}</label>
            <input
              type="text"
              placeholder={t('e.g. Senior Citizen / Staff / Package')}
              value={form.discountReason || ''}
              onChange={(e) => onChange({ ...form, discountReason: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Payment Collecting Now (NPR)')}</label>
            <input
              type="number"
              min="0"
              value={form.paymentAmount ?? 0}
              onChange={(e) => onChange({ ...form, paymentAmount: Number(e.target.value) })}
              className={`${IPD_INPUT_CLASS} font-bold`}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Payment Method')}</label>
            <select
              value={form.paymentMethod || 'CASH'}
              onChange={(e) => onChange({ ...form, paymentMethod: e.target.value as PaymentMethod })}
              className={IPD_SELECT_CLASS}
            >
              <option value="CASH">{t('Cash')}</option>
              <option value="CARD">{t('Card / POS')}</option>
              <option value="ESEWA">eSewa</option>
              <option value="KHALTI">Khalti</option>
              <option value="FONEPAY">{t('Fonepay QR')}</option>
              <option value="BANK_TRANSFER">{t('Bank Transfer')}</option>
              <option value="INSURANCE">{t('Insurance / SSF Claim')}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Reference / Transaction #')}</label>
            <input
              type="text"
              placeholder={t('Optional UTR / QR ref')}
              value={form.referenceNo || ''}
              onChange={(e) => onChange({ ...form, referenceNo: e.target.value })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Notes')}</label>
            <input
              type="text"
              value={form.notes || ''}
              onChange={(e) => onChange({ ...form, notes: e.target.value })}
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
            className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            {t('Confirm Payment & Settle')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
