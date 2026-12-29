import { useEffect, useState } from 'react';
import { Banknote, Wallet } from 'lucide-react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import { suppliersApi } from './api';
import type { Supplier, SupplierLedgerRow, SupplierStatement } from './types';

/**
 * A supplier's running account: what was billed, what was paid, what is still owed.
 *
 * <p>Stock receipts land here on their own, so most of this is read. What it adds is the two
 * things the lab cannot do from the stock screen — record a payment, and carry in the balance a
 * supplier was already owed when the lab moved onto this system.
 */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function SupplierLedgerModal({
  supplier,
  canWrite,
  onClose,
  onChanged,
}: {
  supplier: Supplier;
  canWrite: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [statement, setStatement] = useState<SupplierStatement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso());
  const [payRef, setPayRef] = useState('');
  const [openingAmount, setOpeningAmount] = useState('');
  const [openingAsOf, setOpeningAsOf] = useState('');

  useEffect(() => {
    let cancelled = false;
    suppliersApi
      .ledger(supplier.id)
      .then((s) => {
        if (!cancelled) setStatement(s);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof ApiError ? e.message : t('Could not load the ledger'));
      });
    return () => {
      cancelled = true;
    };
  }, [supplier.id, t]);

  // An opening balance can only ever be the first row: the running balance is stamped per entry,
  // so one inserted later would leave every earlier row wrong.
  const hasHistory = (statement?.entries.length ?? 0) > 0;

  async function run(action: () => Promise<SupplierStatement>, success: string) {
    setBusy(true);
    setError(null);
    try {
      setStatement(await action());
      toast.success(success);
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  }

  const money = (n: number) =>
    `NPR ${n.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const toneFor = (row: SupplierLedgerRow) =>
    row.entryType === 'PAYMENT' ? 'success' : row.entryType === 'OPENING' ? 'warning' : 'neutral';

  return (
    <Modal
      open
      onClose={onClose}
      title={t('Supplier ledger — {name}', { name: supplier.name })}
      description={t('Everything billed and paid, with what is still owed.')}
      size="lg"
      footer={<ModalCancelButton>{t('Close')}</ModalCancelButton>}
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Summary label={t('Opening')} value={money(statement?.openingBalance ?? 0)} />
          <Summary label={t('Billed')} value={money(statement?.totalBilled ?? 0)} />
          <Summary label={t('Paid')} value={money(statement?.totalPaid ?? 0)} />
          <Summary
            label={t('Owed now')}
            value={money(statement?.closingBalance ?? 0)}
            emphasis={(statement?.closingBalance ?? 0) > 0}
          />
        </div>

        {canWrite && (
          <div className="grid gap-3 sm:grid-cols-2">
            <form
              className="space-y-2 rounded-lg border border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                const amount = Number(payAmount);
                if (!Number.isFinite(amount) || amount <= 0) return;
                void run(
                  () =>
                    suppliersApi
                      .pay(supplier.id, {
                        amount,
                        paidOn: payDate || undefined,
                        referenceNo: payRef || undefined,
                      })
                      .then((s) => {
                        setPayAmount('');
                        setPayDate(todayIso());
                        setPayRef('');
                        return s;
                      }),
                  t('Payment recorded'),
                );
              }}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Banknote className="h-4 w-4 text-muted" aria-hidden />
                {t('Record a payment')}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  label={t('Amount')}
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={t('Amount')}
                />
                <Input
                  label={t('Payment date')}
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                />
              </div>
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder={t('Cheque / reference (optional)')}
                aria-label={t('Reference')}
              />
              <Button type="submit" disabled={busy || !payAmount} className="w-full">
                {t('Record payment')}
              </Button>
            </form>

            <form
              className="space-y-2 rounded-lg border border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                const amount = Number(openingAmount);
                if (!Number.isFinite(amount) || amount <= 0) return;
                void run(
                  () =>
                    suppliersApi
                      .setOpeningBalance(supplier.id, {
                        amount,
                        asOf: openingAsOf || undefined,
                      })
                      .then((s) => {
                        setOpeningAmount('');
                        return s;
                      }),
                  t('Opening balance recorded'),
                );
              }}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Wallet className="h-4 w-4 text-muted" aria-hidden />
                {t('Balance brought forward')}
              </div>
              {hasHistory ? (
                <p className="text-xs text-muted">
                  {t(
                    'This account already has entries, so an opening balance can no longer be set. Record an adjustment instead, which stays visible on the ledger.',
                  )}
                </p>
              ) : (
                <>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={openingAmount}
                    onChange={(e) => setOpeningAmount(e.target.value)}
                    placeholder={t('Amount already owed')}
                    aria-label={t('Amount already owed')}
                  />
                  <Input
                    type="date"
                    value={openingAsOf}
                    onChange={(e) => setOpeningAsOf(e.target.value)}
                    aria-label={t('As of date')}
                  />
                  <Button type="submit" variant="secondary" disabled={busy || !openingAmount} className="w-full">
                    {t('Set opening balance')}
                  </Button>
                </>
              )}
            </form>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted/60 text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2">{t('Date')}</th>
                <th className="px-3 py-2">{t('Type')}</th>
                <th className="px-3 py-2">{t('Details')}</th>
                <th className="px-3 py-2 text-right">{t('Amount')}</th>
                <th className="px-3 py-2 text-right">{t('Balance')}</th>
              </tr>
            </thead>
            <tbody>
              {statement?.entries.length ? (
                statement.entries.map((row) => (
                  <tr key={row.id} className="border-t border-border/70">
                    <td className="whitespace-nowrap px-3 py-2">{row.entryDate}</td>
                    <td className="px-3 py-2">
                      <Badge tone={toneFor(row)}>{row.entryType}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      <div>{row.description ?? '—'}</div>
                      {row.referenceNo && (
                        <div className="text-xs text-muted">{row.referenceNo}</div>
                      )}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${
                        row.amount < 0 ? 'text-success' : ''
                      }`}
                    >
                      {money(row.amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums font-medium">
                      {money(row.runningBalance)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-muted">
                    {statement
                      ? t('Nothing on this account yet. Receiving stock from this supplier will bill it here.')
                      : t('Loading…')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}

function Summary({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className={`tabular-nums ${emphasis ? 'font-semibold text-foreground' : ''}`}>{value}</div>
    </div>
  );
}
