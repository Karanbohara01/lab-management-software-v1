import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FlaskConical,
  PackagePlus,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
  Trash2,
} from 'lucide-react';
import { ImportBomCsvModal } from './ImportBomCsvModal';
import { ReceiveGoodsModal } from './ReceiveGoodsModal';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { exportCsv } from '@/lib/exportData';
import { ApiError } from '@/types/api';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { departmentsApi } from '@/features/departments/api';
import { branchesApi } from '@/features/branches/api';
import { testCatalogApi } from '@/features/catalog/api';
import { formatDate } from '@/features/patients/format';
import { useT, tOpts } from '@/i18n';
import { inventoryApi, purchaseOrdersApi, suppliersApi } from './api';
import { ItemFormModal, OpenVialModal, VerifyLotQcModal } from './InventoryModals';
import {
  CATEGORY_LABEL,
  STOCK_STATUS_LABEL,
  STOCK_STATUS_TONE,
  STORAGE_LABEL,
  type ColdChainLog,
  type CostPerTestRow,
  type CycleCountRecord,
  type InventoryItemListItem,
  type InventoryRequisition,
  type InventoryValuationReport,
  type ItemCategory,
  type LotQueueRow,
  type RequisitionPriority,
  type StorageCondition,
  type TestBom,
  type ConsumptionShortfall,
} from './types';

type InvTab = 'catalog' | 'lots' | 'bom' | 'requisitions' | 'coldchain' | 'audit';

const PAGE_SIZE = 20;
const PARAMS = { q: '', category: '', page: 1 };

