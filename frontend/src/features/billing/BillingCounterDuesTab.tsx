import { useMemo, useState } from 'react';
import {
  Calculator,
  CheckSquare,
  CreditCard,
  Plus,
  Search,
  Square,
  Stethoscope,
  Trash2,
  Wallet,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import type { PaymentMethod } from './types';
import {
  billingCounterApi,
  type PendingDueItem,
  type SettleItemsResponse,
  type SplitPaymentTenderPayload,
} from './counterApi';

type DeptFilter = 'ALL' | 'LAB' | 'RADIOLOGY' | 'PROCEDURE' | 'OPD' | 'SPECIALTY' | 'INVOICE';

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'QR / eSewa / Fonepay / Khalti' },
  { value: 'CARD', label: 'Card (POS)' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
];

const DEPT_FILTERS: { key: DeptFilter; label: string }[] = [
  { key: 'ALL', label: 'All Pending' },
  { key: 'LAB', label: 'Lab Orders' },
  { key: 'RADIOLOGY', label: 'Radiology' },
  { key: 'PROCEDURE', label: 'Minor Procedures' },
  { key: 'OPD', label: 'OPD Consults' },
  { key: 'SPECIALTY', label: 'Dental & Derm' },
  { key: 'INVOICE', label: 'Unpaid Invoices' },
];

function itemKey(d: PendingDueItem): string {
  return `${d.kind}:${d.id}`;
}

function kindBadgeLabel(d: PendingDueItem): string {
  switch (d.kind) {
    case 'LAB_ORDER':
      return 'LAB ORDER';
    case 'RADIOLOGY_ORDER':
      return 'RADIOLOGY';
    case 'OPD_PROCEDURE':
      return 'PROCEDURE';
    case 'OPD_VISIT':
      return 'OPD VISIT';
    case 'DENTAL_VISIT':
    case 'DENTAL_TREATMENT':
      return 'DENTAL';
    case 'DERM_VISIT':
    case 'DERM_SESSION':
      return 'DERMATOLOGY';
    default:
      return d.department || 'INVOICE';
  }
}

function kindTone(d: PendingDueItem): 'info' | 'warning' | 'neutral' | 'success' {
  switch (d.kind) {
    case 'LAB_ORDER':
      return 'info';
    case 'RADIOLOGY_ORDER':
    case 'OPD_PROCEDURE':
      return 'warning';
    default:
      return 'neutral';
  }
}

interface PatientGroup {
  groupKey: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  items: PendingDueItem[];
  totalDue: number;
  latestAt: string | null;
}

interface Props {
  dues: PendingDueItem[];
  loading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  onSettled: (response: SettleItemsResponse) => void;
}

