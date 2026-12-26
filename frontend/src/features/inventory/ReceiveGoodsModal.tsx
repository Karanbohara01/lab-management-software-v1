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

interface DraftLine {
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  batchNumber: string;
  expiryDate: string;
  quantity: string;
  unitCost: string;
  storageLocation: string;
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

  const subtotal = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
  const vatAmount = subtotal * ((Number(vatRate) || 0) / 100);
  const grandTotal = subtotal + vatAmount;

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
        lines: lines.map((l) => ({
          itemId: l.itemId,
          batchNumber: l.batchNumber.trim(),
          expiryDate: l.expiryDate || null,
          quantity: Number(l.quantity),
          unitCost: Number(l.unitCost),
          storageLocation: l.storageLocation.trim() || undefined,
        })),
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
          <Select
            label={t('VAT on this bill (%)')}
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
            options={[
              { value: '0', label: t('0% — no VAT on this bill') },
              { value: '13', label: '13% Nepal VAT' },
            ]}
          />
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
            <ul className="mt-3 space-y-2">
              {lines.map((l, index) => {
                const set = (patch: Partial<DraftLine>) =>
                  setLines((prev) => prev.map((x, i) => (i === index ? { ...x, ...patch } : x)));
                return (
                  <li key={l.itemId} className="rounded-md border border-border p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-sm font-medium text-foreground">
                        {l.itemName} <span className="font-mono text-xs text-muted">{l.itemCode}</span>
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
                        label={t('Unit cost (NPR) *')}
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
                    {Number(l.quantity) > 0 && l.unitCost !== '' && (
                      <p className="mt-1.5 text-right text-xs text-muted">
                        {t('Line total')}: <span className="tabular-nums">{formatMoney((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}</span>
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {subtotal > 0 && (
          <div className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted">{t('Subtotal')}</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">{t('VAT ({rate}%)', { rate: vatRate })}</span>
              <span>{formatMoney(vatAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1 text-sm font-bold">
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
