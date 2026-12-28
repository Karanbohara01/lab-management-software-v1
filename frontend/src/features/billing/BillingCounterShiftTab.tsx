import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Lock,
  Printer,
  Unlock,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { billingCounterApi, type CashierShiftSummary } from './counterApi';

const COUNTER_PRESETS = ['Counter 1', 'Counter 2', 'OPD Counter', 'Lab Counter', 'Emergency Counter'];
const NPR_NOTES = [1000, 500, 100, 50, 20, 10, 5] as const;

interface Props {
  activeShift: CashierShiftSummary | null;
  history: CashierShiftSummary[];
  onRefresh: () => void;
}

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function printHandoverSlip(shift: CashierShiftSummary) {
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) return;
  const variance = shift.cashVariance ?? 0;
  const varianceLabel =
    variance === 0 ? 'EXACT' : variance > 0 ? `OVER +${formatMoney(variance)}` : `SHORT ${formatMoney(variance)}`;
  win.document.write(`<!DOCTYPE html>
<html>
<head>
<title>Cashier Shift Handover - ${shift.counterName}</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; width: 76mm; margin: 0 auto; padding: 10px; font-size: 12px; color: #0f172a; }
  h2 { font-size: 14px; text-align: center; margin: 0 0 4px; }
  .sub { text-align: center; font-size: 11px; color: #475569; margin-bottom: 10px; }
  hr { border: none; border-top: 1px dashed #94a3b8; margin: 8px 0; }
  .row { display: flex; justify-content: space-between; margin: 4px 0; }
  .bold { font-weight: 700; }
  .sign { margin-top: 28px; display: flex; justify-content: space-between; font-size: 11px; }
  .sign div { border-top: 1px solid #334155; padding-top: 4px; width: 44%; text-align: center; }
</style>
</head>
<body>
  <h2>CASHIER SHIFT HANDOVER</h2>
  <div class="sub">${shift.counterName} · ${shift.status}</div>
  <hr />
  <div class="row"><span>Cashier:</span><span class="bold">${shift.cashierName}</span></div>
  <div class="row"><span>Opened:</span><span>${fmtTime(shift.openedAt)}</span></div>
  <div class="row"><span>Closed:</span><span>${fmtTime(shift.closedAt)}</span></div>
  <div class="row"><span>Transactions:</span><span>${shift.transactionCount}</span></div>
  <hr />
  <div class="row"><span>Opening Float</span><span>${formatMoney(shift.openingFloat)}</span></div>
  <div class="row"><span>Cash Collected</span><span>${formatMoney(shift.totalCashCollected)}</span></div>
  <div class="row"><span>Digital Wallet / QR</span><span>${formatMoney(shift.totalWalletCollected)}</span></div>
  <div class="row"><span>Card</span><span>${formatMoney(shift.totalCardCollected)}</span></div>
  <div class="row"><span>Bank Transfer</span><span>${formatMoney(shift.totalBankCollected)}</span></div>
  <div class="row"><span>Cheque</span><span>${formatMoney(shift.totalChequeCollected)}</span></div>
  <div class="row"><span>Refunds Paid Out</span><span>-${formatMoney(shift.totalRefunds)}</span></div>
  <hr />
  <div class="row bold"><span>Total Net Collected</span><span>${formatMoney(shift.netCollected)}</span></div>
  <div class="row bold"><span>Expected Cash in Drawer</span><span>${formatMoney(shift.expectedCash)}</span></div>
  ${shift.countedCash != null ? `<div class="row bold"><span>Physical Cash Counted</span><span>${formatMoney(shift.countedCash)}</span></div>` : ''}
  ${shift.cashVariance != null ? `<div class="row bold"><span>Cash Variance</span><span>${varianceLabel}</span></div>` : ''}
  ${shift.closingNotes ? `<hr /><div><strong>Notes:</strong> ${shift.closingNotes}</div>` : ''}
  <div class="sign">
    <div>Cashier Sign</div>
    <div>Accounts / Supervisor</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

export function BillingCounterShiftTab({ activeShift, history, onRefresh }: Props) {
  const toast = useToast();
  const [counterName, setCounterName] = useState<string>('Counter 1');
  const [openingFloat, setOpeningFloat] = useState('0');
  const [opening, setOpening] = useState(false);

  const [notesCount, setNotesCount] = useState<Record<number, string>>({
    1000: '',
    500: '',
    100: '',
    50: '',
    20: '',
    10: '',
    5: '',
  });
  const [coinsAmount, setCoinsAmount] = useState('');
  const [manualCounted, setManualCounted] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [closing, setClosing] = useState(false);

  const denomTotal = useMemo(() => {
    let sum = 0;
    for (const d of NPR_NOTES) {
      const qty = parseInt(notesCount[d] || '0', 10);
      if (!Number.isNaN(qty) && qty > 0) sum += d * qty;
    }
    const coins = parseFloat(coinsAmount || '0');
    if (!Number.isNaN(coins) && coins > 0) sum += coins;
    return sum;
  }, [notesCount, coinsAmount]);

  const effectiveCountedCash = useMemo(() => {
    if (denomTotal > 0) return denomTotal;
    const m = parseFloat(manualCounted);
    return Number.isNaN(m) ? (activeShift?.expectedCash ?? 0) : m;
  }, [denomTotal, manualCounted, activeShift]);

  const liveVariance = activeShift ? effectiveCountedCash - activeShift.expectedCash : 0;

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    const fl = parseFloat(openingFloat || '0');
    if (Number.isNaN(fl) || fl < 0) {
      toast.error('Enter a valid opening cash float');
      return;
    }
    setOpening(true);
    try {
      await billingCounterApi.openShift({ counterName, openingFloat: fl });
      toast.success(`${counterName} shift opened`);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to open shift');
    } finally {
      setOpening(false);
    }
  }

  async function handleCloseShift() {
    if (!activeShift) return;
    setClosing(true);
    try {
      const denomPayload =
        denomTotal > 0
          ? JSON.stringify({ notes: notesCount, coins: parseFloat(coinsAmount || '0') || 0 })
          : undefined;
      const closed = await billingCounterApi.closeShift(activeShift.id, {
        countedCash: effectiveCountedCash,
        denominationJson: denomPayload,
        closingNotes: closingNotes.trim() || undefined,
      });
      toast.success(`${closed.counterName} shift closed`);
      setNotesCount({ 1000: '', 500: '', 100: '', 50: '', 20: '', 10: '', 5: '' });
      setCoinsAmount('');
      setManualCounted('');
      setClosingNotes('');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to close shift');
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="space-y-4">
      {!activeShift ? (
        <Card className="p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Unlock className="h-4 w-4" />
                </div>
                <h2 className="text-base font-semibold text-foreground">Open Cashier Shift</h2>
              </div>
              <p className="text-xs text-muted">
                Start your counter drawer with an opening cash float so cash, QR, card, and handover variance are tracked automatically.
              </p>
            </div>
            <form onSubmit={handleOpenShift} className="flex flex-wrap items-end gap-3">
              <div className="w-44">
                <label className="mb-1 block text-xs font-medium text-muted">Counter</label>
                <Select
                  value={counterName}
                  onChange={(e) => setCounterName(e.target.value)}
                  options={COUNTER_PRESETS.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div className="w-40">
                <label className="mb-1 block text-xs font-medium text-muted">Opening Float (NPR)</label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={opening}>
                <Unlock className="h-4 w-4" />
                {opening ? 'Opening...' : 'Open Counter Shift'}
              </Button>
            </form>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Live Shift Breakdown */}
          <Card className="p-5 lg:col-span-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="success">OPEN SHIFT</Badge>
                  <h2 className="text-base font-semibold text-foreground">{activeShift.counterName}</h2>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Cashier: <span className="font-medium text-foreground">{activeShift.cashierName}</span> · Opened{' '}
                  {fmtTime(activeShift.openedAt)} · {activeShift.transactionCount} receipts
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => printHandoverSlip(activeShift)}>
                <Printer className="h-3.5 w-3.5" />
                Print Slip
              </Button>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border bg-surface-muted/40 text-sm">
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-muted">Opening Cash Float</span>
                <span className="font-mono font-medium tabular-nums">{formatMoney(activeShift.openingFloat)}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-muted">Cash Collected</span>
                <span className="font-mono font-semibold text-success tabular-nums">
                  {formatMoney(activeShift.totalCashCollected)}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-muted">Digital Wallet / QR (eSewa, Fonepay, Khalti)</span>
                <span className="font-mono font-medium tabular-nums">{formatMoney(activeShift.totalWalletCollected)}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-muted">Card (POS Terminal)</span>
                <span className="font-mono font-medium tabular-nums">{formatMoney(activeShift.totalCardCollected)}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-muted">Bank Transfer &amp; Cheque</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatMoney(activeShift.totalBankCollected + activeShift.totalChequeCollected)}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-muted">Approved Refunds</span>
                <span className="font-mono text-danger tabular-nums">-{formatMoney(activeShift.totalRefunds)}</span>
              </div>
              <div className="flex justify-between bg-surface-muted px-3.5 py-3 font-semibold">
                <span>Expected Cash in Drawer</span>
                <span className="font-mono text-primary tabular-nums">{formatMoney(activeShift.expectedCash)}</span>
              </div>
            </div>
          </Card>

          {/* Close Shift & Denomination Counter */}
          <Card className="p-5 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Banknote className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">Close Shift &amp; Cash Handover Count</h3>
              </div>
              <span className="text-xs text-muted">Nepal Note Counter</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {NPR_NOTES.map((denom) => (
                <div key={denom} className="rounded-lg border border-border bg-surface-muted/40 p-2">
                  <div className="text-[11px] font-medium text-muted">Rs. {denom}</div>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0"
                    className="mt-1 h-8 bg-surface text-sm font-mono"
                    value={notesCount[denom]}
                    onChange={(e) => setNotesCount((prev) => ({ ...prev, [denom]: e.target.value }))}
                  />
                </div>
              ))}
              <div className="rounded-lg border border-border bg-surface-muted/40 p-2">
                <div className="text-[11px] font-medium text-muted">Coins / Loose</div>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  className="mt-1 h-8 bg-surface text-sm font-mono"
                  value={coinsAmount}
                  onChange={(e) => setCoinsAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Or Enter Total Counted Cash (NPR)
                </label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={denomTotal > 0}
                  placeholder={String(activeShift.expectedCash)}
                  value={denomTotal > 0 ? String(denomTotal) : manualCounted}
                  onChange={(e) => setManualCounted(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Handover Notes</label>
                <Input
                  placeholder="e.g. Handed over to Accounts"
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/60 px-3.5 py-2.5 text-sm">
              <div className="flex items-center gap-2">
                {Math.abs(liveVariance) < 0.01 ? (
                  <CheckCircle2 className="h-4 w-4 text-success" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-warning" />
                )}
                <span className="text-xs text-muted">
                  Counted: <strong className="font-mono text-foreground">{formatMoney(effectiveCountedCash)}</strong> ·
                  Variance:{' '}
                  <strong
                    className={`font-mono ${
                      Math.abs(liveVariance) < 0.01
                        ? 'text-success'
                        : liveVariance > 0
                          ? 'text-primary'
                          : 'text-danger'
                    }`}
                  >
                    {liveVariance > 0 ? '+' : ''}
                    {formatMoney(liveVariance)}
                  </strong>
                </span>
              </div>
              <Button variant="danger" size="sm" onClick={handleCloseShift} disabled={closing}>
                <Lock className="h-3.5 w-3.5" />
                {closing ? 'Closing...' : 'Close & Lock Shift'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Shift Handover History */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted" />
            <h3 className="text-sm font-semibold text-foreground">Recent Counter Shifts &amp; Handovers</h3>
          </div>
          <span className="text-xs text-muted">{history.length} shifts</span>
        </div>

        {history.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-muted">
            No cashier shifts recorded yet. Open a shift above to start tracking counter collections.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="w-[18%] px-4 py-2.5">Counter &amp; Cashier</th>
                  <th className="w-[18%] px-3 py-2.5">Window</th>
                  <th className="w-[12%] px-3 py-2.5 text-right">Cash</th>
                  <th className="w-[12%] px-3 py-2.5 text-right">QR / Card</th>
                  <th className="w-[12%] px-3 py-2.5 text-right">Expected Cash</th>
                  <th className="w-[12%] px-3 py-2.5 text-right">Variance</th>
                  <th className="w-[16%] px-4 py-2.5 text-right">Status &amp; Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-2.5">
                      <div className="truncate font-medium text-foreground">{s.counterName}</div>
                      <div className="truncate text-[11px] text-muted">{s.cashierName}</div>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-muted">
                      <div>{fmtTime(s.openedAt)}</div>
                      <div>{s.closedAt ? `→ ${fmtTime(s.closedAt)}` : 'Active now'}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatMoney(s.totalCashCollected)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatMoney(s.totalWalletCollected + s.totalCardCollected)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums">{formatMoney(s.expectedCash)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {s.cashVariance == null ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <span
                          className={
                            Math.abs(s.cashVariance) < 0.01
                              ? 'text-success'
                              : s.cashVariance > 0
                                ? 'text-primary'
                                : 'text-danger'
                          }
                        >
                          {s.cashVariance > 0 ? '+' : ''}
                          {formatMoney(s.cashVariance)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Badge tone={s.status === 'OPEN' ? 'success' : 'neutral'}>{s.status}</Badge>
                        <Button variant="ghost" size="sm" onClick={() => printHandoverSlip(s)}>
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
