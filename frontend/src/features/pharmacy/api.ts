import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  PharmacyItem,
  CreatePharmacyItemRequest,
  PharmacyBatch,
  PharmacyWholesaler,
  CreatePharmacyWholesalerRequest,
  PharmacyReseller,
  CreatePharmacyResellerRequest,
  PurchaseSummary,
  CreatePurchaseRequest,
  SaleReceipt,
  CreateDispenseRequest,
  PharmacyDashboardStats,
} from './types';

export const pharmacyApi = {
  stats: () => httpClient.get<PharmacyDashboardStats>('/pharmacy/stats').then((r) => r.data),

  items: {
    list: (params?: { query?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<PharmacyItem>>('/pharmacy/items', { params }).then((r) => r.data),
    get: (id: number) => httpClient.get<PharmacyItem>(`/pharmacy/items/${id}`).then((r) => r.data),
    create: (payload: CreatePharmacyItemRequest) =>
      httpClient.post<PharmacyItem>('/pharmacy/items', payload).then((r) => r.data),
    update: (id: number, payload: CreatePharmacyItemRequest) =>
      httpClient.put<PharmacyItem>(`/pharmacy/items/${id}`, payload).then((r) => r.data),
    delete: (id: number) => httpClient.delete(`/pharmacy/items/${id}`).then(() => undefined),
  },

  batches: {
    list: () => httpClient.get<PharmacyBatch[]>('/pharmacy/batches').then((r) => r.data),
    byItem: (itemId: number) => httpClient.get<PharmacyBatch[]>(`/pharmacy/batches/item/${itemId}`).then((r) => r.data),
    expiring: (days = 60) => httpClient.get<PharmacyBatch[]>('/pharmacy/batches/expiring', { params: { days } }).then((r) => r.data),
    expired: () => httpClient.get<PharmacyBatch[]>('/pharmacy/batches/expired').then((r) => r.data),
    discard: (id: number) => httpClient.post(`/pharmacy/batches/${id}/discard`).then(() => undefined),
  },

  wholesalers: {
    list: () => httpClient.get<PharmacyWholesaler[]>('/pharmacy/wholesalers').then((r) => r.data),
    create: (payload: CreatePharmacyWholesalerRequest) =>
      httpClient.post<PharmacyWholesaler>('/pharmacy/wholesalers', payload).then((r) => r.data),
    update: (id: number, payload: CreatePharmacyWholesalerRequest) =>
      httpClient.put<PharmacyWholesaler>(`/pharmacy/wholesalers/${id}`, payload).then((r) => r.data),
    delete: (id: number) => httpClient.delete(`/pharmacy/wholesalers/${id}`).then(() => undefined),
  },

  resellers: {
    list: () => httpClient.get<PharmacyReseller[]>('/pharmacy/resellers').then((r) => r.data),
    create: (payload: CreatePharmacyResellerRequest) =>
      httpClient.post<PharmacyReseller>('/pharmacy/resellers', payload).then((r) => r.data),
    update: (id: number, payload: CreatePharmacyResellerRequest) =>
      httpClient.put<PharmacyReseller>(`/pharmacy/resellers/${id}`, payload).then((r) => r.data),
    delete: (id: number) => httpClient.delete(`/pharmacy/resellers/${id}`).then(() => undefined),
  },

  purchases: {
    list: (params?: { page?: number; size?: number }) =>
      httpClient.get<PageResponse<PurchaseSummary>>('/pharmacy/purchases', { params }).then((r) => r.data),
    create: (payload: CreatePurchaseRequest) =>
      httpClient.post<PurchaseSummary>('/pharmacy/purchases', payload).then((r) => r.data),
    pay: (
      id: number,
      payload: {
        amount: number;
        tdsAmount?: number;
        paymentMethod: string;
        paymentReference?: string;
        notes?: string;
      },
    ) => httpClient.post<PurchaseSummary>(`/pharmacy/purchases/${id}/pay`, payload).then((r) => r.data),
  },

  dispense: {
    listSales: (params?: { search?: string; unpaidOnly?: boolean; page?: number; size?: number }) =>
      httpClient.get<PageResponse<SaleReceipt>>('/pharmacy/sales', { params }).then((r) => r.data),
    salesByPatient: (patientId: number) =>
      httpClient.get<SaleReceipt[]>(`/pharmacy/sales/by-patient/${patientId}`).then((r) => r.data),
    collectPayment: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<SaleReceipt>(`/pharmacy/sales/${id}/collect-payment`, payload).then((r) => r.data),
    getSale: (id: number) => httpClient.get<SaleReceipt>(`/pharmacy/sales/${id}`).then((r) => r.data),
    getByInvoice: (invoiceNumber: string) =>
      httpClient.get<SaleReceipt>(`/pharmacy/sales/by-invoice`, { params: { invoiceNumber } }).then((r) => r.data),
    checkout: (payload: CreateDispenseRequest) =>
      httpClient.post<SaleReceipt>('/pharmacy/dispense', payload).then((r) => r.data),
  },

  returns: {
    createSaleReturn: (payload: import('./types').CreateSaleReturnRequest) =>
      httpClient.post<import('./types').SaleReturn>('/pharmacy/returns/sales', payload).then((r) => r.data),
    listSaleReturns: (params?: { page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').SaleReturn>>('/pharmacy/returns/sales', { params }).then((r) => r.data),
    createSupplierReturn: (payload: import('./types').CreateSupplierReturnRequest) =>
      httpClient.post<import('./types').SupplierReturn>('/pharmacy/returns/suppliers', payload).then((r) => r.data),
    listSupplierReturns: (params?: { page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').SupplierReturn>>('/pharmacy/returns/suppliers', { params }).then((r) => r.data),
  },

  narcotics: {
    list: (params?: { query?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').NarcoticLog>>('/pharmacy/narcotics/logs', { params }).then((r) => r.data),
    record: (payload: import('./types').RecordNarcoticLogRequest) =>
      httpClient.post<import('./types').NarcoticLog>('/pharmacy/narcotics/logs', payload).then((r) => r.data),
  },

  prescriptions: {
    list: (params?: { query?: string; status?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').Prescription>>('/pharmacy/prescriptions', { params }).then((r) => r.data),
    getByNumber: (number: string) =>
      httpClient.get<import('./types').Prescription>(`/pharmacy/prescriptions/${encodeURIComponent(number)}`).then((r) => r.data),
    getPendingByPatient: (patientId: number) =>
      httpClient.get<import('./types').Prescription[]>(`/pharmacy/prescriptions/patient/${patientId}`).then((r) => r.data),
    getAllByPatient: (patientId: number) =>
      httpClient.get<import('./types').Prescription[]>(`/pharmacy/prescriptions/by-patient/${patientId}`).then((r) => r.data),
    create: (payload: import('./types').CreatePrescriptionRequest) =>
      httpClient.post<import('./types').Prescription>('/pharmacy/prescriptions', payload).then((r) => r.data),
    markDispensed: (number: string) =>
      httpClient.post<import('./types').Prescription>(`/pharmacy/prescriptions/${encodeURIComponent(number)}/dispensed`).then((r) => r.data),
  },

  safety: {
    check: (payload: { itemIds: number[]; patientId?: number }) =>
      httpClient.post<import('./types').DrugSafetyCheckResponse>('/pharmacy/safety/check', payload).then((r) => r.data),
    interactions: () =>
      httpClient.get<import('./types').DrugInteractionRule[]>('/pharmacy/safety/interactions').then((r) => r.data),
  },

  refills: {
    list: (params?: { query?: string; status?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').RefillSchedule>>('/pharmacy/refills', { params }).then((r) => r.data),
    stats: () =>
      httpClient.get<import('./types').RefillStats>('/pharmacy/refills/stats').then((r) => r.data),
    create: (payload: import('./types').CreateRefillScheduleRequest) =>
      httpClient.post<import('./types').RefillSchedule>('/pharmacy/refills', payload).then((r) => r.data),
    sendReminder: (id: number) =>
      httpClient.post<import('./types').RefillSchedule>(`/pharmacy/refills/${id}/send-reminder`).then((r) => r.data),
    markRefilled: (id: number) =>
      httpClient.post<import('./types').RefillSchedule>(`/pharmacy/refills/${id}/refilled`).then((r) => r.data),
  },

  reorder: {
    recommendations: (params?: { urgency?: string; wholesalerId?: number; query?: string }) =>
      httpClient.get<import('./types').ReorderRecommendation[]>('/pharmacy/reorder/recommendations', { params }).then((r) => r.data),
    summary: () =>
      httpClient.get<import('./types').ReorderIntelligenceSummary>('/pharmacy/reorder/summary').then((r) => r.data),
  },

  purchaseOrders: {
    list: (params?: { status?: string; wholesalerId?: number; query?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').PurchaseOrder>>('/pharmacy/purchase-orders', { params }).then((r) => r.data),
    get: (id: number) =>
      httpClient.get<import('./types').PurchaseOrder>(`/pharmacy/purchase-orders/${id}`).then((r) => r.data),
    create: (payload: import('./types').CreatePurchaseOrderRequest) =>
      httpClient.post<import('./types').PurchaseOrder>('/pharmacy/purchase-orders', payload).then((r) => r.data),
    updateStatus: (id: number, status: string) =>
      httpClient.patch<import('./types').PurchaseOrder>(`/pharmacy/purchase-orders/${id}/status`, null, { params: { status } }).then((r) => r.data),
  },

  wardIndents: {
    list: (params?: { status?: string; wardName?: string; urgency?: string; query?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').WardIndent>>('/pharmacy/ward-indents', { params }).then((r) => r.data),
    get: (id: number) =>
      httpClient.get<import('./types').WardIndent>(`/pharmacy/ward-indents/${id}`).then((r) => r.data),
    create: (payload: import('./types').CreateWardIndentRequest) =>
      httpClient.post<import('./types').WardIndent>('/pharmacy/ward-indents', payload).then((r) => r.data),
    fulfill: (id: number, payload?: import('./types').FulfillWardIndentRequest) =>
      httpClient.post<import('./types').WardIndent>(`/pharmacy/ward-indents/${id}/fulfill`, payload || {}).then((r) => r.data),
    cancel: (id: number, reason?: string) =>
      httpClient.post<import('./types').WardIndent>(`/pharmacy/ward-indents/${id}/cancel`, null, { params: { reason } }).then((r) => r.data),
    summary: () =>
      httpClient.get<import('./types').WardIndentSummary>('/pharmacy/ward-indents/summary').then((r) => r.data),
  },

  stores: {
    list: () =>
      httpClient.get<import('./types').PharmacyStore[]>('/pharmacy/stores').then((r) => r.data),
  },

  stockTransfers: {
    list: (params?: { status?: string; sourceStoreId?: number; destStoreId?: number; query?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<import('./types').StockTransfer>>('/pharmacy/stock-transfers', { params }).then((r) => r.data),
    get: (id: number) =>
      httpClient.get<import('./types').StockTransfer>(`/pharmacy/stock-transfers/${id}`).then((r) => r.data),
    create: (payload: import('./types').CreateStockTransferRequest) =>
      httpClient.post<import('./types').StockTransfer>('/pharmacy/stock-transfers', payload).then((r) => r.data),
    dispatch: (id: number, payload?: import('./types').DispatchStockTransferRequest) =>
      httpClient.post<import('./types').StockTransfer>(`/pharmacy/stock-transfers/${id}/dispatch`, payload || {}).then((r) => r.data),
    receive: (id: number, payload?: import('./types').ReceiveStockTransferRequest) =>
      httpClient.post<import('./types').StockTransfer>(`/pharmacy/stock-transfers/${id}/receive`, payload || {}).then((r) => r.data),
    summary: () =>
      httpClient.get<import('./types').StockTransferSummary>('/pharmacy/stock-transfers/summary').then((r) => r.data),
  },
};
