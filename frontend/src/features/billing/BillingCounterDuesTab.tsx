import { useState } from 'react';
import { CreditCard, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import type { InvoiceDetail, PaymentMethod } from './types';
import {
  billingCounterApi,
  type PendingDueItem,
  type SplitPaymentTenderPayload,
} from './counterApi';

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'QR / eSewa / Fonepay / Khalti' },
  { value: 'CARD', label: 'Card (POS)' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
];

interface Props {
  dues: PendingDueItem[];
  loading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  onCollected: (invoice: InvoiceDetail) => void;
}

export function BillingCounterDuesTab({
  dues,
  loading,
  search,
  onSearchChange,
  onCollected,
}: Props) {
  const toast = useToast();
  const [selected, setSelected] = useState<PendingDueItem | null>(null);
  const [tenders, setTenders] = useState<SplitPaymentTenderPayload[]>([]);
  const [saving, setSaving] = useState(false);

  function openCollectModal(item: PendingDueItem) {
    setSelected(item);
    setTenders([{ amount: item.balanceDue, method: 'CASH', reference: '', note: '' }]);
  }

  const totalTendered = tenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const remaining = selected ? Math.max(0, selected.balanceDue - totalTendered) : 0;

  function addSplitRow() {
    if (!selected) return;
    setTenders((prev) => [
      ...prev,
      { amount: remaining > 0 ? Number(remaining.toFixed(2)) : 0, method: 'DIGITAL_WALLET', reference: '', note: '' },
    ]);
  }

  async function handleCollect() {
    if (!selected) return;
    const valid = tenders.filter((t) => Number(t.amount) > 0);
    if (valid.length === 0) {
      toast.error('Enter a payment amount greater than 0');
      return;
    }
    if (totalTendered > selected.balanceDue + 0.01) {
      toast.error(
        `Total payment (${formatMoney(totalTendered)}) exceeds balance due (${formatMoney(selected.balanceDue)})`,
      );
      return;
    }
    setSaving(true);
    try {
      const updated = await billingCounterApi.collectSplit(selected.id, valid);
      toast.success(`Payment recorded on ${updated.invoiceNumber ?? selected.refNumber}`);
      setSelected(null);
      onCollected(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to collect payment');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search pending dues by patient, MRN, phone, or invoice #..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            Showing <strong className="text-foreground">{dues.length}</strong> unpaid bills · Total Due:{' '}
            <strong className="font-mono text-rose-600">
              {formatMoney(dues.reduce((s, d) => s + d.balanceDue, 0))}
            </strong>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading pending dues...</div>
        ) : dues.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            All issued bills are settled — no pending dues right now.
          </div>
        ) : (
          <>
            {/* Desktop zero-scroll table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="w-[17%] px-4 py-2.5">Invoice / Ref</th>
                    <th className="w-[24%] px-3 py-2.5">Patient</th>
                    <th className="w-[13%] px-3 py-2.5">Dept</th>
                    <th className="w-[12%] px-3 py-2.5 text-right">Bill Total</th>
                    <th className="w-[11%] px-3 py-2.5 text-right">Paid</th>
                    <th className="w-[12%] px-3 py-2.5 text-right">Balance Due</th>
                    <th className="w-[11%] px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dues.map((d) => (
                    <tr key={`${d.kind}-${d.id}`} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5">
                        <div className="truncate font-mono font-medium text-foreground">{d.refNumber}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {d.createdAt ? new Date(d.createdAt).toLocaleDateString() : '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="truncate font-medium text-foreground">{d.patientName}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {d.patientMrn || '—'} {d.patientPhone ? `· ${d.patientPhone}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone="neutral">{d.department}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{formatMoney(d.totalAmount)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                        {formatMoney(d.paidAmount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-rose-600">
                        {formatMoney(d.balanceDue)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button size="sm" onClick={() => openCollectModal(d)}>
                          <Wallet className="h-3.5 w-3.5" />
                          Collect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile app-style cards */}
            <div className="divide-y divide-border md:hidden">
              {dues.map((d) => (
                <div key={`${d.kind}-${d.id}`} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-foreground">{d.patientName}</span>
                      <Badge tone="neutral">{d.department}</Badge>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                      {d.refNumber} · {d.patientMrn || '—'}
                    </div>
                    <div className="mt-1 text-xs">
                      Due:{' '}
                      <span className="font-mono font-semibold text-rose-600">{formatMoney(d.balanceDue)}</span>
                      <span className="text-muted-foreground"> / {formatMoney(d.totalAmount)}</span>
                    </div>
                  </div>
                  <Button size="sm" onClick={() => openCollectModal(d)}>
                    Collect
                  </Button>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Split Payment Collection Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => !saving && setSelected(null)}
        title={selected ? `Collect Payment · ${selected.refNumber}` : 'Collect Payment'}
        size="md"
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Patient</span>
                <span className="font-medium text-foreground">
                  {selected.patientName} ({selected.patientMrn || '—'})
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted-foreground">Balance Due</span>
                <span className="font-mono text-base font-bold text-rose-600">
                  {formatMoney(selected.balanceDue)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Payment Tenders (Split Supported)
                </span>
                <Button variant="ghost" size="sm" onClick={addSplitRow}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Split
                </Button>
              </div>

              {tenders.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-5">
                    <Select
                      value={row.method}
                      options={PAYMENT_METHODS}
                      onChange={(e) =>
                        setTenders((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, method: e.target.value as PaymentMethod } : r)),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.amount}
                      onChange={(e) =>
                        setTenders((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, amount: parseFloat(e.target.value) || 0 } : r)),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      placeholder="Txn / Ref #"
                      value={row.reference || ''}
                      onChange={(e) =>
                        setTenders((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, reference: e.target.value } : r)),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    {tenders.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setTenders((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-xs">
              <span>
                Collecting: <strong className="font-mono">{formatMoney(totalTendered)}</strong>
              </span>
              <span>
                Remaining after payment: <strong className="font-mono">{formatMoney(remaining)}</strong>
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setSelected(null)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleCollect} disabled={saving}>
                <CreditCard className="h-4 w-4" />
                {saving ? 'Recording...' : 'Record Payment'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
