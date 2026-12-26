import { useMemo, useState } from 'react';
import { Check, Copy, Download, Edit2, Library, Plus, Power, Search, Sparkles, X } from 'lucide-react';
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
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import { NEPAL_DENTAL_PROTOCOL_LIBRARY, computeDentalPackageSavings } from './dentalPresets';
import type { DentalCatalogItem, DentalCatalogRequest } from './types';

const CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'RESTORATIVE', label: 'Restorative / Fillings' },
  { value: 'ENDODONTICS', label: 'Endodontics / RCT' },
  { value: 'PROSTHODONTICS', label: 'Crowns & Prosthetics' },
  { value: 'ORTHODONTICS', label: 'Orthodontics (Braces / Aligners)' },
  { value: 'IMPLANTOLOGY', label: 'Dental Implants' },
  { value: 'ORAL_SURGERY', label: 'Oral & Maxillofacial Surgery' },
  { value: 'PERIODONTICS', label: 'Scaling & Periodontics' },
  { value: 'PEDIATRIC', label: 'Pediatric Dentistry' },
  { value: 'RADIOLOGY_DENTAL', label: 'RVG / IOPA / OPG' },
];

export function DentalCatalogPage() {
  const t = useT();
  usePageTitle(t('Dental Tariff Catalog'));
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canEdit = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_BILLING);
  const canReadInventory = hasPermission(PERMISSIONS.INVENTORY_READ);

  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DentalCatalogItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedLibraryCodes, setSelectedLibraryCodes] = useState<string[]>([]);
  const [importingLibrary, setImportingLibrary] = useState(false);

  const [form, setForm] = useState<DentalCatalogRequest>({
    code: '',
    name: '',
    category: 'RESTORATIVE',
    defaultSessions: 1,
    durationMinutes: 30,
    unitPrice: 0,
    packagePrice: null,
    toothRequired: true,
    contraindications: '',
    consumableItemId: null,
    consumableQty: null,
  });

  const { data, loading, error, refetch } = useQuery(
    () => dentalApi.catalog.list({ category: category || undefined }),
    [category],
  );

  const { data: inventoryPage } = useQuery(
    () => (modalOpen && canReadInventory ? inventoryApi.list({ activeOnly: true, size: 100 }).catch(() => null) : Promise.resolve(null)),
    [modalOpen, canReadInventory],
  );

  const existingCodes = useMemo(
    () => new Set((data ?? []).map((item) => item.code.trim().toUpperCase())),
    [data],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((item) => {
      if (onlyActive && !item.active) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [data, search, onlyActive]);

  const catalogKpis = useMemo(() => {
    const items = data ?? [];
    const activeCount = items.filter((i) => i.active).length;
    const pkgItems = items.filter((i) => i.defaultSessions > 1 && i.packagePrice != null);
    const pcts = pkgItems
      .map((i) => computeDentalPackageSavings(i.unitPrice, i.defaultSessions, i.packagePrice)?.savedPercent ?? 0)
      .filter((p) => p > 0);
    const avgSavingsPct = pcts.length > 0 ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
    return { total: items.length, activeCount, pkgCount: pkgItems.length, avgSavingsPct };
  }, [data]);

  const formSavings = computeDentalPackageSavings(form.unitPrice, form.defaultSessions, form.packagePrice);

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      category: 'RESTORATIVE',
      defaultSessions: 1,
      durationMinutes: 30,
      unitPrice: 2000,
      packagePrice: null,
      toothRequired: true,
      contraindications: '',
      consumableItemId: null,
      consumableQty: null,
    });
    setModalOpen(true);
  };

  const openDuplicate = (item: DentalCatalogItem) => {
    setEditing(null);
    setForm({
      code: `${item.code}-COPY`,
      name: `${item.name} (Variant)`,
      category: item.category,
      defaultSessions: item.defaultSessions,
      durationMinutes: item.durationMinutes,
      unitPrice: item.unitPrice,
      packagePrice: item.packagePrice,
      toothRequired: item.toothRequired,
      contraindications: item.contraindications ?? '',
      consumableItemId: item.consumableItemId ?? null,
      consumableQty: item.consumableQty ?? null,
    });
    setModalOpen(true);
  };

  const openEdit = (item: DentalCatalogItem) => {
    setEditing(item);
    setForm({
      code: item.code,
      name: item.name,
      category: item.category,
      defaultSessions: item.defaultSessions,
      durationMinutes: item.durationMinutes,
      unitPrice: item.unitPrice,
      packagePrice: item.packagePrice,
      toothRequired: item.toothRequired,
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
        await dentalApi.catalog.update(editing.id, form);
        toast.success(t('Dental procedure updated'));
      } else {
        await dentalApi.catalog.create(form);
        toast.success(t('Dental procedure added'));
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
      await dentalApi.catalog.toggleActive(id);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update status'));
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      await dentalApi.catalog.seedDefaults();
      toast.success(t('Starter Dental, Ortho & Implant protocols loaded'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not load starter protocols'));
    } finally {
      setSeeding(false);
    }
  };

  const toggleLibraryCode = (code: string) => {
    setSelectedLibraryCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleImportLibrary = async () => {
    const toCreate = NEPAL_DENTAL_PROTOCOL_LIBRARY.filter(
      (item) => selectedLibraryCodes.includes(item.code) && !existingCodes.has(item.code.toUpperCase()),
    );
    if (toCreate.length === 0) return;
    setImportingLibrary(true);
    let createdCount = 0;
    try {
      for (const req of toCreate) {
        await dentalApi.catalog.create(req);
        createdCount += 1;
      }
      toast.success(t('Added {n} dental protocol(s) to catalog', { n: createdCount }));
      setLibraryOpen(false);
      setSelectedLibraryCodes([]);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to import some protocols'));
      if (createdCount > 0) refetch();
    } finally {
      setImportingLibrary(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredItems.length === 0) {
      toast.error(t('No dental procedures to export'));
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Code', 'Procedure Name', 'Category', 'Default Visits', 'Duration (min)', 'Per Visit (NPR)', 'Package Price (NPR)', 'Status', 'Contraindications'];
    const lines = [
      header.join(','),
      ...filteredItems.map((r) =>
        [
          r.code,
          r.name,
          r.category,
          r.defaultSessions,
          r.durationMinutes,
          r.unitPrice,
          r.packagePrice ?? '',
          r.active ? 'Active' : 'Inactive',
          r.contraindications ?? '',
        ]
          .map(esc)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dental-tariff-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t('Exported {n} dental procedures to CSV', { n: filteredItems.length }));
  };

  return (
    <>
      <DentalHeader
        title={t('Dental & Oral Surgery Tariff Catalog')}
        description={t('Configure RCT, restorations, ortho braces, dental implant packages & FEFO consumables')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={handleExportCsv}>
              <Download className="h-4 w-4" aria-hidden />
              {t('Export CSV')}
            </Button>
            {canEdit && (
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    const available = NEPAL_DENTAL_PROTOCOL_LIBRARY.filter(
                      (p) => !existingCodes.has(p.code.toUpperCase()),
                    ).map((p) => p.code);
                    setSelectedLibraryCodes(available.slice(0, 6));
                    setLibraryOpen(true);
                  }}
                >
                  <Library className="h-4 w-4" aria-hidden />
                  {t('Dental & Ortho Library')}
                </Button>
                <Button variant="secondary" onClick={handleSeedDefaults} loading={seeding}>
                  <Sparkles className="h-4 w-4" aria-hidden />
                  {t('Load Starter Protocols')}
                </Button>
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" aria-hidden />
                  {t('Add Procedure')}
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Catalog Summary Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Total Protocols')}</div>
          <div className="mt-1 text-2xl font-bold text-foreground">{catalogKpis.total}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Active Tariffs')}</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{catalogKpis.activeCount}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Multi-Visit Packages')}</div>
          <div className="mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400">{catalogKpis.pkgCount}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Avg. Package Savings')}</div>
          <div className="mt-1 text-2xl font-bold text-foreground">
            {catalogKpis.avgSavingsPct > 0 ? `${catalogKpis.avgSavingsPct}%` : '—'}
          </div>
        </div>
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.value || 'ALL'}
                type="button"
                onClick={() => setCategory(c.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  category === c.value
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'border border-border bg-surface-muted/60 text-muted hover:text-foreground'
                }`}
              >
                {t(c.label)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-muted/40 px-2.5 py-2 text-xs font-semibold text-foreground">
              <input
                type="checkbox"
                checked={onlyActive}
                onChange={(e) => setOnlyActive(e.target.checked)}
                className="h-3.5 w-3.5 rounded text-sky-600"
              />
              {t('Active only')}
            </label>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <Input
                placeholder={t('Search procedure or code…')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} className="absolute right-2.5 top-2.5 text-muted hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        {loading && !data ? (
          <LoadingState label={t('Loading dental catalog…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            title={t('No dental procedures configured')}
            message={t('Load starter protocols, open the Dental & Ortho Library, or clear search filters.')}
          />
        ) : (
          <>
            {/* Mobile / Tablet Responsive Cards (< lg) */}
            <div className="divide-y divide-border lg:hidden">
              {filteredItems.map((item) => {
                const savings = computeDentalPackageSavings(item.unitPrice, item.defaultSessions, item.packagePrice);
                return (
                  <div key={item.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-muted">{item.code}</span>
                          <Badge tone="info">{item.category.replace('_', ' ')}</Badge>
                          <Badge tone={item.active ? 'success' : 'neutral'}>{item.active ? t('Active') : t('Inactive')}</Badge>
                        </div>
                        <div className="mt-1 text-sm font-bold text-foreground">{item.name}</div>
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openDuplicate(item)} title={t('Clone variant')}>
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleToggle(item.id)}>
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-muted/45 px-3 py-2 text-xs">
                      <div>
                        <span className="text-muted">{t('Per visit')}: </span>
                        <span className="font-mono font-bold text-foreground">{formatMoney(item.unitPrice)}</span>
                        <span className="ml-1.5 text-muted">
                          ({item.defaultSessions}× · {item.durationMinutes}m)
                        </span>
                      </div>
                      {item.packagePrice != null && (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                            Pkg: {formatMoney(item.packagePrice)}
                          </span>
                          {savings && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Save {savings.savedPercent}%
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Zero-Scroll Fixed-Width Desktop Table (lg+) */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <th className="w-[34%] px-3.5 py-2.5">{t('Procedure & Code')}</th>
                    <th className="w-[18%] px-3 py-2.5">{t('Category & Duration')}</th>
                    <th className="w-[16%] px-3 py-2.5 text-right">{t('Per Visit')}</th>
                    <th className="w-[16%] px-3 py-2.5 text-right">{t('Package')}</th>
                    <th className="w-[16%] px-3.5 py-2.5 text-right">{t('Status & Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filteredItems.map((item) => {
                    const savings = computeDentalPackageSavings(item.unitPrice, item.defaultSessions, item.packagePrice);
                    return (
                      <tr key={item.id} className="hover:bg-surface-muted/40">
                        <td className="px-3.5 py-3 align-top">
                          <div className="font-semibold text-foreground truncate" title={item.name}>{item.name}</div>
                          <div className="font-mono text-xs text-muted">{item.code}</div>
                          {item.contraindications && (
                            <div className="mt-0.5 truncate text-[11px] text-rose-600 dark:text-rose-400" title={item.contraindications}>
                              {t('Caution')}: {item.contraindications}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <Badge tone="info">{item.category.replace(/_/g, ' ')}</Badge>
                          <div className="mt-1 text-[11px] text-muted">
                            {item.defaultSessions} visit(s) · {item.durationMinutes}m
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-right font-mono text-xs font-semibold tabular-nums">
                          {formatMoney(item.unitPrice)}
                        </td>
                        <td className="px-3 py-3 align-top text-right font-mono text-xs tabular-nums">
                          {item.packagePrice != null ? (
                            <div>
                              <div className="font-semibold text-foreground">{formatMoney(item.packagePrice)}</div>
                              {savings && (
                                <span className="mt-0.5 inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 font-sans text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  Save {savings.savedPercent}%
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 align-top text-right">
                          <div className="flex flex-col items-end gap-1">
                            <Badge tone={item.active ? 'success' : 'neutral'}>{item.active ? t('Active') : t('Inactive')}</Badge>
                            {canEdit && (
                              <div className="inline-flex items-center gap-0.5">
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openDuplicate(item)} title={t('Clone as new variant')}>
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEdit(item)} title={t('Edit')}>
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleToggle(item.id)} title={t('Toggle active')}>
                                  <Power className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Add / Edit Procedure Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? t('Edit Dental Procedure') : t('Add Dental Procedure')} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t('Code')} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required disabled={!!editing} placeholder="RCT-MOL" />
            <Select
              label={t('Category')}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={tOpts(CATEGORIES.filter((c) => c.value !== ''))}
            />
          </div>
          <Input label={t('Procedure Name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <div className="grid gap-3 sm:grid-cols-4">
            <Input label={t('Unit Price (NPR)')} type="number" min="0" step="0.01" value={String(form.unitPrice)} onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })} required />
            <Input label={t('Package Price')} type="number" min="0" step="0.01" value={form.packagePrice != null ? String(form.packagePrice) : ''} onChange={(e) => setForm({ ...form, packagePrice: e.target.value ? Number(e.target.value) : null })} />
            <Input label={t('Default Visits')} type="number" min="1" value={String(form.defaultSessions)} onChange={(e) => setForm({ ...form, defaultSessions: Number(e.target.value) || 1 })} required />
            <Input label={t('Duration (mins)')} type="number" min="5" value={String(form.durationMinutes)} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) || 30 })} required />
          </div>
          {formSavings && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {t('Package saves patients {pct}% ({amt}) vs {n} individual visits.', {
                pct: formSavings.savedPercent,
                amt: formatMoney(formSavings.savedAmount),
                n: form.defaultSessions,
              })}
            </div>
          )}
          <Textarea label={t('Contraindications / Pre-Op Precautions')} value={form.contraindications ?? ''} onChange={(e) => setForm({ ...form, contraindications: e.target.value })} rows={2} />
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
                { value: '', label: t('None') },
                ...(inventoryPage?.content ?? []).map((inv) => ({
                  value: String(inv.id),
                  label: `${inv.name} (${inv.quantityOnHand} ${inv.unit})`,
                })),
              ]}
            />
            <Input
              label={t('Qty / Visit')}
              type="number"
              min="0"
              step="0.01"
              value={form.consumableQty != null ? String(form.consumableQty) : ''}
              onChange={(e) => setForm({ ...form, consumableQty: e.target.value ? Number(e.target.value) : null })}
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

      {/* Curated Nepal Dental & Ortho Library Importer */}
      <Modal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        title={t('Nepal Dental, Orthodontics & Implantology Library')}
        description={t('Select procedures to add to your clinic tariff catalog. Existing codes are skipped automatically.')}
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">{t('{n} protocol(s) selected', { n: selectedLibraryCodes.length })}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedLibraryCodes(
                    NEPAL_DENTAL_PROTOCOL_LIBRARY.filter((p) => !existingCodes.has(p.code.toUpperCase())).map((p) => p.code),
                  )
                }
                className="font-semibold text-primary hover:underline"
              >
                {t('Select All New')}
              </button>
              <span className="text-border">|</span>
              <button type="button" onClick={() => setSelectedLibraryCodes([])} className="text-muted hover:text-foreground">
                {t('Clear')}
              </button>
            </div>
          </div>

          <div className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {NEPAL_DENTAL_PROTOCOL_LIBRARY.map((item) => {
              const already = existingCodes.has(item.code.toUpperCase());
              const checked = selectedLibraryCodes.includes(item.code);
              const savings = computeDentalPackageSavings(item.unitPrice, item.defaultSessions, item.packagePrice);
              return (
                <label
                  key={item.code}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                    already
                      ? 'cursor-not-allowed border-border/60 bg-surface-muted/40 opacity-65'
                      : checked
                        ? 'border-sky-500 bg-sky-500/5'
                        : 'border-border bg-surface hover:border-sky-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={already}
                    checked={already || checked}
                    onChange={() => !already && toggleLibraryCode(item.code)}
                    className="mt-0.5 h-4 w-4 rounded text-sky-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-bold text-muted">{item.code}</span>
                      {already ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Check className="h-3 w-3" aria-hidden />
                          {t('Added')}
                        </span>
                      ) : (
                        <Badge tone="info">{item.category.replace('_', ' ')}</Badge>
                      )}
                    </div>
                    <div className="mt-0.5 font-semibold text-foreground">{item.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                      <span className="font-mono font-semibold text-foreground">{formatMoney(item.unitPrice)}</span>
                      {item.packagePrice != null && (
                        <span>
                          · {item.defaultSessions}× Pkg {formatMoney(item.packagePrice)}
                        </span>
                      )}
                      {savings && (
                        <span className="rounded bg-emerald-500/15 px-1 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          -{savings.savedPercent}%
                        </span>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="secondary" onClick={() => setLibraryOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button
              type="button"
              loading={importingLibrary}
              disabled={selectedLibraryCodes.length === 0}
              onClick={handleImportLibrary}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {t('Import {n} Selected', { n: selectedLibraryCodes.length })}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
