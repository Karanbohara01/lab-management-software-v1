import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  BatchQcStatus,
  ColdChainLog,
  CostPerTestRow,
  CycleCountRecord,
  InventoryItemDetail,
  InventoryItemListItem,
  InventoryRequisition,
  InventorySummary,
  InventoryValuationReport,
  ItemCategory,
  LotQueueRow,
  PurchaseOrderDetail,
  PurchaseOrderListItem,
  PurchaseOrderStatus,
  RequisitionPriority,
  RequisitionStatus,
  StockTransaction,
  StorageCondition,
  Supplier,
  TestBom,
} from './types';

export const suppliersApi = {
  list: (params: { query?: string; activeOnly?: boolean; page?: number; size?: number }) =>
    httpClient.get<PageResponse<Supplier>>('/suppliers', { params }).then((r) => r.data),
  active: () => httpClient.get<Supplier[]>('/suppliers/active').then((r) => r.data),
  create: (payload: Partial<Supplier> & { name: string }) =>
    httpClient.post<Supplier>('/suppliers', payload).then((r) => r.data),
  update: (id: number, payload: Partial<Supplier> & { name: string }) =>
    httpClient.put<Supplier>(`/suppliers/${id}`, payload).then((r) => r.data),
  setActive: (id: number, value: boolean) =>
    httpClient.patch(`/suppliers/${id}/active`, null, { params: { value } }).then(() => undefined),
};

export interface ItemQuery {
  query?: string;
  category?: ItemCategory;
  departmentId?: number;
  activeOnly?: boolean;
  page?: number;
  size?: number;
}

