import { useState, useMemo } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { PharmacyItem, CreatePharmacyItemRequest, PharmacyItemCategory, PharmacyDosageForm } from './types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import {
  FaCapsules,
  FaBoxesStacked,
  FaTriangleExclamation,
  FaBarcode,
  FaTags,
  FaPlus,
  FaMagnifyingGlass,
  FaPenToSquare,
  FaTrashCan,
  FaLocationDot,
  FaXmark,
  FaCheck,
  FaPercent,
  FaLayerGroup,
  FaTableList,
  FaTableCellsLarge,
  FaShieldHalved,
  FaSuitcaseMedical,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';

const CATEGORIES: PharmacyItemCategory[] = [
  'ALLOPATHIC',
  'SKINCARE',
  'AYURVEDIC',
  'SURGICAL',
  'NUTRACEUTICAL',
  'OTHER',
];

const DOSAGE_FORMS: PharmacyDosageForm[] = [
  'TABLET',
  'CAPSULE',
  'SYRUP',
  'INJECTION',
  'CREAM',
  'OINTMENT',
  'GEL',
  'LOTION',
  'DROPS',
  'POWDER',
  'INHALER',
  'BANDAGE',
  'PIECE',
];

export function PharmacyMedicinesPage() {
  const t = useT();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'TABLE' | 'GRID'>('TABLE');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PharmacyItem | null>(null);

  // Thermal Label State
  const [thermalModalOpen, setThermalModalOpen] = useState(false);
  const [thermalItems, setThermalItems] = useState<PharmacyThermalLabelData[]>([]);

  const { data: page, loading, refetch } = useQuery(
    () => pharmacyApi.items.list({ query: search, size: 100 }),
    [search]
  );

  const items = page?.content ?? [];

  // Filtered by category
  const filteredItems = useMemo(() => {
    if (selectedCategory === 'ALL') return items;
    return items.filter((item) => item.category === selectedCategory);
  }, [items, selectedCategory]);

  // Statistics KPI
  const stats = useMemo(() => {
    const total = items.length;
    const allopathic = items.filter((i) => i.category === 'ALLOPATHIC').length;
    const skincare = items.filter((i) => i.category === 'SKINCARE' || i.isVatApplicable).length;
    const lowStock = items.filter((i) => i.totalStockUnits <= i.minStockLevel).length;
    return { total, allopathic, skincare, lowStock };
  }, [items]);

  const [formData, setFormData] = useState<CreatePharmacyItemRequest>({
    name: '',
    genericName: '',
    category: 'ALLOPATHIC',
    dosageForm: 'TABLET',
    strength: '',
    manufacturer: '',
    packUnit: 'STRIP',
    dispensingUnit: 'TAB',
    packSize: 10,
    hsCode: '3004.90.00',
    isVatApplicable: false,
    vatPercentage: 0,
    schedule: 'SCHEDULE_H',
    rackLocation: '',
    minStockLevel: 10,
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      genericName: '',
      category: 'ALLOPATHIC',
      dosageForm: 'TABLET',
      strength: '',
      manufacturer: '',
      packUnit: 'STRIP',
      dispensingUnit: 'TAB',
      packSize: 10,
      hsCode: '3004.90.00',
      isVatApplicable: false,
      vatPercentage: 0,
      schedule: 'SCHEDULE_H',
      rackLocation: '',
      minStockLevel: 10,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: PharmacyItem) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      genericName: item.genericName,
      category: item.category,
      dosageForm: item.dosageForm,
      strength: item.strength,
      manufacturer: item.manufacturer,
      packUnit: item.packUnit,
      dispensingUnit: item.dispensingUnit,
      packSize: item.packSize,
      hsCode: item.hsCode,
      isVatApplicable: item.isVatApplicable,
      vatPercentage: item.vatPercentage,
      schedule: item.schedule,
      rackLocation: item.rackLocation,
      minStockLevel: item.minStockLevel,
      barcode: item.barcode,
    });
    setIsModalOpen(true);
  };

  const handlePrintShelfLabel = (item: PharmacyItem) => {
    setThermalItems([
      {
        drugName: `${item.name} (${item.dosageForm} ${item.strength || ''})`,
        genericName: item.genericName,
        patientName: `Shelf/Rack: ${item.rackLocation || 'Dispensary Shelf'}`,
        patientMrn: `HS: ${item.hsCode || '3004.90.00'}`,
        batchNumber: item.barcode || `MED${item.id.toString().padStart(6, '0')}`,
        expiryDate: item.isVatApplicable ? 'VAT 13%' : '0% Exempt',
        dispensedQty: `1 ${item.packUnit} = ${item.packSize} ${item.dispensingUnit}s`,
        instructionsEn: `MRP: Rs. ${item.latestMrpPerPack.toFixed(2)} (Unit: Rs. ${item.latestUnitMrp.toFixed(2)})`,
        instructionsNp: `${item.manufacturer || 'LIMS Pharmacy Formulary'}`,
        advisoryNote: item.schedule || 'HOSPITAL FORMULARY DRUG',
      },
    ]);
    setThermalModalOpen(true);
  };

  const handleCategoryChange = (cat: PharmacyItemCategory) => {
    const isSkincare = cat === 'SKINCARE';
    setFormData((prev) => ({
      ...prev,
      category: cat,
      isVatApplicable: isSkincare,
      vatPercentage: isSkincare ? 13 : 0,
      hsCode: isSkincare ? '3304.99.00' : '3004.90.00',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error(t('Medicine/Product name is required'));
      return;
    }

    try {
      if (editingItem) {
        await pharmacyApi.items.update(editingItem.id, formData);
        toast.success(t('Product updated successfully'));
      } else {
        await pharmacyApi.items.create(formData);
        toast.success(t('Product added successfully'));
      }
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.message || t('Failed to save product'));
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm(t('Are you sure you want to delete this medicine?'))) return;
    try {
      await pharmacyApi.items.delete(id);
      toast.success(t('Product deleted'));
      refetch();
    } catch (err: any) {
      toast.error(err?.message || t('Failed to delete'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* Top Banner & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/20">
            <FaCapsules className="h-6 w-6" />
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-foreground sm:text-lg">
              {t('Medicines & Formulary Catalog (औषधि सूची)')}
            </h2>
            <p className="mt-0.5 text-xs text-muted leading-relaxed">
              {t(
                'Hospital formulary of drugs, skincare, and medical supplies with HS codes, Nepal IRD VAT rates, and shelf locations.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={openCreateModal}
            className="h-8 rounded-xl text-xs font-bold gap-1.5 shadow-sm active:scale-95 cursor-pointer"
          >
            <FaPlus className="h-3 w-3" />
            <span>{t('Add New Medicine / Product')}</span>
          </Button>
        </div>
      </div>

      {/* Modern Flaticon KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Card 1: Catalog Items */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Formulary Catalog')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaBoxesStacked className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {stats.total}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaSuitcaseMedical className="h-3 w-3 text-blue-500" />
            <span>{t('Active registered formulary drugs')}</span>
          </div>
        </div>

        {/* Card 2: Allopathic / Essential Rx */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Allopathic / Rx')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 dark:bg-emerald-950/50 dark:border-emerald-800/50 dark:text-emerald-300 shadow-2xs">
              <FaShieldHalved className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {stats.allopathic}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{t('0% Tax Exempt (Life-saving)')}</span>
          </div>
        </div>

        {/* Card 3: Skincare & Derm (13% VAT) */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Skincare & Derm')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 border border-purple-200/80 text-purple-600 dark:bg-purple-950/50 dark:border-purple-800/50 dark:text-purple-300 shadow-2xs">
              <FaPercent className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {stats.skincare}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-purple-600 dark:text-purple-400 font-semibold">
            <span>{t('13% Taxable VAT Items')}</span>
          </div>
        </div>

        {/* Card 4: Low Stock Alert */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Low Stock Alert')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 border border-red-200/80 text-red-600 dark:bg-red-950/50 dark:border-red-800/50 dark:text-red-300 shadow-2xs">
              <FaTriangleExclamation className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-danger">
            {stats.lowStock}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span>{t('Below minimum reorder level')}</span>
          </div>
        </div>
      </div>

      {/* Search and Category Filter Tabs */}
      <div className="rounded-2xl border border-border/80 bg-surface p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <FaMagnifyingGlass className="absolute left-3.5 top-3 h-3.5 w-3.5 text-muted pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by brand name, generic chemical composition, HS code, manufacturer, barcode...')}
              className="pl-9.5 text-xs h-9 rounded-xl shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-2.5 text-xs text-muted hover:text-foreground"
              >
                <FaXmark className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              title={t('Data Table View')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'TABLE' ? 'bg-surface text-foreground shadow-2xs font-bold' : 'text-muted hover:text-foreground'
              }`}
            >
              <FaTableList className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              title={t('Card Grid View')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'GRID' ? 'bg-surface text-foreground shadow-2xs font-bold' : 'text-muted hover:text-foreground'
              }`}
            >
              <FaTableCellsLarge className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {[
            { id: 'ALL', label: t('All Categories') },
            { id: 'ALLOPATHIC', label: t('Allopathic (0% Exempt)') },
            { id: 'SKINCARE', label: t('Skincare & Derm (13% VAT)') },
            { id: 'SURGICAL', label: t('Surgical / Devices') },
            { id: 'AYURVEDIC', label: t('Ayurvedic') },
            { id: 'NUTRACEUTICAL', label: t('Nutraceuticals') },
            { id: 'OTHER', label: t('Other') },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'bg-surface-muted/80 text-muted hover:bg-surface-elevated hover:text-foreground'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog Table / Grid View */}
      {viewMode === 'TABLE' ? (
        <div className="overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-foreground">
              <thead className="border-b border-border/80 bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3.5">{t('Product & Generic Name')}</th>
                  <th className="px-4 py-3.5">{t('Category & Form')}</th>
                  <th className="px-4 py-3.5">{t('Packaging Unit')}</th>
                  <th className="px-4 py-3.5">{t('Tax & HS Code')}</th>
                  <th className="px-4 py-3.5">{t('Rack Location')}</th>
                  <th className="px-4 py-3.5">{t('Available Stock')}</th>
                  <th className="px-4 py-3.5">{t('Selling MRP')}</th>
                  <th className="px-4 py-3.5 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {loading && !page ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-muted">
                      <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <p className="mt-2 text-xs font-semibold">{t('Loading medicine catalog...')}</p>
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-muted">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 mb-2">
                        <FaCapsules className="h-6 w-6" />
                      </div>
                      <p className="font-bold text-sm text-foreground">{t('No medicines found.')}</p>
                      <p className="text-xs text-muted max-w-sm mx-auto">
                        {t('Add a new medicine or change your search/filter criteria.')}
                      </p>
                      <Button onClick={openCreateModal} className="mt-3 h-8 text-xs font-bold gap-1.5 rounded-xl">
                        <FaPlus className="h-3 w-3" />
                        {t('Add Medicine')}
                      </Button>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isOutOfStock = item.totalStockUnits <= 0;
                    const isLowStock = !isOutOfStock && item.totalStockUnits <= item.minStockLevel;

                    return (
                      <tr key={item.id} className="hover:bg-surface-muted/40 transition">
                        <td className="px-4 py-3">
                          <div className="font-extrabold text-foreground text-sm">{item.name}</div>
                          <div className="text-xs text-muted">
                            {item.genericName || item.manufacturer || '—'}
                          </div>
                          {item.schedule && (
                            <span className="mt-0.5 inline-block text-[10px] font-mono font-bold text-purple-600 dark:text-purple-400">
                              {item.schedule}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="text-xs font-semibold text-foreground">{item.category}</div>
                          <div className="text-[11px] text-muted">
                            {item.dosageForm} {item.strength ? `(${item.strength})` : ''}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs">
                          <span className="font-bold text-foreground">{item.packUnit}</span>
                          {item.packSize > 1 ? (
                            <div className="text-[11px] text-muted">
                              1 {item.packUnit} = {item.packSize} {item.dispensingUnit}s
                            </div>
                          ) : (
                            <div className="text-[11px] text-muted">{item.dispensingUnit}</div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs">
                          <div className="font-mono text-[11px] text-muted">{item.hsCode || '3004.90.00'}</div>
                          {item.isVatApplicable ? (
                            <Badge tone="warning" variant="subtle">
                              13% VAT
                            </Badge>
                          ) : (
                            <Badge tone="success" variant="subtle">
                              Exempt 0%
                            </Badge>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs">
                          {item.rackLocation ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-xs font-bold text-foreground">
                              <FaLocationDot className="h-2.5 w-2.5 text-muted" />
                              {item.rackLocation}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div
                            className={`text-xs font-black ${
                              isOutOfStock
                                ? 'text-danger'
                                : isLowStock
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {item.totalStockPacks} {item.packUnit}s
                          </div>
                          <div className="text-[11px] text-muted">
                            ({item.totalStockUnits} {item.dispensingUnit}s)
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs">
                          <div className="font-extrabold text-foreground">
                            Rs. {item.latestMrpPerPack.toFixed(2)}
                          </div>
                          {item.packSize > 1 && (
                            <div className="text-[10px] text-muted">
                              (Rs. {item.latestUnitMrp.toFixed(2)} / {item.dispensingUnit})
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 cursor-pointer text-muted hover:text-primary hover:bg-primary-50 dark:hover:bg-primary-950/40"
                              onClick={() => handlePrintShelfLabel(item)}
                              title={t('Print Shelf / Rack Thermal Label')}
                            >
                              <FaBarcode className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 cursor-pointer text-muted hover:text-foreground"
                              onClick={() => openEditModal(item)}
                              title={t('Edit Item')}
                            >
                              <FaPenToSquare className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 cursor-pointer text-danger hover:bg-red-50 dark:hover:bg-red-950/40"
                              onClick={() => handleDelete(item.id)}
                              title={t('Delete Item')}
                            >
                              <FaTrashCan className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Card Grid View */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isOutOfStock = item.totalStockUnits <= 0;
            const isLowStock = !isOutOfStock && item.totalStockUnits <= item.minStockLevel;

            return (
              <div
                key={item.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:border-primary/50 hover:shadow-md transition space-y-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-extrabold text-sm text-foreground group-hover:text-primary transition">
                        {item.name}
                      </h3>
                      <div className="text-xs text-muted mt-0.5">
                        {item.genericName || item.manufacturer || '—'}
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
                      {item.category}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] text-muted font-bold">
                      {item.dosageForm} {item.strength ? `(${item.strength})` : ''}
                    </span>

                    {item.isVatApplicable ? (
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                        13% VAT
                      </span>
                    ) : (
                      <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                        0% Exempt
                      </span>
                    )}

                    {item.rackLocation && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-foreground">
                        <FaLocationDot className="h-2.5 w-2.5 text-muted" />
                        {item.rackLocation}
                      </span>
                    )}
                  </div>

                  {/* Stock and Price Row */}
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-muted uppercase font-bold">{t('Stock Available')}</div>
                      <div
                        className={`text-xs font-black ${
                          isOutOfStock
                            ? 'text-danger'
                            : isLowStock
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {item.totalStockPacks} {item.packUnit}s ({item.totalStockUnits} {item.dispensingUnit}s)
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-muted uppercase font-bold">{t('Selling MRP')}</div>
                      <div className="text-xs font-black text-foreground">
                        Rs. {item.latestMrpPerPack.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-7 text-xs font-bold gap-1.5 rounded-xl cursor-pointer"
                    onClick={() => handlePrintShelfLabel(item)}
                  >
                    <FaBarcode className="h-3 w-3 text-muted" />
                    <span>{t('Shelf Label')}</span>
                  </Button>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 cursor-pointer text-muted hover:text-foreground"
                      onClick={() => openEditModal(item)}
                      title={t('Edit Item')}
                    >
                      <FaPenToSquare className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 cursor-pointer text-danger hover:bg-red-50 dark:hover:bg-red-950/40"
                      onClick={() => handleDelete(item.id)}
                      title={t('Delete Item')}
                    >
                      <FaTrashCan className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Medicine Modal */}
      {isModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsModalOpen(false)}
          title={editingItem ? t('Edit Medicine / Product') : t('Add New Medicine / Product')}
          description={t('Configure pharmaceutical details, dual packaging conversion, VAT rate and rack location.')}
          size="lg"
        >
          <form onSubmit={handleSubmit} className="space-y-4 p-2 text-xs">
            {/* Section 1: Basic Identity */}
            <div className="rounded-xl border border-border p-3.5 space-y-3 bg-surface-muted/20">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                <FaCapsules className="h-3.5 w-3.5 text-primary" />
                {t('1. Product Identity & Classification')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Brand / Trade Name')} *
                  </label>
                  <Input
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Azithral 500, Cetaphil Cleanser"
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Generic / Chemical Composition')}
                  </label>
                  <Input
                    value={formData.genericName || ''}
                    onChange={(e) => setFormData({ ...formData, genericName: e.target.value })}
                    placeholder="e.g. Azithromycin 500mg"
                    className="text-xs h-8 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Category')}
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => handleCategoryChange(e.target.value as PharmacyItemCategory)}
                    className="w-full rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Dosage Form')}
                  </label>
                  <select
                    value={formData.dosageForm}
                    onChange={(e) =>
                      setFormData({ ...formData, dosageForm: e.target.value as PharmacyDosageForm })
                    }
                    className="w-full rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:outline-none"
                  >
                    {DOSAGE_FORMS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Strength / Concentration')}
                  </label>
                  <Input
                    value={formData.strength || ''}
                    onChange={(e) => setFormData({ ...formData, strength: e.target.value })}
                    placeholder="e.g. 500mg, 100ml, 5%"
                    className="text-xs h-8 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Manufacturer / Brand Company')}
                  </label>
                  <Input
                    value={formData.manufacturer || ''}
                    onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                    placeholder="e.g. Cipla, Sun Pharma, Galderma"
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Schedule / Rx Type')}
                  </label>
                  <select
                    value={formData.schedule || 'SCHEDULE_H'}
                    onChange={(e) => setFormData({ ...formData, schedule: e.target.value })}
                    className="w-full rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:outline-none"
                  >
                    <option value="SCHEDULE_H">Schedule H (Prescription Required)</option>
                    <option value="SCHEDULE_G">Schedule G (Under Medical Supervision)</option>
                    <option value="SCHEDULE_X">Schedule X (Narcotic / Controlled)</option>
                    <option value="OTC">OTC (Over The Counter / General)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: Dual Unit Conversion */}
            <div className="rounded-xl border border-border p-3.5 space-y-3 bg-surface-muted/20">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                <FaLayerGroup className="h-3.5 w-3.5 text-primary" />
                {t('2. Packaging & Loose Unit Conversion')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Pack Unit (e.g. Strip / Box / Bottle)')}
                  </label>
                  <Input
                    value={formData.packUnit}
                    onChange={(e) => setFormData({ ...formData, packUnit: e.target.value.toUpperCase() })}
                    placeholder="STRIP, BOTTLE, BOX"
                    className="text-xs uppercase h-8 rounded-xl font-bold"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Dispensing Unit (Loose Unit)')}
                  </label>
                  <Input
                    value={formData.dispensingUnit}
                    onChange={(e) =>
                      setFormData({ ...formData, dispensingUnit: e.target.value.toUpperCase() })
                    }
                    placeholder="TAB, CAP, ML, PCS"
                    className="text-xs uppercase h-8 rounded-xl font-bold"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Pack Size (Conversion Ratio)')}
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={formData.packSize}
                    onChange={(e) => setFormData({ ...formData, packSize: parseInt(e.target.value) || 1 })}
                    className="text-xs h-8 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-blue-50/70 p-2 text-[11px] text-blue-900 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200/80">
                💡 <strong>Conversion Preview:</strong> 1 {formData.packUnit || 'PACK'} ={' '}
                {formData.packSize} {formData.dispensingUnit || 'UNITS'}. Pharmacists can dispense either full packs or loose pieces.
              </div>
            </div>

            {/* Section 3: Pricing & Nepal IRD VAT Compliance */}
            <div className="rounded-xl border border-border p-3.5 space-y-3 bg-surface-muted/20">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                <FaTags className="h-3.5 w-3.5 text-primary" />
                {t('3. Nepal IRD Taxation & HS Code')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Harmonized System (HS) Code')}
                  </label>
                  <Input
                    value={formData.hsCode || ''}
                    onChange={(e) => setFormData({ ...formData, hsCode: e.target.value })}
                    placeholder="3004.90.00 (Medicines) or 3304.99.00 (Cosmetics)"
                    className="text-xs font-mono h-8 rounded-xl"
                  />
                </div>

                <div className="flex items-center gap-3 pt-5">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-foreground">
                    <input
                      type="checkbox"
                      checked={formData.isVatApplicable}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          isVatApplicable: e.target.checked,
                          vatPercentage: e.target.checked ? 13 : 0,
                          hsCode: e.target.checked ? '3304.99.00' : '3004.90.00',
                        })
                      }
                      className="rounded border-border text-primary focus:ring-primary h-4 w-4"
                    />
                    <span>{t('Apply 13% VAT (Skincare, Cosmetics, Devices)')}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Section 4: Inventory & Shelf Rack Location */}
            <div className="rounded-xl border border-border p-3.5 space-y-3 bg-surface-muted/20">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                <FaLocationDot className="h-3.5 w-3.5 text-primary" />
                {t('4. Shelf Location & Stock Alerts')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Rack / Shelf Location')}
                  </label>
                  <Input
                    value={formData.rackLocation || ''}
                    onChange={(e) => setFormData({ ...formData, rackLocation: e.target.value })}
                    placeholder="e.g. Rack A-1, Drawer 3, Refrigerator"
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Min Reorder Level (Units)')}
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={formData.minStockLevel}
                    onChange={(e) =>
                      setFormData({ ...formData, minStockLevel: parseInt(e.target.value) || 1 })
                    }
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Barcode (Optional)')}
                  </label>
                  <Input
                    value={formData.barcode || ''}
                    onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                    placeholder="Scan or enter barcode"
                    className="text-xs font-mono h-8 rounded-xl"
                  />
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)} className="h-8 text-xs font-bold rounded-xl">
                {t('Cancel')}
              </Button>
              <Button type="submit" className="h-8 text-xs font-bold rounded-xl gap-1.5">
                <FaCheck className="h-3 w-3" />
                {editingItem ? t('Save Changes') : t('Create Medicine / Product')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* 1-Click Shelf / Rack Thermal Label Modal */}
      {thermalModalOpen && (
        <PharmacyThermalLabelModal
          open={thermalModalOpen}
          onClose={() => setThermalModalOpen(false)}
          defaultSize="50x35"
          initialItems={thermalItems}
        />
      )}
    </div>
  );
}

export default PharmacyMedicinesPage;
