import { useMemo, useState, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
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
  canPost?: boolean;
  onCreated: () => void;
}

export function ExpenseModal({ open, onClose, accounts, canPost = true, onCreated }: ExpenseModalProps) {
  const toast = useToast();
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = useState('');
  const [vendorPan, setVendorPan] = useState('');
  const [categoryAccountId, setCategoryAccountId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [vatAmount, setVatAmount] = useState('0');
  const [vatRecoverable, setVatRecoverable] = useState(true);
  const [tdsAmount, setTdsAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [billReference, setBillReference] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentFileName, setAttachmentFileName] = useState('');
  const [attachmentDataUri, setAttachmentDataUri] = useState('');
  const [payImmediately, setPayImmediately] = useState(canPost);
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

  const handleBillFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3_000_000) {
      toast.error('Bill attachment must be under 3 MB');
      return;
    }
    setAttachmentFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setAttachmentDataUri(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!vendorName.trim() || !categoryAccountId || sub <= 0) {
      toast.error('Vendor name, expense account, and positive subtotal are required');
      return;
    }
    if (canPost && payImmediately && !paymentAccountId) {
      toast.error('Select a cash/bank account to pay immediately');
      return;
    }
    setSaving(true);
    try {
      const created = await accountingApi.createExpense({
        expenseDate,
        dueDate: dueDate || expenseDate,
        vendorName: vendorName.trim(),
        vendorPan: vendorPan.trim() || undefined,
        categoryAccountId: Number(categoryAccountId),
        paymentAccountId: paymentAccountId ? Number(paymentAccountId) : undefined,
        subtotal: sub,
        vatAmount: vat,
        vatRecoverable,
        tdsAmount: tds,
        paymentMethod,
        billReference: billReference.trim() || undefined,
        notes: notes.trim() || undefined,
        attachmentFileName: attachmentFileName || undefined,
        attachmentDataUri: attachmentDataUri || undefined,
        payImmediately: canPost && payImmediately,
      });
      toast.success(`Expense ${created.expenseNumber} recorded (${created.status})`);
      setVendorName('');
      setVendorPan('');
      setSubtotal('');
      setVatAmount('0');
      setTdsAmount('0');
      setBillReference('');
      setNotes('');
      setAttachmentFileName('');
      setAttachmentDataUri('');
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
      description="Automatically splits Input VAT Credit (1150), TDS Payable (2110), Accounts Payable (2010), and Cash/Bank."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSubmit} loading={saving}>
            {canPost && payImmediately ? 'Record & Pay Now' : 'Save as Draft'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Bill Date"
            type="date"
            value={expenseDate}
            onChange={(e) => {
              setExpenseDate(e.target.value);
              if (!dueDate || dueDate === expenseDate) setDueDate(e.target.value);
            }}
          />
          <Input
            label="Due Date (AP Aging)"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <Input
            label="Vendor / Payee Name *"
            placeholder="e.g. Nepal Electricity Authority"
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
          />
          <Input
            label="Vendor PAN / VAT No."
            placeholder="9-digit PAN (for e-TDS)"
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

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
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
          <div>
            <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-surface px-3 py-2 text-xs font-medium hover:bg-surface-muted/40">
              <Upload className="h-3.5 w-3.5 text-primary" />
              <span className="truncate">{attachmentFileName || 'Attach Bill Scan (PDF/Img)'}</span>
              <input type="file" accept="application/pdf,image/*" onChange={handleBillFile} className="hidden" />
            </label>
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-border bg-surface-muted/30 px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={vatRecoverable}
                onChange={(e) => setVatRecoverable(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              VAT is recoverable Input Tax Credit (debit 1150 VAT Input Credit instead of expensing)
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
            {canPost ? (
              <label className="inline-flex items-center gap-2 font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={payImmediately}
                  onChange={(e) => setPayImmediately(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                Approve &amp; pay immediately (auto-posts to General Ledger)
              </label>
            ) : (
              <span className="text-muted">Saves as DRAFT (requires Approver to approve &amp; pay)</span>
            )}
            <div className="flex items-center gap-4 font-semibold tabular-nums">
              <span>Total Bill: {formatMoney(total)}</span>
              <span className="text-primary">Net Payable: {formatMoney(netPayable)}</span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
