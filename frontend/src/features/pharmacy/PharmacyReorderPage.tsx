import { useState, useMemo, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaBoxesPacking,
  FaTriangleExclamation,
  FaHourglassHalf,
  FaArrowTrendDown,
  FaCircleCheck,
  FaFileInvoiceDollar,
  FaPlus,
  FaMagnifyingGlass,
  FaRotate,
  FaPrint,
  FaCheck,
  FaPaperPlane,
  FaTrashCan,
  FaCapsules,
  FaClock,
  FaFileLines,
  FaWhatsapp,
  FaTruckRampBox,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyPoPrintSheet } from './PharmacyPoPrintSheet';
import { pharmacyApi } from './api';
import type {
  ReorderRecommendation,
  ReorderIntelligenceSummary,
  PurchaseOrder,
  CreatePurchaseOrderRequest,
} from './types';
import { useT } from '@/i18n';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';

interface PoLineItem {
  itemId: number;
  itemName: string;
  genericName?: string;
  packUnit: string;
  packSize: number;
  recommendedPackQty: number;
  orderedPackQty: number;
  estimatedRatePerPack: number;
  remarks?: string;
}

export function PharmacyReorderPage() {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'RECOMMENDATIONS' | 'PURCHASE_ORDERS'>('RECOMMENDATIONS');
  const [recommendations, setRecommendations] = useState<ReorderRecommendation[]>([]);
  const [summary, setSummary] = useState<ReorderIntelligenceSummary>({
    totalMonitoredItems: 0,
    outOfStockCount: 0,
    criticalUrgentCount: 0,
    reorderRecommendedCount: 0,
    optimalCount: 0,
    estimatedTotalProcurementCost: 0,
  });
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [wholesalers, setWholesalers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters
  const [urgencyFilter, setUrgencyFilter] = useState<string>('ALL');
  const [selectedWholesalerId, setSelectedWholesalerId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected items for PO batch generation
  const [selectedItemIds, setSelectedItemIds] = useState<Set<number>>(new Set());

  // PO Creation Modal
  const [isPoModalOpen, setIsPoModalOpen] = useState<boolean>(false);
  const [poWholesalerId, setPoWholesalerId] = useState<number>(0);
  const [poExpectedDate, setPoExpectedDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0] ?? '';
  });
  const [poNotes, setPoNotes] = useState<string>('');
  const [poLines, setPoLines] = useState<PoLineItem[]>([]);

  // View PO Modal for print
  const [viewPo, setViewPo] = useState<PurchaseOrder | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [recs, sum, pos, whs] = await Promise.all([
        pharmacyApi.reorder.recommendations({
          urgency: urgencyFilter === 'ALL' ? undefined : urgencyFilter,
          wholesalerId: selectedWholesalerId === 'ALL' ? undefined : Number(selectedWholesalerId),
          query: searchQuery || undefined,
        }),
        pharmacyApi.reorder.summary(),
        pharmacyApi.purchaseOrders.list(),
        pharmacyApi.wholesalers.list(),
      ]);

      setRecommendations(recs || []);
      setSummary(sum);
      setPurchaseOrders(pos?.content || (Array.isArray(pos) ? pos : []));
      setWholesalers(whs || []);
    } catch {
      toast.error(t('Failed to load re-order intelligence data'));
    } finally {
      setIsLoading(false);
    }
  }, [urgencyFilter, selectedWholesalerId, searchQuery, toast, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Checkbox helpers
  const toggleSelect = (itemId: number) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const selectAllNeedingReorder = () => {
    const needing = recommendations.filter((r) => r.urgency !== 'OPTIMAL');
    setSelectedItemIds(new Set(needing.map((r) => r.itemId)));
  };

  const clearSelection = () => {
    setSelectedItemIds(new Set());
  };

  // Open PO modal prefilled
  const openPoModal = (itemsToOrder?: ReorderRecommendation[]) => {
    const targets = itemsToOrder || recommendations.filter((r) => selectedItemIds.has(r.itemId));
    if (targets.length === 0) {
      toast.error(t('Please select at least one item to generate a purchase order'));
      return;
    }

    const firstWh = targets.find((t) => t.preferredWholesalerId)?.preferredWholesalerId || wholesalers[0]?.id || 1;
    setPoWholesalerId(firstWh);

    setPoLines(
      targets.map((item) => ({
        itemId: item.itemId,
        itemName: item.itemName,
        genericName: item.genericName,
        packUnit: item.packUnit,
        packSize: item.packSize,
        recommendedPackQty: item.recommendedReorderPacks,
        orderedPackQty: item.recommendedReorderPacks,
        estimatedRatePerPack: item.estimatedRatePerPack,
        remarks: `Auto-reorder: ${item.urgency.replace('_', ' ')} (${item.daysOfStockRemaining}d stock)`,
      }))
    );
    setIsPoModalOpen(true);
  };

  const handleCreatePurchaseOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poWholesalerId) {
      toast.error(t('Please select a distributor / wholesaler'));
      return;
    }
    if (poLines.length === 0) {
      toast.error(t('Purchase order must have items'));
      return;
    }

    try {
      const payload: CreatePurchaseOrderRequest = {
        wholesalerId: poWholesalerId,
        expectedDeliveryDate: poExpectedDate,
        notes: poNotes,
        items: poLines.map((l) => ({
          itemId: l.itemId,
          packUnit: l.packUnit,
          packSize: l.packSize,
          recommendedPackQty: l.recommendedPackQty,
          orderedPackQty: l.orderedPackQty,
          estimatedRatePerPack: l.estimatedRatePerPack,
          remarks: l.remarks,
        })),
      };

      const created = await pharmacyApi.purchaseOrders.create(payload);
      toast.success(t('Purchase Order #{po} generated successfully!', { po: created.poNumber }));
      setIsPoModalOpen(false);
      clearSelection();
      loadData();
      setViewPo(created);
    } catch {
      toast.error(t('Failed to create purchase order'));
    }
  };

  const handleUpdateStatus = async (id: number, status: string) => {
    try {
      const updated = await pharmacyApi.purchaseOrders.updateStatus(id, status);
      toast.success(t('Status updated to {status}', { status }));
      loadData();
      if (viewPo?.id === id) {
        setViewPo(updated);
      }
    } catch {
      toast.error(t('Failed to update status'));
    }
  };

  // Grand total calculation for PO modal
  const poTotalEstimate = useMemo(() => {
    return poLines.reduce((acc, line) => acc + line.orderedPackQty * line.estimatedRatePerPack, 0);
  }, [poLines]);

  // Generate WhatsApp text for PO
  const getPoWhatsAppUrl = (po: PurchaseOrder) => {
    const wholesaler = wholesalers.find((w) => w.id === po.wholesalerId);
    const phone = wholesaler?.phone?.replace(/\D/g, '') || '';
    const phoneWithCountry = phone.length === 10 ? `977${phone}` : phone;

    const itemListText = (po.items || [])
      .map((it, idx) => `${idx + 1}. ${it.itemName} - ${it.orderedPackQty} ${it.packUnit || 'Packs'} (@ Rs. ${it.estimatedRatePerPack || 0})`)
      .join('\n');

    const message = `*PURCHASE ORDER: ${po.poNumber}*\nTo: ${po.wholesalerName}\nFrom: LIMS Hospital Central Pharmacy\nExpected By: ${po.expectedDeliveryDate || 'Immediate'}\n\n*Required Medicines:*\n${itemListText}\n\n*Est. Amount:* Rs. ${po.totalEstimatedAmount.toFixed(2)}\nPlease confirm supply and delivery date. Thank you!`;

    return `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(message)}`;
  };

  return (
    <div className="space-y-4">
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* 6 Modern Flaticon KPI Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6" data-print-hide>
        {/* Card 1: Monitored Drugs */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-3.5 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">{t('Monitored')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaBoxesPacking className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-foreground">{summary.totalMonitoredItems}</div>
          <div className="mt-0.5 text-[10px] text-muted font-medium">{t('Active drug catalogue')}</div>
        </div>

        {/* Card 2: Out of Stock */}
        <div className="relative overflow-hidden rounded-2xl border border-red-300/80 bg-red-50/50 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-red-900/40 dark:bg-red-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-red-800 dark:text-red-300 uppercase tracking-wider">{t('Out of Stock')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100/80 border border-red-300 text-red-700 dark:bg-red-900/50 dark:border-red-800 dark:text-red-300 shadow-2xs">
              <FaTriangleExclamation className="h-3.5 w-3.5 animate-pulse" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-red-900 dark:text-red-100">{summary.outOfStockCount}</div>
          <div className="mt-0.5 text-[10px] text-red-700 dark:text-red-300 font-semibold">{t('Zero units in inventory')}</div>
        </div>

        {/* Card 3: Critical (≤ 3 Days) */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-300/80 bg-amber-50/50 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">{t('Critical (≤3d)')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100/80 border border-amber-300 text-amber-700 dark:bg-amber-900/50 dark:border-amber-800 dark:text-amber-300 shadow-2xs">
              <FaHourglassHalf className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-amber-900 dark:text-amber-100">{summary.criticalUrgentCount}</div>
          <div className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-300 font-semibold">{t('Imminent stockout risk')}</div>
        </div>

        {/* Card 4: Below ROP */}
        <div className="relative overflow-hidden rounded-2xl border border-purple-200/80 bg-purple-50/50 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-purple-900/40 dark:bg-purple-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-purple-800 dark:text-purple-300 uppercase tracking-wider">{t('Below ROP')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-100/80 border border-purple-300 text-purple-700 dark:bg-purple-900/50 dark:border-purple-800 dark:text-purple-300 shadow-2xs">
              <FaArrowTrendDown className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-purple-900 dark:text-purple-100">{summary.reorderRecommendedCount}</div>
          <div className="mt-0.5 text-[10px] text-purple-700 dark:text-purple-300 font-semibold">{t('Reorder point reached')}</div>
        </div>

        {/* Card 5: Optimal Stock */}
        <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">{t('Optimal Stock')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100/80 border border-emerald-300 text-emerald-700 dark:bg-emerald-900/50 dark:border-emerald-800 dark:text-emerald-300 shadow-2xs">
              <FaCircleCheck className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-emerald-900 dark:text-emerald-100">{summary.optimalCount}</div>
          <div className="mt-0.5 text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">{t('Healthy inventory buffer')}</div>
        </div>

        {/* Card 6: Est. Procurement Budget */}
        <div className="relative overflow-hidden rounded-2xl border border-blue-200/80 bg-blue-50/50 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider">{t('Est. PO Budget')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100/80 border border-blue-300 text-blue-700 dark:bg-blue-900/50 dark:border-blue-800 dark:text-blue-300 shadow-2xs">
              <FaFileInvoiceDollar className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-xl font-black tracking-tight text-blue-900 dark:text-blue-100">
            Rs. {summary.estimatedTotalProcurementCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-0.5 text-[10px] text-blue-700 dark:text-blue-300 font-semibold">{t('To restore 30-day buffer')}</div>
        </div>
      </div>

      {/* Main Tab Controller & Toolbar */}
      <div
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-surface p-3 shadow-xs"
        data-print-hide
      >
        {/* Subview Toggle */}
        <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5 text-xs shadow-2xs">
          <button
            onClick={() => setActiveTab('RECOMMENDATIONS')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition cursor-pointer active:scale-95 ${
              activeTab === 'RECOMMENDATIONS'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted hover:text-foreground hover:bg-surface-muted'
            }`}
          >
            <FaBoxesPacking className="h-3.5 w-3.5" />
            <span>
              {t('Reorder Intelligence ({count})', {
                count: recommendations.filter((r) => r.urgency !== 'OPTIMAL').length,
              })}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('PURCHASE_ORDERS')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition cursor-pointer active:scale-95 ${
              activeTab === 'PURCHASE_ORDERS'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted hover:text-foreground hover:bg-surface-muted'
            }`}
          >
            <FaFileLines className="h-3.5 w-3.5" />
            <span>{t('Purchase Orders ({count})', { count: purchaseOrders.length })}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            className="h-8 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
          >
            <FaRotate className="h-3 w-3" />
            {t('Refresh')}
          </Button>

          {activeTab === 'RECOMMENDATIONS' && (
            <Button
              size="sm"
              onClick={() => openPoModal()}
              disabled={selectedItemIds.size === 0}
              className="h-8 rounded-xl text-xs font-extrabold gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:from-blue-700 hover:to-indigo-700 cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <FaPlus className="h-3 w-3" />
              {t('Generate PO ({n})', { n: selectedItemIds.size })}
            </Button>
          )}
        </div>
      </div>

      {/* View 1: Reorder Recommendations */}
      {activeTab === 'RECOMMENDATIONS' && (
        <div className="space-y-3" data-print-hide>
          {/* Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-surface p-3 sm:flex-row sm:items-center sm:justify-between shadow-xs">
            <div className="relative flex-1 max-w-sm">
              <FaMagnifyingGlass className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
              <Input
                placeholder={t('Search medicine, generic formula, or supplier...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-xs rounded-xl font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Wholesaler selector */}
              <select
                value={selectedWholesalerId}
                onChange={(e) => setSelectedWholesalerId(e.target.value)}
                className="h-8 rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="ALL">{t('All Wholesalers & Distributors')}</option>
                {wholesalers.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name}
                  </option>
                ))}
              </select>

              {/* Urgency tabs */}
              <div className="flex items-center gap-1">
                {[
                  { id: 'ALL', label: t('All') },
                  { id: 'OUT_OF_STOCK', label: t('Out of Stock') },
                  { id: 'CRITICAL_URGENT', label: t('Critical (≤3d)') },
                  { id: 'REORDER_RECOMMENDED', label: t('Below ROP') },
                  { id: 'OPTIMAL', label: t('Optimal') },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setUrgencyFilter(tab.id)}
                    className={`rounded-xl px-2.5 py-1 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95 ${
                      urgencyFilter === tab.id
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'border border-border bg-surface-muted/60 text-muted hover:text-foreground hover:bg-surface-muted'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Selection Helper Bar */}
          <div className="flex items-center justify-between px-2 text-xs text-muted font-medium">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={selectAllNeedingReorder}
                className="font-bold text-primary hover:underline cursor-pointer"
              >
                {t('Select All Deficit / Below ROP Items')}
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={clearSelection}
                className="text-muted hover:text-foreground cursor-pointer font-semibold"
              >
                {t('Clear Selection')}
              </button>
            </div>
            <span className="font-mono font-bold text-foreground">
              {t('{selected} of {total} items selected for Purchase Order', {
                selected: selectedItemIds.size,
                total: recommendations.length,
              })}
            </span>
          </div>

          {/* Recommendations Table */}
          <div className="rounded-2xl border border-border/80 bg-surface shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/60 text-muted font-black text-[11px] uppercase tracking-wider border-b border-border/80">
                  <tr>
                    <th className="px-3 py-3.5 w-8 text-center">
                      <input
                        type="checkbox"
                        checked={selectedItemIds.size > 0 && selectedItemIds.size === recommendations.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedItemIds(new Set(recommendations.map((r) => r.itemId)));
                          } else {
                            clearSelection();
                          }
                        }}
                        className="rounded border-border cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3.5">{t('Medicine & Generic')}</th>
                    <th className="px-4 py-3.5">{t('Current Stock')}</th>
                    <th className="px-4 py-3.5">{t('Velocity (30D / ADC)')}</th>
                    <th className="px-4 py-3.5">{t('Runout Forecast')}</th>
                    <th className="px-4 py-3.5">{t('Reorder Point (ROP)')}</th>
                    <th className="px-4 py-3.5">{t('Recommended Order')}</th>
                    <th className="px-4 py-3.5">{t('Distributor & Est. Cost')}</th>
                    <th className="px-4 py-3.5 text-right">{t('Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-muted">
                        <FaRotate className="mx-auto h-5 w-5 animate-spin text-primary mb-2" />
                        {t('Analyzing consumption rates and stock levels...')}
                      </td>
                    </tr>
                  ) : recommendations.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-muted">
                        <div className="mx-auto flex flex-col items-center justify-center max-w-sm">
                          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40">
                            <FaCircleCheck className="h-6 w-6" />
                          </div>
                          <p className="font-extrabold text-foreground text-sm">{t('All stock levels are optimal!')}</p>
                          <p className="text-xs text-muted max-w-sm mx-auto mt-0.5">
                            {t('No drugs currently breach their Re-Order Point. Inventory velocity is balanced.')}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    recommendations.map((item) => {
                      const isSelected = selectedItemIds.has(item.itemId);
                      return (
                        <tr
                          key={item.itemId}
                          className={`transition ${
                            isSelected
                              ? 'bg-blue-50/40 hover:bg-blue-50/60 dark:bg-blue-950/20'
                              : 'hover:bg-surface-muted/40'
                          }`}
                        >
                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(item.itemId)}
                              className="rounded border-border cursor-pointer"
                            />
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-bold text-foreground flex items-center gap-1.5">
                              <FaCapsules className="h-3 w-3 text-primary" />
                              {item.itemName}
                            </div>
                            <div className="text-[10px] text-muted truncate max-w-xs font-medium">
                              {item.genericName || 'Formula not specified'}
                            </div>
                            {item.rackLocation && (
                              <span className="text-[10px] text-muted font-mono">Rack: {item.rackLocation}</span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-black text-foreground">
                              {item.currentPacks} {item.packUnit} ({item.currentUnits} {item.dispensingUnit})
                            </div>
                            {item.currentUnits === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.2 text-[9px] font-black text-red-900 dark:bg-red-950 dark:text-red-200">
                                {t('OUT OF STOCK')}
                              </span>
                            ) : item.currentUnits <= item.minStockLevel ? (
                              <span className="text-[10px] text-amber-600 font-bold">
                                {t('Below Min Buffer ({n})', { n: item.minStockLevel })}
                              </span>
                            ) : (
                              <span className="text-[10px] text-emerald-600 font-medium">
                                {t('Min Buffer: {n}', { n: item.minStockLevel })}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-bold text-foreground">
                              {item.last30DaysDispensedUnits} {item.dispensingUnit} / 30d
                            </div>
                            <div className="text-[10px] text-muted font-mono">
                              ADC: {item.averageDailyConsumption} {item.dispensingUnit}/day
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            {item.daysOfStockRemaining === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-900 dark:bg-red-950/60 dark:text-red-200">
                                <FaTriangleExclamation className="h-2.5 w-2.5" />
                                {t('0 Days (Empty)')}
                              </span>
                            ) : item.daysOfStockRemaining <= 3 ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                                <FaHourglassHalf className="h-2.5 w-2.5" />
                                {item.daysOfStockRemaining} {t('days left')}
                              </span>
                            ) : item.daysOfStockRemaining <= 10 ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                                {item.daysOfStockRemaining} {t('days left')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                                {item.daysOfStockRemaining > 90 ? '90+ days' : `${item.daysOfStockRemaining} days`}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-bold text-foreground">
                              {item.reorderPointUnits} {item.dispensingUnit}
                            </div>
                            <span className="text-[10px] text-muted font-mono">
                              ~{Math.ceil(item.reorderPointUnits / item.packSize)} {item.packUnit}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-black text-primary text-sm">
                              {item.recommendedReorderPacks} {item.packUnit}
                            </div>
                            <span className="text-[10px] text-muted font-medium">
                              +{item.recommendedReorderPacks * item.packSize} {item.dispensingUnit}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-bold text-foreground truncate max-w-[140px]">
                              {item.preferredWholesalerName}
                            </div>
                            <div className="text-[10px] text-muted">
                              @ Rs. {item.estimatedRatePerPack.toFixed(2)} ={' '}
                              <strong className="font-mono text-foreground">
                                Rs. {item.estimatedTotalAmount.toFixed(0)}
                              </strong>
                            </div>
                          </td>

                          <td className="px-4 py-3 text-right">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-6.5 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                              onClick={() => openPoModal([item])}
                            >
                              <FaPlus className="h-2.5 w-2.5" />
                              {t('Order')}
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* View 2: Purchase Orders History */}
      {activeTab === 'PURCHASE_ORDERS' && (
        <div className="rounded-2xl border border-border/80 bg-surface shadow-xs overflow-hidden" data-print-hide>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/60 text-muted font-black text-[11px] uppercase tracking-wider border-b border-border/80">
                <tr>
                  <th className="px-4 py-3.5">{t('PO Number')}</th>
                  <th className="px-4 py-3.5">{t('Distributor / Wholesaler')}</th>
                  <th className="px-4 py-3.5">{t('Order Date')}</th>
                  <th className="px-4 py-3.5">{t('Expected Delivery')}</th>
                  <th className="px-4 py-3.5">{t('Status')}</th>
                  <th className="px-4 py-3.5">{t('Total Amount')}</th>
                  <th className="px-4 py-3.5 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {purchaseOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-muted">
                      <div className="mx-auto flex flex-col items-center justify-center max-w-sm">
                        <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-muted">
                          <FaFileLines className="h-6 w-6 opacity-60" />
                        </div>
                        <p className="font-extrabold text-foreground text-sm">{t('No purchase orders yet')}</p>
                        <p className="text-xs text-muted max-w-sm mx-auto mt-0.5">
                          {t('Switch to Reorder Intelligence tab and click "Generate PO" to create distributor purchase orders.')}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  purchaseOrders.map((po) => (
                    <tr key={po.id} className="hover:bg-blue-50/20 transition dark:hover:bg-blue-950/10">
                      <td className="px-4 py-3">
                        <div className="font-mono font-black text-foreground">{po.poNumber}</div>
                        <div className="text-[10px] text-muted font-medium">{po.items?.length || 0} line items</div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground">{po.wholesalerName}</div>
                        {po.wholesalerPhone && (
                          <div className="text-[10px] text-muted font-mono">Tel: {po.wholesalerPhone}</div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-muted">{po.orderDate}</td>
                      <td className="px-4 py-3 font-semibold text-foreground">{po.expectedDeliveryDate || 'Immediate'}</td>

                      <td className="px-4 py-3">
                        {po.status === 'ISSUED' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                            <FaPaperPlane className="h-2.5 w-2.5" />
                            {t('ISSUED / SENT')}
                          </span>
                        )}
                        {po.status === 'COMPLETED' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <FaCircleCheck className="h-2.5 w-2.5" />
                            {t('COMPLETED / RECEIVED')}
                          </span>
                        )}
                        {po.status === 'DRAFT' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-muted">
                            <FaClock className="h-2.5 w-2.5" />
                            {t('DRAFT')}
                          </span>
                        )}
                        {po.status === 'CANCELLED' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-800 dark:bg-red-950/40 dark:text-red-300">
                            <FaTriangleExclamation className="h-2.5 w-2.5" />
                            {t('CANCELLED')}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span className="font-extrabold text-foreground font-mono">
                          Rs. {po.totalEstimatedAmount.toFixed(2)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* WhatsApp Direct Dispatch */}
                          <a
                            href={getPoWhatsAppUrl(po)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 h-6.5 px-2 rounded-md border border-emerald-300 bg-emerald-50 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 transition"
                            title="Send Purchase Order to Wholesaler via WhatsApp"
                          >
                            <FaWhatsapp className="h-2.5 w-2.5 text-emerald-600" />
                            WA
                          </a>

                          {/* Print PO */}
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-6.5 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                            onClick={() => setViewPo(po)}
                          >
                            <FaPrint className="h-2.5 w-2.5 text-primary" />
                            {t('View & Print PO')}
                          </Button>

                          {/* Receive into Inward GRN */}
                          {po.status !== 'COMPLETED' && (
                            <Button
                              size="sm"
                              className="h-6.5 px-2 text-[10px] font-bold gap-1 bg-primary text-primary-foreground cursor-pointer"
                              onClick={() => navigate('/app/pharmacy/purchases')}
                              title="Receive into stock inward GRN"
                            >
                              <FaTruckRampBox className="h-2.5 w-2.5" />
                              {t('Receive GRN')}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Generate Purchase Order Dialog */}
      {isPoModalOpen && (
        <Modal
          open={isPoModalOpen}
          onClose={() => setIsPoModalOpen(false)}
          title={t('Generate Supplier Purchase Order (PO)')}
          size="2xl"
        >
          <form onSubmit={handleCreatePurchaseOrder} className="space-y-4 p-1 text-xs max-h-[75vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Distributor / Wholesaler *')}</label>
                <select
                  required
                  value={poWholesalerId}
                  onChange={(e) => setPoWholesalerId(Number(e.target.value))}
                  className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {wholesalers.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name} {wh.phone ? `(${wh.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Expected Delivery Date')}</label>
                <Input
                  type="date"
                  value={poExpectedDate}
                  onChange={(e) => setPoExpectedDate(e.target.value)}
                  className="h-8 text-xs rounded-xl font-mono font-bold"
                />
              </div>
            </div>

            {/* Items Table */}
            <div className="rounded-xl border border-border/80 overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/60 text-muted font-bold border-b border-border/80 text-[11px] uppercase">
                  <tr>
                    <th className="px-3 py-2.5">{t('Drug / Medicine')}</th>
                    <th className="px-3 py-2.5 text-center">{t('Order Pack Qty')}</th>
                    <th className="px-3 py-2.5 text-right">{t('Est. Rate/Pack')}</th>
                    <th className="px-3 py-2.5 text-right">{t('Line Total')}</th>
                    <th className="px-2 py-2.5 text-center w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {poLines.map((line, idx) => (
                    <tr key={line.itemId} className="hover:bg-surface-muted/30">
                      <td className="px-3 py-2">
                        <div className="font-bold text-foreground">{line.itemName}</div>
                        <div className="text-[10px] text-muted">
                          1 {line.packUnit} = {line.packSize} units · Recommended: {line.recommendedPackQty}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center w-28">
                        <Input
                          type="number"
                          min="1"
                          value={line.orderedPackQty}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 1;
                            const updated = [...poLines];
                            updated[idx] = { ...line, orderedPackQty: val };
                            setPoLines(updated);
                          }}
                          className="h-7 w-20 text-center text-xs font-mono font-bold mx-auto"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        Rs. {line.estimatedRatePerPack.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-black text-foreground font-mono">
                        Rs. {(line.orderedPackQty * line.estimatedRatePerPack).toFixed(2)}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => setPoLines(poLines.filter((_, i) => i !== idx))}
                          className="text-muted hover:text-red-600 transition p-1 cursor-pointer"
                        >
                          <FaTrashCan className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Total & Notes */}
            <div className="flex items-center justify-between rounded-xl bg-surface-muted/40 p-3 text-xs border border-border/80">
              <span className="font-semibold text-muted">{t('Total Estimated Order Amount:')}</span>
              <span className="text-base font-black text-primary font-mono">
                Rs. {poTotalEstimate.toFixed(2)}
              </span>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground block mb-1">{t('Special Instructions / Notes')}</label>
              <Input
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="e.g. Please supply batches expiring after 2027 only"
                className="h-8 text-xs rounded-xl font-medium"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsPoModalOpen(false)}
              >
                {t('Cancel')}
              </Button>
              <Button type="submit" size="sm" className="gap-1.5 font-extrabold bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:from-blue-700 hover:to-indigo-700">
                <FaPaperPlane className="h-3 w-3" />
                {t('Confirm & Issue Purchase Order')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: View & Print Purchase Order Sheet */}
      {viewPo && (
        <Modal
          open={true}
          onClose={() => setViewPo(null)}
          title={t('Purchase Order #{po}', { po: viewPo.poNumber })}
          size="2xl"
        >
          <div className="space-y-4">
            {/* Action Bar */}
            <div className="flex items-center justify-between pb-2 border-b border-border/70" data-print-hide>
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-sm text-foreground">{viewPo.poNumber}</span>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-black text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                  {viewPo.status}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={getPoWhatsAppUrl(viewPo)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-emerald-400 bg-emerald-50 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition"
                >
                  <FaWhatsapp className="h-3 w-3 text-emerald-600" />
                  WA
                </a>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => window.print()}
                  className="gap-1.5 text-xs font-bold"
                >
                  <FaPrint className="h-3 w-3 text-primary" />
                  {t('Print PO')}
                </Button>
                {viewPo.status !== 'COMPLETED' && (
                  <Button
                    size="sm"
                    className="gap-1.5 text-xs font-extrabold bg-primary text-primary-foreground"
                    onClick={() => handleUpdateStatus(viewPo.id, 'COMPLETED')}
                  >
                    <FaCheck className="h-3 w-3" />
                    {t('Mark Completed')}
                  </Button>
                )}
              </div>
            </div>

            {/* Purchase Order Preview */}
            <div className="max-h-[68vh] overflow-y-auto rounded-xl border border-border/80 bg-white shadow-xs">
              <PharmacyPoPrintSheet po={viewPo} isPrintDocument={false} />
            </div>
          </div>
        </Modal>
      )}

      {/* Dedicated Printable Purchase Order Sheet (Rendered exclusively during print via #pharmacy-po-print) */}
      {viewPo && (
        <div className="hidden print:block">
          <PharmacyPoPrintSheet po={viewPo} isPrintDocument={true} />
        </div>
      )}
    </div>
  );
}

export default PharmacyReorderPage;
