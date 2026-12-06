import { FaPlus, FaMoneyBillWave, FaCreditCard, FaPrint, FaBan } from 'react-icons/fa6';
import { useT } from '@/i18n';
import { IPD_INPUT_CLASS, IPD_SELECT_CLASS } from '../ui';
import type { IpdAdmission, IpdCharge, IpdDeposit, ChargeRequest, ChargeType } from '../types';
import { DepositsPanel } from './DepositsPanel';
import { WorkspaceModal } from './WorkspaceModal';
import type { FormDialogProps } from './types';

export interface FolioTotals {
  totalDeposits: number;
  discountAmt: number;
  netBillable: number;
  netBalance: number;
}

export interface ChargesPanelProps {
  admission: IpdAdmission;
  charges: IpdCharge[];
  deposits: IpdDeposit[];
  totals: FolioTotals;
  onSettleBill: () => void;
  onAddDeposit: () => void;
  onPrintBill: () => void;
  onAddCharge: () => void;
  onVoidCharge: (charge: IpdCharge) => void;
}

/** TAB 4: the inpatient folio — summary cards, the itemized charges table and the deposit receipts. */
export function ChargesPanel({
  admission,
  charges,
  deposits,
  totals,
  onSettleBill,
  onAddDeposit,
  onPrintBill,
  onAddCharge,
  onVoidCharge,
}: ChargesPanelProps) {
  const t = useT();
  const { totalDeposits, discountAmt, netBillable, netBalance } = totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t('Inpatient Financial Ledger, Void Audit & Advance Deposits')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Bed tariffs, procedures, doctor visits, medico-legal charge voiding, and interim advance receipts')}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onSettleBill}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <FaCreditCard />
            {t('Pay / Settle Final Bill')}
          </button>
          <button
            onClick={onAddDeposit}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-xs font-bold cursor-pointer"
          >
            <FaMoneyBillWave />
            {t('Advance Deposit')}
          </button>
          <button
            onClick={onPrintBill}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-input bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold cursor-pointer"
          >
            <FaPrint />
            {t('Print A4 Bill')}
          </button>
          <button
            onClick={onAddCharge}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <FaPlus />
            {t('Add Charge')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-surface p-3.5 rounded-xl border border-border shadow-xs">
          <span className="text-[10px] uppercase font-bold text-muted-foreground block">{t('Gross Charges')}</span>
          <span className="text-lg font-black text-foreground font-mono mt-1 block">
            NPR {admission.runningChargesTotal.toLocaleString()}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-border shadow-xs">
          <span className="text-[10px] uppercase font-bold text-muted-foreground block">{t('Discount')}</span>
          <span className="text-lg font-black text-amber-600 dark:text-amber-300 font-mono mt-1 block">
            - NPR {discountAmt.toLocaleString()}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-border shadow-xs">
          <span className="text-[10px] uppercase font-bold text-muted-foreground block">{t('Net Billable')}</span>
          <span className="text-lg font-black text-foreground font-mono mt-1 block">
            NPR {netBillable.toLocaleString()}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/25 shadow-xs">
          <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-300 block">
            {t('Paid ({count} receipts)', { count: deposits.length })}
          </span>
          <span className="text-lg font-black text-emerald-700 dark:text-emerald-300 font-mono mt-1 block">
            NPR {totalDeposits.toLocaleString()}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/25 shadow-xs">
          <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-300 block">
            {netBalance > 0 ? t('Balance Payable') : netBalance < 0 ? t('Refundable') : t('Status')}
          </span>
          <span className="text-lg font-black text-rose-700 dark:text-rose-300 font-mono mt-1 block">
            {netBalance === 0 ? t('SETTLED') : `NPR ${Math.abs(netBalance).toLocaleString()}`}
          </span>
          {admission.finalBillNumber && (
            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 block mt-0.5">
              {admission.finalBillNumber}
            </span>
          )}
        </div>
      </div>

      {/* Charges Table */}
      <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-surface-muted/60">
          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">{t('Itemized Charges')}</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">{t('Date')}</th>
                <th className="py-3 px-3">{t('Category')}</th>
                <th className="py-3 px-4">{t('Description')}</th>
                <th className="py-3 px-3 text-center">{t('Qty')}</th>
                <th className="py-3 px-3 text-right">{t('Unit (NPR)')}</th>
                <th className="py-3 px-4 text-right">{t('Total (NPR)')}</th>
                <th className="py-3 px-3 text-center">{t('Status')}</th>
                <th className="py-3 px-4 text-right">{t('Audit')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 font-mono">
              {charges.map((c) => (
                <tr
                  key={c.id}
                  className={`hover:bg-surface-muted/60 ${c.isVoided ? 'opacity-55 line-through' : ''}`}
                >
                  <td className="py-3 px-4 text-muted-foreground font-sans">
                    {new Date(c.chargeDate).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-3 font-sans">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-muted text-foreground">
                      {c.chargeType.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-sans font-medium text-foreground">
                    {c.description}
                    {c.isVoided && c.voidReason && (
                      <span className="block text-[10px] text-rose-600 no-underline">
                        {t('Voided by {name}: {reason}', { name: c.voidedBy ?? '', reason: c.voidReason })}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center text-foreground/90">{c.quantity}</td>
                  <td className="py-3 px-3 text-right text-foreground/90">{c.unitPrice.toLocaleString()}</td>
                  <td className="py-3 px-4 text-right font-bold text-foreground">{c.totalAmount.toLocaleString()}</td>
                  <td className="py-3 px-3 text-center font-sans">
                    {c.isVoided ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                        {t('Voided')}
                      </span>
                    ) : c.isBilled ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        {t('Billed')}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        {t('Open')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-sans">
                    {!c.isVoided && (
                      <button
                        onClick={() => onVoidCharge(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <FaBan /> {t('Void')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <DepositsPanel deposits={deposits} />
    </div>
  );
}

/** The "Add Item to Inpatient Folio" dialog. */
export function AddChargeDialog({ form, onChange, onSubmit, onClose }: FormDialogProps<ChargeRequest>) {
  const t = useT();

  return (
    <WorkspaceModal title={t('Add Item to Inpatient Folio')} maxWidth="max-w-md" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block font-bold text-foreground/90 mb-1">{t('Charge Type')}</label>
          <select
            value={form.chargeType}
            onChange={(e) => onChange({ ...form, chargeType: e.target.value as ChargeType })}
            className={IPD_SELECT_CLASS}
          >
            <option value="BED_CHARGE">{t('Bed Charge')}</option>
            <option value="NURSING_CARE">{t('Nursing Care')}</option>
            <option value="DOCTOR_VISIT">{t('Doctor Visit')}</option>
            <option value="OXYGEN_THERAPY">{t('Oxygen Therapy')}</option>
            <option value="PROCEDURE_EQUIPMENT">{t('Procedure / Equipment')}</option>
            <option value="MEDICATION">{t('Medication')}</option>
            <option value="LAB_TEST">{t('Lab Test')}</option>
            <option value="RADIOLOGY_SCAN">{t('Radiology Scan')}</option>
          </select>
        </div>
        <div>
          <label className="block font-bold text-foreground/90 mb-1">{t('Description')} *</label>
          <input
            type="text"
            required
            placeholder={t('e.g. Daily Consultant Visit')}
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
            className={IPD_INPUT_CLASS}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Quantity')}</label>
            <input
              type="number"
              min="1"
              value={form.quantity ?? 1}
              onChange={(e) => onChange({ ...form, quantity: Number(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-bold text-foreground/90 mb-1">{t('Unit Price (NPR)')}</label>
            <input
              type="number"
              min="0"
              value={form.unitPrice}
              onChange={(e) => onChange({ ...form, unitPrice: Number(e.target.value) })}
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
            {t('Post Charge')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
