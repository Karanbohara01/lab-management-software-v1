import { useEffect, useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import { Combobox } from '@/components/ui/Combobox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { useT, tOpts } from '@/i18n';
import { inventoryApi } from './api';
import { useInventoryFieldOptions } from './useInventoryFieldOptions';
import {
  CATEGORY_LABEL,
  STORAGE_LABEL,
  type InventoryItemDetail,
  type ItemCategory,
  type StorageCondition,
} from './types';

function suggestCodeFromName(name: string): string {
  const cleaned = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return cleaned || '';
}

export interface QuickCreateInventoryItemInlineProps {
  initialName: string;
  preferredSupplierId?: number | null;
  onCancel: () => void;
  onCreated: (item: InventoryItemDetail) => void;
  actionLabel?: string;
}

/**
 * Compact inline quick-create card rendered inside "Receive a supplier bill" and
 * "New purchase order" modals so users can add a missing reagent/kit on the spot
 * without leaving the modal or losing their draft invoice lines.
 */
export function QuickCreateInventoryItemInline({
  initialName,
  preferredSupplierId,
  onCancel,
  onCreated,
  actionLabel,
}: QuickCreateInventoryItemInlineProps) {
  const t = useT();
  const toast = useToast();

  const [name, setName] = useState(initialName.trim());
  const [code, setCode] = useState(() => suggestCodeFromName(initialName));
  const [codeTouched, setCodeTouched] = useState(false);
  const [category, setCategory] = useState<ItemCategory>('REAGENT');
  const [manufacturer, setManufacturer] = useState('');
  const [unit, setUnit] = useState('KIT');
  const [storageCondition, setStorageCondition] = useState<StorageCondition>('COLD_2_8');
  const [minimumStock, setMinimumStock] = useState('5');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { unitOptions, manufacturerOptions, addUnit, addManufacturer } = useInventoryFieldOptions(true);

  useEffect(() => {
    if (!codeTouched) {
      setCode(suggestCodeFromName(name));
    }
  }, [name, codeTouched]);

  const handleCreate = async () => {
    setErr(null);
    const cleanName = name.trim();
    const cleanCode = code.trim().toUpperCase();
    const cleanUnit = unit.trim();
    if (!cleanName) return setErr(t('Enter an item name.'));
    if (!cleanCode) return setErr(t('Enter an item code.'));
    if (!/^[A-Za-z0-9._-]+$/.test(cleanCode)) {
      return setErr(t('Code can only contain letters, numbers, dots, underscores, and hyphens.'));
    }
    if (!cleanUnit) return setErr(t('Enter a unit (e.g. KIT, mL, BOX, PCS).'));

    setBusy(true);
    try {
      const created = await inventoryApi.create({
        code: cleanCode,
        name: cleanName,
        manufacturer: manufacturer.trim() || undefined,
        category,
        unit: cleanUnit,
        storageCondition,
        openStabilityDays: null,
        requiresLotQc: false,
        minimumStock: Number(minimumStock) || 0,
        reorderQuantity: 0,
        preferredSupplierId: preferredSupplierId || null,
      });
      toast.success(t('Created {name} ({code}) and added to bill.', { name: created.name, code: created.code }));
      onCreated(created);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Unable to create inventory item'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2.5 rounded-xl border border-primary/30 bg-primary/[0.04] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{t('Quick-create new inventory item')}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground"
          aria-label={t('Cancel quick create')}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {err && <Alert tone="danger">{err}</Alert>}

      <div className="grid gap-2.5 sm:grid-cols-3">
        <Input
          label={t('Item Name *')}
          placeholder="e.g. Anti-HCV Rapid Kit"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label={t('Code *')}
          placeholder="e.g. ANTI-HCV"
          value={code}
          onChange={(e) => {
            setCodeTouched(true);
            setCode(e.target.value);
          }}
        />
        <Select
          label={t('Category *')}
          value={category}
          onChange={(e) => setCategory(e.target.value as ItemCategory)}
          options={tOpts(Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label })))}
        />
      </div>

      <div className="grid gap-2.5 sm:grid-cols-4">
        <Combobox
          label={t('Unit *')}
          placeholder={t('Select or add unit…')}
          searchPlaceholder={t('Search or add unit…')}
          value={unit}
          onChange={setUnit}
          options={unitOptions}
          creatable
          clearable={false}
          createLabel={(q) => t('Add "{q}" as unit', { q })}
          onCreateOption={addUnit}
        />
        <Combobox
          label={t('Manufacturer / OEM')}
          placeholder={t('Select or add OEM…')}
          searchPlaceholder={t('Search or add manufacturer…')}
          value={manufacturer}
          onChange={setManufacturer}
          options={manufacturerOptions}
          creatable
          createLabel={(q) => t('Add "{q}" as manufacturer', { q })}
          onCreateOption={addManufacturer}
        />
        <Select
          label={t('Storage')}
          value={storageCondition}
          onChange={(e) => setStorageCondition(e.target.value as StorageCondition)}
          options={tOpts(Object.entries(STORAGE_LABEL).map(([value, label]) => ({ value, label })))}
        />
        <Input
          label={t('Min Stock Alert')}
          type="number"
          min={0}
          step="any"
          value={minimumStock}
          onChange={(e) => setMinimumStock(e.target.value)}
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          {t('Cancel')}
        </Button>
        <Button type="button" size="sm" onClick={() => void handleCreate()} loading={busy}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {actionLabel ?? t('Create & add to bill')}
        </Button>
      </div>
    </div>
  );
}
