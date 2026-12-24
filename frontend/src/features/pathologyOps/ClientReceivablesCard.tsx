import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, RefreshCw, Wallet } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { pathologyOpsApi } from './api';
import type { ClientReceivable } from './types';

/**
 * The "who owes us money and how late" worklist.
 *
 * Ordered worst-overdue first and showing only clients with something outstanding, so it reads as
 * a list of people to chase rather than a directory of accounts.
 *
 * <p>The ageing book reads at REPORTING_READ and settling reads at PAYMENT_WRITE, matching the API
 * — {@code GET /pathology-ops/partners/receivables} was LAB_ORDER_READ, which all nine seeded roles
 * hold, so this whole card used to render for a sample collector.
 */
export function ClientReceivablesCard({ onSettled }: { onSettled?: () => Promise<void> | void }) {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.REPORTING_READ);
  const canSettle = hasPermission(PERMISSIONS.PAYMENT_WRITE);
  const [rows, setRows] = useState<ClientReceivable[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [settlingId, setSettlingId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!canRead) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setRows(await pathologyOpsApi.listClientReceivables());
    } catch {
      // Non-fatal: the rest of the B2B desk still works without this worklist.
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          outstanding: acc.outstanding + r.balance,
          overdue: acc.overdue + r.overdue1to30 + r.overdue31to60 + r.overdue61to90 + r.overdue90plus,
          critical: acc.critical + r.overdue61to90 + r.overdue90plus,
        }),
        { outstanding: 0, overdue: 0, critical: 0 },
      ),
    [rows],
  );

  const openSettle = (row: ClientReceivable) => {
    setSettlingId(row.clientId);
    // Pre-filled with what they owe, since settling in full is the common case.
    setAmount(row.balance > 0 ? String(row.balance) : '');
    setReference('');
  };

  const settle = async (row: ClientReceivable) => {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error(t('Enter a settlement amount greater than zero'));
      return;
    }
    setSaving(true);
    try {
      await pathologyOpsApi.recordPartnerPayment(row.clientId, {
        amount: parsed,
        entryType: 'PAYMENT',
        paymentMethod: method,
        referenceNo: reference.trim() || undefined,
      });
      toast.success(
        t('Recorded {amount} from {client} — oldest invoices cleared first', {
          amount: formatMoney(parsed),
          client: row.clientName,
        }),
      );
      setSettlingId(null);
      // Refresh the partner cards too: they show the same client's balance from the parent's data,
      // and leaving them stale puts two different figures for one client on the same screen.
      await Promise.all([load(), onSettled?.()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to record the settlement'));
    } finally {
      setSaving(false);
    }
  };

  // Nothing to show rather than an empty card with a Refresh button that 403s.
  if (!canRead) {
    return null;
  }

  return (
    <Card className="xl:col-span-12">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <Wallet className="h-4 w-4 text-primary" aria-hidden />
            {t('Client Receivables')}
          </span>
        }
        description={t('What each client owes and how overdue it is — worst first')}
        action={
          <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            {t('Refresh')}
          </Button>
        }
      />
      <CardBody className="space-y-3">
        {/* Totals first: the figures a desk reads before deciding who to call. */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            { label: t('Outstanding'), value: totals.outstanding, tone: 'text-foreground' },
            { label: t('Overdue'), value: totals.overdue, tone: totals.overdue > 0 ? 'text-amber-600' : 'text-muted' },
            { label: t('60+ days'), value: totals.critical, tone: totals.critical > 0 ? 'text-danger' : 'text-muted' },
          ].map((tile) => (
            <div key={tile.label} className="min-w-0 rounded-lg border border-border bg-surface-muted/30 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wide text-muted">{tile.label}</div>
              <div className={`truncate font-mono text-sm font-bold tabular-nums ${tile.tone}`}>
                {formatMoney(tile.value)}
              </div>
            </div>
          ))}
        </div>

        {loading && rows.length === 0 ? (
          <div className="space-y-2 py-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-surface-muted" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">
            {t('Every client is settled up — nothing outstanding.')}
          </div>
        ) : (
          rows.map((row) => {
            const worst = row.overdue90plus > 0 ? 90 : row.overdue61to90 > 0 ? 61 : row.overdue31to60 > 0 ? 31 : row.overdue1to30 > 0 ? 1 : 0;
            const isOpen = expanded === row.clientId;
            return (
              <div
                key={row.clientId}
                className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : row.clientId)}
                    className="flex items-center gap-1.5 text-left"
                    aria-expanded={isOpen}
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-muted" aria-hidden />
                    )}
                    <span>
                      <span className="font-bold text-foreground">{row.clientName}</span>
                      <span className="ml-1.5 text-[11px] text-muted">
                        {row.clientCode} · {t('{days}d terms', { days: row.creditDays })}
                        {row.invoices.length > 0 &&
                          ` · ${t('{count} open', { count: row.invoices.length })}`}
                      </span>
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    {row.overLimit && (
                      <Badge tone="danger">
                        <AlertTriangle className="h-3 w-3" aria-hidden /> {t('Over limit')}
                      </Badge>
                    )}
                    {worst >= 61 ? (
                      <Badge tone="danger">{t('{days}+ days late', { days: worst })}</Badge>
                    ) : worst > 0 ? (
                      <Badge tone="warning">{t('{days}+ days late', { days: worst })}</Badge>
                    ) : (
                      <Badge tone="success">{t('Current')}</Badge>
                    )}
                    <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                      {formatMoney(row.balance)}
                    </span>
                  </div>
                </div>

                {/* Ageing strip. unInvoiced is shown only when non-zero so the row stays quiet for
                    the ordinary case, but it is always what makes the buckets reconcile. */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: t('Not due'), value: row.notYetDue, tone: 'border-border text-muted' },
                    { label: '1–30', value: row.overdue1to30, tone: 'border-amber-300 text-amber-700' },
                    { label: '31–60', value: row.overdue31to60, tone: 'border-amber-400 text-amber-800' },
                    { label: '61–90', value: row.overdue61to90, tone: 'border-red-300 text-danger' },
                    { label: '90+', value: row.overdue90plus, tone: 'border-red-400 text-danger' },
                    ...(row.unInvoiced !== 0
                      ? [
                          {
                            label: row.unInvoiced < 0 ? t('On account') : t('Uninvoiced'),
                            value: Math.abs(row.unInvoiced),
                            tone: 'border-border text-muted',
                          },
                        ]
                      : []),
                  ]
                    .filter((b) => b.value !== 0)
                    .map((b) => (
                      <span
                        key={b.label}
                        className={`inline-flex items-center gap-1 rounded border bg-surface px-2 py-0.5 text-[11px] ${b.tone}`}
                      >
                        <span>{b.label}</span>
                        <span className="font-mono font-semibold tabular-nums">{formatMoney(b.value)}</span>
                      </span>
                    ))}
                </div>

                {isOpen && (
                  <div className="space-y-2 pt-1">
                    {row.invoices.length === 0 ? (
                      <p className="text-[11px] text-muted">
                        {t('No open invoices — this balance is from account entries, not invoices.')}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="border-b border-border text-left uppercase text-muted">
                              <th className="py-1 pr-2">{t('Invoice')}</th>
                              <th className="px-2 py-1">{t('Issued')}</th>
                              <th className="px-2 py-1">{t('Due')}</th>
                              <th className="px-2 py-1 text-right">{t('Total')}</th>
                              <th className="px-2 py-1 text-right">{t('Outstanding')}</th>
                              <th className="px-2 py-1 text-right">{t('Late')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {row.invoices.map((inv) => (
                              <tr key={inv.invoiceId} className="border-b border-border/60 last:border-0">
                                <td className="py-1 pr-2 font-mono">{inv.invoiceNumber ?? '—'}</td>
                                <td className="px-2 py-1 text-muted">{inv.issuedOn ?? '—'}</td>
                                <td className="px-2 py-1 text-muted">{inv.dueDate ?? '—'}</td>
                                <td className="px-2 py-1 text-right font-mono tabular-nums">
                                  {formatMoney(inv.total)}
                                </td>
                                <td className="px-2 py-1 text-right font-mono font-semibold tabular-nums">
                                  {formatMoney(inv.balance)}
                                </td>
                                <td className="px-2 py-1 text-right">
                                  {inv.daysOverdue > 0 ? (
                                    <span className={inv.daysOverdue > 60 ? 'text-danger' : 'text-amber-700'}>
                                      {t('{days}d', { days: inv.daysOverdue })}
                                    </span>
                                  ) : (
                                    <span className="text-muted">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {!canSettle ? null : settlingId === row.clientId ? (
                      <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5 space-y-2">
                        <p className="text-[11px] text-muted">
                          {t('Applied to the oldest invoices first; anything extra stays on their account.')}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Input
                            label={t('Amount')}
                            type="number"
                            min={0}
                            step="any"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                          />
                          <Select
                            label={t('Method')}
                            options={[
                              { value: 'BANK_TRANSFER', label: t('Bank transfer') },
                              { value: 'CHEQUE', label: t('Cheque') },
                              { value: 'CASH', label: t('Cash') },
                              { value: 'DIGITAL_WALLET', label: t('Digital wallet') },
                            ]}
                            value={method}
                            onChange={(e) => setMethod(e.target.value)}
                          />
                          <Input
                            label={t('Reference')}
                            placeholder={t('Cheque / txn no.')}
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <Button size="sm" loading={saving} onClick={() => void settle(row)}>
                            {t('Record settlement')}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => setSettlingId(null)}>
                            {t('Cancel')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => openSettle(row)}>
                        <Wallet className="h-3.5 w-3.5" aria-hidden /> {t('Record settlement')}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </CardBody>
    </Card>
  );
}
