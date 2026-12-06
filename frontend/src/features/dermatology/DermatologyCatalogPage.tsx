import { useState } from 'react';
import { Edit2, Plus, Power, Sparkles } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { inventoryApi } from '@/features/inventory/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState, EmptyState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dermatologyApi } from './api';
import { DermatologyHeader } from './DermatologyHeader';
import type { DermCatalogItem, DermCatalogRequest } from './types';

const CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'LASER', label: 'Laser Therapy' },
  { value: 'HAIR_PRP', label: 'Hair & PRP' },
  { value: 'PEEL', label: 'Chemical Peel' },
  { value: 'FACIAL', label: 'Medical Facial' },
  { value: 'INJECTABLE', label: 'Injectables / Botox / Fillers' },
  { value: 'SURGICAL', label: 'Surgical / Biopsy' },
  { value: 'CONSULTATION', label: 'Consultation' },
];

export function DermatologyCatalogPage() {
  const t = useT();
  usePageTitle(t('Dermatology Procedure Catalog'));
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canEdit = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_BILLING);
  const canReadInventory = hasPermission(PERMISSIONS.INVENTORY_READ);

  const [category, setCategory] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DermCatalogItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<DermCatalogRequest>({
    code: '',
    name: '',
    category: 'LASER',
    defaultSessions: 1,
    durationMinutes: 30,
    unitPrice: 0,
    packagePrice: null,
    deviceName: '',
    wavelengthNm: '',
    contraindications: '',
    consumableItemId: null,
    consumableQty: null,
  });

  const { data: inventoryPage } = useQuery(
    () => (modalOpen && canReadInventory ? inventoryApi.list({ activeOnly: true, size: 100 }).catch(() => null) : Promise.resolve(null)),
    [modalOpen, canReadInventory],
  );

  const { data, loading, error, refetch } = useQuery(
    () => dermatologyApi.catalog.list({ category: category || undefined }),
    [category],
  );

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      category: 'LASER',
      defaultSessions: 1,
      durationMinutes: 30,
      unitPrice: 3500,
      packagePrice: null,
      deviceName: '',
      wavelengthNm: '',
      contraindications: '',
      consumableItemId: null,
      consumableQty: null,
    });
    setModalOpen(true);
  };

  const openEdit = (item: DermCatalogItem) => {
    setEditing(item);
    setForm({
      code: item.code,
      name: item.name,
      category: item.category,
      defaultSessions: item.defaultSessions,
      durationMinutes: item.durationMinutes,
      unitPrice: item.unitPrice,
      packagePrice: item.packagePrice,
      deviceName: item.deviceName ?? '',
      wavelengthNm: item.wavelengthNm ?? '',
      contraindications: item.contraindications ?? '',
      consumableItemId: item.consumableItemId ?? null,
      consumableQty: item.consumableQty ?? null,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await dermatologyApi.catalog.update(editing.id, form);
        toast.success(t('Procedure updated'));
      } else {
        await dermatologyApi.catalog.create(form);
        toast.success(t('Procedure added to catalog'));
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save procedure'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: number) => {
    try {
      await dermatologyApi.catalog.toggleActive(id);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update status'));
    }
  };

  const [seeding, setSeeding] = useState(false);
  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      await dermatologyApi.catalog.seedDefaults();
      toast.success(t('Starter Dermatology & Laser protocols loaded'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not load starter protocols'));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <>
      <DermatologyHeader
        title={t('Dermatology & Laser Tariff Catalog')}
        description={t('Configure skin treatments, multi-session laser packages, wavelength specs & contraindications')}
        actions={
          canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={handleSeedDefaults} loading={seeding}>
                <Sparkles className="h-4 w-4" aria-hidden />
                {t('Load Starter Protocols')}
              </Button>
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Add Procedure')}
              </Button>
            </div>
          )
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.value || 'ALL'}
              type="button"
              onClick={() => setCategory(c.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                category === c.value
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'border border-border bg-surface-muted/60 text-muted hover:text-foreground'
              }`}
            >
              {t(c.label)}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        {loading && !data ? (
          <LoadingState label={t('Loading procedure catalog…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !data || data.length === 0 ? (
          <EmptyState
            title={t('No dermatology procedures configured')}
            message={t('Add laser, peel, PRP, or dermatologic procedures for this clinic.')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="px-4 py-3">{t('Code & Procedure')}</th>
                  <th className="px-4 py-3">{t('Category')}</th>
                  <th className="px-4 py-3">{t('Device / Wavelength')}</th>
                  <th className="px-4 py-3">{t('Sessions / Time')}</th>
                  <th className="px-4 py-3 text-right">{t('Per Session')}</th>
                  <th className="px-4 py-3 text-right">{t('Package')}</th>
                  <th className="px-4 py-3">{t('Status')}</th>
                  <th className="px-4 py-3 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{item.name}</div>
                      <div className="font-mono text-xs text-muted">{item.code}</div>
                      {item.contraindications && (
                        <div className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                          {t('Caution')}: {item.contraindications}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="info">{item.category.replace('_', ' ')}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-foreground">{item.deviceName || '—'}</div>
                      {item.wavelengthNm && <div className="text-muted">{item.wavelengthNm}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {item.defaultSessions} {t('session(s)')} · {item.durationMinutes}m
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-foreground">
                      {formatMoney(item.unitPrice)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted">
                      {item.packagePrice != null ? formatMoney(item.packagePrice) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={item.active ? 'success' : 'neutral'}>{item.active ? t('Active') : t('Inactive')}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canEdit && (
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleToggle(item.id)}>
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? t('Edit Procedure') : t('Add Dermatology Procedure')} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('Procedure Code')}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="LHR-FACE"
              required
              disabled={!!editing}
            />
            <Select
              label={t('Category')}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={tOpts(CATEGORIES.filter((c) => c.value !== ''))}
            />
          </div>
          <Input
            label={t('Procedure Name')}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Triple-Wavelength Diode Laser Hair Removal"
            required
          />
          <div className="grid gap-3 sm:grid-cols-4">
            <Input
              label={t('Single Price (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={String(form.unitPrice)}
              onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
              required
            />
            <Input
              label={t('Package Price')}
              type="number"
              min="0"
              step="0.01"
              value={form.packagePrice != null ? String(form.packagePrice) : ''}
              onChange={(e) => setForm({ ...form, packagePrice: e.target.value ? Number(e.target.value) : null })}
            />
            <Input
              label={t('Default Sessions')}
              type="number"
              min="1"
              value={String(form.defaultSessions)}
              onChange={(e) => setForm({ ...form, defaultSessions: Number(e.target.value) || 1 })}
              required
            />
            <Input
              label={t('Duration (mins)')}
              type="number"
              min="5"
              value={String(form.durationMinutes)}
              onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) || 30 })}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('Device / Platform')}
              value={form.deviceName ?? ''}
              onChange={(e) => setForm({ ...form, deviceName: e.target.value })}
              placeholder="Spectra Nd:YAG / Fractional CO2"
            />
            <Input
              label={t('Wavelength / Specs')}
              value={form.wavelengthNm ?? ''}
              onChange={(e) => setForm({ ...form, wavelengthNm: e.target.value })}
              placeholder="1064 nm / 532 nm"
            />
          </div>
          <Textarea
            label={t('Contraindications & Safety Checklist')}
            value={form.contraindications ?? ''}
            onChange={(e) => setForm({ ...form, contraindications: e.target.value })}
            rows={2}
            placeholder="Isotretinoin in last 6 months, pregnancy, active sunburn..."
          />
          <div className="grid gap-3 rounded-lg border border-border bg-surface-muted/40 p-3 sm:grid-cols-[2fr_1fr]">
            <Select
              label={t('Auto-Deduct Consumable Stock (FEFO)')}
              value={form.consumableItemId != null ? String(form.consumableItemId) : ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  consumableItemId: e.target.value ? Number(e.target.value) : null,
                  consumableQty: e.target.value && !form.consumableQty ? 1 : form.consumableQty,
                })
              }
              options={[
                { value: '', label: t('None (no automatic stock deduction)') },
                ...(inventoryPage?.content ?? []).map((inv) => ({
                  value: String(inv.id),
                  label: `${inv.name} (${inv.code} · ${inv.quantityOnHand} ${inv.unit})`,
                })),
              ]}
            />
            <Input
              label={t('Qty / Session')}
              type="number"
              min="0"
              step="0.01"
              value={form.consumableQty != null ? String(form.consumableQty) : ''}
              onChange={(e) => setForm({ ...form, consumableQty: e.target.value ? Number(e.target.value) : null })}
              placeholder="e.g., 1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? t('Save changes') : t('Create procedure')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
