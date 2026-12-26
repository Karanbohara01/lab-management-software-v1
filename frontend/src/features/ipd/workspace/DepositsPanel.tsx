import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS } from '../ui';
import type { IpdDeposit, DepositRequest, PaymentMethod } from '../types';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface DepositsPanelProps {
  deposits: IpdDeposit[];
}

/** The advance deposit receipts table shown at the foot of the folio tab. */
export function DepositsPanel({ deposits }: DepositsPanelProps) {
  const t = useT();

  return (
    <div className="bg-surface rounded-xl border border-border overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-surface-muted/40 flex items-center justify-between">
        <h4 className="text-xs font-semibold text-foreground">{t('Advance Deposit Receipts')}</h4>
        <span className="text-[11px] text-muted-foreground tabular-nums">{deposits.length}</span>
      </div>
      {deposits.length === 0 ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          {t('No advance deposit receipts recorded yet.')}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-surface-muted/40 border-b border-border text-muted-foreground font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-4">{t('Receipt #')}</th>
                <th className="py-2.5 px-3">{t('Received At')}</th>
                <th className="py-2.5 px-3">{t('Method')}</th>
                <th className="py-2.5 px-3">{t('Reference')}</th>
                <th className="py-2.5 px-3">{t('Received By')}</th>
                <th className="py-2.5 px-4 text-right">{t('Amount (NPR)')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {deposits.map((d) => (
                <tr key={d.id} className="hover:bg-surface-muted/40 transition-colors">
                  <td className="py-2.5 px-4 font-mono font-semibold text-foreground">{d.receiptNumber}</td>
                  <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                    {new Date(d.receivedAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-md border border-border bg-surface-muted/60 text-[10px] font-medium text-foreground">
                      {d.paymentMethod}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-muted-foreground">{d.referenceNo || '—'}</td>
                  <td className="py-2.5 px-3 text-foreground">{d.receivedBy}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    NPR {d.amount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** The "Record Interim Advance Deposit" dialog. */
export function RecordDepositDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<DepositRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Record Interim Advance Deposit')} maxWidth="max-w-md" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Amount (NPR)')} *</label>
            <input
              type="number"
              min="1"
              required
              value={form.amount}
              onChange={(e) => onChange({ ...form, amount: Number(e.target.value) })}
              className={`${IPD_INPUT_CLASS} font-semibold`}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Payment Method')}</label>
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
              <option value="INSURANCE">{t('Insurance / SSF')}</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('Transaction / Reference No.')}</label>
          <input
            type="text"
            placeholder={t('Optional UTR / Fonepay / Receipt ref')}
            value={form.referenceNo || ''}
            onChange={(e) => onChange({ ...form, referenceNo: e.target.value })}
            className={IPD_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="block font-semibold text-foreground/90 mb-1">{t('Notes')}</label>
          <input
            type="text"
            placeholder={t('e.g. Paid by spouse at IPD billing counter')}
            value={form.notes || ''}
            onChange={(e) => onChange({ ...form, notes: e.target.value })}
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
            {t('Issue Receipt')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
