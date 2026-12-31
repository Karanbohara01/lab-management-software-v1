import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ScanLine } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { PharmacyItem, CreatePharmacyItemRequest, PharmacyItemCategory, PharmacyDosageForm } from './types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Combobox } from '@/components/ui/Combobox';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import {
  FaCapsules,
  FaBarcode,
  FaTags,
  FaPlus,
  FaMagnifyingGlass,
  FaPenToSquare,
  FaTrashCan,
  FaLocationDot,
  FaXmark,
  FaCheck,
  FaLayerGroup,
  FaTableList,
  FaTableCellsLarge,
  FaSuitcaseMedical,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import {
  PharmacyCardGridSkeleton,
  PharmacyEmptyState,
  PharmacyFilterPill,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacySectionBar,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatAlertWarningIcon,
  FlatCapsuleIcon,
  FlatCashMoneyIcon,
  FlatCheckShieldIcon,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import { PharmacyCameraScannerModal } from './PharmacyCameraScannerModal';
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

const DEFAULT_MANUFACTURERS = [
  'Deurali-Janta (DJPL)',
  'Quest Pharma',
  'Nepal Pharmaceuticals Lab (NPL)',
  'Asian Pharma',
  'Time Pharma',
  'National Healthcare',
  'Cipla',
  'Sun Pharma',
  'Galderma',
  'Glenmark',
  'Torrent',
  'Lupin',
  "Dr. Reddy's",
  'Abbott',
  'GSK',
  'Mankind',
  'Intas',
  'Alkem',
  'Zydus',
];

const DEFAULT_STRENGTHS = [
  '100mg', '250mg', '500mg', '650mg', '1g',
  '5ml', '10ml', '30ml', '60ml', '100ml', '200ml',
  '0.5%', '1%', '2%', '5%', '10%',
  '100mcg', '400IU', '1000IU',
];

const DEFAULT_PACK_UNITS = [
  'STRIP', 'BOX', 'BOTTLE', 'TUBE', 'VIAL', 'AMPOULE',
  'SACHET', 'JAR', 'PACK', 'BLISTER', 'INHALER', 'CAN', 'ROLL', 'PIECE',
];

const DEFAULT_DISPENSING_UNITS = [
  'TAB', 'CAP', 'ML', 'GM', 'PCS', 'DROP', 'SACHET',
  'VIAL', 'AMP', 'PUFF', 'UNIT', 'ROLL', 'TUBE',
];

const DEFAULT_RACK_LOCATIONS = [
  'Rack A-1', 'Rack A-2', 'Rack B-1', 'Rack B-2',
  'Drawer 1', 'Drawer 2', 'Drawer 3',
  'Cold Storage / Fridge', 'Narcotics Safe', 'Skincare Display',
  'OTC Counter', 'Surgical Bay',
];

const DEFAULT_HS_CODES: { value: string; label: string }[] = [
  { value: '3004.90.00', label: '3004.90.00 — Medicines (0% VAT)' },
  { value: '3304.99.00', label: '3304.99.00 — Skincare / Cosmetics (13% VAT)' },
  { value: '3005.90.00', label: '3005.90.00 — Surgical Dressings & Bandages' },
  { value: '2106.90.99', label: '2106.90.99 — Nutraceuticals / Supplements' },
  { value: '3002.20.00', label: '3002.20.00 — Vaccines' },
  { value: '9018.31.00', label: '9018.31.00 — Syringes & Medical Devices' },
];

function mergeUniqueStrings(defaults: string[], existing: (string | null | undefined)[], custom: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...defaults, ...existing, ...custom]) {
    const val = (raw ?? '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  return out;
}

export function PharmacyMedicinesPage() {
  const t = useT();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [scanTarget, setScanTarget] = useState<'search' | 'form' | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'TABLE' | 'GRID'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'GRID' : 'TABLE'
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PharmacyItem | null>(null);

  // Inline custom options created directly from the Add/Edit Medicine modal
  const [customManufacturers, setCustomManufacturers] = useState<string[]>([]);
  const [customStrengths, setCustomStrengths] = useState<string[]>([]);
  const [customPackUnits, setCustomPackUnits] = useState<string[]>([]);
  const [customDispensingUnits, setCustomDispensingUnits] = useState<string[]>([]);
  const [customRackLocations, setCustomRackLocations] = useState<string[]>([]);
  const [customHsCodes, setCustomHsCodes] = useState<string[]>([]);

  // Thermal Label State
  const [thermalModalOpen, setThermalModalOpen] = useState(false);
  const [thermalItems, setThermalItems] = useState<PharmacyThermalLabelData[]>([]);

  const { data: page, loading, refetch } = useQuery(
    () => pharmacyApi.items.list({ query: search, size: 100 }),
    [search]
  );

  const items = page?.content ?? [];

  const manufacturerOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_MANUFACTURERS,
        items.map((i) => i.manufacturer),
        customManufacturers
      ).map((v) => ({ value: v, label: v })),
    [items, customManufacturers]
  );

  const strengthOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_STRENGTHS,
        items.map((i) => i.strength),
        customStrengths
      ).map((v) => ({ value: v, label: v })),
    [items, customStrengths]
  );

  const packUnitOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_PACK_UNITS,
        items.map((i) => i.packUnit?.toUpperCase()),
        customPackUnits
      ).map((v) => ({ value: v, label: v })),
    [items, customPackUnits]
  );

  const dispensingUnitOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_DISPENSING_UNITS,
        items.map((i) => i.dispensingUnit?.toUpperCase()),
        customDispensingUnits
      ).map((v) => ({ value: v, label: v })),
    [items, customDispensingUnits]
  );

  const rackLocationOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_RACK_LOCATIONS,
        items.map((i) => i.rackLocation),
        customRackLocations
      ).map((v) => ({ value: v, label: v })),
    [items, customRackLocations]
  );

  const hsCodeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of DEFAULT_HS_CODES) map.set(h.value, h.label);
    for (const i of items) {
      const code = (i.hsCode ?? '').trim();
      if (code && !map.has(code)) map.set(code, code);
    }
    for (const c of customHsCodes) {
      const code = c.trim();
      if (code && !map.has(code)) map.set(code, code);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [items, customHsCodes]);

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
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save product'));
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm(t('Are you sure you want to delete this medicine?'))) return;
    try {
      await pharmacyApi.items.delete(id);
      toast.success(t('Product deleted'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to delete'));
    }
  };

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* Top Section Header */}
      <PharmacySectionBar
        title={t('Medicines & Formulary Catalog (औषधि सूची)')}
        subtitle={t('Hospital formulary of drugs, skincare, and medical supplies with HS codes, Nepal IRD VAT rates, and shelf locations.')}
        icon={<FlatCapsuleIcon className="h-5 w-5" />}
        actions={
          <Button
            size="sm"
            onClick={openCreateModal}
            className="h-8 text-xs font-semibold gap-1.5"
          >
            <FaPlus className="h-3 w-3" />
            <span>{t('Add New Medicine / Product')}</span>
          </Button>
        }
      />

      {/* KPI Cards */}
      <PharmacyKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <PharmacyKpiCard
          label={t('Formulary Catalog')}
          value={stats.total}
          numericValue={stats.total}
          loading={loading && !page}
          icon={<FlatCapsuleIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={
            <>
              <FaSuitcaseMedical className="h-3 w-3 text-primary" />
              <span>{t('Active registered formulary drugs')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('Allopathic / Rx')}
          value={stats.allopathic}
          numericValue={stats.allopathic}
          loading={loading && !page}
          icon={<FlatCheckShieldIcon className="h-5 w-5" />}
          tone="success"
          subtitle={<span className="font-semibold text-success">{t('0% Tax Exempt (Life-saving)')}</span>}
        />
        <PharmacyKpiCard
          label={t('Skincare & Derm')}
          value={stats.skincare}
          numericValue={stats.skincare}
          loading={loading && !page}
          icon={<FlatCashMoneyIcon className="h-5 w-5" />}
          tone="warning"
          subtitle={<span className="font-semibold text-warning">{t('13% Taxable VAT Items')}</span>}
        />
        <PharmacyKpiCard
          label={t('Low Stock Alert')}
          value={stats.lowStock}
          numericValue={stats.lowStock}
          loading={loading && !page}
          icon={<FlatAlertWarningIcon className="h-5 w-5" />}
          tone="danger"
          highlight={stats.lowStock > 0}
          subtitle={<span>{t('Below minimum reorder level')}</span>}
        />
      </PharmacyKpiGrid>

      {/* Search and Category Filter Tabs */}
      <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <FaMagnifyingGlass className="absolute left-3.5 top-3 h-3.5 w-3.5 text-muted pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search by brand name, generic, HS code, barcode...')}
                className="pl-9 text-xs h-10 sm:h-9 rounded-xl"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-2.5 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <FaXmark className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScanTarget('search')}
              className="inline-flex h-10 sm:h-9 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 text-xs font-bold text-primary transition-transform active:scale-95 hover:bg-primary/15 cursor-pointer"
              title={t('Scan barcode with camera')}
              aria-label={t('Scan barcode')}
            >
              <ScanLine className="h-4 w-4" />
              <span>{t('Scan')}</span>
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-border bg-surface-muted/60 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              title={t('Data Table View')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'TABLE' ? 'bg-surface text-foreground shadow-sm font-bold' : 'text-muted hover:text-foreground'
              }`}
            >
              <FaTableList className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              title={t('Card Grid View')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'GRID' ? 'bg-surface text-foreground shadow-sm font-bold' : 'text-muted hover:text-foreground'
              }`}
            >
              <FaTableCellsLarge className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="touch-scroll no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5 sm:flex-wrap">
          {[
            { id: 'ALL', label: t('All Categories') },
            { id: 'ALLOPATHIC', label: t('Allopathic (0% Exempt)') },
            { id: 'SKINCARE', label: t('Skincare & Derm (13% VAT)') },
            { id: 'SURGICAL', label: t('Surgical / Devices') },
            { id: 'AYURVEDIC', label: t('Ayurvedic') },
            { id: 'NUTRACEUTICAL', label: t('Nutraceuticals') },
            { id: 'OTHER', label: t('Other') },
          ].map((cat) => (
            <PharmacyFilterPill
              key={cat.id}
              active={selectedCategory === cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className="shrink-0 whitespace-nowrap"
            >
              {cat.label}
            </PharmacyFilterPill>
          ))}
        </div>
      </div>

      {/* Catalog Table / Grid View */}
      {viewMode === 'TABLE' ? (
        <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-foreground">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">{t('Product & Generic Name')}</th>
                  <th className="px-4 py-3">{t('Category & Form')}</th>
                  <th className="px-4 py-3">{t('Packaging Unit')}</th>
                  <th className="px-4 py-3">{t('Tax & HS Code')}</th>
                  <th className="px-4 py-3">{t('Rack Location')}</th>
                  <th className="px-4 py-3">{t('Available Stock')}</th>
                  <th className="px-4 py-3">{t('Selling MRP')}</th>
                  <th className="px-4 py-3 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {loading && !page ? (
                  <PharmacyTableSkeleton columns={8} rows={6} />
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <PharmacyEmptyState
                        icon={<FlatCapsuleIcon className="h-8 w-8" />}
                        title={t('No medicines found.')}
                        subtitle={t('Add a new medicine or change your search/filter criteria.')}
                        action={
                          <Button onClick={openCreateModal} size="sm" className="h-8 text-xs font-semibold gap-1.5">
                            <FaPlus className="h-3 w-3" />
                            {t('Add Medicine')}
                          </Button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isOutOfStock = item.totalStockUnits <= 0;
                    const isLowStock = !isOutOfStock && item.totalStockUnits <= item.minStockLevel;

                    return (
                      <tr key={item.id} className="hover:bg-surface-muted/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-foreground text-sm">{item.name}</div>
                          <div className="text-xs text-muted">
                            {item.genericName || item.manufacturer || '—'}
                          </div>
                          {item.schedule && (
                            <span className="mt-0.5 inline-block text-[10px] font-mono font-bold text-primary">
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

                        <td className="px-4 py-3 text-xs tabular-nums">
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
                          <div className="font-mono text-[11px] text-muted mb-0.5">{item.hsCode || '3004.90.00'}</div>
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
                            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                              <FaLocationDot className="h-2.5 w-2.5 text-primary" />
                              {item.rackLocation}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          <div
                            className={`text-xs font-bold ${
                              isOutOfStock
                                ? 'text-danger'
                                : isLowStock
                                ? 'text-warning'
                                : 'text-success'
                            }`}
                          >
                            {item.totalStockPacks} {item.packUnit}s
                          </div>
                          <div className="text-[11px] text-muted">
                            ({item.totalStockUnits} {item.dispensingUnit}s)
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs tabular-nums">
                          <div className="font-bold text-foreground">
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
                              className="h-7 w-7 p-0 cursor-pointer text-muted hover:text-primary hover:bg-primary/10"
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
                              className="h-7 w-7 p-0 cursor-pointer text-danger hover:bg-danger/10"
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
      ) : loading && !page ? (
        <PharmacyCardGridSkeleton
          count={6}
          columnsClass="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        />
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface">
          <PharmacyEmptyState
            icon={<FlatCapsuleIcon className="h-8 w-8" />}
            title={t('No medicines found.')}
            subtitle={t('Add a new medicine or change your search/filter criteria.')}
            action={
              <Button onClick={openCreateModal} size="sm" className="h-8 text-xs font-semibold gap-1.5">
                <FaPlus className="h-3 w-3" />
                {t('Add Medicine')}
              </Button>
            }
          />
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
                className="group relative flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-card hover:border-primary/50 hover:shadow-md transition-all space-y-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                        {item.name}
                      </h3>
                      <div className="text-xs text-muted mt-0.5">
                        {item.genericName || item.manufacturer || '—'}
                      </div>
                    </div>

                    <Badge tone="info" variant="subtle">
                      {item.category}
                    </Badge>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] text-muted font-semibold">
                      {item.dosageForm} {item.strength ? `(${item.strength})` : ''}
                    </span>

                    {item.isVatApplicable ? (
                      <Badge tone="warning" variant="subtle">13% VAT</Badge>
                    ) : (
                      <Badge tone="success" variant="subtle">0% Exempt</Badge>
                    )}

                    {item.rackLocation && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                        <FaLocationDot className="h-2.5 w-2.5 text-primary" />
                        {item.rackLocation}
                      </span>
                    )}
                  </div>

                  {/* Stock and Price Row */}
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-border bg-surface-muted/40 p-2.5 text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] text-muted uppercase font-bold">{t('Stock Available')}</div>
                      <div
                        className={`text-xs font-bold ${
                          isOutOfStock
                            ? 'text-danger'
                            : isLowStock
                            ? 'text-warning'
                            : 'text-success'
                        }`}
                      >
                        {item.totalStockPacks} {item.packUnit}s ({item.totalStockUnits} {item.dispensingUnit}s)
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-muted uppercase font-bold">{t('Selling MRP')}</div>
                      <div className="text-xs font-bold text-foreground">
                        Rs. {item.latestMrpPerPack.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-7 text-xs font-semibold gap-1.5 cursor-pointer"
                    onClick={() => handlePrintShelfLabel(item)}
                  >
                    <FaBarcode className="h-3 w-3 text-primary" />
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
                      className="h-7 w-7 p-0 cursor-pointer text-danger hover:bg-danger/10"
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
          description={t('Select from standardized lists or add custom values inline — pack units, manufacturers, strengths, HS codes & rack locations.')}
          size="lg"
          footer={
            <div className="flex w-full items-center justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" form="pharmacy-medicine-form" className="gap-1.5">
                <FaCheck className="h-3 w-3" />
                {editingItem ? t('Save Changes') : t('Create Medicine / Product')}
              </Button>
            </div>
          }
        >
          <form id="pharmacy-medicine-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
            {/* Section 1: Basic Identity */}
            <div className="rounded-xl border border-border bg-surface-muted/20 p-4 space-y-3.5">
              <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <FaCapsules className="h-3.5 w-3.5 text-primary" />
                {t('1. Product Identity & Classification')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={`${t('Brand / Trade Name')} *`}
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder={t('e.g. Azithral 500, Cetaphil Cleanser')}
                />
                <Input
                  label={t('Generic / Chemical Composition')}
                  value={formData.genericName || ''}
                  onChange={(e) => setFormData({ ...formData, genericName: e.target.value })}
                  placeholder={t('e.g. Azithromycin 500mg')}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {t('Category')}
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => handleCategoryChange(e.target.value as PharmacyItemCategory)}
                    className="h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {t('Dosage Form')}
                  </label>
                  <select
                    value={formData.dosageForm}
                    onChange={(e) =>
                      setFormData({ ...formData, dosageForm: e.target.value as PharmacyDosageForm })
                    }
                    className="h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
                  >
                    {DOSAGE_FORMS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <Combobox
                  label={t('Strength / Concentration')}
                  placeholder={t('Select or add…')}
                  searchPlaceholder={t('Search or add (e.g. 500mg, 5%)…')}
                  value={formData.strength || ''}
                  onChange={(val) => setFormData({ ...formData, strength: val })}
                  options={strengthOptions}
                  creatable
                  createLabel={(q) => t('Add "{q}" as strength', { q })}
                  onCreateOption={(q) => {
                    const clean = q.trim();
                    if (!clean) return;
                    setCustomStrengths((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                    setFormData((prev) => ({ ...prev, strength: clean }));
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Combobox
                  label={t('Manufacturer / Brand Company')}
                  placeholder={t('Select or add manufacturer…')}
                  searchPlaceholder={t('Search or add (e.g. DJPL, Cipla)…')}
                  value={formData.manufacturer || ''}
                  onChange={(val) => setFormData({ ...formData, manufacturer: val })}
                  options={manufacturerOptions}
                  creatable
                  createLabel={(q) => t('Add "{q}" as manufacturer', { q })}
                  onCreateOption={(q) => {
                    const clean = q.trim();
                    if (!clean) return;
                    setCustomManufacturers((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                    setFormData((prev) => ({ ...prev, manufacturer: clean }));
                  }}
                />

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {t('Schedule / Rx Type')}
                  </label>
                  <select
                    value={formData.schedule || 'SCHEDULE_H'}
                    onChange={(e) => setFormData({ ...formData, schedule: e.target.value })}
                    className="h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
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
            <div className="rounded-xl border border-border bg-surface-muted/20 p-4 space-y-3.5">
              <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <FaLayerGroup className="h-3.5 w-3.5 text-primary" />
                {t('2. Packaging & Loose Unit Conversion')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Combobox
                  label={t('Pack Unit')}
                  placeholder={t('Select pack unit…')}
                  searchPlaceholder={t('Search or add (STRIP, BOX, BOTTLE)…')}
                  value={formData.packUnit}
                  onChange={(val) => setFormData({ ...formData, packUnit: val.toUpperCase() })}
                  options={packUnitOptions}
                  creatable
                  clearable={false}
                  createLabel={(q) => t('Add "{q}" as pack unit', { q: q.toUpperCase() })}
                  onCreateOption={(q) => {
                    const clean = q.trim().toUpperCase();
                    if (!clean) return;
                    setCustomPackUnits((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                    setFormData((prev) => ({ ...prev, packUnit: clean }));
                  }}
                />

                <Combobox
                  label={t('Dispensing Unit (Loose)')}
                  placeholder={t('Select loose unit…')}
                  searchPlaceholder={t('Search or add (TAB, CAP, ML, PCS)…')}
                  value={formData.dispensingUnit}
                  onChange={(val) => setFormData({ ...formData, dispensingUnit: val.toUpperCase() })}
                  options={dispensingUnitOptions}
                  creatable
                  clearable={false}
                  createLabel={(q) => t('Add "{q}" as loose unit', { q: q.toUpperCase() })}
                  onCreateOption={(q) => {
                    const clean = q.trim().toUpperCase();
                    if (!clean) return;
                    setCustomDispensingUnits((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                    setFormData((prev) => ({ ...prev, dispensingUnit: clean }));
                  }}
                />

                <Input
                  label={t('Pack Size (Ratio)')}
                  type="number"
                  min={1}
                  value={formData.packSize}
                  onChange={(e) => setFormData({ ...formData, packSize: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                />
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
                <span className="font-semibold">{t('Conversion Preview')}:</span>
                <span className="font-mono font-bold">
                  1 {formData.packUnit || 'PACK'} = {formData.packSize} {formData.dispensingUnit || 'UNITS'}
                </span>
                <span className="text-sky-700/80 dark:text-sky-300/80">
                  · {t('Dispense either full packs or loose pieces.')}
                </span>
              </div>
            </div>

            {/* Section 3: Pricing & Nepal IRD VAT Compliance */}
            <div className="rounded-xl border border-border bg-surface-muted/20 p-4 space-y-3.5">
              <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <FaTags className="h-3.5 w-3.5 text-primary" />
                {t('3. Nepal IRD Taxation & HS Code')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                <Combobox
                  label={t('Harmonized System (HS) Code')}
                  placeholder={t('Select or add HS code…')}
                  searchPlaceholder={t('Search or add (e.g. 3004.90.00)…')}
                  value={formData.hsCode || ''}
                  onChange={(val) => setFormData({ ...formData, hsCode: val })}
                  options={hsCodeOptions}
                  creatable
                  createLabel={(q) => t('Add "{q}" as HS code', { q })}
                  onCreateOption={(q) => {
                    const clean = q.trim();
                    if (!clean) return;
                    setCustomHsCodes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                    setFormData((prev) => ({ ...prev, hsCode: clean }));
                  }}
                />

                <label className="flex h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/40">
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
                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                  />
                  <span>{t('Apply 13% VAT (Skincare, Cosmetics, Devices)')}</span>
                </label>
              </div>
            </div>

            {/* Section 4: Inventory & Shelf Rack Location */}
            <div className="rounded-xl border border-border bg-surface-muted/20 p-4 space-y-3.5">
              <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <FaLocationDot className="h-3.5 w-3.5 text-primary" />
                {t('4. Shelf Location & Stock Alerts')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Combobox
                  label={t('Rack / Shelf Location')}
                  placeholder={t('Select or add rack…')}
                  searchPlaceholder={t('Search or add (e.g. Rack A-1, Fridge)…')}
                  value={formData.rackLocation || ''}
                  onChange={(val) => setFormData({ ...formData, rackLocation: val })}
                  options={rackLocationOptions}
                  creatable
                  createLabel={(q) => t('Add "{q}" as location', { q })}
                  onCreateOption={(q) => {
                    const clean = q.trim();
                    if (!clean) return;
                    setCustomRackLocations((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                    setFormData((prev) => ({ ...prev, rackLocation: clean }));
                  }}
                />

                <Input
                  label={t('Min Reorder Level (Units)')}
                  type="number"
                  min={1}
                  value={formData.minStockLevel}
                  onChange={(e) =>
                    setFormData({ ...formData, minStockLevel: Math.max(1, parseInt(e.target.value, 10) || 1) })
                  }
                />

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    {t('Barcode (Optional)')}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={formData.barcode || ''}
                      onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                      placeholder={t('Scan or enter barcode')}
                      className="font-mono flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => setScanTarget('form')}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary transition-colors hover:bg-primary/15 active:scale-95"
                      title={t('Scan box barcode')}
                      aria-label={t('Scan box barcode')}
                    >
                      <ScanLine className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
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

      {/* Camera Barcode Scanner for Stock Search & Product Entry */}
      <PharmacyCameraScannerModal
        open={scanTarget !== null}
        onClose={() => setScanTarget(null)}
        onDetected={(code) => {
          if (scanTarget === 'form') {
            setFormData((prev) => ({ ...prev, barcode: code }));
            toast.success(t('Barcode captured: {code}', { code }));
          } else {
            setSearch(code);
          }
        }}
        title={scanTarget === 'form' ? t('Scan Product Barcode') : t('Scan Medicine to Inspect Stock')}
      />
    </PharmacyPageMotion>
  );
}

export default PharmacyMedicinesPage;
