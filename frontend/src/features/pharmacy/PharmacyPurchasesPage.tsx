import { useState, useMemo } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { PurchaseSummary, CreatePurchaseRequest, PurchaseItemRequest } from './types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import {
  FaTruckRampBox,
  FaFileInvoiceDollar,
  FaBuilding,
  FaPlus,
  FaMagnifyingGlass,
  FaPrint,
  FaTags,
  FaTrashCan,
  FaBoxesStacked,
  FaCircleCheck,
  FaClock,
  FaCheck,
  FaShieldHalved,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyGrnPrintSheet } from './PharmacyGrnPrintSheet';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';

export function PharmacyPurchasesPage() {
  const t = useT();
  const toast = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState('');

  // GRN Print & Thermal Label Modal states
  const [selectedPurchaseForGrn, setSelectedPurchaseForGrn] = useState<(PurchaseSummary & { items?: any[] }) | null>(null);
  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [labelItems, setLabelItems] = useState<PharmacyThermalLabelData[]>([]);

  const { data: purchasesPage, loading, refetch } = useQuery(() => pharmacyApi.purchases.list({ size: 50 }), []);
  const { data: wholesalers } = useQuery(() => pharmacyApi.wholesalers.list(), []);
  const { data: itemsPage } = useQuery(() => pharmacyApi.items.list({ size: 300 }), []);

  const [wholesalerId, setWholesalerId] = useState<number>(0);
  const [wholesalerInvoiceNo, setWholesalerInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState<string>(() => new Date().toISOString().split('T')[0] ?? '');
  const [carrierCharges, setCarrierCharges] = useState<number>(0);
  const [otherCharges, setOtherCharges] = useState<number>(0);
  const [notes, setNotes] = useState('');

  const [items, setItems] = useState<PurchaseItemRequest[]>([
    {
      itemId: 0,
      batchNumber: '',
      expiryDate: '',
      billedPackQty: 10,
      freePackQty: 0,
      purchaseRatePerPack: 100,
      discountPercentage: 0,
      mrpPerPack: 150,
      wholesaleRatePerPack: 120,
    },
  ]);

  const purchases = purchasesPage?.content ?? [];

  const filteredPurchases = useMemo(() => {
    if (!search.trim()) return purchases;
    const q = search.toLowerCase();
    return purchases.filter(
      (p) =>
        p.purchaseNumber.toLowerCase().includes(q) ||
        p.wholesalerName.toLowerCase().includes(q) ||
        p.wholesalerInvoiceNo.toLowerCase().includes(q)
    );
  }, [purchases, search]);

  // KPI statistics
  const stats = useMemo(() => {
    const totalPurchasesCount = purchases.length;
    const totalAmount = purchases.reduce((acc, p) => acc + p.netTotal, 0);
    const totalSuppliers = new Set(purchases.map((p) => p.wholesalerId)).size;
    return { totalPurchasesCount, totalAmount, totalSuppliers };
  }, [purchases]);

  const openCreateModal = () => {
    if (wholesalers && wholesalers.length > 0 && wholesalers[0]) {
      setWholesalerId(wholesalers[0].id);
    }
    setWholesalerInvoiceNo('');
    setCarrierCharges(0);
    setOtherCharges(0);
    setNotes('');
    const firstItemId = itemsPage?.content?.[0]?.id ?? 0;
    setItems([
      {
        itemId: firstItemId,
        batchNumber: '',
        expiryDate: '',
        billedPackQty: 10,
        freePackQty: 0,
        purchaseRatePerPack: 100,
        discountPercentage: 0,
        mrpPerPack: 150,
        wholesaleRatePerPack: 120,
      },
    ]);
    setIsModalOpen(true);
  };

  const addLineItem = () => {
    const firstItemId = itemsPage?.content?.[0]?.id ?? 0;
    setItems((prev) => [
      ...prev,
      {
        itemId: firstItemId,
        batchNumber: '',
        expiryDate: '',
        billedPackQty: 10,
        freePackQty: 0,
        purchaseRatePerPack: 100,
        discountPercentage: 0,
        mrpPerPack: 150,
        wholesaleRatePerPack: 120,
      },
    ]);
  };

  const updateItemLine = (idx: number, updates: Partial<PurchaseItemRequest>) => {
    setItems((prev) => prev.map((item, i) => (i === idx ? { ...item, ...updates } : item)));
  };

  const removeLineItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Calculate live modal line totals
  const modalCalculations = useMemo(() => {
    let subtotal = 0;
    let totalFreePacks = 0;
    items.forEach((line) => {
      const discountedRate = line.purchaseRatePerPack * (1 - (line.discountPercentage || 0) / 100);
      const lineCost = line.billedPackQty * discountedRate;
      subtotal += lineCost;
      totalFreePacks += line.freePackQty || 0;
    });
    const grandInwardTotal = subtotal + (carrierCharges || 0) + (otherCharges || 0);
    return { subtotal, totalFreePacks, grandInwardTotal };
  }, [items, carrierCharges, otherCharges]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wholesalerId) {
      toast.error(t('Please select a wholesaler / distributor'));
      return;
    }
    if (!wholesalerInvoiceNo.trim()) {
      toast.error(t('Wholesaler invoice number is required'));
      return;
    }
    for (const line of items) {
      if (!line.itemId || !line.batchNumber.trim() || !line.expiryDate) {
        toast.error(t('Please fill medicine, batch number, and expiry date for all line items'));
        return;
      }
    }

    try {
      const payload: CreatePurchaseRequest = {
        wholesalerId,
        wholesalerInvoiceNo: wholesalerInvoiceNo.trim(),
        invoiceDate,
        carrierCharges: carrierCharges || 0,
        otherCharges: otherCharges || 0,
        notes,
        items,
      };

      await pharmacyApi.purchases.create(payload);
      toast.success(t('Inward stock receipt created and batches added to inventory!'));
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.message || t('Failed to save purchase'));
    }
  };

  // 1-Click Batch Physical Label Generation for Inward Batches
  const handleGenerateInwardLabels = (p: PurchaseSummary & { items?: any[] }) => {
    if (!p.items || p.items.length === 0) {
      toast.info(t('No item lines found in this GRN record.'));
      return;
    }

    const generated: PharmacyThermalLabelData[] = p.items.map((it: any) => ({
      drugName: it.itemName || 'Medicine Formulation',
      genericName: it.genericName || 'Standard Formulary',
      batchNumber: it.batchNumber || 'N/A',
      expiryDate: it.expiryDate || 'N/A',
      dispensedQty: `${it.billedPackQty + (it.freePackQty || 0)} Packs`,
      patientName: `SUPPLIER: ${p.wholesalerName}`,
      patientMrn: `GRN-${p.purchaseNumber}`,
      instructionsEn: `Received: ${p.invoiceDate} | Inv: ${p.wholesalerInvoiceNo}`,
      instructionsNp: 'केन्द्रीय औषधि भण्डार - गुणस्तर प्रमाणित (FEFO Inward)',
      advisoryNote: 'CENTRAL WAREHOUSE INWARD BATCH',
    }));

    setLabelItems(generated);
    setLabelModalOpen(true);
  };

  const handleOpenGrnModal = (p: PurchaseSummary & { items?: any[] }) => {
    setSelectedPurchaseForGrn(p);
    setGrnModalOpen(true);
  };

  const handlePrintGrn = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3" data-print-hide>
        {/* Card 1: Total GRNs */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Total Inward Receipts (GRN)')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaTruckRampBox className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {stats.totalPurchasesCount}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaCircleCheck className="h-3 w-3 text-emerald-500" />
            <span>{t('Verified inward entries & batches')}</span>
          </div>
        </div>

        {/* Card 2: Total Procurement Spend */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Total Procurement Spend')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 dark:bg-emerald-950/50 dark:border-emerald-800/50 dark:text-emerald-300 shadow-2xs">
              <FaFileInvoiceDollar className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            Rs. {stats.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <span>{t('Effective wholesale rates with bonus stock')}</span>
          </div>
        </div>

        {/* Card 3: Active Wholesalers */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Active Wholesalers & Distributors')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 dark:bg-indigo-950/50 dark:border-indigo-800/50 dark:text-indigo-300 shadow-2xs">
              <FaBuilding className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {stats.totalSuppliers}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaShieldHalved className="h-3 w-3 text-indigo-500" />
            <span>{t('DDA registered pharmaceutical vendors')}</span>
          </div>
        </div>
      </div>

      {/* Action Toolbar & Search */}
      <div
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-surface p-3 shadow-xs"
        data-print-hide
      >
        <div className="relative sm:w-80">
          <FaMagnifyingGlass className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search by GRN#, wholesaler, distributor invoice...')}
            className="pl-9 text-xs h-8 rounded-xl font-medium"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={openCreateModal}
            className="h-8 rounded-xl text-xs font-extrabold gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:from-blue-700 hover:to-indigo-700 active:scale-95 cursor-pointer"
          >
            <FaPlus className="h-3 w-3" />
            <span>{t('New Stock Inward Entry (GRN)')}</span>
          </Button>
        </div>
      </div>

      {/* Inward Purchases Table */}
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-xs" data-print-hide>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border/80 bg-surface-muted/60 text-[11px] font-black uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3.5">{t('GRN / Inward Voucher')}</th>
                <th className="px-4 py-3.5">{t('Wholesaler / Supplier')}</th>
                <th className="px-4 py-3.5">{t('Distributor Invoice #')}</th>
                <th className="px-4 py-3.5">{t('Invoice Date')}</th>
                <th className="px-4 py-3.5">{t('Freight / Carrier')}</th>
                <th className="px-4 py-3.5">{t('Items Received')}</th>
                <th className="px-4 py-3.5 text-right">{t('Total Inward Amount')}</th>
                <th className="px-4 py-3.5 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && !purchasesPage ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted">
                    <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    <p className="mt-2 text-xs">{t('Loading inward stock records...')}</p>
                  </td>
                </tr>
              ) : filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted">
                    <div className="mx-auto flex flex-col items-center justify-center max-w-sm">
                      <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-muted">
                        <FaTruckRampBox className="h-6 w-6 opacity-60" />
                      </div>
                      <p className="font-extrabold text-foreground text-sm">{t('No purchase records found.')}</p>
                      <p className="text-xs text-muted mt-0.5">{t('Click "New Stock Inward Entry (GRN)" to receive supplier delivery.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-blue-50/20 transition dark:hover:bg-blue-950/10">
                    <td className="px-4 py-3">
                      <div className="font-mono font-black text-foreground">{p.purchaseNumber}</div>
                      <span className="text-[10px] text-muted flex items-center gap-1">
                        <FaClock className="h-2.5 w-2.5" />
                        {p.receivedDate || p.invoiceDate}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-bold text-foreground">{p.wholesalerName}</div>
                      <div className="text-[10px] text-muted font-medium">Licensed DDA Distributor</div>
                    </td>

                    <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                      {p.wholesalerInvoiceNo}
                    </td>

                    <td className="px-4 py-3 text-xs text-muted font-medium">
                      {p.invoiceDate}
                    </td>

                    <td className="px-4 py-3 text-xs">
                      {p.carrierCharges > 0 ? (
                        <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-300">
                          Rs. {p.carrierCharges.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 font-bold text-foreground">
                        <FaBoxesStacked className="h-2.5 w-2.5 text-primary" />
                        {p.itemCount} {t('batches')}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="font-extrabold text-foreground text-xs">
                        Rs. {p.netTotal.toFixed(2)}
                      </div>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-end gap-1">
                        <FaCircleCheck className="h-2.5 w-2.5" />
                        Inward Verified
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Print GRN Button */}
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-6.5 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                          onClick={() => handleOpenGrnModal(p)}
                        >
                          <FaPrint className="h-2.5 w-2.5 text-primary" />
                          {t('GRN')}
                        </Button>

                        {/* Batch Labels Button */}
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-6.5 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                          onClick={() => handleGenerateInwardLabels(p)}
                          title="Generate thermal rack & batch stickers"
                        >
                          <FaTags className="h-2.5 w-2.5 text-amber-600" />
                          {t('Labels')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Inward Modal */}
      {isModalOpen && (
        <Modal
          open={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={t('New Purchase Stock Inward (GRN Entry)')}
          size="2xl"
        >
          <form onSubmit={handleSubmit} className="space-y-4 p-1 text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* Wholesaler & Invoice Header */}
            <div className="rounded-xl border border-border/80 p-3 bg-surface-muted/30 space-y-3">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                <FaBuilding className="h-3.5 w-3.5 text-primary" />
                {t('1. Distributor & Invoice Information')}
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Wholesaler / Distributor *')}
                  </label>
                  <select
                    value={wholesalerId}
                    onChange={(e) => setWholesalerId(parseInt(e.target.value) || 0)}
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  >
                    {wholesalers?.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} {w.panVatNumber ? `(PAN: ${w.panVatNumber})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Supplier Invoice Number *')}
                  </label>
                  <Input
                    value={wholesalerInvoiceNo}
                    onChange={(e) => setWholesalerInvoiceNo(e.target.value)}
                    placeholder="e.g. INV-2081-992"
                    className="h-8 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-foreground block mb-1">
                    {t('Invoice Date *')}
                  </label>
                  <Input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="h-8 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                <div>
                  <label className="font-semibold text-muted block mb-1">
                    {t('Freight & Transport Charges (Rs.)')}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={carrierCharges || ''}
                    onChange={(e) => setCarrierCharges(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="h-8 rounded-xl text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold text-muted block mb-1">
                    {t('Other Inward Charges (Rs.)')}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={otherCharges || ''}
                    onChange={(e) => setOtherCharges(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="h-8 rounded-xl text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold text-muted block mb-1">
                    {t('Inward Audit Remarks / Gate Entry')}
                  </label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Verified cold chain intact"
                    className="h-8 rounded-xl text-xs font-medium"
                  />
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <FaBoxesStacked className="h-3.5 w-3.5 text-primary" />
                  {t('2. Inward Medicines & Batch Allocation')}
                </h4>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addLineItem}
                  className="h-7 text-xs font-bold gap-1 cursor-pointer"
                >
                  <FaPlus className="h-2.5 w-2.5" />
                  {t('Add Medicine Line')}
                </Button>
              </div>

              <div className="space-y-3">
                {items.map((line, idx) => {
                  const selectedItem = itemsPage?.content?.find((it) => it.id === line.itemId);
                  const unitsPerPack = selectedItem?.packSize || 10;
                  const dispensingUnit = selectedItem?.dispensingUnit || 'Tab';
                  const totalPacksReceived = line.billedPackQty + (line.freePackQty || 0);
                  const totalUnitsReceived = totalPacksReceived * unitsPerPack;
                  const discountedPackCost = line.purchaseRatePerPack * (1 - (line.discountPercentage || 0) / 100);
                  const lineCost = line.billedPackQty * discountedPackCost;
                  const effectiveUnitCost = totalUnitsReceived > 0 ? lineCost / totalUnitsReceived : 0;

                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-border/80 bg-surface p-3 space-y-2.5 shadow-2xs hover:border-primary/50 transition"
                    >
                      <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
                        <span className="font-black text-xs text-primary flex items-center gap-1">
                          #{idx + 1}
                        </span>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="text-muted hover:text-red-600 transition p-1 cursor-pointer"
                          >
                            <FaTrashCan className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                        <div className="sm:col-span-2">
                          <label className="text-[11px] font-bold text-foreground block mb-1">
                            {t('Medicine / Formulation *')}
                          </label>
                          <select
                            value={line.itemId}
                            onChange={(e) => updateItemLine(idx, { itemId: parseInt(e.target.value) || 0 })}
                            className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                            required
                          >
                            {itemsPage?.content?.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.name} ({it.genericName || it.dosageForm}) - 1 Pack = {it.packSize} {it.dispensingUnit}s
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-foreground block mb-1">
                            {t('Batch Number *')}
                          </label>
                          <Input
                            value={line.batchNumber}
                            onChange={(e) => updateItemLine(idx, { batchNumber: e.target.value.toUpperCase() })}
                            placeholder="e.g. AX2910"
                            className="h-8 rounded-xl text-xs font-mono font-bold uppercase"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-foreground block mb-1">
                            {t('Expiry Date *')}
                          </label>
                          <Input
                            type="date"
                            value={line.expiryDate}
                            onChange={(e) => updateItemLine(idx, { expiryDate: e.target.value })}
                            className="h-8 rounded-xl text-xs font-mono font-bold"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
                        <div>
                          <label className="text-[10.5px] font-semibold text-muted block mb-0.5">{t('Billed Packs *')}</label>
                          <Input
                            type="number"
                            min="1"
                            value={line.billedPackQty}
                            onChange={(e) => updateItemLine(idx, { billedPackQty: parseInt(e.target.value) || 1 })}
                            className="h-7 rounded-lg text-xs font-mono font-bold"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400 block mb-0.5">{t('Free / Bonus Packs')}</label>
                          <Input
                            type="number"
                            min="0"
                            value={line.freePackQty}
                            onChange={(e) => updateItemLine(idx, { freePackQty: parseInt(e.target.value) || 0 })}
                            className="h-7 rounded-lg text-xs font-mono font-bold"
                          />
                        </div>

                        <div>
                          <label className="text-[10.5px] font-semibold text-muted block mb-0.5">{t('Rate / Pack (Rs.) *')}</label>
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.purchaseRatePerPack}
                            onChange={(e) => updateItemLine(idx, { purchaseRatePerPack: parseFloat(e.target.value) || 0 })}
                            className="h-7 rounded-lg text-xs font-mono font-bold"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10.5px] font-semibold text-muted block mb-0.5">{t('Discount %')}</label>
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={line.discountPercentage}
                            onChange={(e) => updateItemLine(idx, { discountPercentage: parseFloat(e.target.value) || 0 })}
                            className="h-7 rounded-lg text-xs font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-[10.5px] font-semibold text-muted block mb-0.5">{t('MRP / Pack (Rs.) *')}</label>
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.mrpPerPack}
                            onChange={(e) => updateItemLine(idx, { mrpPerPack: parseFloat(e.target.value) || 0 })}
                            className="h-7 rounded-lg text-xs font-mono font-bold"
                            required
                          />
                        </div>
                      </div>

                      {/* Live calculation bar */}
                      <div className="flex flex-wrap items-center justify-between rounded-lg bg-surface-muted/40 px-2.5 py-1 text-[11px] font-semibold">
                        <div className="flex items-center gap-2">
                          <span className="text-muted">
                            Total: <strong>{totalPacksReceived} Packs</strong> ({totalUnitsReceived} {dispensingUnit}s)
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Effective Cost: Rs. {effectiveUnitCost.toFixed(2)} / {dispensingUnit}
                          </span>
                        </div>

                        <div className="font-extrabold text-foreground">
                          Line Net: Rs. {lineCost.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Total Inward Summary */}
            <div className="rounded-xl border border-border/80 p-3 bg-surface space-y-1.5 text-xs shadow-2xs">
              <div className="flex justify-between text-muted">
                <span>{t('Medicines Net Subtotal:')}</span>
                <span className="font-mono font-bold">Rs. {modalCalculations.subtotal.toFixed(2)}</span>
              </div>

              {modalCalculations.totalFreePacks > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>{t('Bonus / Free Stock Inward:')}</span>
                  <span>+ {modalCalculations.totalFreePacks} Packs Free</span>
                </div>
              )}

              {carrierCharges > 0 && (
                <div className="flex justify-between text-blue-600 font-semibold">
                  <span>{t('Freight & Transport Charges:')}</span>
                  <span className="font-mono">+ Rs. {carrierCharges.toFixed(2)}</span>
                </div>
              )}

              <div className="flex justify-between text-sm font-black text-foreground border-t border-border pt-2">
                <span>{t('Total Inward Purchase Value:')}</span>
                <span className="text-primary font-mono text-base">
                  Rs. {modalCalculations.grandInwardTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" className="gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-extrabold shadow-md hover:from-blue-700 hover:to-indigo-700">
                <FaCheck className="h-3 w-3" />
                {t('Verify & Inward Stock to Inventory')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Official GRN Preview & Print Modal */}
      {selectedPurchaseForGrn && grnModalOpen && (
        <Modal
          open={grnModalOpen}
          onClose={() => setGrnModalOpen(false)}
          title={t('Goods Received Note (GRN #{num})', { num: selectedPurchaseForGrn.purchaseNumber })}
          size="2xl"
        >
          <div className="space-y-4">
            <div className="max-h-[68vh] overflow-y-auto rounded-xl border border-border bg-neutral-50 p-2 dark:bg-neutral-900/50">
              <PharmacyGrnPrintSheet purchase={selectedPurchaseForGrn} isPrintDocument={false} />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border" data-print-hide>
              <Button variant="secondary" onClick={() => setGrnModalOpen(false)}>
                {t('Close')}
              </Button>
              <Button onClick={handlePrintGrn} className="gap-1.5 bg-primary text-primary-foreground font-extrabold cursor-pointer">
                <FaPrint className="h-3 w-3" />
                {t('Print Official GRN Voucher')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Thermal Label Maker for Received Batches */}
      {labelModalOpen && (
        <PharmacyThermalLabelModal
          open={labelModalOpen}
          onClose={() => setLabelModalOpen(false)}
          defaultSize="100x50"
          initialItems={labelItems}
        />
      )}

      {/* Dedicated Printable GRN Layout (Visible on physical paper print) */}
      {selectedPurchaseForGrn && (
        <div className="hidden print:block">
          <PharmacyGrnPrintSheet purchase={selectedPurchaseForGrn} isPrintDocument={true} />
        </div>
      )}
    </div>
  );
}

export default PharmacyPurchasesPage;
