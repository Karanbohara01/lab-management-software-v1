import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Combobox } from '@/components/ui/Combobox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { departmentsApi } from '@/features/departments/api';
import { useT, tOpts } from '@/i18n';
import { inventoryApi, suppliersApi } from './api';
import { useInventoryFieldOptions } from './useInventoryFieldOptions';
import {
  CATEGORY_LABEL,
  STORAGE_LABEL,
  type BatchQcStatus,
  type InventoryBatch,
  type InventoryItemDetail,
  type StorageCondition,
} from './types';

function useSubmit(onDone: () => void, onClose: () => void) {
  const toast = useToast();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      toast.success(msg);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Action failed'));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function ItemFormModal({
  open,
  onClose,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemDetail | null;
  onSaved: () => void;
}) {
  const t = useT();
  const { busy, error, run } = useSubmit(onSaved, onClose);
  const departments = useQuery(() => departmentsApi.list(true), [open]);
  const suppliers = useQuery(() => suppliersApi.active(), [open]);
  const { unitOptions, manufacturerOptions, addUnit, addManufacturer } = useInventoryFieldOptions(open);

  const [f, setF] = useState({
    code: '',
    name: '',
    manufacturer: '',
    catalogNumber: '',
    category: 'REAGENT',
    unit: '',
    storageCondition: 'COLD_2_8' as StorageCondition,
    openStabilityDays: '',
    requiresLotQc: false,
    minimumStock: '0',
    reorderQuantity: '0',
    departmentId: '',
    preferredSupplierId: '',
    analyzerName: '',
    barcode: '',
    notes: '',
  });

  useEffect(() => {
    if (!open) return;
    setF(
      item
        ? {
            code: item.code,
            name: item.name,
            manufacturer: item.manufacturer ?? '',
            catalogNumber: item.catalogNumber ?? '',
            category: item.category,
            unit: item.unit,
            storageCondition: item.storageCondition ?? 'AMBIENT_15_25',
            openStabilityDays: item.openStabilityDays != null ? String(item.openStabilityDays) : '',
            requiresLotQc: Boolean(item.requiresLotQc),
            minimumStock: String(item.minimumStock),
            reorderQuantity: String(item.reorderQuantity ?? 0),
            departmentId: item.departmentId ? String(item.departmentId) : '',
            preferredSupplierId: item.preferredSupplierId ? String(item.preferredSupplierId) : '',
            analyzerName: item.analyzerName ?? '',
            barcode: item.barcode ?? '',
            notes: item.notes ?? '',
          }
        : {
            code: '',
            name: '',
            manufacturer: '',
            catalogNumber: '',
            category: 'REAGENT',
            unit: '',
            storageCondition: 'COLD_2_8',
            openStabilityDays: '30',
            requiresLotQc: true,
            minimumStock: '0',
            reorderQuantity: '0',
            departmentId: '',
            preferredSupplierId: '',
            analyzerName: '',
            barcode: '',
            notes: '',
          },
    );
  }, [open, item]);

  const submit = () => {
    const payload = {
      code: f.code.trim().toUpperCase(),
      name: f.name.trim(),
      manufacturer: f.manufacturer.trim() || undefined,
      catalogNumber: f.catalogNumber.trim() || undefined,
      category: f.category,
      unit: f.unit.trim(),
      storageCondition: f.storageCondition,
      openStabilityDays: f.openStabilityDays ? Number(f.openStabilityDays) : null,
      requiresLotQc: f.requiresLotQc,
      minimumStock: Number(f.minimumStock) || 0,
      reorderQuantity: Number(f.reorderQuantity) || 0,
      departmentId: f.departmentId ? Number(f.departmentId) : null,
      preferredSupplierId: f.preferredSupplierId ? Number(f.preferredSupplierId) : null,
      analyzerName: f.analyzerName.trim() || undefined,
      barcode: f.barcode.trim() || undefined,
      notes: f.notes.trim() || undefined,
    };
    run(
      () => (item ? inventoryApi.update(item.id, payload) : inventoryApi.create(payload)),
      item ? t('Item updated') : t('Item created'),
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? t('Edit {code}', { code: item.code }) : t('New lab inventory item')}
      description="Configure ISO 15189 storage condition, open-vial stability, lot QC quarantine policy, and auto-reorder supplier."
      size="xl"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button onClick={submit} loading={busy}>
            {item ? t('Save') : t('Create item')}
          </Button>
        </>
      }
    >
      <div className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label={t('Code *')} disabled={!!item} placeholder="e.g. RGT-ALT-200" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
          <Input label={t('Item Name *')} placeholder="e.g. ALT (SGPT) Reagent Kit" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Select
            label={t('Category *')}
            options={tOpts(Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label })))}
            value={f.category}
            onChange={(e) => setF({ ...f, category: e.target.value })}
          />
          <Combobox
            label="Manufacturer / OEM"
            placeholder="Select or type manufacturer…"
            searchPlaceholder="Search or add manufacturer…"
            value={f.manufacturer}
            onChange={(val) => setF({ ...f, manufacturer: val })}
            options={manufacturerOptions}
            creatable
            createLabel={(q) => `Add "${q}" as manufacturer`}
            onCreateOption={addManufacturer}
          />
          <Input label="Catalog / Ref No." placeholder="e.g. BLT00052" value={f.catalogNumber} onChange={(e) => setF({ ...f, catalogNumber: e.target.value })} />
          <Input label="Analyzer / Platform" placeholder="e.g. Erba XL-200 / BC-5300" value={f.analyzerName} onChange={(e) => setF({ ...f, analyzerName: e.target.value })} />
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Combobox
            label={t('Unit *')}
            placeholder={t('Select or add unit…')}
            searchPlaceholder={t('Search or add unit (KIT, mL, pcs)…')}
            value={f.unit}
            onChange={(val) => setF({ ...f, unit: val })}
            options={unitOptions}
            creatable
            clearable={false}
            createLabel={(q) => t('Add "{q}" as unit', { q })}
            onCreateOption={addUnit}
          />
          <Select
            label="Storage Condition"
            options={Object.entries(STORAGE_LABEL).map(([value, label]) => ({ value, label }))}
            value={f.storageCondition}
            onChange={(e) => setF({ ...f, storageCondition: e.target.value as StorageCondition })}
          />
          <Input
            label="Open-Vial Stability (days)"
            type="number"
            min={0}
            placeholder="e.g. 14 or 30"
            value={f.openStabilityDays}
            onChange={(e) => setF({ ...f, openStabilityDays: e.target.value })}
          />
          <Input label="Barcode / GTIN" placeholder="Optional scanner code" value={f.barcode} onChange={(e) => setF({ ...f, barcode: e.target.value })} />
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Input
            label={t('Minimum stock')}
            type="number"
            step="any"
            min={0}
            value={f.minimumStock}
            onChange={(e) => setF({ ...f, minimumStock: e.target.value })}
          />
          <Input
            label="Auto-Reorder Qty"
            type="number"
            step="any"
            min={0}
            value={f.reorderQuantity}
            onChange={(e) => setF({ ...f, reorderQuantity: e.target.value })}
          />
          <Select
            label={t('Department')}
            options={[
              { value: '', label: t('Central Store') },
              ...(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name })),
            ]}
            value={f.departmentId}
            onChange={(e) => setF({ ...f, departmentId: e.target.value })}
          />
          <Select
            label="Preferred Supplier (Auto-PO)"
            options={[
              { value: '', label: 'None' },
              ...(suppliers.data ?? []).map((s) => ({ value: String(s.id), label: s.name })),
            ]}
            value={f.preferredSupplierId}
            onChange={(e) => setF({ ...f, preferredSupplierId: e.target.value })}
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={f.requiresLotQc}
            onChange={(e) => setF({ ...f, requiresLotQc: e.target.checked })}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          ISO 15189 Lot QC Gate: New lots enter QUARANTINE on receipt and cannot be issued until QC Verified &amp; Released
        </label>

        <Textarea label={t('Notes')} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </div>
    </Modal>
  );
}

