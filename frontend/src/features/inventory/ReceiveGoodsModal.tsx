import { useEffect, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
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
import { goodsReceiptsApi, inventoryApi, suppliersApi } from './api';
import { QuickCreateInventoryItemInline } from './QuickCreateInventoryItemInline';
import type { LineDiscountType } from './types';

interface DraftLine {
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  batchNumber: string;
  expiryDate: string;
  quantity: string;
  unitCost: string;
  discountType: LineDiscountType;
  discountValue: string;
  vatRate: string;
  storageLocation: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function computeLine(l: DraftLine) {
  const qty = Math.max(0, Number(l.quantity) || 0);
  const rate = Math.max(0, Number(l.unitCost) || 0);
  const gross = round2(qty * rate);
  const rawDisc = Math.max(0, Number(l.discountValue) || 0);
  let discountAmt = 0;
  if (rawDisc > 0 && gross > 0) {
    discountAmt =
      l.discountType === 'FLAT'
        ? round2(Math.min(rawDisc, gross))
        : round2((gross * Math.min(rawDisc, 100)) / 100);
  }
  const netBase = round2(Math.max(0, gross - discountAmt));
  const netUnitCost = qty > 0 ? round2(netBase / qty) : 0;
  const lineVatRate = Math.max(0, Number(l.vatRate) || 0);
  const vatAmt = round2((netBase * lineVatRate) / 100);
  const lineTotal = round2(netBase + vatAmt);
  return { qty, gross, discountAmt, netBase, netUnitCost, lineVatRate, vatAmt, lineTotal };
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Receives a supplier's bill as a whole — several items, one invoice, one posting — the way
 * pharmacy's GRN screen already works. Before this, a lab item could only be received one at a
 * time from its own detail page, and each receipt charged the supplier separately: a six-item
 * delivery against one invoice showed up as six unrelated entries on the supplier's account
 * instead of the one bill they actually sent.
 */
export function ReceiveGoodsModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canCreateItem = hasPermission(PERMISSIONS.INVENTORY_WRITE);
  const suppliers = useQuery(() => suppliersApi.active(), [open]);

  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [receivedDate, setReceivedDate] = useState('');
  const [vatRate, setVatRate] = useState('0');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term, 300);
  const [results, setResults] = useState<{ id: number; code: string; name: string; unit: string; latestUnitCost: number }[]>([]);
  const [searching, setSearching] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSupplierId('');
    setSupplierInvoiceNo('');
    setInvoiceDate(today());
    setReceivedDate(today());
    setVatRate('0');
    setNotes('');
    setLines([]);
    setTerm('');
    setResults([]);
    setSearching(false);
    setQuickCreateOpen(false);
    setErr(null);
  }, [open]);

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
        setResults(r.content.map((i) => ({ id: i.id, code: i.code, name: i.name, unit: i.unit, latestUnitCost: i.latestUnitCost })));
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [debounced]);

  const computedLines = lines.map(computeLine);
  const grossSubtotal = round2(computedLines.reduce((sum, c) => sum + c.gross, 0));
  const totalDiscount = round2(computedLines.reduce((sum, c) => sum + c.discountAmt, 0));
  const netSubtotal = round2(computedLines.reduce((sum, c) => sum + c.netBase, 0));
  const nonTaxableAmount = round2(computedLines.filter((c) => c.lineVatRate === 0).reduce((sum, c) => sum + c.netBase, 0));
  const taxableAmount = round2(computedLines.filter((c) => c.lineVatRate > 0).reduce((sum, c) => sum + c.netBase, 0));
  const vatAmount = round2(computedLines.reduce((sum, c) => sum + c.vatAmt, 0));
  const grandTotal = round2(netSubtotal + vatAmount);
  const hasMixedVat = nonTaxableAmount > 0 && taxableAmount > 0;

  const submit = async () => {
    setErr(null);
    if (!supplierId) return setErr(t('Select a supplier.'));
    if (!supplierInvoiceNo.trim()) return setErr(t("Enter the supplier's invoice number."));
    if (lines.length === 0) return setErr(t('Add at least one item from the bill.'));
    for (const l of lines) {
      if (!l.batchNumber.trim()) return setErr(t('{item} needs a batch / lot number.', { item: l.itemName }));
      if (!(Number(l.quantity) > 0)) return setErr(t('{item} needs a quantity greater than zero.', { item: l.itemName }));
      if (l.unitCost.trim() === '' || Number(l.unitCost) < 0) {
        return setErr(t('{item} needs a unit cost — enter 0 if it was free.', { item: l.itemName }));
      }
      const dv = Number(l.discountValue) || 0;
      if (dv < 0) return setErr(t('{item} discount cannot be negative.', { item: l.itemName }));
      if (l.discountType === 'PERCENT' && dv > 100) {
        return setErr(t('{item} discount percentage cannot exceed 100%.', { item: l.itemName }));
      }
    }
    setBusy(true);
    try {
      await goodsReceiptsApi.receive({
        supplierId: Number(supplierId),
        supplierInvoiceNo: supplierInvoiceNo.trim(),
        invoiceDate,
        receivedDate: receivedDate || undefined,
        vatRate: Number(vatRate) || 0,
        notes: notes.trim() || undefined,
        lines: lines.map((l) => {
          const dv = Number(l.discountValue) || 0;
          return {
            itemId: l.itemId,
            batchNumber: l.batchNumber.trim(),
            expiryDate: l.expiryDate || null,
            quantity: Number(l.quantity),
            unitCost: Number(l.unitCost),
            storageLocation: l.storageLocation.trim() || undefined,
            discountType: dv > 0 ? l.discountType : undefined,
            discountValue: dv > 0 ? dv : undefined,
            vatRate: Number(l.vatRate) || 0,
          };
        }),
      });
      toast.success(
        t('{n} item(s) received against invoice {invoice}; supplier account updated by {amount}.', {
          n: lines.length,
          invoice: supplierInvoiceNo.trim(),
          amount: formatMoney(grandTotal),
        }),
      );
      onDone();
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Unable to receive this bill'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Receive a supplier bill')}
      description={t('Enter everything on one delivery note at once. One supplier charge is posted for the whole bill, not one per item.')}
      size="xl"
      footer={
        <>
          <ModalCancelButton />
          <Button onClick={submit} loading={busy}>
            {t('Receive bill')}
          </Button>
        </>
      }
    >
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        {err && <Alert tone="danger">{err}</Alert>}

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t('Supplier *')}
            placeholder={t('Select…')}
            options={(suppliers.data ?? []).map((s) => ({ value: String(s.id), label: s.name }))}
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
          />
          <Input
            label={t("Supplier invoice no. *")}
            placeholder="e.g. SUP-INV-2083-441"
            value={supplierInvoiceNo}
            onChange={(e) => setSupplierInvoiceNo(e.target.value)}
          />
          <Input label={t('Invoice date')} type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          <Input label={t('Received date')} type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
          <div className="flex flex-col gap-1">
            <Select
              label={t('Default VAT for new items (%)')}
              value={vatRate}
              onChange={(e) => setVatRate(e.target.value)}
              options={[
                { value: '0', label: t('0% — Exempt (changeable per item)') },
                { value: '13', label: t('13% — Nepal VAT (changeable per item)') },
              ]}
            />
            {lines.length > 0 && (
              <button
                type="button"
                onClick={() => setLines((prev) => prev.map((x) => ({ ...x, vatRate })))}
                className="self-start text-[11px] font-semibold text-primary hover:underline"
              >
                {t('Apply {rate}% VAT to all {n} item(s)', { rate: vatRate, n: lines.length })}
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">{t('Items on this bill')}</p>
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
            placeholder={t('Search reagents and kits to add')}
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
                            batchNumber: '',
                            expiryDate: '',
                            quantity: '1',
                            unitCost: r.latestUnitCost > 0 ? String(r.latestUnitCost) : '',
                            discountType: 'PERCENT',
                            discountValue: '',
                            vatRate,
                            storageLocation: '',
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
              onCancel={() => setQuickCreateOpen(false)}
              onCreated={(created) => {
                setLines((prev) => [
                  ...prev,
                  {
                    itemId: created.id,
                    itemCode: created.code,
                    itemName: created.name,
                    unit: created.unit,
                    batchNumber: '',
                    expiryDate: '',
                    quantity: '1',
                    unitCost: '',
                    discountType: 'PERCENT',
                    discountValue: '',
                    vatRate,
                    storageLocation: '',
                  },
                ]);
                setTerm('');
                setResults([]);
                setQuickCreateOpen(false);
              }}
            />
          )}

          {lines.length > 0 && (
            <ul className="mt-3 space-y-2.5">
              {lines.map((l, index) => {
                const set = (patch: Partial<DraftLine>) =>
                  setLines((prev) => prev.map((x, i) => (i === index ? { ...x, ...patch } : x)));
                const calc = computedLines[index]!;
                return (
                  <li key={l.itemId} className="rounded-xl border border-border bg-surface p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {l.itemName} <span className="font-mono text-xs font-normal text-muted">{l.itemCode}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                        className="text-muted hover:text-danger"
                        aria-label={t('Remove {name}', { name: l.itemName })}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-5">
                      <Input label={t('Batch / lot *')} value={l.batchNumber} onChange={(e) => set({ batchNumber: e.target.value })} />
                      <Input label={t('Expiry')} type="date" value={l.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} />
                      <Input
                        label={t('Qty ({unit}) *', { unit: l.unit })}
                        type="number"
                        step="any"
                        min={0}
                        value={l.quantity}
                        onChange={(e) => set({ quantity: e.target.value })}
                      />
                      <Input
                        label={t('Unit rate (NPR) *')}
                        type="number"
                        step="any"
                        min={0}
                        value={l.unitCost}
                        onChange={(e) => set({ unitCost: e.target.value })}
                      />
                      <Input
                        label={t('Fridge / shelf')}
                        placeholder="e.g. Fridge A"
                        value={l.storageLocation}
                        onChange={(e) => set({ storageLocation: e.target.value })}
                      />
                    </div>

                    {/* Inline Per-Item Discount (% or Flat NPR) + Per-Item VAT */}
                    <div className="grid items-end gap-2 rounded-lg border border-border/70 bg-surface-muted/30 p-2.5 sm:grid-cols-[1fr,160px,1fr]">
                      <div>
                        <label className="mb-1 block text-[12px] font-medium text-foreground/90">
                          {t('Item discount')}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <div className="inline-flex h-9 shrink-0 rounded-lg border border-input bg-surface p-0.5 text-xs font-semibold">
                            <button
                              type="button"
                              onClick={() => set({ discountType: 'PERCENT' })}
                              className={`rounded-md px-2 transition-colors ${
                                l.discountType === 'PERCENT'
                                  ? 'bg-primary text-primary-foreground shadow-xs'
                                  : 'text-muted hover:text-foreground'
                              }`}
                            >
                              %
                            </button>
                            <button
                              type="button"
                              onClick={() => set({ discountType: 'FLAT' })}
                              className={`rounded-md px-2 transition-colors ${
                                l.discountType === 'FLAT'
                                  ? 'bg-primary text-primary-foreground shadow-xs'
                                  : 'text-muted hover:text-foreground'
                              }`}
                            >
                              NPR
                            </button>
                          </div>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            max={l.discountType === 'PERCENT' ? 100 : undefined}
                            placeholder={l.discountType === 'PERCENT' ? '0 %' : '0.00'}
                            value={l.discountValue}
                            onChange={(e) => set({ discountValue: e.target.value })}
                            className="h-9 w-full min-w-0 rounded-lg border border-input bg-surface px-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                          />
                        </div>
                      </div>

                      <Select
                        label={t('Item VAT')}
                        value={l.vatRate}
                        onChange={(e) => set({ vatRate: e.target.value })}
                        options={[
                          { value: '0', label: t('0% Exempt') },
                          { value: '13', label: t('13% VAT') },
                        ]}
                      />

                      <div className="text-right text-xs tabular-nums leading-relaxed">
                        {calc.gross > 0 ? (
                          <>
                            <div className="flex flex-wrap items-center justify-end gap-x-2 text-[11px] text-muted">
                              <span>{t('Gross')}: {formatMoney(calc.gross)}</span>
                              {calc.discountAmt > 0 && (
                                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                  −{formatMoney(calc.discountAmt)}
                                </span>
                              )}
                              {calc.vatAmt > 0 && (
                                <span>
                                  +VAT ({calc.lineVatRate}%): {formatMoney(calc.vatAmt)}
                                </span>
                              )}
                            </div>
                            <div className="font-bold text-foreground">
                              {t('Line total')}: {formatMoney(calc.lineTotal)}
                              {calc.discountAmt > 0 && calc.qty > 0 && (
                                <span className="ml-1.5 text-[10px] font-normal text-muted">
                                  ({formatMoney(calc.netUnitCost)}/{l.unit} net)
                                </span>
                              )}
                            </div>
                          </>
                        ) : (
                          <span className="text-muted">{t('Enter qty & rate')}</span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {(grossSubtotal > 0 || grandTotal > 0) && (
          <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5 text-xs tabular-nums space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted">{t('Gross subtotal ({n} items)', { n: lines.length })}</span>
              <span>{formatMoney(grossSubtotal)}</span>
            </div>
            {totalDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                <span>{t('Total item discounts')}</span>
                <span>−{formatMoney(totalDiscount)}</span>
              </div>
            )}
            {hasMixedVat ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted">{t('Non-taxable amount (0% VAT)')}</span>
                  <span>{formatMoney(nonTaxableAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">{t('Taxable amount (13% VAT)')}</span>
                  <span>{formatMoney(taxableAmount)}</span>
                </div>
              </>
            ) : (
              totalDiscount > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted">{t('Net subtotal (before VAT)')}</span>
                  <span>{formatMoney(netSubtotal)}</span>
                </div>
              )
            )}
            <div className="flex justify-between">
              <span className="text-muted">
                {hasMixedVat
                  ? t('Total VAT (mixed per-item)')
                  : vatAmount > 0
                    ? t('Total VAT (13%)')
                    : t('Total VAT (0% exempt)')}
              </span>
              <span>{formatMoney(vatAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold">
              <span>{t('Grand total — posted to the supplier account')}</span>
              <span className="text-primary">{formatMoney(grandTotal)}</span>
            </div>
          </div>
        )}

        <Textarea label={t('Notes (optional)')} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