export function InventoryPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.INVENTORY_WRITE);

  const [activeTab, setActiveTab] = useState<InvTab>('catalog');
  const [modalOpen, setModalOpen] = useState(false);
  const [receiveGoodsOpen, setReceiveGoodsOpen] = useState(false);

  // Auto-PO modal
  const [autoPoOpen, setAutoPoOpen] = useState(false);
  const [fallbackSupId, setFallbackSupId] = useState('');
  const [autoPoBusy, setAutoPoBusy] = useState(false);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));

  const summary = useQuery(() => inventoryApi.summary(), []);
  const valuation = useQuery<InventoryValuationReport>(() => inventoryApi.valuation(), []);
  const suppliers = useQuery(() => suppliersApi.active(), [autoPoOpen]);
  const departments = useQuery(() => departmentsApi.list(true), []);
  const branches = useQuery(() => branchesApi.list(true), []);

  const { data, loading, error, refetch } = useQuery(
    () =>
      inventoryApi.list({
        query: params.q || undefined,
        category: (params.category || undefined) as ItemCategory | undefined,
        activeOnly: true,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.q, params.category, params.page],
    { cacheKey: `inventory:${params.q}:${params.category}:${params.page}` },
  );

  // Tab 2: Lots queue
  const [lotFilter, setLotFilter] = useState('ATTENTION');
  const [lots, setLots] = useState<LotQueueRow[]>([]);
  const [verifyLot, setVerifyLot] = useState<LotQueueRow | null>(null);
  const [openLot, setOpenLot] = useState<LotQueueRow | null>(null);

  // Tab 3: BOM & CPT
  const [boms, setBoms] = useState<TestBom[]>([]);
  const [cptRows, setCptRows] = useState<CostPerTestRow[]>([]);
  const [bomModalOpen, setBomModalOpen] = useState(false);
  const [bomTestIds, setBomTestIds] = useState<string[]>([]);
  const [bomDeptFilter, setBomDeptFilter] = useState('');
  const [bomItemId, setBomItemId] = useState('');
  const [bomQty, setBomQty] = useState('1');
  const [bomAutoDeduct, setBomAutoDeduct] = useState(true);
  const [bomNotes, setBomNotes] = useState('');
  const [bomSaving, setBomSaving] = useState(false);
  const [catalogTests, setCatalogTests] = useState<{ id: number; code: string; name: string; departmentName?: string | null }[]>([]);
  const [allItems, setAllItems] = useState<InventoryItemListItem[]>([]);
  const [bomImportOpen, setBomImportOpen] = useState(false);
  const [shortfalls, setShortfalls] = useState<ConsumptionShortfall[]>([]);

  // Tab 4: Requisitions
  const [requisitions, setRequisitions] = useState<InventoryRequisition[]>([]);
  // Two destructive clicks that used to fire straight off an icon with no prompt and no `try`:
  // deleting a reagent BOM rule (which stops the auto-deduction behind a test's stock and its
  // cost-per-test line) and rejecting a department's requisition.
  const [deleteBomTarget, setDeleteBomTarget] = useState<TestBom | null>(null);
  const [rejectReqTarget, setRejectReqTarget] = useState<InventoryRequisition | null>(null);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqItemId, setReqItemId] = useState('');
  const [reqDeptId, setReqDeptId] = useState('');
  const [reqBranchId, setReqBranchId] = useState('');
  const [reqQty, setReqQty] = useState('1');
  const [reqPriority, setReqPriority] = useState<RequisitionPriority>('ROUTINE');
  const [reqPurpose, setReqPurpose] = useState('');

  // Tab 5: Cold-chain
  const [coldLogs, setColdLogs] = useState<ColdChainLog[]>([]);
  const [ccModalOpen, setCcModalOpen] = useState(false);
  const [ccEquip, setCcEquip] = useState('Biochemistry Fridge #1');
  const [ccStorage, setCcStorage] = useState<StorageCondition>('COLD_2_8');
  const [ccMin, setCcMin] = useState('2');
  const [ccMax, setCcMax] = useState('8');
  const [ccRecorded, setCcRecorded] = useState('4.5');
  const [ccAction, setCcAction] = useState('');

  // Tab 6: Cycle Counts
  const [cycleCounts, setCycleCounts] = useState<CycleCountRecord[]>([]);
  const [ccountModalOpen, setCcountModalOpen] = useState(false);
  const [ccountBatchId, setCcountBatchId] = useState('');
  const [ccountQty, setCcountQty] = useState('');
  const [ccountReason, setCcountReason] = useState('Monthly physical stock verification');
  const [allActiveLots, setAllActiveLots] = useState<LotQueueRow[]>([]);

  const loadLots = useCallback(async () => {
    try {
      setLots(await inventoryApi.listLots(lotFilter));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load lot queue');
    }
  }, [lotFilter, toast]);

  const loadBomAndCpt = useCallback(async () => {
    try {
      const [b, c, testsAll, itemsAll, shorts] = await Promise.all([
        inventoryApi.listBom(),
        inventoryApi.costPerTest(),
        testCatalogApi.listAll({ activeOnly: true }),
        inventoryApi.listAll({ activeOnly: true }),
        inventoryApi.listShortfalls(7),
      ]);
      setBoms(b);
      setCptRows(c);
      // Profiles are left out: ordering one expands it into member tests, and it is those that
      // get a result, so a recipe on the profile would never deduct. The server refuses them too.
      setCatalogTests(
        testsAll
          .filter((x) => x.type !== 'PROFILE')
          .map((x) => ({ id: x.id, code: x.code, name: x.name, departmentName: x.departmentName })),
      );
      setAllItems(itemsAll);
      setShortfalls(shorts);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load BOM & CPT analytics');
    }
  }, [toast]);

  const loadRequisitions = useCallback(async () => {
    try {
      const [reqs, itemsAll] = await Promise.all([
        inventoryApi.listRequisitions(),
        inventoryApi.listAll({ activeOnly: true }),
      ]);
      setRequisitions(reqs);
      setAllItems(itemsAll);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load requisitions');
    }
  }, [toast]);

  const loadColdChain = useCallback(async () => {
    try {
      setColdLogs(await inventoryApi.listColdChain());
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load cold-chain logs');
    }
  }, [toast]);

  const loadCycleCounts = useCallback(async () => {
    try {
      const [cc, lotList] = await Promise.all([
        inventoryApi.listCycleCounts(),
        inventoryApi.listLots('ALL'),
      ]);
      setCycleCounts(cc);
      setAllActiveLots(lotList);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load cycle count history');
    }
  }, [toast]);

  useEffect(() => {
    if (activeTab === 'lots') void loadLots();
    if (activeTab === 'bom') void loadBomAndCpt();
    if (activeTab === 'requisitions') void loadRequisitions();
    if (activeTab === 'coldchain') void loadColdChain();
    if (activeTab === 'audit') void loadCycleCounts();
  }, [activeTab, loadLots, loadBomAndCpt, loadRequisitions, loadColdChain, loadCycleCounts]);

  const refreshAllCore = () => {
    refetch();
    summary.refetch();
    valuation.refetch();
  };

  const handleAutoPo = async () => {
    setAutoPoBusy(true);
    try {
      const pos = await purchaseOrdersApi.autoGenerateLowStock(
        fallbackSupId ? Number(fallbackSupId) : undefined,
      );
      toast.success(`Auto-generated ${pos.length} draft replenishment PO(s)`);
      setAutoPoOpen(false);
      const first = pos[0];
      if (pos.length === 1 && first) navigate(`/app/purchase-orders/${first.id}`);
      else navigate('/app/purchase-orders');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Auto-PO failed');
    } finally {
      setAutoPoBusy(false);
    }
  };

  const handleExportValuationCsv = () => {
    const rows = data?.content ?? [];
    if (rows.length === 0) return;
    exportCsv(
      rows.map((r) => ({ ...r })),
      [
        { key: 'code', header: 'Code' },
        { key: 'name', header: 'Item Name' },
        { key: 'category', header: 'Category' },
        { key: 'storageCondition', header: 'Storage' },
        { key: 'quantityOnHand', header: 'Usable Qty' },
        { key: 'quarantinedQuantity', header: 'Quarantined Qty' },
        { key: 'expiredQuantity', header: 'Expired Qty' },
        { key: 'unit', header: 'Unit' },
        { key: 'latestUnitCost', header: 'Latest Unit Cost' },
        { key: 'stockValuation', header: 'Usable Stock Value (NPR)' },
        { key: 'status', header: 'Status' },
      ],
      `lab-inventory-valuation-${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  const alertCount = (summary.data?.alerts ?? []).length;
  const val = valuation.data;

  const columns: Column<InventoryItemListItem>[] = [
    {
      key: 'code',
      header: t('Code'),
      cell: (i) => (
        <div>
          <span className="font-mono text-xs font-semibold">{i.code}</span>
          {i.requiresLotQc && (
            <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">Lot QC Gate</div>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      header: t('Item'),
      cell: (i) => (
        <div>
          <div className="font-medium text-foreground">{i.name}</div>
          <div className="text-[11px] text-muted">
            {t(CATEGORY_LABEL[i.category])}
            {i.manufacturer ? ` · ${i.manufacturer}` : ''}
            {i.analyzerName ? ` · ${i.analyzerName}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'storage',
      header: 'Storage',
      cell: (i) => (
        <span className="text-xs text-muted whitespace-nowrap">{STORAGE_LABEL[i.storageCondition]}</span>
      ),
      hideOnMobile: true,
    },
    {
      key: 'stock',
      header: 'Usable / Q / Exp',
      cell: (i) => (
        <div className="tabular-nums">
          <span className="font-semibold text-foreground">
            {i.quantityOnHand} {i.unit}
          </span>
          {i.minimumStock > 0 && <span className="ml-1 text-[11px] text-muted">/ min {i.minimumStock}</span>}
          {(i.quarantinedQuantity > 0 || i.expiredQuantity > 0) && (
            <div className="text-[10px]">
              {i.quarantinedQuantity > 0 && <span className="text-amber-600 mr-1.5">Q: {i.quarantinedQuantity}</span>}
              {i.expiredQuantity > 0 && <span className="text-rose-600">Exp: {i.expiredQuantity}</span>}
            </div>
          )}
        </div>
      ),
      className: 'text-right',
    },
    {
      key: 'val',
      header: 'Stock Value',
      cell: (i) => <span className="font-medium tabular-nums">{i.stockValuation > 0 ? formatMoney(i.stockValuation) : '—'}</span>,
      className: 'text-right',
      hideOnMobile: true,
    },
    {
      key: 'status',
      header: t('Status'),
      cell: (i) => <Badge tone={STOCK_STATUS_TONE[i.status]}>{t(STOCK_STATUS_LABEL[i.status])}</Badge>,
    },
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="operations"
        active="inventory"
        title="Lab Inventory & Reagent Control (ISO 15189)"
        description="Safe FEFO batch control, lot QC quarantine, open-vial stability, test BOM auto-consumption, cold-chain logs & GL valuation."
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setAutoPoOpen(true)}>
                <Sparkles className="h-4 w-4" aria-hidden /> Auto-PO Low Stock
              </Button>
              <Button onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden /> {t('New item')}
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Enterprise KPI Strip */}
      {val && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Card>
            <CardBody className="p-3.5">
              <div className="text-[11px] font-semibold text-muted">Usable Stock Value</div>
              <div className="mt-0.5 text-lg font-bold text-primary tabular-nums">{formatMoney(val.totalUsableValue)}</div>
              <div className="text-[11px] text-muted">{val.totalActiveItems} active items</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-3.5">
              <div className="text-[11px] font-semibold text-muted">Lot QC Quarantine</div>
              <div className={`mt-0.5 text-lg font-bold tabular-nums ${val.quarantinedBatchCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {val.quarantinedBatchCount} lots
              </div>
              <div className="text-[11px] text-muted">{formatMoney(val.quarantinedValue)} held</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-3.5">
              <div className="text-[11px] font-semibold text-muted">Expired (Blocked)</div>
              <div className={`mt-0.5 text-lg font-bold tabular-nums ${val.expiredBatchCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {val.expiredBatchCount} lots
              </div>
              <div className="text-[11px] text-muted">{formatMoney(val.expiredAtRiskValue)} at risk</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-3.5">
              <div className="text-[11px] font-semibold text-muted">30d Reagent COGS</div>
              <div className="mt-0.5 text-lg font-bold text-indigo-600 tabular-nums">{formatMoney(val.consumptionCost30d)}</div>
              <div className="text-[11px] text-muted">Wastage: {formatMoney(val.wastageCost30d)}</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-3.5">
              <div className="text-[11px] font-semibold text-muted">Cold-Chain Breaches (7d)</div>
              <div className={`mt-0.5 text-lg font-bold tabular-nums ${val.coldChainBreaches7d > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {val.coldChainBreaches7d}
              </div>
              <div className="text-[11px] text-muted">2–8°C / -20°C compliance</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-3.5">
              <div className="text-[11px] font-semibold text-muted">Pending Requisitions</div>
              <div className="mt-0.5 text-lg font-bold text-sky-600 tabular-nums">{val.pendingRequisitionCount}</div>
              <div className="text-[11px] text-muted">Expiring soon: {val.expiringSoonBatchCount} lots</div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* 6-Tab Workspace Bar */}
      <div className="mb-4 flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { key: 'catalog', label: 'Stock Catalog & Valuation', icon: Boxes },
            { key: 'lots', label: 'Lot QC & Open-Vial Queue', icon: ShieldCheck },
            { key: 'bom', label: 'Test BOM & Cost-Per-Test', icon: FlaskConical },
            { key: 'requisitions', label: 'Dept / Branch Requisitions', icon: Send },
            { key: 'coldchain', label: 'Cold-Chain Temp Logs', icon: ThermometerSnowflake },
            { key: 'audit', label: 'Cycle Count & Audit', icon: ClipboardCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ════════════════ TAB 1: STOCK CATALOG & VALUATION ════════════════ */}
      {activeTab === 'catalog' && (
        <>
          {alertCount > 0 && (
            <Card className="mb-4 border-warning/40">
              <CardBody>
                <div className="flex items-center gap-2 text-sm">
                  <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />
                  <span className="font-medium text-foreground">{t('{count} item(s) need attention', { count: alertCount })}</span>
                </div>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {(summary.data?.alerts ?? []).slice(0, 12).map((a) => (
                    <li key={a.id}>
                      <button
                        onClick={() => navigate(`/app/inventory/${a.id}`)}
                        className="rounded-full border border-border px-2 py-0.5 text-xs hover:bg-surface-muted"
                      >
                        {a.code} · {t(STOCK_STATUS_LABEL[a.status])}
                      </button>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          <Card>
            <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-1">
                <div className="sm:max-w-xs sm:flex-1">
                  <SearchInput
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Search by name or code')}
                  />
                </div>
                <div className="sm:w-48">
                  <Select
                    options={[
                      { value: '', label: t('All categories') },
                      ...tOpts(Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))),
                    ]}
                    value={params.category}
                    onChange={(e) => set({ category: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                {canWrite && (
                  <Button size="sm" onClick={() => setReceiveGoodsOpen(true)}>
                    <PackagePlus className="h-3.5 w-3.5" /> {t('Receive bill')}
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={handleExportValuationCsv}>
                  <Download className="h-3.5 w-3.5" /> Valuation CSV
                </Button>
              </div>
            </div>

            {loading && !data ? (
              <TableSkeleton columns={columns.length} />
            ) : error ? (
              <ErrorState message={error} onRetry={refetch} />
            ) : data && data.content.length === 0 ? (
              <EmptyState
                title={t('No items')}
                message={params.q || params.category ? t('Adjust the filters.') : t('Add your first inventory item.')}
                action={canWrite && !params.q && !params.category ? <Button onClick={() => setModalOpen(true)}>{t('New item')}</Button> : undefined}
              />
            ) : (
              data && (
                <>
                  <DataTable
                    columns={columns}
                    rows={data.content}
                    rowKey={(i) => i.id}
                    rowHref={(i) => `/app/inventory/${i.id}`}
                    onRowClick={(i) => navigate(`/app/inventory/${i.id}`)}
                  />
                  <Pagination
                    page={data.page}
                    totalPages={data.totalPages}
                    totalElements={data.totalElements}
                    onPageChange={(p) => set({ page: p + 1 })}
                  />
                </>
              )
            )}
          </Card>
        </>
      )}

      {/* ════════════════ TAB 2: LOT QC & OPEN-VIAL QUEUE ════════════════ */}
      {activeTab === 'lots' && (
        <Card>
          <CardHeader
            title="ISO 15189 Lot QC, Open-Vial Stability & Expiry Queue"
            description="Quarantined & expired lots are automatically blocked from patient testing FEFO until verified or discarded."
            action={
              <select
                value={lotFilter}
                onChange={(e) => setLotFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="ATTENTION">Needs Attention (QC / Expired / Expiring / Opened)</option>
                <option value="QUARANTINE">Pending Lot QC Only</option>
                <option value="EXPIRED">Expired Lots Only</option>
                <option value="EXPIRING">Expiring Soon Only</option>
                <option value="OPENED">Opened Vials Only</option>
                <option value="ALL">All Active Lots</option>
              </select>
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-muted/50 uppercase text-muted">
                <tr>
                  <th className="px-4 py-2 text-left">Item &amp; Lot</th>
                  <th className="px-3 py-2 text-left">Storage / Location</th>
                  <th className="px-3 py-2 text-center">QC Status</th>
                  <th className="px-3 py-2 text-left">Opened / Effective Expiry</th>
                  <th className="px-3 py-2 text-right">Remaining / Value</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {lots.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">No lots match this filter.</td>
                  </tr>
                ) : (
                  lots.map((l) => (
                    <tr key={l.batchId} className="hover:bg-surface-muted/20">
                      <td className="px-4 py-2.5">
                        <button onClick={() => navigate(`/app/inventory/${l.itemId}`)} className="font-semibold text-primary hover:underline text-left">
                          {l.itemName} ({l.itemCode})
                        </button>
                        <div className="font-mono text-[11px] text-muted">Lot: {l.batchNumber}{l.supplierName ? ` · ${l.supplierName}` : ''}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{STORAGE_LABEL[l.storageCondition]}</div>
                        <div className="text-[11px] text-muted">{l.storageLocation || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge tone={l.qcStatus === 'RELEASED' ? 'success' : l.qcStatus === 'QUARANTINE' ? 'warning' : 'danger'}>
                          {l.qcStatus}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className={l.expired ? 'font-bold text-rose-600' : l.expiringSoon ? 'font-semibold text-amber-600' : ''}>
                          {l.effectiveExpiryDate ? formatDate(l.effectiveExpiryDate) : 'No expiry'}
                          {l.expired && ' (EXPIRED)'}
                        </div>
                        {l.openedDate && <div className="text-[10px] text-indigo-600">Opened {formatDate(l.openedDate)}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="font-semibold">{l.remainingQuantity} {l.unit}</div>
                        <div className="text-[10px] text-muted">{formatMoney(l.remainingValue)}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                        {canWrite && l.qcStatus === 'QUARANTINE' && (
                          <Button size="sm" onClick={() => setVerifyLot(l)}>Verify QC</Button>
                        )}
                        {canWrite && !l.openedDate && !l.expired && l.qcStatus === 'RELEASED' && (
                          <Button size="sm" variant="secondary" onClick={() => setOpenLot(l)}>Open Vial</Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* ════════════════ TAB 3: TEST BOM & COST-PER-TEST ════════════════ */}
      {activeTab === 'bom' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Test-to-Reagent BOM Rules"
              description="Auto-deducts usable FEFO stock & posts COGS GL when clinical results are verified"
              action={
                canWrite && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setBomImportOpen(true)}>
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Import CSV
                    </Button>
                    <Button size="sm" onClick={() => setBomModalOpen(true)}>
                      <Plus className="h-3.5 w-3.5" /> Add Reagent Rule
                    </Button>
                  </div>
                )
              }
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/50 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Lab Test</th>
                    <th className="px-3 py-2 text-left">Reagent / Consumable</th>
                    <th className="px-3 py-2 text-right">Qty / Test</th>
                    <th className="px-3 py-2 text-right">Est. Cost</th>
                    {canWrite && <th className="px-3 py-2 text-right" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {boms.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted">
                        No reagent recipes mapped yet. Add one rule at a time, or use Import CSV
                        &mdash; its worksheet lists every test so a whole catalogue can be mapped in a
                        spreadsheet.
                      </td>
                    </tr>
                  ) : (
                    boms.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-foreground">{b.testName}</div>
                          <div className="font-mono text-[10px] text-muted">{b.testCode}</div>
                        </td>
                        <td className="px-3 py-2">
                          <div>{b.itemName}</div>
                          <div className="text-[10px] text-muted">
                            {b.itemCode} · {b.autoDeductOnVerify ? 'Auto-deduct ON' : 'Manual only'}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">{b.quantityPerTest} {b.unit}</td>
                        <td className="px-3 py-2 text-right">{formatMoney(b.estimatedLineCost)}</td>
                        {canWrite && (
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setDeleteBomTarget(b)}
                              title={`Remove ${b.itemName} from ${b.testName}`}
                              aria-label={`Remove ${b.itemName} from ${b.testName}`}
                              className="text-muted hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" aria-hidden />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Cost-Per-Test (CPT) & Gross Margin Analytics"
              description="Calculated live from mapped reagent BOMs × latest batch unit costs vs Test tariff"
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/50 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Test</th>
                    <th className="px-3 py-2 text-right">Tariff</th>
                    <th className="px-3 py-2 text-right">Reagent CPT</th>
                    <th className="px-3 py-2 text-right">Gross Margin</th>
                    <th className="px-3 py-2 text-right">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {cptRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted">Map reagent BOM rules to see live test margins.</td>
                    </tr>
                  ) : (
                    cptRows.map((c) => (
                      <tr key={c.labTestId}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-foreground">{c.testName}</div>
                          <div className="text-[10px] text-muted">{c.testCode} · {c.reagentCount} item(s)</div>
                        </td>
                        <td className="px-3 py-2 text-right">{formatMoney(c.testPrice)}</td>
                        <td className="px-3 py-2 text-right text-amber-600 font-medium">{formatMoney(c.reagentCostPerTest)}</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-600">{formatMoney(c.grossMargin)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{c.marginPercent}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardBody>
          </Card>

          {/* Spans both columns: this is the operational counterpart to never blocking a
              verification. Letting the result through is right, but without somewhere to see what
              could not be taken off the shelf it quietly becomes under-reported consumption. */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader
                title="Reagent Shortfalls (last 7 days)"
                description="Verified tests whose recipe could not be fully taken from usable stock — the result was signed out regardless"
              />
              <CardBody className="p-0 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/50 uppercase text-muted">
                    <tr>
                      <th className="px-4 py-2 text-left">When</th>
                      <th className="px-3 py-2 text-left">Accession / Test</th>
                      <th className="px-3 py-2 text-left">Reagent</th>
                      <th className="px-3 py-2 text-right">Needed / Taken</th>
                      <th className="px-3 py-2 text-right">Short by</th>
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {shortfalls.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-muted">
                          No shortfalls in the last 7 days — every verified test took its full recipe
                          from stock.
                        </td>
                      </tr>
                    ) : (
                      shortfalls.map((sf) => (
                        <tr key={sf.id}>
                          <td className="px-4 py-2 text-muted">
                            {new Date(sf.consumedAt).toLocaleString()}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-mono text-[10px] text-muted">
                              {sf.accessionNumber ?? '—'}
                            </div>
                            <div className="font-semibold text-foreground">{sf.testCode ?? '—'}</div>
                          </td>
                          <td className="px-3 py-2">
                            <div>{sf.itemName}</div>
                            <div className="font-mono text-[10px] text-muted">{sf.itemCode}</div>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {sf.requested} / {sf.issued} {sf.unit}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-danger">
                            {sf.shortfall} {sf.unit}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <Badge tone={sf.status === 'UNAVAILABLE' ? 'danger' : 'warning'}>
                              {sf.status === 'UNAVAILABLE' ? 'None taken' : 'Partial'}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {/* ════════════════ TAB 4: DEPT / BRANCH REQUISITIONS ════════════════ */}
      {activeTab === 'requisitions' && (
        <Card>
          <CardHeader
            title="Department & Collection Branch Stock Requisitions"
            description="Request reagents/consumables from Central Store; approving issues usable FEFO stock and posts COGS"
            action={
              <Button size="sm" onClick={() => setReqModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Requisition
              </Button>
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-muted/50 uppercase text-muted">
                <tr>
                  <th className="px-4 py-2 text-left">Req # / Priority</th>
                  <th className="px-3 py-2 text-left">Target Dept / Branch</th>
                  <th className="px-3 py-2 text-left">Item &amp; Purpose</th>
                  <th className="px-3 py-2 text-right">Requested / Issued</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {requisitions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">No internal stock requisitions yet.</td>
                  </tr>
                ) : (
                  requisitions.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-semibold">{r.reqNumber}</div>
                        <Badge tone={r.priority === 'URGENT' ? 'danger' : 'neutral'}>{r.priority}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium">{r.departmentName || 'General Lab'}</div>
                        {r.branchName && <div className="text-[11px] text-primary">Branch: {r.branchName}</div>}
                        <div className="text-[10px] text-muted">by {r.requestedBy}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-foreground">{r.itemName} ({r.itemCode})</div>
                        {r.purpose && <div className="text-muted">{r.purpose}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="font-semibold">{r.requestedQty} {r.unit}</div>
                        {r.issuedQty > 0 && <div className="text-emerald-600">Issued: {r.issuedQty}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge tone={r.status === 'ISSUED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                        {canWrite && r.status === 'PENDING' && (
                          <>
                            <Button
                              size="sm"
                              onClick={async () => {
                                try {
                                  await inventoryApi.issueRequisition(r.id);
                                  toast.success(`Issued ${r.reqNumber} via safe FEFO & posted GL`);
                                  void loadRequisitions();
                                  refreshAllCore();
                                } catch (err) {
                                  toast.error(err instanceof ApiError ? err.message : 'Issue failed');
                                }
                              }}
                            >
                              Issue FEFO
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setRejectReqTarget(r)}>
                              Reject
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* ════════════════ TAB 5: ISO 15189 COLD-CHAIN TEMP LOGS ════════════════ */}
      {activeTab === 'coldchain' && (
        <Card>
          <CardHeader
            title="ISO 15189 Cold-Chain Refrigerator & Freezer Temperature Log"
            description="Mandatory daily temperature verification for 2–8°C reagent fridges & -20°C freezers; excursions require documented corrective action"
            action={
              canWrite && (
                <Button size="sm" onClick={() => setCcModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Log Temperature Reading
                </Button>
              )
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-muted/50 uppercase text-muted">
                <tr>
                  <th className="px-4 py-2 text-left">Equipment / Storage</th>
                  <th className="px-3 py-2 text-right">Allowed Range</th>
                  <th className="px-3 py-2 text-right">Recorded °C</th>
                  <th className="px-3 py-2 text-center">Compliance</th>
                  <th className="px-3 py-2 text-left">Corrective Action</th>
                  <th className="px-4 py-2 text-right">Recorded By / Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {coldLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">No temperature readings logged yet.</td>
                  </tr>
                ) : (
                  coldLogs.map((c) => (
                    <tr key={c.id} className={!c.inRange ? 'bg-rose-500/5' : ''}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-foreground">{c.equipmentName}</div>
                        <div className="text-[10px] text-muted">{STORAGE_LABEL[c.storageCondition]}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">{c.minTempC}°C to {c.maxTempC}°C</td>
                      <td className={`px-3 py-2.5 text-right font-bold ${c.inRange ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {c.recordedTempC}°C
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge tone={c.inRange ? 'success' : 'danger'}>
                          {c.inRange ? 'IN RANGE' : 'EXCURSION'}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-muted">{c.correctiveAction || '—'}</td>
                      <td className="px-4 py-2.5 text-right text-muted">
                        <div>{c.recordedBy}</div>
                        <div className="text-[10px]">{new Date(c.recordedAt).toLocaleString()}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* ════════════════ TAB 6: PHYSICAL CYCLE COUNT & AUDIT ════════════════ */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader
            title="Physical Stock Audit & Cycle Count Reconciliation"
            description="Record physical shelf counts against system batch balances and audit variances"
            action={
              canWrite && (
                <Button size="sm" onClick={() => setCcountModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Record Physical Count
                </Button>
              )
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-muted/50 uppercase text-muted">
                <tr>
                  <th className="px-4 py-2 text-left">Audit # / Date</th>
                  <th className="px-3 py-2 text-left">Item &amp; Batch</th>
                  <th className="px-3 py-2 text-right">System Qty</th>
                  <th className="px-3 py-2 text-right">Counted Qty</th>
                  <th className="px-3 py-2 text-right">Variance / Cost</th>
                  <th className="px-4 py-2 text-left">Reason / Auditor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {cycleCounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">No physical cycle counts recorded yet.</td>
                  </tr>
                ) : (
                  cycleCounts.map((cc) => (
                    <tr key={cc.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-semibold">{cc.auditNumber}</div>
                        <div className="text-[10px] text-muted">{cc.auditDate}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-foreground">{cc.itemName} ({cc.itemCode})</div>
                        <div className="font-mono text-[10px] text-muted">Lot: {cc.batchNumber}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">{cc.systemQty} {cc.unit}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{cc.countedQty} {cc.unit}</td>
                      <td className={`px-3 py-2.5 text-right font-bold ${cc.varianceQty < 0 ? 'text-rose-600' : cc.varianceQty > 0 ? 'text-emerald-600' : 'text-muted'}`}>
                        {cc.varianceQty > 0 ? '+' : ''}{cc.varianceQty}
                        {cc.varianceCost !== 0 && <div className="text-[10px]">{formatMoney(cc.varianceCost)}</div>}
                      </td>
                      <td className="px-4 py-2.5">
                        <div>{cc.reason || '—'}</div>
                        <div className="text-[10px] text-muted">by {cc.countedBy}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* ════════════════ MODALS ════════════════ */}

      <ItemFormModal open={modalOpen} onClose={() => setModalOpen(false)} item={null} onSaved={refreshAllCore} />
      <ReceiveGoodsModal open={receiveGoodsOpen} onClose={() => setReceiveGoodsOpen(false)} onDone={refreshAllCore} />

      <VerifyLotQcModal
        batchId={verifyLot?.batchId ?? null}
        batchNumber={verifyLot?.batchNumber ?? ''}
        itemName={verifyLot?.itemName ?? ''}
        onClose={() => setVerifyLot(null)}
        onDone={() => {
          void loadLots();
          refreshAllCore();
        }}
      />

      <OpenVialModal
        batchId={openLot?.batchId ?? null}
        batchNumber={openLot?.batchNumber ?? ''}
        defaultStabilityDays={30}
        onClose={() => setOpenLot(null)}
        onDone={() => {
          void loadLots();
          refreshAllCore();
        }}
      />

      {/* Auto-PO Modal */}
      <Modal
        open={autoPoOpen}
        onClose={() => setAutoPoOpen(false)}
        title="Auto-Generate Low-Stock Purchase Orders"
        description="Creates Draft POs grouped by Preferred Supplier for every item below minimum usable stock."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAutoPoOpen(false)} disabled={autoPoBusy}>Cancel</Button>
            <Button onClick={handleAutoPo} loading={autoPoBusy}>Generate POs</Button>
          </>
        }
      >
        <Select
          label="Fallback Supplier (for items without a Preferred Supplier)"
          value={fallbackSupId}
          onChange={(e) => setFallbackSupId(e.target.value)}
          options={[
            { value: '', label: 'Only items with Preferred Supplier' },
            ...(suppliers.data ?? []).map((s) => ({ value: String(s.id), label: s.name })),
          ]}
        />
      </Modal>

      {/* Add BOM Rule Modal */}
      <ImportBomCsvModal
        open={bomImportOpen}
        onClose={() => setBomImportOpen(false)}
        onImported={() => void loadBomAndCpt()}
      />

      <Modal
        open={bomModalOpen}
        onClose={() => setBomModalOpen(false)}
        title="Map Lab Tests → Reagent Consumption (BOM)"
        description="Select a reagent and assign one or more lab tests — usable FEFO stock is deducted automatically on verification."
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs text-muted">
              {bomTestIds.length === 0
                ? 'No tests selected yet'
                : `${bomTestIds.length} test${bomTestIds.length === 1 ? '' : 's'} selected`}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setBomModalOpen(false)}>Cancel</Button>
              <Button
                loading={bomSaving}
                disabled={bomTestIds.length === 0 || !bomItemId}
                onClick={async () => {
                  if (bomTestIds.length === 0 || !bomItemId) {
                    toast.error('Select at least one Lab Test and a Reagent/Consumable');
                    return;
                  }
                  setBomSaving(true);
                  try {
                    for (const tid of bomTestIds) {
                      await inventoryApi.upsertBom({
                        labTestId: Number(tid),
                        inventoryItemId: Number(bomItemId),
                        quantityPerTest: Number(bomQty) || 1,
                        autoDeductOnVerify: bomAutoDeduct,
                        notes: bomNotes.trim() || undefined,
                      });
                    }
                    toast.success(
                      bomTestIds.length === 1
                        ? 'Reagent BOM rule saved'
                        : `Reagent BOM rule saved for ${bomTestIds.length} tests`,
                    );
                    setBomTestIds([]);
                    setBomModalOpen(false);
                    void loadBomAndCpt();
                  } catch (err) {
                    toast.error(err instanceof ApiError ? err.message : 'Failed to save BOM');
                  } finally {
                    setBomSaving(false);
                  }
                }}
              >
                {bomTestIds.length > 1 ? `Save BOM Rules (${bomTestIds.length})` : 'Save BOM Rule'}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Section 1: Reagent & Consumption */}
          <div className="rounded-lg border border-border bg-surface-muted/20 p-3.5 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              1. Reagent / Consumable &amp; Usage
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr,160px]">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Reagent / Kit / Tube *</label>
                <Combobox
                  value={bomItemId}
                  onChange={setBomItemId}
                  placeholder={`Search inventory item (${allItems.length})…`}
                  options={allItems.map((i) => ({
                    value: String(i.id),
                    label: i.name,
                    badge: i.code,
                    description: `${i.quantityOnHand} ${i.unit} usable · Unit: ${i.unit}`,
                  }))}
                />
              </div>
              <Input label="Qty Per Test *" type="number" step="0.001" min="0.0001" value={bomQty} onChange={(e) => setBomQty(e.target.value)} />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground">
              <input type="checkbox" checked={bomAutoDeduct} onChange={(e) => setBomAutoDeduct(e.target.checked)} className="h-4 w-4 accent-primary" />
              Auto-deduct from usable FEFO stock when test result is verified
            </label>
          </div>

          {/* Section 2: Lab Tests (Department Filter + Multi-select) */}
          <div className="rounded-lg border border-border bg-surface-muted/20 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                2. Lab Tests Mapped to This Reagent
              </div>
              {bomTestIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBomTestIds([])}
                  className="text-xs font-medium text-danger hover:underline"
                >
                  Clear all ({bomTestIds.length})
                </button>
              )}
            </div>
            {(() => {
              const deptNames = Array.from(
                new Set(catalogTests.map((x) => x.departmentName).filter((d): d is string => Boolean(d))),
              ).sort((a, b) => a.localeCompare(b));
              const filteredTests = bomDeptFilter
                ? catalogTests.filter((x) => x.departmentName === bomDeptFilter)
                : catalogTests;
              const remainingInFilter = filteredTests.filter((x) => !bomTestIds.includes(String(x.id)));
              return (
                <div className="space-y-2.5">
                  {deptNames.length > 0 && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-[200px] flex-1">
                        <label className="mb-1 block text-xs font-medium text-foreground">Filter by Department</label>
                        <select
                          value={bomDeptFilter}
                          onChange={(e) => setBomDeptFilter(e.target.value)}
                          className="w-full rounded-md border border-input bg-surface px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                        >
                          <option value="">All departments ({catalogTests.length})</option>
                          {deptNames.map((d) => (
                            <option key={d} value={d}>
                              {d} ({catalogTests.filter((x) => x.departmentName === d).length})
                            </option>
                          ))}
                        </select>
                      </div>
                      {bomDeptFilter && remainingInFilter.length > 0 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setBomTestIds((prev) => [
                              ...prev,
                              ...remainingInFilter.map((x) => String(x.id)).filter((id) => !prev.includes(id)),
                            ])
                          }
                        >
                          + Add all in {bomDeptFilter} ({remainingInFilter.length})
                        </Button>
                      )}
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Search &amp; Add Lab Tests *
                    </label>
                    <Combobox
                      value=""
                      onChange={(val) => {
                        if (!val) return;
                        setBomTestIds((prev) => (prev.includes(val) ? prev : [...prev, val]));
                      }}
                      placeholder={bomDeptFilter ? `Search tests in ${bomDeptFilter}…` : 'Search and add CBC, LFT, TSH…'}
                      options={remainingInFilter.map((x) => ({
                        value: String(x.id),
                        label: x.name,
                        badge: x.code,
                        description: x.departmentName ?? undefined,
                      }))}
                    />
                  </div>
                  {bomTestIds.length > 0 ? (
                    <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-md border border-border bg-surface p-2">
                      {bomTestIds.map((tid) => {
                        const test = catalogTests.find((x) => String(x.id) === tid);
                        return (
                          <span
                            key={tid}
                            className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-foreground"
                          >
                            <span>{test ? `${test.name} (${test.code})` : `#${tid}`}</span>
                            <button
                              type="button"
                              onClick={() => setBomTestIds((prev) => prev.filter((id) => id !== tid))}
                              className="ml-0.5 rounded-full px-1 text-muted hover:bg-primary/20 hover:text-foreground"
                              aria-label="Remove test"
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed border-border bg-surface px-3 py-2 text-center text-xs text-muted">
                      Select a department and click <strong>+ Add all</strong>, or search individual tests above.
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <Input label="Notes (optional)" placeholder="e.g. Standard Biochemistry kit lot consumption" value={bomNotes} onChange={(e) => setBomNotes(e.target.value)} />
        </div>
      </Modal>

      {/* New Stock Requisition Modal */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title="New Department / Branch Stock Requisition"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReqModalOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!reqItemId) {
                  toast.error('Select an item');
                  return;
                }
                try {
                  await inventoryApi.createRequisition({
                    inventoryItemId: Number(reqItemId),
                    departmentId: reqDeptId ? Number(reqDeptId) : undefined,
                    branchId: reqBranchId ? Number(reqBranchId) : undefined,
                    requestedQty: Number(reqQty) || 1,
                    priority: reqPriority,
                    purpose: reqPurpose.trim() || undefined,
                  });
                  toast.success('Stock requisition submitted');
                  setReqModalOpen(false);
                  setReqPurpose('');
                  void loadRequisitions();
                  valuation.refetch();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Failed to submit requisition');
                }
              }}
            >
              Submit Requisition
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">Inventory Item *</label>
            <Combobox
              value={reqItemId}
              onChange={setReqItemId}
              placeholder="Search reagent or consumable…"
              options={allItems.map((i) => ({
                value: String(i.id),
                label: i.name,
                badge: i.code,
                description: `Usable: ${i.quantityOnHand} ${i.unit}`,
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Department"
              value={reqDeptId}
              onChange={(e) => setReqDeptId(e.target.value)}
              options={[{ value: '', label: 'General Lab' }, ...(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name }))]}
            />
            <Select
              label="Collection Branch"
              value={reqBranchId}
              onChange={(e) => setReqBranchId(e.target.value)}
              options={[{ value: '', label: 'Main Lab (HQ)' }, ...(branches.data ?? []).map((b) => ({ value: String(b.id), label: b.name }))]}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Requested Quantity *" type="number" step="any" min="0.01" value={reqQty} onChange={(e) => setReqQty(e.target.value)} />
            <Select
              label="Priority"
              value={reqPriority}
              onChange={(e) => setReqPriority(e.target.value as RequisitionPriority)}
              options={[
                { value: 'ROUTINE', label: 'Routine' },
                { value: 'URGENT', label: 'Urgent / STAT' },
              ]}
            />
          </div>
          <Input label="Purpose / Bench Note" value={reqPurpose} onChange={(e) => setReqPurpose(e.target.value)} />
        </div>
      </Modal>

      {/* Log Cold-Chain Temp Modal */}
      <Modal
        open={ccModalOpen}
        onClose={() => setCcModalOpen(false)}
        title="Log Refrigerator / Freezer Temperature"
        description="ISO 15189 Cold-Chain Monitoring — excursions outside range require a corrective action."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCcModalOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                try {
                  await inventoryApi.logColdChain({
                    equipmentName: ccEquip.trim(),
                    storageCondition: ccStorage,
                    minTempC: Number(ccMin),
                    maxTempC: Number(ccMax),
                    recordedTempC: Number(ccRecorded),
                    correctiveAction: ccAction.trim() || undefined,
                  });
                  toast.success('Cold-chain reading logged');
                  setCcModalOpen(false);
                  setCcAction('');
                  void loadColdChain();
                  valuation.refetch();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Failed to log temperature');
                }
              }}
            >
              Save Reading
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Equipment / Fridge Name *" value={ccEquip} onChange={(e) => setCcEquip(e.target.value)} />
            <Select
              label="Storage Preset"
              value={ccStorage}
              onChange={(e) => {
                const v = e.target.value as StorageCondition;
                setCcStorage(v);
                if (v === 'COLD_2_8') { setCcMin('2'); setCcMax('8'); }
                else if (v === 'FREEZER_MINUS_20') { setCcMin('-25'); setCcMax('-15'); }
                else if (v === 'DEEP_FREEZER_MINUS_80') { setCcMin('-85'); setCcMax('-70'); }
                else { setCcMin('15'); setCcMax('25'); }
              }}
              options={Object.entries(STORAGE_LABEL).map(([value, label]) => ({ value, label }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Min Limit (°C)" type="number" step="0.1" value={ccMin} onChange={(e) => setCcMin(e.target.value)} />
            <Input label="Max Limit (°C)" type="number" step="0.1" value={ccMax} onChange={(e) => setCcMax(e.target.value)} />
            <Input label="Recorded (°C) *" type="number" step="0.1" value={ccRecorded} onChange={(e) => setCcRecorded(e.target.value)} />
          </div>
          {(Number(ccRecorded) < Number(ccMin) || Number(ccRecorded) > Number(ccMax)) && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Temperature excursion detected! Document corrective action below before saving.
            </div>
          )}
          <Input
            label="Corrective Action (Required if out of range)"
            placeholder="e.g. Moved reagents to backup fridge #2, called biomedical tech"
            value={ccAction}
            onChange={(e) => setCcAction(e.target.value)}
          />
        </div>
      </Modal>

      {/* Record Physical Cycle Count Modal */}
      <Modal
        open={ccountModalOpen}
        onClose={() => setCcountModalOpen(false)}
        title="Record Physical Batch Count"
        description="Compares physical shelf count against system remaining qty and posts adjustment variance."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCcountModalOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!ccountBatchId || ccountQty === '') {
                  toast.error('Select a lot and enter counted quantity');
                  return;
                }
                try {
                  await inventoryApi.recordCycleCount({
                    batchId: Number(ccountBatchId),
                    countedQty: Number(ccountQty),
                    reason: ccountReason.trim() || 'Physical audit',
                  });
                  toast.success('Cycle count variance recorded & reconciled');
                  setCcountModalOpen(false);
                  void loadCycleCounts();
                  refreshAllCore();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Cycle count failed');
                }
              }}
            >
              Post Count &amp; Reconcile
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">Select Lot / Batch *</label>
            <Combobox
              value={ccountBatchId}
              onChange={(val) => {
                setCcountBatchId(val);
                const found = allActiveLots.find((x) => String(x.batchId) === val);
                if (found) setCcountQty(String(found.remainingQuantity));
              }}
              placeholder="Search item or lot number…"
              options={allActiveLots.map((l) => ({
                value: String(l.batchId),
                label: `${l.itemName} — Lot ${l.batchNumber}`,
                badge: l.itemCode,
                description: `System qty: ${l.remainingQuantity} ${l.unit}`,
              }))}
            />
          </div>
          <Input label="Physical Counted Quantity *" type="number" step="any" min="0" value={ccountQty} onChange={(e) => setCcountQty(e.target.value)} />
          <Input label="Audit Reason *" value={ccountReason} onChange={(e) => setCcountReason(e.target.value)} />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteBomTarget}
        onClose={() => setDeleteBomTarget(null)}
        onConfirm={async () => {
          if (!deleteBomTarget) return;
          try {
            await inventoryApi.deleteBom(deleteBomTarget.id);
            toast.success('BOM rule removed');
            void loadBomAndCpt();
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Failed to remove the BOM rule');
            // Rethrown so the dialog stays open with the message rather than closing as though the
            // rule had gone. Without a `try` at all, a failed delete said nothing and the row just
            // stayed put, which read as the click not having registered.
            throw err;
          }
        }}
        title="Remove this reagent rule?"
        message={
          deleteBomTarget
            ? `${deleteBomTarget.itemName} (${deleteBomTarget.quantityPerTest} ${deleteBomTarget.unit} per test) will no longer be consumed by ${deleteBomTarget.testName}. ${
                deleteBomTarget.autoDeductOnVerify
                  ? 'Auto-deduction on verify stops for this reagent'
                  : 'This reagent leaves the recipe'
              }, and the test drops out of its cost-per-test and gross-margin figures.`
            : ''
        }
        confirmLabel="Remove rule"
        tone="danger"
      />

      <ConfirmDialog
        open={!!rejectReqTarget}
        onClose={() => setRejectReqTarget(null)}
        onConfirm={async (note) => {
          if (!rejectReqTarget) return;
          try {
            // The note used to be the hard-coded, uneditable string 'Rejected by store'; the API
            // has always taken a real review note and the requesting department reads it.
            await inventoryApi.rejectRequisition(rejectReqTarget.id, note || undefined);
            toast.success(`Rejected ${rejectReqTarget.reqNumber}`);
            void loadRequisitions();
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Failed to reject the requisition');
            throw err;
          }
        }}
        title="Reject this requisition?"
        message={
          rejectReqTarget
            ? `${rejectReqTarget.reqNumber} — ${rejectReqTarget.requestedQty} ${rejectReqTarget.unit} of ${rejectReqTarget.itemName} for ${rejectReqTarget.departmentName ?? rejectReqTarget.branchName ?? 'the requester'}. They will have to raise a new requisition if the stock is still needed.`
            : ''
        }
        confirmLabel="Reject requisition"
        tone="danger"
        reason="required"
      />
    </>
  );
}