export function ReceiveStockModal({
  open,
  onClose,
  item,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemDetail;
  onDone: () => void;
}) {
  const t = useT();
  const { busy, error, run } = useSubmit(onDone, onClose);
  const suppliers = useQuery(() => suppliersApi.active(), [open]);
  const [f, setF] = useState({
    batchNumber: '',
    manufacturerLot: '',
    supplierId: '',
    receivedDate: '',
    expiryDate: '',
    quantity: '',
    unitCost: '',
    storageLocation: '',
    reference: '',
  });

  useEffect(() => {
    if (open) {
      setF({
        batchNumber: '',
        manufacturerLot: '',
        supplierId: item.preferredSupplierId ? String(item.preferredSupplierId) : '',
        receivedDate: new Date().toISOString().slice(0, 10),
        expiryDate: '',
        quantity: '',
        unitCost: item.latestUnitCost > 0 ? String(item.latestUnitCost) : '',
        storageLocation: '',
        reference: '',
      });
    }
  }, [open, item]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Receive stock · {code}', { code: item.code })}
      description={
        item.requiresLotQc
          ? 'ISO 15189 Gate Active: Received lot will enter QUARANTINE until QC verified.'
          : 'Already-expired batches are strictly blocked.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button
            loading={busy}
            onClick={() =>
              run(
                () =>
                  inventoryApi.receive(item.id, {
                    batchNumber: f.batchNumber.trim(),
                    manufacturerLot: f.manufacturerLot.trim() || undefined,
                    supplierId: f.supplierId ? Number(f.supplierId) : null,
                    receivedDate: f.receivedDate || null,
                    expiryDate: f.expiryDate || null,
                    quantity: Number(f.quantity),
                    unitCost: f.unitCost ? Number(f.unitCost) : null,
                    storageLocation: f.storageLocation.trim() || undefined,
                    reference: f.reference || undefined,
                  }),
                item.requiresLotQc ? 'Stock received into Lot QC Quarantine' : t('Stock received'),
              )
            }
          >
            {t('Receive')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t('Batch / lot number *')} value={f.batchNumber} onChange={(e) => setF({ ...f, batchNumber: e.target.value })} />
          <Input label="Manufacturer Lot / Serial" value={f.manufacturerLot} onChange={(e) => setF({ ...f, manufacturerLot: e.target.value })} />
          <Select
            label={t('Supplier')}
            options={[{ value: '', label: t('Not specified') }, ...(suppliers.data ?? []).map((s) => ({ value: String(s.id), label: s.name }))]}
            value={f.supplierId}
            onChange={(e) => setF({ ...f, supplierId: e.target.value })}
          />
          <Input label="Storage Rack / Fridge Location" placeholder="e.g. Biochem Fridge #1 Shelf B" value={f.storageLocation} onChange={(e) => setF({ ...f, storageLocation: e.target.value })} />
          <Input label={t('Received date')} type="date" value={f.receivedDate} onChange={(e) => setF({ ...f, receivedDate: e.target.value })} />
          <Input label={t('Expiry date')} type="date" value={f.expiryDate} onChange={(e) => setF({ ...f, expiryDate: e.target.value })} />
          <Input label={t('Quantity ({unit}) *', { unit: item.unit })} type="number" step="any" min={0} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
          <Input label={t('Unit cost (NPR)')} type="number" step="any" min={0} value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} />
        </div>
        <Input label={t('Reference (invoice / GRN no.)')} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
      </div>
    </Modal>
  );
}

