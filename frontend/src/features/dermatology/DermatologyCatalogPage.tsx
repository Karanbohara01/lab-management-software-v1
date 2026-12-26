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
import { dermatologyApi } from './api';
import { DermatologyHeader } from './DermatologyHeader';
import { NEPAL_DERM_PROTOCOL_LIBRARY } from './dermConsentClauses';
import { computePackageSavings } from './dermPresets';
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
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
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

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((item) => {
      if (onlyActive && !item.active) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.deviceName && item.deviceName.toLowerCase().includes(q)) ||
        (item.wavelengthNm && item.wavelengthNm.toLowerCase().includes(q))
      );
    });
  }, [data, search, onlyActive]);

  const formSavings = computePackageSavings(form.unitPrice, form.defaultSessions, form.packagePrice);

  const catalogKpis = useMemo(() => {
    const items = data ?? [];
    const activeCount = items.filter((i) => i.active).length;
    const pkgItems = items.filter((i) => i.defaultSessions > 1 && i.packagePrice != null);
    const pctList = pkgItems
      .map((i) => computePackageSavings(i.unitPrice, i.defaultSessions, i.packagePrice)?.savedPercent ?? 0)
      .filter((p) => p > 0);
    const avgSavingsPct = pctList.length > 0 ? Math.round(pctList.reduce((a, b) => a + b, 0) / pctList.length) : 0;
    return { total: items.length, activeCount, pkgCount: pkgItems.length, avgSavingsPct };
  }, [data]);

  const handleExportCsv = () => {
    const rows = filteredItems;
    if (rows.length === 0) {
      toast.error(t('No procedures to export'));
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Code', 'Procedure Name', 'Category', 'Device', 'Wavelength', 'Default Sessions', 'Duration (min)', 'Single Price (NPR)', 'Package Price (NPR)', 'Status', 'Contraindications'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.code,
          r.name,
          r.category,
          r.deviceName ?? '',
          r.wavelengthNm ?? '',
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
    a.download = `dermatology-tariff-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t('Exported {n} procedures to CSV', { n: rows.length }));
  };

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

  const openDuplicate = (item: DermCatalogItem) => {
    setEditing(null);
    setForm({
      code: `${item.code}-COPY`,
      name: `${item.name} (Variant)`,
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
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedLibraryCodes, setSelectedLibraryCodes] = useState<string[]>([]);
  const [importingLibrary, setImportingLibrary] = useState(false);

  const existingCodes = useMemo(
    () => new Set((data ?? []).map((item) => item.code.trim().toUpperCase())),
    [data],
  );

  const toggleLibraryCode = (code: string) => {
    setSelectedLibraryCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleImportLibrary = async () => {
    const toCreate = NEPAL_DERM_PROTOCOL_LIBRARY.filter(
      (item) => selectedLibraryCodes.includes(item.code) && !existingCodes.has(item.code.toUpperCase()),
    );
    if (toCreate.length === 0) return;
    setImportingLibrary(true);
    let createdCount = 0;
    try {
      for (const req of toCreate) {
        await dermatologyApi.catalog.create(req);
        createdCount += 1;
      }
      toast.success(t('Added {n} protocol(s) to your procedure catalog', { n: createdCount }));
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
                    const available = NEPAL_DERM_PROTOCOL_LIBRARY.filter(
                      (p) => !existingCodes.has(p.code.toUpperCase()),
                    ).map((p) => p.code);
                    setSelectedLibraryCodes(available.slice(0, 6));
                    setLibraryOpen(true);
                  }}
                >
                  <Library className="h-4 w-4" aria-hidden />
                  {t('Skin & Laser Library')}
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
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Multi-Session Packages')}</div>
          <div className="mt-1 text-2xl font-bold text-rose-600 dark:text-rose-400">{catalogKpis.pkgCount}</div>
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
          <div className="flex flex-wrap items-center gap-1.5">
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
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-muted/40 px-2.5 py-2 text-xs font-semibold text-foreground">
              <input
                type="checkbox"
                checked={onlyActive}
                onChange={(e) => setOnlyActive(e.target.checked)}
                className="h-3.5 w-3.5 rounded text-rose-600"
              />
              {t('Active only')}
            </label>
            <div className="relative w-full lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <Input
              placeholder={t('Search procedure, code, or device…')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2.5 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          </div>
        </div>
      </Card>

      <Card>
        {loading && !data ? (
          <LoadingState label={t('Loading procedure catalog…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            title={t('No dermatology procedures configured')}
            message={t('Add laser, peel, PRP, or dermatologic procedures for this clinic (or clear search).')}
          />
        ) : (
          <>
            {/* Mobile / Tablet Responsive Cards */}
            <div className="divide-y divide-border md:hidden">
              {filteredItems.map((item) => {
                const savings = computePackageSavings(item.unitPrice, item.defaultSessions, item.packagePrice);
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
                        {(item.deviceName || item.wavelengthNm) && (
                          <div className="text-xs text-muted">
                            {[item.deviceName, item.wavelengthNm].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openDuplicate(item)} title={t('Clone as new variant')}>
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title={t('Edit procedure')}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleToggle(item.id)} title={t('Toggle active')}>
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-muted/45 px-3 py-2 text-xs">
                      <div>
                        <span className="text-muted">{t('Per session')}: </span>
                        <span className="font-mono font-bold text-foreground">{formatMoney(item.unitPrice)}</span>
                        <span className="ml-1.5 text-muted">
                          ({item.defaultSessions}× · {item.durationMinutes}m)
                        </span>
                      </div>
                      {item.packagePrice != null && (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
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

                    {item.contraindications && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        {t('Caution')}: {item.contraindications}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Zero-Scroll Table */}
            <div className="hidden md:block">
            <table className="w-full table-fixed text-xs">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="w-[26%] px-3 py-2.5">{t('Code & Procedure')}</th>
                  <th className="w-[12%] px-3 py-2.5">{t('Category')}</th>
                  <th className="w-[15%] px-3 py-2.5">{t('Device / λ')}</th>
                  <th className="w-[12%] px-3 py-2.5">{t('Sessions')}</th>
                  <th className="w-[11%] px-3 py-2.5 text-right">{t('Per Session')}</th>
                  <th className="w-[11%] px-3 py-2.5 text-right">{t('Package')}</th>
                  <th className="w-[6%] px-3 py-2.5">{t('State')}</th>
                  <th className="w-[7%] px-3 py-2.5 text-right">{t('Act')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredItems.map((item) => {
                  const savings = computePackageSavings(item.unitPrice, item.defaultSessions, item.packagePrice);
                  return (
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
                    <td className="px-4 py-3 text-right font-mono">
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
                    <td className="px-4 py-3">
                      <Badge tone={item.active ? 'success' : 'neutral'}>{item.active ? t('Active') : t('Inactive')}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canEdit && (
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openDuplicate(item)} title={t('Clone as new variant')}>
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title={t('Edit procedure')}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleToggle(item.id)} title={t('Toggle active')}>
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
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
          {formSavings && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {t('Package saves patients {pct}% ({amt}) vs {n} individual sessions.', {
                pct: formSavings.savedPercent,
                amt: formatMoney(formSavings.savedAmount),
                n: form.defaultSessions,
              })}
            </div>
          )}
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

      {/* Curated Nepal Skin, Hair & Laser Library Import Modal */}
      <Modal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        title={t('Nepal Skin, Hair & Laser Protocol Library')}
        description={t('Select procedures to add to your clinic tariff catalog. Existing codes are automatically skipped.')}
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              {t('{n} protocol(s) selected', { n: selectedLibraryCodes.length })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedLibraryCodes(
                    NEPAL_DERM_PROTOCOL_LIBRARY.filter((p) => !existingCodes.has(p.code.toUpperCase())).map((p) => p.code),
                  )
                }
                className="font-semibold text-primary hover:underline"
              >
                {t('Select All New')}
              </button>
              <span className="text-border">|</span>
              <button
                type="button"
                onClick={() => setSelectedLibraryCodes([])}
                className="text-muted hover:text-foreground"
              >
                {t('Clear')}
              </button>
            </div>
          </div>

          <div className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {NEPAL_DERM_PROTOCOL_LIBRARY.map((item) => {
              const already = existingCodes.has(item.code.toUpperCase());
              const checked = selectedLibraryCodes.includes(item.code);
              const savings = computePackageSavings(item.unitPrice, item.defaultSessions, item.packagePrice);
              return (
                <label
                  key={item.code}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                    already
                      ? 'cursor-not-allowed border-border/60 bg-surface-muted/40 opacity-65'
                      : checked
                        ? 'border-rose-500 bg-rose-500/5'
                        : 'border-border bg-surface hover:border-rose-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={already}
                    checked={already || checked}
                    onChange={() => !already && toggleLibraryCode(item.code)}
                    className="mt-0.5 h-4 w-4 rounded text-rose-600"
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
