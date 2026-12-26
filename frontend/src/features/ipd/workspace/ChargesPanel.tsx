import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Ban, CreditCard, Plus, Printer, Wallet } from 'lucide-react';
import { cn } from '@/lib/cn';
import { isTestEnv } from '@/components/ui/motion';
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

type CategoryFilter = 'ALL' | 'BED' | 'LAB' | 'RADIOLOGY' | 'PHARMACY' | 'CLINICAL';

const PILL_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };

function matchesCategory(chargeType: ChargeType, filter: CategoryFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'BED') return chargeType === 'BED_CHARGE';
  if (filter === 'LAB') return chargeType === 'LAB_TEST';
  if (filter === 'RADIOLOGY') return chargeType === 'RADIOLOGY_SCAN';
  if (filter === 'PHARMACY') return chargeType === 'MEDICATION';
  return (
    chargeType === 'NURSING_CARE' ||
    chargeType === 'DOCTOR_VISIT' ||
    chargeType === 'OXYGEN_THERAPY' ||
    chargeType === 'PROCEDURE_EQUIPMENT'
  );
}

/** TAB 4: Inpatient financial folio — monochrome executive KPIs, category filter pills, ledger & deposits. */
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
  const skipMotion = isTestEnv();
  const { totalDeposits, discountAmt, netBillable, netBalance } = totals;
  const [category, setCategory] = useState<CategoryFilter>('ALL');

  const filteredCharges = useMemo(
    () => charges.filter((c) => matchesCategory(c.chargeType, category)),
    [charges, category],
  );

  const filteredSubtotal = useMemo(
    () => filteredCharges.filter((c) => !c.isVoided).reduce((acc, c) => acc + c.totalAmount, 0),
    [filteredCharges],
  );

  return (
    <div className="space-y-5">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Inpatient Financial Folio & Deposits')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Itemized bed tariffs, clinical services, void audit trail, and advance deposit receipts')}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onPrintBill}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium cursor-pointer transition-colors"
          >
            <Printer className="h-3.5 w-3.5 text-muted-foreground" />
            {t('Print Bill')}
          </button>
          <button
            type="button"
            onClick={onAddDeposit}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium cursor-pointer transition-colors"
          >
            <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
            {t('Advance Deposit')}
          </button>
          <button
            type="button"
            onClick={onAddCharge}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5 text-primary" />
            {t('Add Charge')}
          </button>
          <button
            type="button"
            onClick={onSettleBill}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs cursor-pointer transition-colors"
          >
            <CreditCard className="h-3.5 w-3.5" />
            {netBalance > 0 ? t('Pay / Settle Bill') : t('Settle / Adjust')}
          </button>
        </div>
      </div>

      {/* Monochrome Executive 5-Card Folio Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="bg-surface p-3.5 rounded-xl border border-border">
          <span className="text-[11px] font-medium text-muted-foreground block">{t('Gross Charges')}</span>
          <span className="text-lg font-semibold text-foreground font-mono mt-1 block">
            NPR {admission.runningChargesTotal.toLocaleString()}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-border">
          <span className="text-[11px] font-medium text-muted-foreground block">{t('Discount')}</span>
          <span className="text-lg font-semibold text-foreground font-mono mt-1 block">
            {discountAmt > 0 ? `- NPR ${discountAmt.toLocaleString()}` : 'NPR 0'}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-border">
          <span className="text-[11px] font-medium text-muted-foreground block">{t('Net Billable')}</span>
          <span className="text-lg font-semibold text-foreground font-mono mt-1 block">
            NPR {netBillable.toLocaleString()}
          </span>
        </div>
        <div className="bg-surface p-3.5 rounded-xl border border-border border-t-2 border-t-emerald-500">
          <span className="text-[11px] font-medium text-muted-foreground block">
            {t('Paid ({count} receipts)', { count: deposits.length })}
          </span>
          <span className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 font-mono mt-1 block">
            NPR {totalDeposits.toLocaleString()}
          </span>
        </div>
        <div
          className={cn(
            'bg-surface p-3.5 rounded-xl border border-border border-t-2',
            netBalance > 0 ? 'border-t-amber-500' : 'border-t-emerald-500',
          )}
        >
          <span className="text-[11px] font-medium text-muted-foreground block">
            {netBalance > 0 ? t('Balance Payable') : netBalance < 0 ? t('Refundable') : t('Status')}
          </span>
          <span
            className={cn(
              'text-lg font-semibold font-mono mt-1 block',
              netBalance > 0 ? 'text-foreground' : 'text-emerald-700 dark:text-emerald-400',
            )}
          >
            {netBalance === 0 ? t('Settled') : `NPR ${Math.abs(netBalance).toLocaleString()}`}
          </span>
          {admission.finalBillNumber && (
            <span className="text-[10px] font-mono text-muted-foreground block mt-0.5">
              {admission.finalBillNumber}
            </span>
          )}
        </div>
      </div>

      {/* Itemized Charges Section with Animated Category Filters */}
      <div className="bg-surface rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-surface-muted/40 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-muted/70 p-0.5">
            {(
              [
                { id: 'ALL' as const, label: t('All') },
                { id: 'BED' as const, label: t('Bed') },
                { id: 'LAB' as const, label: t('Lab') },
                { id: 'RADIOLOGY' as const, label: t('Radiology') },
                { id: 'PHARMACY' as const, label: t('Pharmacy') },
                { id: 'CLINICAL' as const, label: t('Clinical') },
              ]
            ).map((opt) => {
              const active = category === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id)}
                  className={cn(
                    'relative px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                    active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {active &&
                    (skipMotion ? (
                      <span className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs" />
                    ) : (
                      <motion.span
                        layoutId="ipd-folio-cat-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-md bg-surface border border-border/80 shadow-xs"
                      />
                    ))}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-[11px] text-muted-foreground tabular-nums">
            {filteredCharges.length} {t('items')} ·{' '}
            <strong className="font-mono text-foreground">NPR {filteredSubtotal.toLocaleString()}</strong>
          </span>
        </div>

        {/* Mobile Ledger Cards (< md) */}
        <div className="md:hidden divide-y divide-border/60">
          {filteredCharges.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">{t('No charges in this category.')}</p>
          ) : (
            filteredCharges.map((c) => (
              <div key={c.id} className={cn('p-3.5 space-y-1.5 text-xs', c.isVoided && 'opacity-55 line-through')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{c.description}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {c.chargeType.replace(/_/g, ' ')} · {new Date(c.chargeDate).toLocaleDateString()} · Qty {c.quantity}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-foreground shrink-0">
                    NPR {c.totalAmount.toLocaleString()}
                  </span>
                </div>
                {!c.isVoided && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => onVoidCharge(c)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 cursor-pointer"
                    >
                      <Ban className="h-3 w-3" /> {t('Void')}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Ledger Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-muted/40 border-b border-border text-muted-foreground font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-4">{t('Date')}</th>
                <th className="py-2.5 px-3">{t('Category')}</th>
                <th className="py-2.5 px-4">{t('Description')}</th>
                <th className="py-2.5 px-3 text-center">{t('Qty')}</th>
                <th className="py-2.5 px-3 text-right">{t('Unit (NPR)')}</th>
                <th className="py-2.5 px-4 text-right">{t('Total (NPR)')}</th>
                <th className="py-2.5 px-3 text-center">{t('Status')}</th>
                <th className="py-2.5 px-4 text-right">{t('Audit')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 tabular-nums">
              {filteredCharges.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    {t('No charges match this category filter.')}
                  </td>
                </tr>
              ) : (
                filteredCharges.map((c) => (
                  <tr
                    key={c.id}
                    className={cn('hover:bg-surface-muted/40 transition-colors', c.isVoided && 'opacity-55 line-through')}
                  >
                    <td className="py-2.5 px-4 text-muted-foreground whitespace-nowrap">
                      {new Date(c.chargeDate).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md border border-border bg-surface-muted/60 text-[10px] font-medium text-foreground">
                        {c.chargeType.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-foreground">
                      {c.description}
                      {c.isVoided && c.voidReason && (
                        <span className="block text-[10px] text-rose-600 no-underline">
                          {t('Voided by {name}: {reason}', { name: c.voidedBy ?? '', reason: c.voidReason })}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-foreground/90">{c.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-foreground/90">
                      {c.unitPrice.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-foreground">
                      {c.totalAmount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {c.isVoided ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300">
                          {t('Voided')}
                        </span>
                      ) : c.isBilled ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                          {t('Billed')}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-muted border border-border text-muted-foreground">
                          {t('Open')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {!c.isVoided && (
                        <button
                          type="button"
                          onClick={() => onVoidCharge(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer transition-colors"
                        >
                          <Ban className="h-3 w-3" /> {t('Void')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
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
          <label className="block font-semibold text-foreground/90 mb-1">{t('Charge Type')}</label>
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
          <label className="block font-semibold text-foreground/90 mb-1">{t('Description')} *</label>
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
            <label className="block font-semibold text-foreground/90 mb-1">{t('Quantity')}</label>
            <input
              type="number"
              min="1"
              value={form.quantity ?? 1}
              onChange={(e) => onChange({ ...form, quantity: Number(e.target.value) })}
              className={IPD_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground/90 mb-1">{t('Unit Price (NPR)')}</label>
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
            className="px-4 py-2 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-medium cursor-pointer"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer"
          >
            {t('Post Charge')}
          </button>
        </div>
      </form>
    </WorkspaceModal>
  );
}