export function IssueStockModal({
  open,
  onClose,
  item,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemDetail;
  onDone: () => void;
}) {
  const t = useT();
  const { busy, error, run } = useSubmit(onDone, onClose);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');

  useEffect(() => {
    if (open) {
      setQuantity('');
      setReason('');
      setReference('');
    }
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Issue stock · {code}', { code: item.code })}
      description={`${item.quantityOnHand} ${item.unit} usable on hand · Safe FEFO (strictly skips expired & quarantined lots) · auto-posts COGS GL`}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button
            loading={busy}
            onClick={() =>
              run(
                () =>
                  inventoryApi.issue(item.id, {
                    quantity: Number(quantity),
                    reason: reason.trim(),
                    reference: reference.trim() || undefined,
                  }),
                t('Stock issued & COGS posted to Accounting'),
              )
            }
          >
            {t('Issue')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input label={t('Quantity ({unit}) *', { unit: item.unit })} type="number" step="any" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <Input label="Reference (Bench / Analyzer / Accession)" value={reference} onChange={(e) => setReference(e.target.value)} />
        <Textarea label={t('Reason / purpose *')} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

export function AdjustBatchModal({
  batch,
  unit,
  onClose,
  onDone,
}: {
  batch: InventoryBatch | null;
  unit: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { busy, error, run } = useSubmit(onDone, onClose);
  const [newQty, setNewQty] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (batch) {
      setNewQty(String(batch.remainingQuantity));
      setReason('');
    }
  }, [batch]);

  if (!batch) return null;

  return (
    <Modal
      open={Boolean(batch)}
      onClose={onClose}
      title={`Adjust Batch ${batch.batchNumber}`}
      description={`Current system remaining: ${batch.remainingQuantity} ${unit}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            loading={busy}
            onClick={() =>
              run(
                () => inventoryApi.adjustBatch(batch.id, { newQuantity: Number(newQty), reason: reason.trim() }),
                'Batch quantity adjusted',
              )
            }
          >
            Save Adjustment
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input label={`New Remaining Quantity (${unit}) *`} type="number" step="any" min={0} value={newQty} onChange={(e) => setNewQty(e.target.value)} />
        <Textarea label="Adjustment Reason *" placeholder="e.g. Physical shelf recount, spillage correction" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

export function VerifyLotQcModal({
  batchId,
  batchNumber,
  itemName,
  onClose,
  onDone,
}: {
  batchId: number | null;
  batchNumber: string;
  itemName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { busy, error, run } = useSubmit(onDone, onClose);
  const [status, setStatus] = useState<BatchQcStatus>('RELEASED');
  const [qcNotes, setQcNotes] = useState('');

  useEffect(() => {
    if (batchId) {
      setStatus('RELEASED');
      setQcNotes('');
    }
  }, [batchId]);

  if (!batchId) return null;

  return (
    <Modal
      open={Boolean(batchId)}
      onClose={onClose}
      title={`ISO 15189 Lot QC Verification — ${batchNumber}`}
      description={itemName}
      size="md"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            loading={busy}
            onClick={() =>
              run(
                () => inventoryApi.verifyLotQc(batchId, { status, qcNotes: qcNotes.trim() || undefined }),
                status === 'RELEASED' ? 'Lot QC verified & released for patient testing' : 'Lot rejected & quarantined from use',
              )
            }
          >
            Confirm Decision
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        <Select
          label="Verification Outcome *"
          value={status}
          onChange={(e) => setStatus(e.target.value as BatchQcStatus)}
          options={[
            { value: 'RELEASED', label: 'RELEASED — Passed Parallel/Control Verification' },
            { value: 'REJECTED', label: 'REJECTED — Failed QC (Block from Patient Testing)' },
          ]}
        />
        <Textarea
          label="QC Verification Notes / Parallel Run Evidence"
          placeholder="e.g. L1 & L2 control within ±1 SD, parallel patient correlation R²=0.99"
          value={qcNotes}
          onChange={(e) => setQcNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
}

export function OpenVialModal({
  batchId,
  batchNumber,
  defaultStabilityDays,
  onClose,
  onDone,
}: {
  batchId: number | null;
  batchNumber: string;
  defaultStabilityDays: number | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { busy, error, run } = useSubmit(onDone, onClose);
  const [openedDate, setOpenedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [stabilityDays, setStabilityDays] = useState('');

  useEffect(() => {
    if (batchId) {
      setOpenedDate(new Date().toISOString().slice(0, 10));
      setStabilityDays(defaultStabilityDays ? String(defaultStabilityDays) : '30');
    }
  }, [batchId, defaultStabilityDays]);

  if (!batchId) return null;

  return (
    <Modal
      open={Boolean(batchId)}
      onClose={onClose}
      title={`Mark Vial Opened — Lot ${batchNumber}`}
      description="Computes open-vial expiry = min(Manufacturer Expiry, Opened Date + Stability Days)."
      size="md"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            loading={busy}
            onClick={() =>
              run(
                () =>
                  inventoryApi.markVialOpened(batchId, {
                    openedDate,
                    stabilityDays: stabilityDays ? Number(stabilityDays) : undefined,
                  }),
                'Open-vial date & stability expiry recorded',
              )
            }
          >
            Record Opened Date
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Opened Date *" type="date" value={openedDate} onChange={(e) => setOpenedDate(e.target.value)} />
          <Input label="On-Board / Open Stability (days)" type="number" min={1} value={stabilityDays} onChange={(e) => setStabilityDays(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

export function ReagentStickerPrint({
  item,
  batch,
}: {
  item: InventoryItemDetail;
  batch: InventoryBatch;
}) {
  return (
    <PrintPortal>
      <div className="p-2 bg-white text-black font-sans" style={{ width: '58mm', border: '1px solid #000' }}>
        <div className="text-[10px] font-bold uppercase tracking-wide border-b border-black pb-0.5 truncate">
          {item.code} — {item.name}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px]">
          <div><strong>LOT:</strong> {batch.batchNumber}</div>
          <div><strong>QC:</strong> {batch.qcStatus}</div>
          <div><strong>STORE:</strong> {STORAGE_LABEL[item.storageCondition]}</div>
          <div><strong>LOC:</strong> {batch.storageLocation || 'Lab'}</div>
          <div><strong>OPENED:</strong> {batch.openedDate || 'Unopened'}</div>
          <div className="font-bold"><strong>EXP:</strong> {batch.effectiveExpiryDate || '—'}</div>
        </div>
        <div className="mt-1 pt-0.5 border-t border-dashed border-gray-400 text-[8px] flex justify-between">
          <span>{item.manufacturer || 'Lab Reagent'}</span>
          <span>ISO 15189 Lot Label</span>
        </div>
      </div>
    </PrintPortal>
  );
}