export function BillingCounterDuesTab({
  dues,
  loading,
  search,
  onSearchChange,
  onSettled,
}: Props) {
  const toast = useToast();
  const [deptFilter, setDeptFilter] = useState<DeptFilter>('ALL');
  // Unchecked item keys (default = checked so cashier can pay all or uncheck deferred orders)
  const [uncheckedKeys, setUncheckedKeys] = useState<Set<string>>(new Set());

  // Settlement modal state
  const [settlingItems, setSettlingItems] = useState<PendingDueItem[] | null>(null);
  const [settlingPatientLabel, setSettlingPatientLabel] = useState('');
  const [tenders, setTenders] = useState<SplitPaymentTenderPayload[]>([]);
  const [cashGiven, setCashGiven] = useState('');
  const [buyerPan, setBuyerPan] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredDues = useMemo(() => {
    if (deptFilter === 'ALL') return dues;
    return dues.filter((d) => {
      if (deptFilter === 'LAB') return d.kind === 'LAB_ORDER' || (d.kind === 'INVOICE' && d.department === 'LAB');
      if (deptFilter === 'RADIOLOGY') return d.kind === 'RADIOLOGY_ORDER' || d.department === 'RADIOLOGY';
      if (deptFilter === 'PROCEDURE') return d.kind === 'OPD_PROCEDURE';
      if (deptFilter === 'OPD') return d.kind === 'OPD_VISIT';
      if (deptFilter === 'SPECIALTY')
        return d.kind === 'DENTAL_VISIT' || d.kind === 'DENTAL_TREATMENT' || d.kind === 'DERM_VISIT' || d.kind === 'DERM_SESSION';
      if (deptFilter === 'INVOICE') return d.kind === 'INVOICE';
      return true;
    });
  }, [dues, deptFilter]);

  const patientGroups = useMemo<PatientGroup[]>(() => {
    const map = new Map<string, PatientGroup>();
    for (const item of filteredDues) {
      const key = item.patientId ? `P-${item.patientId}` : `N-${item.patientName.toLowerCase()}-${item.patientPhone || ''}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
        existing.totalDue = Number((existing.totalDue + item.balanceDue).toFixed(2));
        if (item.createdAt && (!existing.latestAt || item.createdAt > existing.latestAt)) {
          existing.latestAt = item.createdAt;
        }
      } else {
        map.set(key, {
          groupKey: key,
          patientId: item.patientId,
          patientName: item.patientName,
          patientMrn: item.patientMrn,
          patientPhone: item.patientPhone,
          items: [item],
          totalDue: item.balanceDue,
          latestAt: item.createdAt,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => (b.latestAt || '').localeCompare(a.latestAt || ''));
  }, [filteredDues]);

  function toggleItem(key: string) {
    setUncheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function openSettleModal(items: PendingDueItem[], patientLabel: string) {
    if (items.length === 0) {
      toast.error('Select at least one order to collect');
      return;
    }
    const sum = Number(items.reduce((s, x) => s + x.balanceDue, 0).toFixed(2));
    setSettlingItems(items);
    setSettlingPatientLabel(patientLabel);
    setTenders([{ amount: sum, method: 'CASH', reference: '', note: '' }]);
    setCashGiven('');
    setBuyerPan('');
    setNotes('');
  }

  const modalDueTotal = useMemo(
    () => Number((settlingItems ?? []).reduce((s, x) => s + x.balanceDue, 0).toFixed(2)),
    [settlingItems],
  );
  const totalTendered = tenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const remaining = Math.max(0, Number((modalDueTotal - totalTendered).toFixed(2)));
  const cashTenderTotal = tenders
    .filter((t) => t.method === 'CASH')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const cashChange = useMemo(() => {
    const g = parseFloat(cashGiven || '0');
    if (Number.isNaN(g) || g <= cashTenderTotal) return 0;
    return Number((g - cashTenderTotal).toFixed(2));
  }, [cashGiven, cashTenderTotal]);

  function addSplitRow() {
    setTenders((prev) => [
      ...prev,
      { amount: remaining > 0 ? remaining : 0, method: 'DIGITAL_WALLET', reference: '', note: '' },
    ]);
  }

  async function handleConfirmSettle() {
    if (!settlingItems || settlingItems.length === 0) return;
    const valid = tenders
      .filter((t) => Number(t.amount) > 0)
      .map((t) => ({
        amount: Number(t.amount),
        method: t.method,
        reference: t.reference?.trim() || undefined,
        note: t.note?.trim() || undefined,
      }));
    if (valid.length === 0) {
      toast.error('Enter a payment amount greater than 0');
      return;
    }
    if (totalTendered > modalDueTotal + 0.01) {
      toast.error(
        `Total payment (${formatMoney(totalTendered)}) exceeds selected due (${formatMoney(modalDueTotal)})`,
      );
      return;
    }
    setSaving(true);
    try {
      const res = await billingCounterApi.settleItems({
        items: settlingItems.map((it) => ({ kind: it.kind, id: it.id })),
        payments: valid,
        buyerPan: buyerPan.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(
        `Settled ${res.settledItems.length} order(s) · ${formatMoney(res.totalCollected)} collected`,
      );
      setSettlingItems(null);
      onSettled(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to collect payment');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      {/* Search + Department Filter Bar */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search doctor orders & dues by patient, MRN, phone, or order #..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            <strong className="text-foreground">{patientGroups.length}</strong> patients ·{' '}
            <strong className="text-foreground">{filteredDues.length}</strong> pending items · Total Due:{' '}
            <strong className="font-mono text-rose-600">
              {formatMoney(filteredDues.reduce((s, d) => s + d.balanceDue, 0))}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DEPT_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setDeptFilter(f.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                deptFilter === f.key
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Patient-Grouped Pending Orders Queue */}
      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Loading doctor orders & pending dues...
        </Card>
      ) : patientGroups.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No pending doctor orders or unpaid bills right now. Any Lab, Radiology, Procedure, OPD, Dental, or Dermatology order placed by a doctor will appear here automatically.
        </Card>
      ) : (
        <div className="space-y-3">
          {patientGroups.map((group) => {
            const selectedItems = group.items.filter((it) => !uncheckedKeys.has(itemKey(it)));
            const selectedTotal = Number(selectedItems.reduce((s, x) => s + x.balanceDue, 0).toFixed(2));
            const patientLabel = `${group.patientName}${group.patientMrn ? ` (${group.patientMrn})` : ''}`;

            return (
              <Card key={group.groupKey} className="overflow-hidden">
                {/* Patient Header Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">{group.patientName}</span>
                      {group.patientMrn && (
                        <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground border border-border">
                          {group.patientMrn}
                        </span>
                      )}
                      {group.patientPhone && (
                        <span className="text-xs text-muted-foreground">{group.patientPhone}</span>
                      )}
                      <Badge tone="neutral">{group.items.length} pending</Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[11px] text-muted-foreground">Selected Due</div>
                      <div className="font-mono text-sm font-bold text-rose-600">
                        {formatMoney(selectedTotal)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={selectedItems.length === 0}
                      onClick={() => openSettleModal(selectedItems, patientLabel)}
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Collect {selectedItems.length > 1 ? `All (${selectedItems.length})` : 'Payment'}
                    </Button>
                  </div>
                </div>

                {/* Individual Doctor Orders / Unpaid Items with Checkboxes */}
                <div className="divide-y divide-border">
                  {group.items.map((item) => {
                    const k = itemKey(item);
                    const checked = !uncheckedKeys.has(k);
                    return (
                      <div
                        key={k}
                        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs transition ${
                          checked ? 'bg-background' : 'bg-muted/20 opacity-60'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleItem(k)}
                            className="mt-0.5 text-primary hover:opacity-80"
                            aria-label={checked ? 'Uncheck order to defer' : 'Check order to bill'}
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 text-muted-foreground" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={kindTone(item)}>{kindBadgeLabel(item)}</Badge>
                              <span className="font-mono font-semibold text-foreground">{item.refNumber}</span>
                              {item.orderStatus === 'DRAFT' && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  DRAFT · Auto-confirms on pay
                                </span>
                              )}
                              {item.doctorName && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                  <Stethoscope className="h-3 w-3" />
                                  {item.doctorName}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-foreground">{item.description}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div className="font-mono font-semibold text-foreground">
                              {formatMoney(item.balanceDue)}
                            </div>
                            {item.paidAmount > 0 && (
                              <div className="text-[10px] text-emerald-600">
                                Paid {formatMoney(item.paidAmount)} of {formatMoney(item.totalAmount)}
                              </div>
                            )}
                          </div>
                          {group.items.length > 1 && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openSettleModal([item], patientLabel)}
                            >
                              Collect Only
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Multi-Order Split Payment Collection Modal */}
      <Modal
        open={Boolean(settlingItems)}
        onClose={() => !saving && setSettlingItems(null)}
        title={`Collect & Issue IRD Bill · ${settlingPatientLabel}`}
        size="md"
      >
        {settlingItems && (
          <div className="space-y-4">
            {/* Selected Orders Summary */}
            <div className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-muted/20 text-xs">
              {settlingItems.map((it) => (
                <div key={itemKey(it)} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={kindTone(it)}>{kindBadgeLabel(it)}</Badge>
                      <span className="font-mono font-medium">{it.refNumber}</span>
                    </div>
                    <div className="mt-0.5 truncate text-muted-foreground">{it.description}</div>
                  </div>
                  <span className="shrink-0 font-mono font-semibold text-foreground">
                    {formatMoney(it.balanceDue)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-sm">
              <span className="font-medium text-muted-foreground">Total Selected Due</span>
              <span className="font-mono text-base font-bold text-rose-600">
                {formatMoney(modalDueTotal)}
              </span>
            </div>

            {/* Split Payment Tenders */}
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
                      size="sm"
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
                      className="h-8 font-mono text-xs"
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
                      className="h-8 text-xs"
                      placeholder="QR / Txn Ref"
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

              {/* Cash Change Calculator */}
              {cashTenderTotal > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Calculator className="h-3.5 w-3.5" />
                    <span>Cash Given:</span>
                    <Input
                      type="number"
                      min="0"
                      placeholder={String(cashTenderTotal)}
                      className="h-6 w-24 px-1.5 font-mono text-xs"
                      value={cashGiven}
                      onChange={(e) => setCashGiven(e.target.value)}
                    />
                  </div>
                  <div>
                    Change:{' '}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formatMoney(cashChange)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Input
                className="h-8 text-xs"
                placeholder="Buyer PAN (optional)"
                value={buyerPan}
                onChange={(e) => setBuyerPan(e.target.value)}
              />
              <Input
                className="h-8 text-xs"
                placeholder="Counter note (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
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
              <Button variant="secondary" onClick={() => setSettlingItems(null)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleConfirmSettle} disabled={saving}>
                <CreditCard className="h-4 w-4" />
                {saving ? 'Issuing & Settling...' : `Collect ${formatMoney(totalTendered)} & Print Receipt`}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