export const inventoryApi = {
  list: (params: ItemQuery) =>
    httpClient.get<PageResponse<InventoryItemListItem>>('/inventory/items', { params }).then((r) => r.data),
  summary: () => httpClient.get<InventorySummary>('/inventory/summary').then((r) => r.data),
  get: (id: number) => httpClient.get<InventoryItemDetail>(`/inventory/items/${id}`).then((r) => r.data),
  transactions: (id: number, page = 0) =>
    httpClient
      .get<PageResponse<StockTransaction>>(`/inventory/items/${id}/transactions`, { params: { page, size: 30 } })
      .then((r) => r.data),
  create: (payload: unknown) => httpClient.post<InventoryItemDetail>('/inventory/items', payload).then((r) => r.data),
  update: (id: number, payload: unknown) =>
    httpClient.put<InventoryItemDetail>(`/inventory/items/${id}`, payload).then((r) => r.data),
  setActive: (id: number, value: boolean) =>
    httpClient.patch<InventoryItemDetail>(`/inventory/items/${id}/active`, null, { params: { value } }).then((r) => r.data),
  receive: (id: number, payload: unknown) =>
    httpClient.post<InventoryItemDetail>(`/inventory/items/${id}/receive`, payload).then((r) => r.data),
  issue: (id: number, payload: { quantity: number; reason: string; reference?: string }) =>
    httpClient.post<InventoryItemDetail>(`/inventory/items/${id}/issue`, payload).then((r) => r.data),
  adjustBatch: (batchId: number, payload: { newQuantity: number; reason: string }) =>
    httpClient.post<InventoryItemDetail>(`/inventory/batches/${batchId}/adjust`, payload).then((r) => r.data),
  discardBatch: (batchId: number, reason: string) =>
    httpClient.post<InventoryItemDetail>(`/inventory/batches/${batchId}/discard`, { reason }).then((r) => r.data),
  verifyLotQc: (batchId: number, payload: { status: BatchQcStatus; qcNotes?: string }) =>
    httpClient.post<InventoryItemDetail>(`/inventory/batches/${batchId}/qc-verify`, payload).then((r) => r.data),
  markVialOpened: (batchId: number, payload?: { openedDate?: string; stabilityDays?: number }) =>
    httpClient.post<InventoryItemDetail>(`/inventory/batches/${batchId}/open-vial`, payload ?? {}).then((r) => r.data),

  // Enterprise ISO 15189 endpoints
  listLots: (filter = 'ATTENTION') =>
    httpClient.get<LotQueueRow[]>('/inventory/lots', { params: { filter } }).then((r) => r.data),
  valuation: () => httpClient.get<InventoryValuationReport>('/inventory/analytics/valuation').then((r) => r.data),
  costPerTest: () => httpClient.get<CostPerTestRow[]>('/inventory/analytics/cost-per-test').then((r) => r.data),

  listBom: (params?: { testId?: number; itemId?: number }) =>
    httpClient.get<TestBom[]>('/inventory/bom', { params }).then((r) => r.data),
  upsertBom: (payload: {
    labTestId: number;
    inventoryItemId: number;
    quantityPerTest: number;
    autoDeductOnVerify: boolean;
    notes?: string;
  }) => httpClient.post<TestBom>('/inventory/bom', payload).then((r) => r.data),
  deleteBom: (id: number) => httpClient.delete(`/inventory/bom/${id}`).then(() => undefined),

  listRequisitions: (status?: RequisitionStatus) =>
    httpClient.get<InventoryRequisition[]>('/inventory/requisitions', { params: { status } }).then((r) => r.data),
  createRequisition: (payload: {
    departmentId?: number;
    branchId?: number;
    inventoryItemId: number;
    requestedQty: number;
    priority?: RequisitionPriority;
    purpose?: string;
  }) => httpClient.post<InventoryRequisition>('/inventory/requisitions', payload).then((r) => r.data),
  issueRequisition: (id: number, payload?: { issueQty?: number; reviewNote?: string }) =>
    httpClient.post<InventoryRequisition>(`/inventory/requisitions/${id}/issue`, payload ?? {}).then((r) => r.data),
  rejectRequisition: (id: number, reviewNote?: string) =>
    httpClient.post<InventoryRequisition>(`/inventory/requisitions/${id}/reject`, { reviewNote }).then((r) => r.data),

  listColdChain: () => httpClient.get<ColdChainLog[]>('/inventory/cold-chain').then((r) => r.data),
  logColdChain: (payload: {
    equipmentName: string;
    storageCondition: StorageCondition;
    minTempC: number;
    maxTempC: number;
    recordedTempC: number;
    correctiveAction?: string;
  }) => httpClient.post<ColdChainLog>('/inventory/cold-chain', payload).then((r) => r.data),

  listCycleCounts: () => httpClient.get<CycleCountRecord[]>('/inventory/cycle-counts').then((r) => r.data),
  recordCycleCount: (payload: { batchId: number; countedQty: number; reason: string }) =>
    httpClient.post<CycleCountRecord>('/inventory/cycle-counts', payload).then((r) => r.data),
};

export const purchaseOrdersApi = {
  list: (params: { status?: PurchaseOrderStatus; query?: string; page?: number; size?: number }) =>
    httpClient.get<PageResponse<PurchaseOrderListItem>>('/purchase-orders', { params }).then((r) => r.data),
  get: (id: number) => httpClient.get<PurchaseOrderDetail>(`/purchase-orders/${id}`).then((r) => r.data),
  create: (payload: unknown) => httpClient.post<PurchaseOrderDetail>('/purchase-orders', payload).then((r) => r.data),
  autoGenerateLowStock: (fallbackSupplierId?: number) =>
    httpClient
      .post<PurchaseOrderDetail[]>('/purchase-orders/auto-generate-low-stock', { fallbackSupplierId })
      .then((r) => r.data),
  update: (id: number, payload: unknown) =>
    httpClient.put<PurchaseOrderDetail>(`/purchase-orders/${id}`, payload).then((r) => r.data),
  submit: (id: number) => httpClient.post<PurchaseOrderDetail>(`/purchase-orders/${id}/submit`).then((r) => r.data),
  receive: (id: number, payload: unknown) =>
    httpClient.post<PurchaseOrderDetail>(`/purchase-orders/${id}/receive`, payload).then((r) => r.data),
  cancel: (id: number, reason: string) =>
    httpClient.post<PurchaseOrderDetail>(`/purchase-orders/${id}/cancel`, { reason }).then((r) => r.data),
};
