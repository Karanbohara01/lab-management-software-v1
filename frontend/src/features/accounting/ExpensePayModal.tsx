import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import type { Account, Expense } from './types';

interface ExpensePayModalProps {
  expense: Expense | null;
  accounts: Account[];
  onClose: () => void;
  onPaid: () => void;
}

export function ExpensePayModal({ expense, accounts, onClose, onPaid }: ExpensePayModalProps) {
  const toast = useToast();
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentReference, setPaymentReference] = useState('');
  const [saving, setSaving] = useState(false);

  const cashBankAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.active && (a.subType === 'CASH' || a.subType === 'BANK' || a.subType === 'WALLET'))
        .map((a) => ({ value: String(a.id), label: `${a.code} — ${a.name}`, badge: a.subType })),
    [accounts],
  );

  useEffect(() => {
    if (!expense) return;
    setAmount(String(expense.remainingBalance));
    setPaymentMethod(expense.paymentMethod || 'BANK_TRANSFER');
    setPaymentReference('');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    const defaultAcc =
      (expense.paymentAccountId && cashBankAccounts.find((a) => a.value === String(expense.paymentAccountId))?.value) ||
      cashBankAccounts.find((a) => a.label.startsWith('1020'))?.value ||
      cashBankAccounts[0]?.value ||
      '';
    setPaymentAccountId(defaultAcc);
  }, [expense, cashBankAccounts]);

  const handlePay = async () => {
    if (!expense) return;
    const payAmt = Number(amount);
    if (!paymentAccountId) {
      toast.error('Select a Cash, Bank, or Wallet account');
      return;
    }
    if (!payAmt || payAmt <= 0 || payAmt > expense.remainingBalance + 0.005) {
      toast.error(`Amount must be between 0.01 and ${formatMoney(expense.remainingBalance)}`);
      return;
    }
    setSaving(true);
    try {
      const updated = await accountingApi.payExpense(expense.id, {
        paymentAccountId: Number(paymentAccountId),
        paymentMethod,
        amount: payAmt,
        paymentDate,
        paymentReference: paymentReference.trim() || undefined,
      });
      toast.success(
        `Paid ${formatMoney(payAmt)} toward ${updated.expenseNumber} (${updated.status})`,
      );
      onPaid();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to settle vendor bill');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(expense)}
      onClose={onClose}
      title={expense ? `Settle Vendor Bill — ${expense.expenseNumber}` : 'Pay Expense'}
      description="Supports full or partial vendor payments. Automatically posts PV journal clearing Accounts Payable."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handlePay} loading={saving}>Post Payment Voucher</Button>
        </>
      }
    >
      {expense && (
        <div className="space-y-3.5">
          <div className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="font-semibold text-foreground">{expense.vendorName}</span>
              <span className="font-mono text-muted">{expense.billReference || expense.expenseNumber}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Net Payable (after TDS {formatMoney(expense.tdsAmount)}): {formatMoney(expense.totalAmount - expense.tdsAmount)}</span>
              <span>Paid so far: {formatMoney(expense.paidAmount)}</span>
            </div>
            <div className="flex justify-between font-bold text-primary pt-1 border-t border-border">
              <span>Remaining Balance Due</span>
              <span className="font-mono">{formatMoney(expense.remainingBalance)}</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Pay From Account *</label>
            <Combobox
              value={paymentAccountId}
              onChange={setPaymentAccountId}
              placeholder="Select Cash / Bank / Wallet…"
              options={cashBankAccounts}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Payment Amount (NPR) *"
              type="number"
              min="0.01"
              max={String(expense.remainingBalance)}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Input
              label="Payment Date"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              options={[
                { value: 'BANK_TRANSFER', label: 'Bank Transfer / ConnectIPS' },
                { value: 'CASH', label: 'Cash' },
                { value: 'CHEQUE', label: 'Cheque' },
                { value: 'DIGITAL_WALLET', label: 'FonePay / eSewa / Khalti' },
              ]}
            />
            <Input
              label="Cheque / IPS / Ref #"
              placeholder="e.g. CHQ-44021"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
