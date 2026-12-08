import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import type { Account, VoucherType } from './types';

interface DraftLine {
  accountId: string;
  debitAmount: string;
  creditAmount: string;
  description: string;
}

interface JournalVoucherModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  onCreated: () => void;
}

export function JournalVoucherModal({ open, onClose, accounts, onCreated }: JournalVoucherModalProps) {
  const toast = useToast();
  const [voucherType, setVoucherType] = useState<VoucherType>('JOURNAL');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState('');
  const [postImmediately, setPostImmediately] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([
    { accountId: '', debitAmount: '', creditAmount: '', description: '' },
    { accountId: '', debitAmount: '', creditAmount: '', description: '' },
  ]);

  const accountOptions = useMemo(
    () =>
      accounts
        .filter((a) => a.active)
        .map((a) => ({
          value: String(a.id),
          label: `${a.code} — ${a.name}`,
          badge: a.accountType,
        })),
    [accounts],
  );

  const totals = useMemo(() => {
    let dr = 0;
    let cr = 0;
    for (const l of lines) {
      dr += Number(l.debitAmount) || 0;
      cr += Number(l.creditAmount) || 0;
    }
    return { dr, cr, balanced: dr > 0 && Math.abs(dr - cr) < 0.005 };
  }, [lines]);

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handleSubmit = async () => {
    if (!narration.trim()) {
      toast.error('Please enter voucher narration');
      return;
    }
    if (!totals.balanced) {
      toast.error('Total Debit must equal Total Credit and be greater than zero');
      return;
    }
    const parsedLines = lines
      .filter((l) => l.accountId && ((Number(l.debitAmount) || 0) > 0 || (Number(l.creditAmount) || 0) > 0))
      .map((l) => ({
        accountId: Number(l.accountId),
        debitAmount: Number(l.debitAmount) || 0,
        creditAmount: Number(l.creditAmount) || 0,
        description: l.description.trim() || undefined,
      }));
    if (parsedLines.length < 2) {
      toast.error('At least 2 valid lines are required');
      return;
    }

    setSaving(true);
    try {
      const created = await accountingApi.createJournal({
        voucherType,
        entryDate,
        narration: narration.trim(),
        postImmediately,
        lines: parsedLines,
      });
      toast.success(`Voucher ${created.voucherNumber} created (${created.status})`);
      setNarration('');
      setLines([
        { accountId: '', debitAmount: '', creditAmount: '', description: '' },
        { accountId: '', debitAmount: '', creditAmount: '', description: '' },
      ]);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create journal voucher');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Double-Entry Journal Voucher"
      description="Debits and credits must balance before posting to the General Ledger."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} loading={saving} disabled={!totals.balanced}>
            {postImmediately ? 'Save & Post Voucher' : 'Save as Draft'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">Voucher Type</label>
            <Select
              size="sm"
              value={voucherType}
              onChange={(e) => setVoucherType(e.target.value as VoucherType)}
              options={[
                { value: 'JOURNAL', label: 'Journal Voucher (JV)' },
                { value: 'PAYMENT', label: 'Payment Voucher (PV)' },
                { value: 'RECEIPT', label: 'Receipt Voucher (RV)' },
                { value: 'CONTRA', label: 'Contra (Cash <-> Bank)' },
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">Entry Date</label>
            <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="h-8 text-sm" />
          </div>
          <div className="flex items-end pb-1.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={postImmediately}
                onChange={(e) => setPostImmediately(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Post immediately to General Ledger
            </label>
          </div>
        </div>

        <Input
          label="Narration / Particulars"
          placeholder="e.g. Monthly clinic rent paid via bank transfer"
          value={narration}
          onChange={(e) => setNarration(e.target.value)}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">Ledger Lines</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                setLines((prev) => [...prev, { accountId: '', debitAmount: '', creditAmount: '', description: '' }])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Add Line
            </Button>
          </div>

          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-muted/30 p-2.5 sm:grid-cols-12 items-center"
              >
                <div className="sm:col-span-5">
                  <Combobox
                    size="sm"
                    value={line.accountId}
                    onChange={(val) => updateLine(idx, { accountId: val })}
                    placeholder="Select account…"
                    options={accountOptions}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Debit"
                    value={line.debitAmount}
                    onChange={(e) => updateLine(idx, { debitAmount: e.target.value, creditAmount: e.target.value ? '' : line.creditAmount })}
                    className="h-8 text-xs text-right tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Credit"
                    value={line.creditAmount}
                    onChange={(e) => updateLine(idx, { creditAmount: e.target.value, debitAmount: e.target.value ? '' : line.debitAmount })}
                    className="h-8 text-xs text-right tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    placeholder="Line note"
                    value={line.description}
                    onChange={(e) => updateLine(idx, { description: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  {lines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold">
            <div className="flex items-center gap-4 tabular-nums">
              <span>Total Debit: {formatMoney(totals.dr)}</span>
              <span>Total Credit: {formatMoney(totals.cr)}</span>
            </div>
            <span className={totals.balanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
              {totals.balanced
                ? 'Balanced (DR = CR)'
                : `Difference: ${formatMoney(Math.abs(totals.dr - totals.cr))}`}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
