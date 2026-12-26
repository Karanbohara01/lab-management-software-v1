import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { useIsDirty } from '@/hooks/useUnsavedChanges';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { inventoryApi, purchaseOrdersApi, suppliersApi } from './api';
import { QuickCreateInventoryItemInline } from './QuickCreateInventoryItemInline';
import type { PurchaseOrderDetail } from './types';

interface DraftLine {
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: string;
  estimatedUnitCost: string;
}

export function PurchaseOrderBuilderModal({
  open,
  onClose,
  po,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  po: PurchaseOrderDetail | null;
  onSaved: (id: number) => void;
}) {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canCreateItem = hasPermission(PERMISSIONS.INVENTORY_WRITE);
  const suppliers = useQuery(() => suppliersApi.active(), [open]);
  const [supplierId, setSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [vatRate, setVatRate] = useState('13');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term, 300);
  const [results, setResults] = useState<{ id: number; code: string; name: string; unit: string; latestUnitCost: number }[]>([]);
  const [searching, setSearching] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);

  const initial = useMemo(
    () =>
      po
        ? {
            supplierId: String(po.supplierId),
            expectedDate: po.expectedDate ?? '',
            vatRate: String(po.vatRate ?? 13),
            notes: po.notes ?? '',
            lines: po.lines.map((l) => ({
              itemId: l.itemId,
              itemCode: l.itemCode,
              itemName: l.itemName,
              unit: l.unit,
              quantity: String(l.quantityOrdered),
              estimatedUnitCost: l.estimatedUnitCost != null ? String(l.estimatedUnitCost) : '',
            })),
          }
        : { supplierId: '', expectedDate: '', vatRate: '13', notes: '', lines: [] as DraftLine[] },
    [po],
  );

  useEffect(() => {
    if (!open) return;
    setSupplierId(initial.supplierId);
    setExpectedDate(initial.expectedDate);
    setVatRate(initial.vatRate);
    setNotes(initial.notes);
    setLines(initial.lines);
    setTerm('');
    setResults([]);
    setSearching(false);
    setQuickCreateOpen(false);
    setErr(null);
  }, [open, initial]);

  const isDirty = useIsDirty({ supplierId, expectedDate, vatRate, notes, lines }, initial);

  useEffect(() => {
    if (debounced.trim().length < 1) {
      setResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    inventoryApi
      .list({ query: debounced, activeOnly: true, size: 8 })
      .then((r) => {
        if (!active) return;
        setResults(
          r.content.map((i) => ({
            id: i.id,
            code: i.code,
            name: i.name,
            unit: i.unit,
            latestUnitCost: i.latestUnitCost,
          })),
        );
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [debounced]);

  const estSub = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.estimatedUnitCost) || 0), 0);
  const estVat = estSub * ((Number(vatRate) || 0) / 100);
  const estGrand = estSub + estVat;

  const submit = async () => {
    setErr(null);
    if (!supplierId) return setErr(t('Select a supplier.'));
    if (lines.length === 0) return setErr(t('Add at least one line.'));
    setBusy(true);
    try {
      const payload = {
        supplierId: Number(supplierId),
        expectedDate: expectedDate || null,
        vatRate: Number(vatRate) || 0,
        notes: notes || undefined,
        lines: lines.map((l) => ({
          itemId: l.itemId,
          quantity: Number(l.quantity),
          estimatedUnitCost: l.estimatedUnitCost ? Number(l.estimatedUnitCost) : null,
        })),
      };
      const saved = po ? await purchaseOrdersApi.update(po.id, payload) : await purchaseOrdersApi.create(payload);
      toast.success(po ? t('Purchase order updated') : t('Draft {po} created', { po: saved.poNumber }));
      onSaved(saved.id);
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Unable to save'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={po ? t('Edit {code}', { code: po.poNumber }) : t('New purchase order')}
      size="lg"
      confirmClose={isDirty && !busy}
      footer={
        <>
          <ModalCancelButton />
          <Button onClick={submit} loading={busy}>
            {po ? t('Save') : t('Create draft')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label={t('Supplier *')}
            placeholder={t('Select…')}
            options={(suppliers.data ?? []).map((s) => ({ value: String(s.id), label: s.name }))}
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
          />
          <Input label={t('Expected date')} type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
          <Select
            label="Nepal VAT (%)"
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
            options={[
              { value: '13', label: '13% Standard Nepal VAT' },
              { value: '0', label: '0% VAT Exempt' },
            ]}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">{t('Items')}</p>
            {canCreateItem && !quickCreateOpen && (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('New inventory item')}
              </button>
            )}
          </div>
          <Input
            leadingIcon={<Search className="h-4 w-4" aria-hidden />}
            placeholder={t('Search inventory items to add')}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          {!quickCreateOpen && term.trim().length > 0 && (
            <ul className="mt-2 divide-y divide-border rounded-md border border-border">
              {results.map((r) => {
                const added = lines.some((l) => l.itemId === r.id);
                return (
                  <li key={r.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>
                      <span className="font-medium text-foreground">{r.name}</span>
                      <span className="ml-2 font-mono text-xs text-muted">{r.code}</span>
                    </span>
                    <Button
                      size="sm"
                      variant={added ? 'ghost' : 'secondary'}
                      disabled={added}
                      onClick={() => {
                        setLines((prev) => [
                          ...prev,
                          {
                            itemId: r.id,
                            itemCode: r.code,
                            itemName: r.name,
                            unit: r.unit,
                            quantity: '1',
                            estimatedUnitCost: r.latestUnitCost > 0 ? String(r.latestUnitCost) : '',
                          },
                        ]);
                        setTerm('');
                      }}
                    >
                      {added ? t('Added') : <><Plus className="h-4 w-4" aria-hidden /> {t('Add')}</>}
                    </Button>
                  </li>
                );
              })}
              {!searching && results.length === 0 && (
                <li className="flex flex-wrap items-center justify-between gap-2 bg-surface-muted/35 px-3 py-2.5 text-xs">
                  <span className="text-muted">
                    {t('No inventory item matches "{q}".', { q: term.trim() })}
                  </span>
                  {canCreateItem && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setQuickCreateOpen(true)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                      {t('Create "{q}" & add', { q: term.trim() })}
                    </Button>
                  )}
                </li>
              )}
              {!searching && results.length > 0 && canCreateItem && (
                <li className="flex items-center justify-between gap-2 bg-surface-muted/25 px-3 py-2 text-xs">
                  <span className="text-muted">{t("Don't see the right item?")}</span>
                  <button
                    type="button"
                    onClick={() => setQuickCreateOpen(true)}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    {t('Create "{q}" as new item', { q: term.trim() })}
                  </button>
                </li>
              )}
            </ul>
          )}

          {quickCreateOpen && (
            <QuickCreateInventoryItemInline
              initialName={term}
              preferredSupplierId={supplierId ? Number(supplierId) : null}
              actionLabel={t('Create & add to PO')}
              onCancel={() => setQuickCreateOpen(false)}
              onCreated={(created) => {
                setLines((prev) => [
                  ...prev,
                  {
                    itemId: created.id,
                    itemCode: created.code,
                    itemName: created.name,
                    unit: created.unit,
                    quantity: '1',
                    estimatedUnitCost: '',
                  },
                ]);
                setTerm('');
                setResults([]);
                setQuickCreateOpen(false);
              }}
            />
          )}

          {lines.length > 0 && (
            <ul className="mt-3 space-y-2">
              {lines.map((l, index) => (
                <li key={l.itemId} className="grid grid-cols-[1fr,85px,105px,auto] items-end gap-2">
                  <div>
                    <p className="text-sm font-medium text-foreground">{l.itemName}</p>
                    <p className="font-mono text-xs text-muted">{l.itemCode}</p>
                  </div>
                  <Input
                    label={t('Qty ({unit})', { unit: l.unit })}
                    type="number"
                    step="any"
                    min={0}
                    value={l.quantity}
                    onChange={(e) => setLines((p) => p.map((x, i) => (i === index ? { ...x, quantity: e.target.value } : x)))}
                  />
                  <Input
                    label={t('Est. cost')}
                    type="number"
                    step="any"
                    min={0}
                    value={l.estimatedUnitCost}
                    onChange={(e) => setLines((p) => p.map((x, i) => (i === index ? { ...x, estimatedUnitCost: e.target.value } : x)))}
                  />
                  <button
                    type="button"
                    onClick={() => setLines((p) => p.filter((_, i) => i !== index))}
                    className="mb-2 text-muted hover:text-danger"
                    aria-label={t('Remove {name}', { name: l.itemName })}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {estSub > 0 && (
          <div className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted">Estimated Subtotal</span>
              <span>{formatMoney(estSub)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">VAT ({vatRate}%)</span>
              <span>{formatMoney(estVat)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm border-t border-border pt-1">
              <span>Estimated Grand Total</span>
              <span className="text-primary">{formatMoney(estGrand)}</span>
            </div>
          </div>
        )}

        <Textarea label={t('Notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}

export function ReceivePurchaseOrderModal({
  open,
  onClose,
  po,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  po: PurchaseOrderDetail;
  onDone: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [vatRate, setVatRate] = useState('13');
  const [rows, setRows] = useState<
    Record<number, { batchNumber: string; expiryDate: string; quantity: string; unitCost: string; storageLocation: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSupplierInvoiceNo(po.supplierInvoiceNo ?? '');
    setVatRate(String(po.vatRate ?? 13));
    setRows(
      Object.fromEntries(
        po.lines
          .filter((l) => l.quantityReceived < l.quantityOrdered)
          .map((l) => [
            l.id,
            {
              batchNumber: '',
              expiryDate: '',
              quantity: String(l.quantityOrdered - l.quantityReceived),
              unitCost: l.estimatedUnitCost != null ? String(l.estimatedUnitCost) : '',
              storageLocation: '',
            },
          ]),
      ),
    );
    setErr(null);
  }, [open, po]);

  const submit = async () => {
    const lines = Object.entries(rows)
      .filter(([, r]) => Number(r.quantity) > 0 && r.batchNumber.trim())
      .map(([poItemId, r]) => ({
        poItemId: Number(poItemId),
        batchNumber: r.batchNumber.trim(),
        expiryDate: r.expiryDate || null,
        quantity: Number(r.quantity),
        unitCost: r.unitCost ? Number(r.unitCost) : null,
        storageLocation: r.storageLocation.trim() || undefined,
      }));
    if (lines.length === 0) {
      setErr(t('Enter a batch number and quantity for at least one line.'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await purchaseOrdersApi.receive(po.id, {
        lines,
        supplierInvoiceNo: supplierInvoiceNo.trim() || undefined,
        vatRate: Number(vatRate) || 0,
      });
      toast.success('GRN received, stock updated & posted to Accounting GL (DR 1200 + 1150 / CR 2010)');
      onDone();
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Unable to receive'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Receive GRN against ${po.poNumber}`}
      description="Enforces non-expired batches, over-receipt guard, Lot QC quarantine gate, and posts DR 1200 + 1150 VAT / CR 2010 AP to Accounting."
      size="xl"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button onClick={submit} loading={busy}>
            Receive GRN &amp; Post GL
          </Button>
        </>
      }
    >
      <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Supplier Tax Invoice / Bill No."
            placeholder="e.g. SUP-INV-2083-441"
            value={supplierInvoiceNo}
            onChange={(e) => setSupplierInvoiceNo(e.target.value)}
          />
          <Select
            label="Input VAT Rate (%)"
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
            options={[
              { value: '13', label: '13% Recoverable Input VAT (GL 1150)' },
              { value: '0', label: '0% VAT Exempt' },
            ]}
          />
        </div>

        {po.lines
          .filter((l) => l.quantityReceived < l.quantityOrdered)
          .map((l) => {
            const r = rows[l.id] ?? { batchNumber: '', expiryDate: '', quantity: '', unitCost: '', storageLocation: '' };
            const set = (patch: Partial<typeof r>) => setRows((prev) => ({ ...prev, [l.id]: { ...r, ...patch } }));
            const maxRem = l.quantityOrdered - l.quantityReceived;
            return (
              <div key={l.id} className="rounded-md border border-border p-3">
                <p className="text-sm font-medium text-foreground">
                  {l.itemName} <span className="font-mono text-xs text-muted">{l.itemCode}</span>
                </p>
                <p className="mb-2 text-xs text-muted">
                  Ordered {l.quantityOrdered} {l.unit} · Received {l.quantityReceived} · Remaining max {maxRem}
                </p>
                <div className="grid gap-2 sm:grid-cols-5">
                  <Input label="Batch / Lot *" value={r.batchNumber} onChange={(e) => set({ batchNumber: e.target.value })} />
                  <Input label="Expiry" type="date" value={r.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} />
                  <Input label={`Qty (${l.unit}) *`} type="number" step="any" min={0} max={maxRem} value={r.quantity} onChange={(e) => set({ quantity: e.target.value })} />
                  <Input label="Unit cost (NPR)" type="number" step="any" min={0} value={r.unitCost} onChange={(e) => set({ unitCost: e.target.value })} />
                  <Input label="Fridge / Shelf" placeholder="e.g. Fridge A" value={r.storageLocation} onChange={(e) => set({ storageLocation: e.target.value })} />
                </div>
              </div>
            );
          })}
      </div>
    </Modal>
  );
}
