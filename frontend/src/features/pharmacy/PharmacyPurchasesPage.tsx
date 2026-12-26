import { useState, useMemo } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { PurchaseWithItems, CreatePurchaseRequest, PurchaseItemRequest } from './types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import {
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
import {
  PharmacyEmptyState,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatCashMoneyIcon,
  FlatGrnInwardIcon,
  FlatWholesalerBuildingIcon,
} from './PharmacyFlatIcons';
import { PharmacyGrnPrintSheet } from './PharmacyGrnPrintSheet';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';

export function PharmacyPurchasesPage() {
  const t = useT();
  const toast = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState('');

  // GRN Print & Thermal Label Modal states
  const [selectedPurchaseForGrn, setSelectedPurchaseForGrn] = useState<PurchaseWithItems | null>(null);
  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [labelItems, setLabelItems] = useState<PharmacyThermalLabelData[]>([]);

  // Wholesaler Bill Settlement Modal state
  const [payingPurchase, setPayingPurchase] = useState<PurchaseWithItems | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payTds, setPayTds] = useState('0');
  const [payMethod, setPayMethod] = useState('BANK_TRANSFER');
  const [payRef, setPayRef] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  const openPayModal = (p: PurchaseWithItems) => {
    const due = p.balanceDue != null ? p.balanceDue : Math.max(0, p.netTotal - (p.paidAmount ?? 0));
    setPayingPurchase(p);
    setPayAmount(due.toFixed(2));
    setPayTds('0');
    setPayMethod('BANK_TRANSFER');
    setPayRef('');
  };

  const handlePayWholesaler = async () => {
    if (!payingPurchase) return;
    setPaySubmitting(true);
    try {
      await pharmacyApi.purchases.pay(payingPurchase.id, {
        amount: Number(payAmount),
        tdsAmount: Number(payTds || 0),
        paymentMethod: payMethod,
        paymentReference: payRef.trim() || undefined,
      });
      toast.success(`Recorded wholesaler payment for ${payingPurchase.purchaseNumber}`);
      setPayingPurchase(null);
      void refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to settle wholesaler bill');
    } finally {
      setPaySubmitting(false);
    }
  };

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
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save purchase'));
    }
  };

  // 1-Click Batch Physical Label Generation for Inward Batches
  const handleGenerateInwardLabels = (p: PurchaseWithItems) => {
    if (!p.items || p.items.length === 0) {
      toast.info(t('No item lines found in this GRN record.'));
      return;
    }

    const generated: PharmacyThermalLabelData[] = p.items.map((it) => ({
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

  const handleOpenGrnModal = (p: PurchaseWithItems) => {
    setSelectedPurchaseForGrn(p);
    setGrnModalOpen(true);
  };

  const handlePrintGrn = () => {
    window.print();
  };

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* KPI Stats Cards */}
      <PharmacyKpiGrid className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <PharmacyKpiCard
          label={t('Total Inward Receipts (GRN)')}
          value={stats.totalPurchasesCount}
          numericValue={stats.totalPurchasesCount}
          loading={loading && !purchasesPage}
          icon={<FlatGrnInwardIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={
            <>
              <FaCircleCheck className="h-3 w-3 text-success" />
              <span>{t('Verified inward entries & batches')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('Total Procurement Spend')}
          value={`Rs. ${stats.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          numericValue={stats.totalAmount}
          formatValue={(n) => `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          loading={loading && !purchasesPage}
          icon={<FlatCashMoneyIcon className="h-5 w-5" />}
          tone="success"
          highlight
          subtitle={<span className="font-semibold text-success">{t('Effective wholesale rates with bonus stock')}</span>}
        />
        <PharmacyKpiCard
          label={t('Active Wholesalers & Distributors')}
          value={stats.totalSuppliers}
          numericValue={stats.totalSuppliers}
          loading={loading && !purchasesPage}
          icon={<FlatWholesalerBuildingIcon className="h-5 w-5" />}
          tone="neutral"
          subtitle={
            <>
              <FaShieldHalved className="h-3 w-3 text-primary" />
              <span>{t('DDA registered pharmaceutical vendors')}</span>
            </>
          }
        />
      </PharmacyKpiGrid>

      {/* Action Toolbar & Search */}
      <div
        className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface p-3 shadow-card"
        data-print-hide
      >
        <div className="relative w-full sm:w-80">
          <FaMagnifyingGlass className="absolute left-3 top-3 sm:top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search by GRN#, wholesaler, distributor invoice...')}
            className="pl-9 text-sm sm:text-xs h-10 sm:h-8 font-medium"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={openCreateModal}
            className="w-full sm:w-auto h-10 sm:h-8 text-xs font-semibold gap-1.5 justify-center"
          >
            <FaPlus className="h-3 w-3" />
            <span>{t('New Stock Inward Entry (GRN)')}</span>
          </Button>
        </div>
      </div>

      {/* Mobile Purchases Card List (< md) */}
      <div className="space-y-2.5 md:hidden" data-print-hide>
        {loading && !purchasesPage ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted">
            {t('Loading purchases…')}
          </div>
        ) : filteredPurchases.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface">
            <PharmacyEmptyState
              icon={<FlatGrnInwardIcon className="h-8 w-8" />}
              title={t('No purchase records found.')}
              subtitle={t('Tap "New Stock Inward Entry (GRN)" to receive supplier delivery.')}
            />
          </div>
        ) : (
          filteredPurchases.map((p) => (
            <div key={p.id} className="rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-black text-primary">{p.purchaseNumber}</div>
                  <div className="font-bold text-sm text-foreground truncate">{p.wholesalerName}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                    <span className="font-mono">{p.wholesalerInvoiceNo}</span>
                    <span>·</span>
                    <span>{p.invoiceDate}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-extrabold tabular-nums text-foreground">
                    Rs. {p.netTotal.toFixed(2)}
                  </div>
                  <div className="mt-0.5 flex items-center justify-end gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        p.paymentStatus === 'PAID'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : p.paymentStatus === 'PARTIAL'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {p.paymentStatus}
                    </span>
                    <span className="text-[10px] font-bold text-muted">
                      {p.itemCount} {t('batches')}
                    </span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-border/70 pt-2.5">
                {p.paymentStatus !== 'PAID' && (
                  <Button
                    size="sm"
                    className="h-9 text-xs font-bold gap-1 justify-center"
                    onClick={() => openPayModal(p)}
                  >
                    {t('Pay')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-9 text-xs font-bold gap-1.5 justify-center"
                  onClick={() => handleOpenGrnModal(p)}
                >
                  <FaPrint className="h-3 w-3 text-primary" />
                  {t('GRN')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-9 text-xs font-bold gap-1.5 justify-center"
                  onClick={() => handleGenerateInwardLabels(p)}
                >
                  <FaTags className="h-3 w-3 text-amber-600" />
                  {t('Labels')}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Inward Purchases Table (Desktop md+) */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-border bg-surface shadow-card" data-print-hide>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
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
                <PharmacyTableSkeleton columns={8} rows={6} />
              ) : filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <PharmacyEmptyState
                      icon={<FlatGrnInwardIcon className="h-8 w-8" />}
                      title={t('No purchase records found.')}
                      subtitle={t('Click "New Stock Inward Entry (GRN)" to receive supplier delivery.')}
                    />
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
                      <div className="font-extrabold text-foreground text-xs font-mono tabular-nums">
                        Rs. {p.netTotal.toFixed(2)}
                      </div>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            p.paymentStatus === 'PAID'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : p.paymentStatus === 'PARTIAL'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {p.paymentStatus}
                        </span>
                        {p.paymentStatus !== 'PAID' && (p.balanceDue ?? p.netTotal) > 0 && (
                          <span className="font-mono text-[10px] text-rose-600">
                            Due Rs. {(p.balanceDue ?? p.netTotal).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {p.paymentStatus !== 'PAID' && (
                          <Button
                            size="sm"
                            className="h-6.5 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                            onClick={() => openPayModal(p)}
                            title={t('Settle wholesaler payable and auto-post GL voucher')}
                          >
                            {t('Pay')}
                          </Button>
                        )}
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
                          title={t('Generate thermal rack & batch stickers')}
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
          footer={
            <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted">{t('Inward Total')}</span>
                <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-sm font-extrabold tabular-nums text-primary">
                  Rs. {modalCalculations.grandInwardTotal.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                  {t('Cancel')}
                </Button>
                <Button type="submit" form="pharmacy-grn-form" size="sm" className="gap-1.5 font-semibold">
                  <FaCheck className="h-3 w-3" />
                  {t('Verify & Inward Stock')}
                </Button>
              </div>
            </div>
          }
        >
          <form id="pharmacy-grn-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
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
                    className="h-10 sm:h-9 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-sm sm:text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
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
                    placeholder={t('e.g. INV-2081-992')}
                    className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-mono font-bold"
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
                    className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-mono font-bold"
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
                    className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-mono"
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
                    className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold text-muted block mb-1">
                    {t('Inward Audit Remarks / Gate Entry')}
                  </label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t('e.g. Verified cold chain intact')}
                    className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-medium"
                  />
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-xs uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <FaBoxesStacked className="h-3.5 w-3.5 text-primary" />
                  {t('2. Inward Medicines & Batch Allocation')}
                </h4>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addLineItem}
                  className="h-9 sm:h-7 text-xs font-bold gap-1 cursor-pointer"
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
                      className="rounded-xl border border-border/80 bg-surface p-3 space-y-2.5 shadow-sm hover:border-primary/50 transition"
                    >
                      <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
                        <span className="font-black text-xs text-primary flex items-center gap-1">
                          #{idx + 1}
                        </span>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="text-muted hover:text-red-600 transition p-1.5 cursor-pointer"
                          >
                            <FaTrashCan className="h-3.5 w-3.5" />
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
                            className="h-10 sm:h-9 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-sm sm:text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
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
                            placeholder={t('e.g. AX2910')}
                            className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-mono font-bold uppercase"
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
                            className="h-10 sm:h-9 rounded-xl text-sm sm:text-xs font-mono font-bold"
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
                            className="h-9 sm:h-8 rounded-lg text-sm sm:text-xs font-mono font-bold"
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
                            className="h-9 sm:h-8 rounded-lg text-sm sm:text-xs font-mono font-bold"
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
                            className="h-9 sm:h-8 rounded-lg text-sm sm:text-xs font-mono font-bold"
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
                            className="h-9 sm:h-8 rounded-lg text-sm sm:text-xs font-mono"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="text-[10.5px] font-semibold text-muted block mb-0.5">{t('MRP / Pack (Rs.) *')}</label>
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.mrpPerPack}
                            onChange={(e) => updateItemLine(idx, { mrpPerPack: parseFloat(e.target.value) || 0 })}
                            className="h-9 sm:h-8 rounded-lg text-sm sm:text-xs font-mono font-bold"
                            required
                          />
                        </div>
                      </div>

                      {/* Live calculation bar */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-surface-muted/40 px-2.5 py-1.5 text-[11px] font-semibold">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-muted">
                            Total: <strong>{totalPacksReceived} Packs</strong> ({totalUnitsReceived} {dispensingUnit}s)
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Rs. {effectiveUnitCost.toFixed(2)} / {dispensingUnit}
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
            <div className="rounded-xl border border-border/80 p-3 bg-surface space-y-1.5 text-xs shadow-sm">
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

      {/* Pay Wholesaler AP Settlement Modal */}
      {payingPurchase && (
        <Modal
          open={Boolean(payingPurchase)}
          onClose={() => setPayingPurchase(null)}
          title={`Settle Wholesaler Bill · ${payingPurchase.purchaseNumber}`}
        >
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs space-y-1">
              <div className="font-bold text-foreground">{payingPurchase.wholesalerName}</div>
              <div className="text-muted">
                Invoice <span className="font-mono">{payingPurchase.wholesalerInvoiceNo}</span> · Total Rs.{' '}
                {payingPurchase.netTotal.toFixed(2)} · Paid Rs. {(payingPurchase.paidAmount ?? 0).toFixed(2)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-muted">Settlement Amount (NPR)</label>
                <Input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">TDS Withheld (Optional)</label>
                <Input type="number" step="0.01" min="0" value={payTds} onChange={(e) => setPayTds(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-muted">Payment Mode</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs"
                >
                  <option value="BANK_TRANSFER">Bank Transfer / IPS (1020)</option>
                  <option value="CHEQUE">Cheque (1020)</option>
                  <option value="CASH">Cash in Hand (1010)</option>
                  <option value="DIGITAL_WALLET">eSewa / Khalti / QR (1030)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">Cheque / IPS Reference</label>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="CHQ / IPS Ref #" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setPayingPurchase(null)}>Cancel</Button>
              <Button onClick={() => void handlePayWholesaler()} disabled={paySubmitting || !Number(payAmount)}>
                {paySubmitting ? 'Posting…' : 'Confirm Settlement & Post GL'}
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
    </PharmacyPageMotion>
  );
}

export default PharmacyPurchasesPage;
