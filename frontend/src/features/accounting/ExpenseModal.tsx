import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import type { Account } from './types';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  onCreated: () => void;
}

export function ExpenseModal({ open, onClose, accounts, onCreated }: ExpenseModalProps) {
  const toast = useToast();
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = useState('');
  const [vendorPan, setVendorPan] = useState('');
  const [categoryAccountId, setCategoryAccountId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [vatAmount, setVatAmount] = useState('0');
  const [tdsAmount, setTdsAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [billReference, setBillReference] = useState('');
  const [notes, setNotes] = useState('');
  const [payImmediately, setPayImmediately] = useState(true);
  const [saving, setSaving] = useState(false);

  const expenseAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.active && a.accountType === 'EXPENSE')
        .map((a) => ({ value: String(a.id), label: `${a.code} — ${a.name}`, badge: a.subType })),
    [accounts],
  );

  const cashBankAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.active && (a.subType === 'CASH' || a.subType === 'BANK' || a.subType === 'WALLET'))
        .map((a) => ({ value: String(a.id), label: `${a.code} — ${a.name}`, badge: a.subType })),
    [accounts],
  );

  const sub = Number(subtotal) || 0;
  const vat = Number(vatAmount) || 0;
  const tds = Number(tdsAmount) || 0;
  const total = sub + vat;
  const netPayable = Math.max(0, total - tds);

  const handleSubmit = async () => {
    if (!vendorName.trim() || !categoryAccountId || sub <= 0) {
      toast.error('Vendor name, expense account, and positive subtotal are required');
      return;
    }
    if (payImmediately && !paymentAccountId) {
      toast.error('Select a cash/bank account to pay immediately');
      return;
    }
    setSaving(true);
    try {
      const created = await accountingApi.createExpense({
        expenseDate,
        vendorName: vendorName.trim(),
        vendorPan: vendorPan.trim() || undefined,
        categoryAccountId: Number(categoryAccountId),
        paymentAccountId: paymentAccountId ? Number(paymentAccountId) : undefined,
        subtotal: sub,
        vatAmount: vat,
        tdsAmount: tds,
        paymentMethod,
        billReference: billReference.trim() || undefined,
        notes: notes.trim() || undefined,
        payImmediately,
      });
      toast.success(`Expense ${created.expenseNumber} recorded (${created.status})`);
      setVendorName('');
      setVendorPan('');
      setSubtotal('');
      setVatAmount('0');
      setTdsAmount('0');
      setBillReference('');
      setNotes('');
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record expense');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Vendor Bill / Expense"
      description="Automatically posts to Expense, Accounts Payable, TDS Payable, and Cash/Bank."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} loading={saving}>
            {payImmediately ? 'Record & Pay Now' : 'Save as Draft'}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label="Expense Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
          />
          <Input
            label="Vendor / Payee Name *"
            placeholder="e.g. Nepal Electricity Authority"
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
          />
          <Input
            label="Vendor PAN / VAT No."
            placeholder="Optional 9-digit PAN"
            value={vendorPan}
            onChange={(e) => setVendorPan(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Expense Account *</label>
            <Combobox
              value={categoryAccountId}
              onChange={setCategoryAccountId}
              placeholder="Search expense account…"
              options={expenseAccounts}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Payment Account</label>
            <Combobox
              value={paymentAccountId}
              onChange={setPaymentAccountId}
              placeholder="Select Cash / Bank account…"
              options={cashBankAccounts}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input
            label="Subtotal (NPR) *"
            type="number"
            min="0"
            step="0.01"
            value={subtotal}
            onChange={(e) => setSubtotal(e.target.value)}
          />
          <Input
            label="VAT Amount"
            type="number"
            min="0"
            step="0.01"
            value={vatAmount}
            onChange={(e) => setVatAmount(e.target.value)}
          />
          <Input
            label="TDS Withheld"
            type="number"
            min="0"
            step="0.01"
            value={tdsAmount}
            onChange={(e) => setTdsAmount(e.target.value)}
          />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Payment Method</label>
            <Select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              options={[
                { value: 'BANK_TRANSFER', label: 'Bank Transfer / ConnectIPS' },
                { value: 'CASH', label: 'Cash' },
                { value: 'CHEQUE', label: 'Cheque' },
                { value: 'DIGITAL_WALLET', label: 'FonePay / Wallet' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Vendor Bill / Invoice Ref"
            placeholder="e.g. INV-2083-441"
            value={billReference}
            onChange={(e) => setBillReference(e.target.value)}
          />
          <Input
            label="Notes"
            placeholder="Optional remarks"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/30 px-3 py-2 text-xs">
          <label className="inline-flex items-center gap-2 font-medium text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={payImmediately}
              onChange={(e) => setPayImmediately(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Approve & pay immediately (auto-posts to General Ledger)
          </label>
          <div className="flex items-center gap-4 font-semibold tabular-nums">
            <span>Total Bill: {formatMoney(total)}</span>
            <span className="text-primary">Net Payable: {formatMoney(netPayable)}</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
