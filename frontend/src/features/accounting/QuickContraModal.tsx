import { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import type { Account } from './types';

export function QuickContraModal({
  open,
  onClose,
  accounts,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  onSaved: () => void;
}) {
  const toast = useToast();
  const liquidAccounts = accounts.filter(
    (a) => a.active && (a.subType === 'CASH' || a.subType === 'BANK' || a.subType === 'WALLET'),
  );

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amount, setAmount] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const cash = liquidAccounts.find((a) => a.subType === 'CASH') ?? liquidAccounts[0];
    const bank = liquidAccounts.find((a) => a.subType === 'BANK' && a.id !== cash?.id) ?? liquidAccounts[1];
    setFromId(cash ? String(cash.id) : '');
    setToId(bank ? String(bank.id) : '');
    setAmount('');
    setEntryDate(new Date().toISOString().slice(0, 10));
    setNarration('');
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!fromId || !toId || fromId === toId) {
      toast.error('Select two different Cash / Bank / Wallet accounts');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error('Enter a valid transfer amount');
      return;
    }
    const fromAcc = liquidAccounts.find((a) => String(a.id) === fromId);
    const toAcc = liquidAccounts.find((a) => String(a.id) === toId);
    const desc =
      narration.trim() ||
      `Contra transfer from ${fromAcc?.name ?? 'Cash'} to ${toAcc?.name ?? 'Bank'}`;

    setSaving(true);
    try {
      await accountingApi.createJournal({
        voucherType: 'CONTRA',
        entryDate,
        narration: desc,
        postImmediately: true,
        lines: [
          {
            accountId: Number(toId),
            debitAmount: amt,
            creditAmount: 0,
            description: `Deposit / Transfer in from ${fromAcc?.code ?? ''}`,
            departmentCode: 'ADMIN',
          },
          {
            accountId: Number(fromId),
            debitAmount: 0,
            creditAmount: amt,
            description: `Transfer out to ${toAcc?.code ?? ''}`,
            departmentCode: 'ADMIN',
          },
        ],
      });
      toast.success('Contra voucher posted to General Ledger');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to post contra transfer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Quick Cash / Bank Transfer (Contra Voucher)" size="md">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="rounded-lg border border-border bg-surface-subtle p-3 text-[11px] text-muted-foreground flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-primary shrink-0" />
          <span>
            Automatically posts a balanced <strong>CONTRA</strong> voucher (<strong>DR</strong> Destination Account /{' '}
            <strong>CR</strong> Source Account) for cash deposits, ATM withdrawals, or wallet settlements.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-semibold text-foreground">From Account (Credit / Out)</label>
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
              required
            >
              {liquidAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-foreground">To Account (Debit / In)</label>
            <select
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
              required
            >
              {liquidAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Transfer Amount (NPR)"
            type="number"
            min="1"
            step="0.01"
            placeholder="e.g. 50000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <Input
            label="Transfer Date"
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            required
          />
        </div>

        <Input
          label="Narration / Deposit Slip Ref"
          placeholder="e.g. Cash counter deposit to Nabil Bank · Slip #4421"
          value={narration}
          onChange={(e) => setNarration(e.target.value)}
        />

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            Post Contra Voucher
          </Button>
        </div>
      </form>
    </Modal>
  );
}
