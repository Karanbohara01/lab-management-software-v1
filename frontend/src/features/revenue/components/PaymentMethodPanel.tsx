import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';
import { formatAmount, formatMoney } from '@/lib/money';
import type { PaymentMethod } from '@/features/billing/types';
import { useT, type Translate } from '@/i18n';
import { MoneyTable, type MoneyColumn } from './MoneyTable';
import { PAYMENT_METHOD_LABEL, type CashierTotal, type CollectionSummary, type MethodTotal } from '../types';

/** `system:ESEWA` is the gateway recording its own verified payment, not a person at a till. */
function cashierLabel(t: Translate, receivedBy: string): string {
  if (receivedBy.startsWith('system:')) return t('{provider} (online gateway)', { provider: receivedBy.slice('system:'.length) });
  if (receivedBy === 'system') return t('System');
  return receivedBy;
}

const SHORT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  DIGITAL_WALLET: 'Wallet',
  BANK_TRANSFER: 'Bank',
  CARD: 'Card',
  CHEQUE: 'Cheque',
  CREDIT: 'Credit',
};

const MATRIX_METHOD_ORDER: PaymentMethod[] = ['CASH', 'DIGITAL_WALLET', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'CREDIT'];

const methodColumns = (t: Translate): MoneyColumn<MethodTotal>[] => [
  { key: 'method', header: t('Payment method'), cell: (r) => t(PAYMENT_METHOD_LABEL[r.method] ?? r.method), sortValue: (r) => r.method, align: 'left' },
  { key: 'transactions', header: t('Transactions'), amount: (r) => r.transactions, total: true, format: 'count' },
  { key: 'amount', header: t('Amount collected'), amount: (r) => r.amount, total: true },
];

const cashierColumns = (t: Translate): MoneyColumn<CashierTotal>[] => [
  { key: 'receivedBy', header: t('Received by'), cell: (r) => cashierLabel(t, r.receivedBy), sortValue: (r) => r.receivedBy, align: 'left' },
  { key: 'transactions', header: t('Transactions'), amount: (r) => r.transactions, total: true, format: 'count' },
  { key: 'amount', header: t('Amount collected'), amount: (r) => r.amount, total: true },
];

/**
 * Daily reconciliation: what came in, by tender, by cashier, and as a Cashier × Tender
 * shift handover matrix so reception/accounts can verify physical cash per drawer.
 */
export function PaymentMethodPanel({ collections }: { collections: CollectionSummary }) {
  const t = useT();
  const [view, setView] = useState<'summary' | 'matrix'>('summary');
  const matrixData = collections.byCashierMethod ?? [];

  const activeMethods = useMemo(() => {
    const present = new Set(matrixData.map((m) => m.method));
    return MATRIX_METHOD_ORDER.filter((m) => present.has(m));
  }, [matrixData]);

  const matrixRows = useMemo(() => {
    const map = new Map<string, { receivedBy: string; byMethod: Partial<Record<PaymentMethod, number>>; total: number }>();
    for (const row of matrixData) {
      let entry = map.get(row.receivedBy);
      if (!entry) {
        entry = { receivedBy: row.receivedBy, byMethod: {}, total: 0 };
        map.set(row.receivedBy, entry);
      }
      entry.byMethod[row.method] = (entry.byMethod[row.method] ?? 0) + row.amount;
      entry.total += row.amount;
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [matrixData]);

  return (
    <div className="divide-y divide-border">
      {matrixRows.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-muted/30">
          <span className="text-[11px] font-medium text-muted">
            {view === 'matrix' ? t('Cashier × Tender drawer sheet') : t('Tender & cashier totals')}
          </span>
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setView('summary')}
              className={cn(
                'rounded px-2 py-0.5 font-medium transition-colors',
                view === 'summary' ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground',
              )}
            >
              {t('Summary')}
            </button>
            <button
              type="button"
              onClick={() => setView('matrix')}
              className={cn(
                'rounded px-2 py-0.5 font-medium transition-colors',
                view === 'matrix' ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground',
              )}
            >
              {t('Shift handover')}
            </button>
          </div>
        </div>
      )}

      {view === 'matrix' && matrixRows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-muted/40 text-left text-[11px] font-semibold text-muted">
                <th scope="col" className="px-3 py-2">{t('Cashier')}</th>
                {activeMethods.map((m) => (
                  <th key={m} scope="col" className="px-2.5 py-2 text-right whitespace-nowrap">
                    {t(SHORT_METHOD_LABEL[m])}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-right">{t('Total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {matrixRows.map((row) => (
                <tr key={row.receivedBy} className="hover:bg-surface-muted/30">
                  <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">
                    {cashierLabel(t, row.receivedBy)}
                  </td>
                  {activeMethods.map((m) => {
                    const val = row.byMethod[m] ?? 0;
                    return (
                      <td
                        key={m}
                        className={cn(
                          'px-2.5 py-2 text-right tabular-nums whitespace-nowrap',
                          val > 0 ? 'text-foreground' : 'text-muted/50',
                        )}
                      >
                        {val > 0 ? formatAmount(val) : '—'}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground whitespace-nowrap">
                    {formatAmount(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-surface-muted/40 font-semibold">
                <td className="px-3 py-2 text-foreground">{t('Total')}</td>
                {activeMethods.map((m) => {
                  const colSum = matrixRows.reduce((acc, r) => acc + (r.byMethod[m] ?? 0), 0);
                  return (
                    <td key={m} className="px-2.5 py-2 text-right tabular-nums text-foreground whitespace-nowrap">
                      {formatAmount(colSum)}
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right tabular-nums text-primary whitespace-nowrap">
                  {formatAmount(collections.grossCollected)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <>
          <MoneyTable
            columns={methodColumns(t)}
            rows={collections.byMethod}
            rowKey={(r) => r.method}
            initialSort={{ key: 'amount' }}
            emptyMessage={t('No payments were received in this period.')}
            footerLabel={t('All methods')}
          />
          {collections.onAccount > 0 && (
            <div className="flex items-start gap-2 bg-surface-muted/50 px-3 py-2.5 text-caption text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                {t('{amount} of this was booked on account as a credit settlement, not money through the till. Cash, card, bank, wallet and cheque together come to', {
                  amount: formatMoney(collections.onAccount),
                })}{' '}
                <span className="font-medium text-foreground">{formatMoney(collections.cashAndBank)}</span>.
              </span>
            </div>
          )}
          {collections.byCashier.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 px-3 pb-1 pt-3">
                <h3 className="text-label uppercase text-muted">{t('By who received it')}</h3>
                <Tooltip content={t('Grouped by the username recorded on each payment. Gateway payments are attributed to the provider that verified them.')}>
                  <Info className="h-3 w-3 cursor-help text-muted" aria-hidden />
                </Tooltip>
              </div>
              <MoneyTable
                columns={cashierColumns(t)}
                rows={collections.byCashier}
                rowKey={(r) => r.receivedBy}
                initialSort={{ key: 'amount' }}
                footerLabel={t('Everyone')}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
