import { useState } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { PrintLetterhead } from '@/components/print';
import { ApiError } from '@/types/api';
import {
  FaBuildingColumns,
  FaTruckFast,
  FaRightLeft,
  FaClock,
  FaCircleCheck,
  FaPlus,
  FaMagnifyingGlass,
  FaXmark,
  FaPrint,
  FaTags,
  FaFileInvoiceDollar,
  FaArrowRotateRight,
  FaBoxesStacked,
  FaPills,
  FaCheck,
  FaBarcode,
  FaArrowRight,
  FaBoxOpen,
} from 'react-icons/fa6';
import { FcClock } from 'react-icons/fc';
import { PharmacyHeader } from './PharmacyHeader';
import {
  PharmacyEmptyState,
  PharmacyFilterPill,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatCheckShieldIcon,
  FlatTransferTruckIcon,
  FlatWholesalerBuildingIcon,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';
import {
  StockTransfer,
  StockTransferType,
  CreateStockTransferRequest,
  CreateStockTransferItemRequest,
  PharmacyStore,
  PharmacyItem,
} from './types';

export function PharmacyStockTransfersPage() {
  const t = useT();
  const toast = useToast();

  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedSourceStore, setSelectedSourceStore] = useState<string>('ALL');
  const [selectedDestStore, setSelectedDestStore] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Modals
  const [newTransferModalOpen, setNewTransferModalOpen] = useState(false);
  const [dispatchModalTransfer, setDispatchModalTransfer] = useState<StockTransfer | null>(null);
  const [receiveModalTransfer, setReceiveModalTransfer] = useState<StockTransfer | null>(null);
  const [viewVoucherTransfer, setViewVoucherTransfer] = useState<StockTransfer | null>(null);
  const [thermalLabelModalOpen, setThermalLabelModalOpen] = useState(false);
  const [labelItems, setLabelItems] = useState<PharmacyThermalLabelData[]>([]);

  // Form states
  const [dispatchPharmacist, setDispatchPharmacist] = useState('Central Store Dispatcher');
  const [receiveInCharge, setReceiveInCharge] = useState('Satellite Store In-Charge');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Queries
  const { data: stores = [] } = useQuery(() => pharmacyApi.stores.list(), []);
  const { data: summary, refetch: refetchSummary } = useQuery(
    () => pharmacyApi.stockTransfers.summary(),
    []
  );
  const { data: formularyPage } = useQuery(
    () => pharmacyApi.items.list({ size: 100 }),
    []
  );
  const formularyItems = formularyPage?.content ?? [];

  const { data: transfersPage, loading, refetch: refetchTransfers } = useQuery(
    () =>
      pharmacyApi.stockTransfers.list({
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        sourceStoreId: selectedSourceStore === 'ALL' ? undefined : Number(selectedSourceStore),
        destStoreId: selectedDestStore === 'ALL' ? undefined : Number(selectedDestStore),
        query: search.trim() ? search.trim() : undefined,
        size: 50,
      }),
    [selectedStatus, selectedSourceStore, selectedDestStore, search]
  );

  const transfers = transfersPage?.content ?? [];

  // Form state for creating a new transfer request
  const [newTransferForm, setNewTransferForm] = useState<CreateStockTransferRequest>({
    sourceStoreId: 1, // Central Warehouse
    destinationStoreId: 2, // Emergency
    transferType: 'REPLENISHMENT',
    urgency: 'ROUTINE',
    requestedBy: '',
    notes: '',
    items: [{ itemId: 0, requestedQty: 10, remarks: '' }],
  });

  const handleAddItemRow = () => {
    setNewTransferForm((prev) => ({
      ...prev,
      items: [...prev.items, { itemId: 0, requestedQty: 10, remarks: '' }],
    }));
  };

  const handleRemoveItemRow = (index: number) => {
    setNewTransferForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleItemChange = (index: number, patch: Partial<CreateStockTransferItemRequest>) => {
    setNewTransferForm((prev) => {
      const nextItems = [...prev.items];
      const existing = nextItems[index];
      if (existing) {
        nextItems[index] = { ...existing, ...patch };
      }
      return { ...prev, items: nextItems };
    });
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTransferForm.sourceStoreId === newTransferForm.destinationStoreId) {
      toast.error(t('Sending store and receiving store cannot be the same'));
      return;
    }
    const validItems = newTransferForm.items.filter((it) => it.itemId > 0 && it.requestedQty > 0);
    if (validItems.length === 0) {
      toast.error(t('Please select at least one medication from the formulary'));
      return;
    }

    try {
      await pharmacyApi.stockTransfers.create({
        ...newTransferForm,
        items: validItems,
      });
      toast.success(t('Stock Transfer Order (STO) created successfully!'));
      setNewTransferModalOpen(false);
      refetchTransfers();
      refetchSummary();
      setNewTransferForm({
        sourceStoreId: 1,
        destinationStoreId: 2,
        transferType: 'REPLENISHMENT',
        urgency: 'ROUTINE',
        requestedBy: '',
        notes: '',
        items: [{ itemId: 0, requestedQty: 10, remarks: '' }],
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create transfer request'));
    }
  };

  const handleDispatch = async () => {
    if (!dispatchModalTransfer) return;
    setIsSubmitting(true);
    try {
      const updated = await pharmacyApi.stockTransfers.dispatch(dispatchModalTransfer.id, {
        dispatchedBy: dispatchPharmacist,
      });
      toast.success(
        t('Transfer {num} dispatched! FEFO batches deducted from source warehouse and placed in transit.', {
          num: updated.transferNumber,
        })
      );
      setDispatchModalTransfer(null);
      refetchTransfers();
      refetchSummary();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to dispatch transfer'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReceive = async () => {
    if (!receiveModalTransfer) return;
    setIsSubmitting(true);
    try {
      const updated = await pharmacyApi.stockTransfers.receive(receiveModalTransfer.id, {
        receivedBy: receiveInCharge,
      });
      toast.success(
        t('Transfer {num} received! Stock inward acceptance recorded at {dest}.', {
          num: updated.transferNumber,
          dest: updated.destinationStoreName,
        })
      );
      setReceiveModalTransfer(null);
      refetchTransfers();
      refetchSummary();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to receive stock transfer'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const prepareThermalLabels = (transfer: StockTransfer) => {
    const labelData = transfer.items.map((item) => ({
      drugName: item.itemName,
      genericName: item.genericName,
      patientName: `TRANSFER TO: ${transfer.destinationStoreName}`,
      patientMrn: transfer.transferNumber,
      batchNumber: item.batchNumber || 'FEFO-TRANSIT',
      expiryDate: item.expiryDate || '10/2026',
      dispensedQty: `${item.dispatchedQty || item.requestedQty} Units`,
      instructionsEn: `Inter-Store Transfer from ${transfer.sourceStoreName} to ${transfer.destinationStoreName}`,
      instructionsNp: `गोदाम स्थानान्तरण: ${transfer.destinationStoreName}`,
      advisoryNote: `Hospital Sub-Store Stock (${transfer.transferType})`,
    }));

    setLabelItems(labelData);
    setThermalLabelModalOpen(true);
  };

  const printVoucher = () => {
    window.print();
  };

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* KPI Cards for Satellite & Inter-Store Transfers */}
      <PharmacyKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <PharmacyKpiCard
          label={t('Pending Dispatch')}
          value={summary?.requestedCount ?? 0}
          numericValue={summary?.requestedCount ?? 0}
          loading={loading && !transfersPage}
          icon={<FcClock className="h-5 w-5" />}
          tone="warning"
          highlight={(summary?.requestedCount ?? 0) > 0}
          subtitle={
            <>
              <FaRightLeft className="h-3 w-3 text-warning" />
              <span>{t('Replenishment requests awaiting main store issue')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('In-Transit (Gate Pass)')}
          value={summary?.inTransitCount ?? 0}
          numericValue={summary?.inTransitCount ?? 0}
          loading={loading && !transfersPage}
          icon={<FlatTransferTruckIcon className="h-5 w-5" />}
          tone="primary"
          highlight={(summary?.inTransitCount ?? 0) > 0}
          subtitle={
            (summary?.inTransitCount ?? 0) > 0 ? (
              <span className="font-semibold text-primary">{t('Consignments moving between hospital stores')}</span>
            ) : (
              <span>{t('Zero stock in transit')}</span>
            )
          }
        />
        <PharmacyKpiCard
          label={t('Transfers Completed')}
          value={summary?.receivedCount ?? 0}
          numericValue={summary?.receivedCount ?? 0}
          loading={loading && !transfersPage}
          icon={<FlatCheckShieldIcon className="h-5 w-5" />}
          tone="success"
          subtitle={
            <>
              <FaBoxOpen className="h-3 w-3 text-success" />
              <span>{t('Successfully acknowledged at satellite counters')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('Hospital Stores & Depots')}
          value={stores.length}
          numericValue={stores.length}
          icon={<FlatWholesalerBuildingIcon className="h-5 w-5" />}
          tone="neutral"
          subtitle={
            stores.length === 0
              ? t('No satellite stores configured yet')
              : t('Main Warehouse + Satellite Dispensaries')
          }
        />
      </PharmacyKpiGrid>

      {/* Filter Toolbar & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          <PharmacyFilterPill
            active={selectedStatus === 'ALL'}
            onClick={() => setSelectedStatus('ALL')}
          >
            {t('All Transfers')}
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={selectedStatus === 'REQUESTED'}
            onClick={() => setSelectedStatus('REQUESTED')}
            tone="warning"
          >
            <FaClock className="h-3 w-3" />
            <span>{t('Requested')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={selectedStatus === 'DISPATCHED_IN_TRANSIT'}
            onClick={() => setSelectedStatus('DISPATCHED_IN_TRANSIT')}
          >
            <FaTruckFast className="h-3 w-3" />
            <span>{t('In Transit')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={selectedStatus === 'RECEIVED'}
            onClick={() => setSelectedStatus('RECEIVED')}
          >
            <FaCircleCheck className="h-3 w-3" />
            <span>{t('Received')}</span>
          </PharmacyFilterPill>

          {/* Store Filters */}
          <div className="w-full sm:w-44">
            <Select
              size="sm"
              value={selectedSourceStore}
              onChange={(e) => setSelectedSourceStore(e.target.value)}
              options={[
                { value: 'ALL', label: t('From: All Stores') },
                ...stores.map((s: PharmacyStore) => ({ value: String(s.id), label: s.storeName })),
              ]}
            />
          </div>

          <div className="w-full sm:w-44">
            <Select
              size="sm"
              value={selectedDestStore}
              onChange={(e) => setSelectedDestStore(e.target.value)}
              options={[
                { value: 'ALL', label: t('To: All Stores') },
                ...stores.map((s: PharmacyStore) => ({ value: String(s.id), label: s.storeName })),
              ]}
            />
          </div>
        </div>

        {/* Search & New STO Button */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <FaMagnifyingGlass className="absolute left-3 top-3 sm:top-2.5 h-3.5 w-3.5 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search STO number, store...')}
              className="pl-9 pr-7 text-sm sm:text-xs h-10 sm:h-8 font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-3 sm:top-2.5 text-muted hover:text-foreground cursor-pointer"
              >
                <FaXmark className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refetchTransfers()}
              className="h-10 sm:h-8 text-xs font-semibold gap-1"
              title={t('Refresh transfers queue')}
            >
              <FaArrowRotateRight className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            </Button>

            <Button
              size="sm"
              onClick={() => setNewTransferModalOpen(true)}
              className="flex-1 sm:flex-none h-10 sm:h-8 text-xs font-semibold gap-1.5 justify-center"
            >
              <FaPlus className="h-3 w-3" />
              <span>{t('New Stock Requisition (STO)')}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile Stock Transfers Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {loading && !transfersPage ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted">
            {t('Loading transfers…')}
          </div>
        ) : transfers.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface">
            <PharmacyEmptyState
              icon={<FlatTransferTruckIcon className="h-8 w-8" />}
              title={t('No stock transfers found')}
              subtitle={t('Create an STO to move stock between Central Store and satellite counters.')}
            />
          </div>
        ) : (
          transfers.map((st) => (
            <div key={st.id} className="rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-primary">{st.transferNumber}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-bold text-foreground">
                    <span>{st.sourceStoreName}</span>
                    <FaArrowRight className="h-2.5 w-2.5 text-primary shrink-0" />
                    <span className="text-primary">{st.destinationStoreName}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted truncate">
                    {st.totalItemsCount} {t('Medications')} · Rs. {st.totalTransferCost.toFixed(2)}
                  </div>
                </div>
                <Badge
                  tone={st.status === 'RECEIVED' ? 'success' : st.status === 'DISPATCHED_IN_TRANSIT' ? 'warning' : 'neutral'}
                  variant="subtle"
                >
                  {st.status === 'DISPATCHED_IN_TRANSIT' ? t('In Transit') : st.status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
                {st.status === 'REQUESTED' && (
                  <Button
                    size="sm"
                    onClick={() => setDispatchModalTransfer(st)}
                    className="flex-1 h-9 text-xs font-semibold gap-1.5 justify-center"
                  >
                    <FaTruckFast className="h-3 w-3" />
                    {t('Dispatch')}
                  </Button>
                )}
                {st.status === 'DISPATCHED_IN_TRANSIT' && (
                  <Button
                    size="sm"
                    onClick={() => setReceiveModalTransfer(st)}
                    className="flex-1 h-9 text-xs font-semibold gap-1.5 justify-center bg-success text-success-foreground hover:bg-success/90"
                  >
                    <FaCircleCheck className="h-3 w-3" />
                    {t('Receive Inward')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewVoucherTransfer(st)}
                  className="flex-1 h-9 text-xs font-semibold justify-center"
                >
                  {t('Details')}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Stock Transfers Table (Desktop md+) */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaBarcode className="h-3 w-3 text-muted" />
                    <span>{t('Transfer No.')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaBuildingColumns className="h-3 w-3 text-primary" />
                    <span>{t('Origin & Destination Stores')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaBoxesStacked className="h-3 w-3 text-muted" />
                    <span>{t('Transferred Items')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaFileInvoiceDollar className="h-3 w-3 text-emerald-600" />
                    <span>{t('Valuation')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaClock className="h-3 w-3 text-muted" />
                    <span>{t('Urgency')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaCircleCheck className="h-3 w-3 text-muted" />
                    <span>{t('Status')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && !transfersPage ? (
                <PharmacyTableSkeleton columns={7} rows={6} />
              ) : transfers.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <PharmacyEmptyState
                      icon={<FlatTransferTruckIcon className="h-8 w-8" />}
                      title={t('No Stock Transfer Orders')}
                      subtitle={t('No inter-store replenishment orders match your current filters. Create a new STO to transfer stock between satellite dispensaries.')}
                      action={
                        <Button
                          onClick={() => setNewTransferModalOpen(true)}
                          size="sm"
                          className="h-8 text-xs font-semibold gap-1.5"
                        >
                          <FaPlus className="h-3 w-3" />
                          {t('Create Stock Transfer Order')}
                        </Button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                transfers.map((st) => (
                  <tr key={st.id} className="hover:bg-surface-muted/40 transition">
                    {/* Transfer Number */}
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-xs text-foreground">
                        {st.transferNumber}
                      </div>
                      <div className="text-[10px] text-muted">
                        {new Date(st.createdAt).toLocaleDateString()}
                      </div>
                    </td>

                    {/* Origin & Destination */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                        <span>{st.sourceStoreName}</span>
                        <FaArrowRight className="h-2.5 w-2.5 text-primary" />
                        <span className="text-primary">{st.destinationStoreName}</span>
                      </div>
                      <div className="text-[10px] text-muted font-bold mt-0.5">
                        {t('Type')}: <span className="text-foreground">{st.transferType}</span>
                      </div>
                    </td>

                    {/* Items */}
                    <td className="px-4 py-3">
                      <div className="space-y-0.5 text-xs">
                        <div className="font-extrabold text-foreground">
                          {st.totalItemsCount} {t('Medications')}
                        </div>
                        <div className="text-[10px] text-muted truncate max-w-xs">
                          {st.items.map((it) => it.itemName).join(', ')}
                        </div>
                      </div>
                    </td>

                    {/* Cost Valuation */}
                    <td className="px-4 py-3 text-xs font-extrabold text-emerald-600">
                      Rs. {st.totalTransferCost.toFixed(2)}
                    </td>

                    {/* Urgency */}
                    <td className="px-4 py-3">
                      {st.urgency === 'STAT_EMERGENCY' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-black text-red-900 border border-red-300">
                          {t('STAT')}
                        </span>
                      ) : st.urgency === 'URGENT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-900 border border-amber-300">
                          {t('URGENT')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[9px] font-bold text-muted border border-border">
                          {t('ROUTINE')}
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      {st.status === 'DISPATCHED_IN_TRANSIT' ? (
                        <Badge tone="warning" className="font-extrabold gap-1 text-[10px]">
                          <FaTruckFast className="h-2.5 w-2.5" /> IN TRANSIT
                        </Badge>
                      ) : st.status === 'RECEIVED' ? (
                        <Badge tone="success" className="font-extrabold gap-1 text-[10px]">
                          <FaCircleCheck className="h-2.5 w-2.5" /> RECEIVED
                        </Badge>
                      ) : (
                        <Badge tone="neutral" className="font-extrabold gap-1 text-[10px]">
                          <FaClock className="h-2.5 w-2.5" /> REQUESTED
                        </Badge>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Dispatch Button if REQUESTED */}
                        {st.status === 'REQUESTED' && (
                          <Button
                            size="sm"
                            onClick={() => setDispatchModalTransfer(st)}
                            className="h-7 px-2.5 text-xs font-semibold gap-1"
                          >
                            <FaTruckFast className="h-3 w-3" />
                            {t('Dispatch')}
                          </Button>
                        )}

                        {/* Inward Receive Button if IN_TRANSIT */}
                        {st.status === 'DISPATCHED_IN_TRANSIT' && (
                          <Button
                            size="sm"
                            onClick={() => setReceiveModalTransfer(st)}
                            className="h-7 px-2.5 text-xs font-semibold gap-1 bg-success text-success-foreground hover:bg-success/90"
                          >
                            <FaCircleCheck className="h-3 w-3" />
                            {t('Receive Inward')}
                          </Button>
                        )}

                        {/* View Transfer Voucher */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setViewVoucherTransfer(st)}
                          className="h-7 px-2 text-xs font-bold"
                          title={t('View and print stock transfer voucher')}
                        >
                          <FaPrint className="mr-1 h-3 w-3 text-muted" />
                          {t('Voucher')}
                        </Button>

                        {/* 5-Rights Labels for Transferred Consignment */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => prepareThermalLabels(st)}
                          className="h-7 px-2 text-xs font-bold text-amber-900 border-amber-300 bg-amber-50 hover:bg-amber-100"
                          title={t('Print thermal roll stickers for satellite racks')}
                        >
                          <FaTags className="h-3 w-3 text-amber-600" />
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

      {/* Modal 1: New Stock Transfer Requisition */}
      {newTransferModalOpen && (
        <Modal
          open={newTransferModalOpen}
          onClose={() => setNewTransferModalOpen(false)}
          title={t('New Stock Transfer Order (STO Requisition)')}
          size="2xl"
        >
          <form onSubmit={handleCreateTransfer} className="space-y-4">
            {/* Store Selection Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-border/80 bg-surface-muted/30 p-3">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Source Store (Issue From)')} *
                </label>
                <Select
                  size="sm"
                  value={String(newTransferForm.sourceStoreId)}
                  onChange={(e) => setNewTransferForm({ ...newTransferForm, sourceStoreId: Number(e.target.value) })}
                  options={stores.map((s: PharmacyStore) => ({
                    value: String(s.id),
                    label: `${s.storeName} (${s.storeCode})`,
                  }))}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Destination Satellite')} *
                </label>
                <Select
                  size="sm"
                  value={String(newTransferForm.destinationStoreId)}
                  onChange={(e) => setNewTransferForm({ ...newTransferForm, destinationStoreId: Number(e.target.value) })}
                  options={stores.map((s: PharmacyStore) => ({
                    value: String(s.id),
                    label: `${s.storeName} (${s.storeCode})`,
                  }))}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Transfer Purpose')}
                </label>
                <Select
                  size="sm"
                  value={newTransferForm.transferType}
                  onChange={(e) => setNewTransferForm({ ...newTransferForm, transferType: e.target.value as StockTransferType })}
                  options={[
                    { value: 'REPLENISHMENT', label: t('Regular Replenishment') },
                    { value: 'EMERGENCY_ISSUE', label: t('Emergency Stat Issue') },
                    { value: 'RETURN_TO_MAIN', label: t('Return to Central Store') },
                    { value: 'WARD_SUPPLY', label: t('Ward Cabinet Supply') },
                  ]}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Requested By')}
                </label>
                <Input
                  value={newTransferForm.requestedBy || ''}
                  onChange={(e) => setNewTransferForm({ ...newTransferForm, requestedBy: e.target.value })}
                  placeholder={t('e.g. Sub-Store In-Charge')}
                  className="h-8 text-xs font-bold"
                />
              </div>
            </div>

            {/* Transfer Items Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <FaPills className="h-3 w-3 text-primary" />
                  {t('Medications to Transfer')} ({newTransferForm.items.length})
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddItemRow}
                  className="h-7 text-xs font-bold gap-1"
                >
                  <FaPlus className="h-2.5 w-2.5" />
                  {t('Add Drug')}
                </Button>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {newTransferForm.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row items-start sm:items-center gap-2 rounded-xl border border-border/80 bg-surface p-2 shadow-sm"
                  >
                    <div className="flex-1 w-full">
                      <Combobox
                        size="sm"
                        clearable={false}
                        value={item.itemId ? String(item.itemId) : ''}
                        onChange={(val) => handleItemChange(idx, { itemId: Number(val) })}
                        placeholder={t('— Select Medicine from Formulary —')}
                        options={formularyItems.map((med: PharmacyItem) => ({
                          value: String(med.id),
                          label: med.name,
                          badge: med.dispensingUnit,
                          description: med.strength || undefined,
                        }))}
                      />
                    </div>

                    <div className="w-24">
                      <Input
                        type="number"
                        min="1"
                        value={item.requestedQty}
                        onChange={(e) => handleItemChange(idx, { requestedQty: Number(e.target.value) })}
                        placeholder={t('Qty')}
                        className="h-8 text-xs font-bold text-center"
                      />
                    </div>

                    <div className="flex-1 w-full">
                      <Input
                        value={item.remarks || ''}
                        onChange={(e) => handleItemChange(idx, { remarks: e.target.value })}
                        placeholder={t('Remarks / Indication')}
                        className="h-8 text-xs"
                      />
                    </div>

                    {newTransferForm.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(idx)}
                        className="p-1.5 text-muted hover:text-red-600 transition"
                      >
                        <FaXmark className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs font-bold text-foreground block mb-1">
                {t('Consignment Notes / Gate Pass Instructions')}
              </label>
              <Input
                value={newTransferForm.notes || ''}
                onChange={(e) => setNewTransferForm({ ...newTransferForm, notes: e.target.value })}
                placeholder={t('e.g. Urgent ICU restocking for night shift')}
                className="h-8 text-xs"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setNewTransferModalOpen(false)}
                className="h-8 text-xs font-bold"
              >
                {t('Cancel')}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs font-semibold gap-1.5"
              >
                <FaCheck className="h-3 w-3" />
                {t('Submit Stock Transfer Order')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal 2: Dispatch Transfer & FEFO Allocation */}
      {dispatchModalTransfer && (
        <Modal
          open={!!dispatchModalTransfer}
          onClose={() => setDispatchModalTransfer(null)}
          title={t('Dispatch Stock Transfer ({num})', { num: dispatchModalTransfer.transferNumber })}
          size="2xl"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-border/80 bg-surface-muted/30 p-3 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('From Store')}</span>
                <span className="font-extrabold text-foreground">{dispatchModalTransfer.sourceStoreName}</span>
              </div>
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('To Destination')}</span>
                <span className="font-extrabold text-primary">{dispatchModalTransfer.destinationStoreName}</span>
              </div>
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('Transfer Type')}</span>
                <span className="font-extrabold text-foreground">{dispatchModalTransfer.transferType}</span>
              </div>
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('Urgency')}</span>
                <span className="font-extrabold text-rose-600">{dispatchModalTransfer.urgency}</span>
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-foreground block">
                {t('Consignment Items (Will Deduct via FEFO from Warehouse Batches)')}
              </span>
              <div className="rounded-xl border border-border/80 divide-y divide-border/60 overflow-hidden">
                {dispatchModalTransfer.items.map((it) => (
                  <div key={it.id} className="p-3 flex items-center justify-between text-xs bg-surface">
                    <div>
                      <div className="font-extrabold text-foreground flex items-center gap-1.5">
                        <FaPills className="h-3 w-3 text-primary" />
                        <span>{it.itemName}</span>
                      </div>
                      <div className="text-[11px] text-muted">{it.genericName || '—'}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-foreground">
                        {it.requestedQty} Units
                      </div>
                      <div className="text-[10px] text-muted">
                        {t('Auto-allocating earliest expiry batches')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dispatcher Sign-off */}
            <div className="rounded-xl border border-border/80 bg-surface p-3 space-y-2">
              <label className="text-xs font-bold text-foreground block">
                {t('Dispatching Pharmacist Name')}
              </label>
              <Input
                value={dispatchPharmacist}
                onChange={(e) => setDispatchPharmacist(e.target.value)}
                placeholder={t('e.g. Central Warehouse Pharmacist')}
                className="h-8 text-xs font-bold"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                variant="secondary"
                onClick={() => setDispatchModalTransfer(null)}
                className="h-8 text-xs font-bold"
              >
                {t('Close')}
              </Button>
              <Button
                onClick={handleDispatch}
                disabled={isSubmitting}
                size="sm"
                className="h-8 text-xs font-semibold gap-1.5"
              >
                <FaTruckFast className="h-3 w-3" />
                {isSubmitting ? t('Dispatching...') : t('Confirm Dispatch (Issue Gate Pass)')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal 3: Receive Inward Consignment */}
      {receiveModalTransfer && (
        <Modal
          open={!!receiveModalTransfer}
          onClose={() => setReceiveModalTransfer(null)}
          title={t('Inward Stock Acceptance ({num})', { num: receiveModalTransfer.transferNumber })}
          size="md"
        >
          <div className="space-y-4">
            <p className="text-xs text-muted leading-relaxed">
              {t(
                'Acknowledge delivery of this stock consignment from {source} to {dest}. Physical inventory will be confirmed received.',
                {
                  source: receiveModalTransfer.sourceStoreName,
                  dest: receiveModalTransfer.destinationStoreName,
                }
              )}
            </p>

            <div>
              <label className="text-xs font-bold text-foreground block mb-1">
                {t('Receiving Staff Name')}
              </label>
              <Input
                value={receiveInCharge}
                onChange={(e) => setReceiveInCharge(e.target.value)}
                placeholder={t('e.g. Satellite Store In-Charge')}
                className="h-8 text-xs font-bold"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                variant="secondary"
                onClick={() => setReceiveModalTransfer(null)}
                className="h-8 text-xs font-bold"
              >
                {t('Cancel')}
              </Button>
              <Button
                onClick={handleReceive}
                disabled={isSubmitting}
                size="sm"
                className="h-8 text-xs font-semibold gap-1.5 bg-success text-success-foreground hover:bg-success/90"
              >
                <FaCircleCheck className="h-3 w-3" />
                {isSubmitting ? t('Confirming...') : t('Acknowledge & Accept Consignment')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal 4: Printable Transfer Voucher / Gate Pass */}
      {viewVoucherTransfer && (() => {
        const voucherContent = (
          <div className="rounded-xl border border-border/80 bg-white p-6 text-black shadow-card space-y-4 print:border-0 print:rounded-none print:shadow-none print:p-2">
              <div className="border-b border-black/20 pb-4 flex items-start justify-between">
                <div>
                  <PrintLetterhead variant="compact" className="border-b-0 pb-0" />
                  <p className="text-xs text-neutral-600 font-bold">Inter-Store Stock Transfer & Gate Pass Voucher</p>
                </div>
                <div className="text-right">
                  <div className="font-mono font-black text-sm">{viewVoucherTransfer.transferNumber}</div>
                  <div className="text-xs text-neutral-600">{new Date(viewVoucherTransfer.createdAt).toLocaleString()}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-black/10 p-2.5 bg-neutral-50">
                  <span className="block font-black text-neutral-500 uppercase text-[10px]">ISSUED FROM:</span>
                  <div className="font-extrabold text-sm">{viewVoucherTransfer.sourceStoreName}</div>
                  <div className="text-neutral-600">Dispatched By: {viewVoucherTransfer.dispatchedBy || 'Pending'}</div>
                </div>
                <div className="rounded-lg border border-black/10 p-2.5 bg-neutral-50">
                  <span className="block font-black text-neutral-500 uppercase text-[10px]">RECEIVING STORE:</span>
                  <div className="font-extrabold text-sm text-primary">{viewVoucherTransfer.destinationStoreName}</div>
                  <div className="text-neutral-600">Received By: {viewVoucherTransfer.receivedBy || 'In Transit'}</div>
                </div>
              </div>

              <table className="w-full text-left text-xs border border-black/20 divide-y divide-black/20">
                <thead className="bg-neutral-100 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-2">Item Name</th>
                    <th className="p-2">Batch</th>
                    <th className="p-2">Expiry</th>
                    <th className="p-2 text-right">Req. Qty</th>
                    <th className="p-2 text-right">Disp. Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {viewVoucherTransfer.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2 font-bold">{it.itemName}</td>
                      <td className="p-2 font-mono">{it.batchNumber || '—'}</td>
                      <td className="p-2">{it.expiryDate || '—'}</td>
                      <td className="p-2 text-right">{it.requestedQty}</td>
                      <td className="p-2 text-right font-black">{it.dispatchedQty || it.requestedQty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-3 gap-4 pt-8 text-center text-xs">
                <div>
                  <div className="border-t border-black/40 pt-1 font-bold">Requested By</div>
                  <div className="text-neutral-500 text-[10px]">{viewVoucherTransfer.requestedBy || 'Store In-Charge'}</div>
                </div>
                <div>
                  <div className="border-t border-black/40 pt-1 font-bold">Dispatched By</div>
                  <div className="text-neutral-500 text-[10px]">{viewVoucherTransfer.dispatchedBy || 'Warehouse Pharmacist'}</div>
                </div>
                <div>
                  <div className="border-t border-black/40 pt-1 font-bold">Received & Acknowledged</div>
                  <div className="text-neutral-500 text-[10px]">{viewVoucherTransfer.receivedBy || 'Satellite Staff'}</div>
                </div>
              </div>
          </div>
        );

        return (
          <>
            <Modal
              open={true}
              onClose={() => setViewVoucherTransfer(null)}
              title={t('Stock Transfer Order Voucher')}
              size="2xl"
            >
              <div className="space-y-4">
                {voucherContent}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
                  <Button
                    variant="secondary"
                    onClick={() => setViewVoucherTransfer(null)}
                    className="h-8 text-xs font-bold"
                  >
                    {t('Close')}
                  </Button>
                  <Button
                    onClick={printVoucher}
                    size="sm"
                    className="h-8 text-xs font-semibold gap-1.5"
                  >
                    <FaPrint className="h-3 w-3" />
                    {t('Print Transfer Voucher')}
                  </Button>
                </div>
              </div>
            </Modal>

            <PrintPortal>
              <div id="transfer-voucher-print" className="max-w-3xl mx-auto p-4">
                {voucherContent}
              </div>
            </PrintPortal>
          </>
        );
      })()}

      {/* Modal 5: Thermal Labels Modal */}
      {thermalLabelModalOpen && (
        <PharmacyThermalLabelModal
          open={thermalLabelModalOpen}
          onClose={() => setThermalLabelModalOpen(false)}
          defaultSize="100x50"
          initialItems={labelItems}
        />
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacyStockTransfersPage;
