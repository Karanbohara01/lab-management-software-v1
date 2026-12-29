import { httpClient } from '@/api/client';
import type { DiscountType } from '@/features/orders/types';
import type { InvoiceDetail, PaymentMethod } from './types';

export interface CounterCatalogItem {
  key: string;
  sourceId: number | null;
  category: 'OPD' | 'PROCEDURE' | 'LAB' | 'RADIOLOGY' | string;
  code: string;
  name: string;
  subtitle: string | null;
  price: number;
}

export interface QuickBillLinePayload {
  sourceId?: number;
  code: string;
  name: string;
  category?: string;
  unitPrice: number;
  quantity: number;
  lineDiscount?: number;
}

export interface SplitPaymentTenderPayload {
  amount: number;
  method: PaymentMethod;
  reference?: string;
  note?: string;
}

export interface QuickBillPayload {
  patientId: number;
  sourceModule?: string;
  counterName?: string;
  discountType?: DiscountType;
  discountValue?: number;
  taxRate?: number;
  buyerPan?: string;
  notes?: string;
  lines: QuickBillLinePayload[];
  payments?: SplitPaymentTenderPayload[];
}

export type PendingDueKind =
  | 'LAB_ORDER'
  | 'OPD_PROCEDURE'
  | 'RADIOLOGY_ORDER'
  | 'OPD_VISIT'
  | 'DENTAL_VISIT'
  | 'DENTAL_TREATMENT'
  | 'DERM_VISIT'
  | 'DERM_SESSION'
  | 'DERM_HAIR_TRANSPLANT'
  | 'PHYSIO_VISIT'
  | 'PHYSIO_SESSION'
  | 'PHYSIO_PLAN'
  | 'PHARMACY_SALE'
  | 'PHARMACY_RX'
  | 'IPD_ADMISSION'
  | 'INVOICE';

export interface LabOrderLineItem {
  id: number;
  testId: number | null;
  testCode: string;
  testName: string;
  quantity: number;
  unitPrice: number;
  lineDiscount: number;
  lineTotal: number;
}

export interface PendingDueItem {
  kind: PendingDueKind | string;
  id: number;
  refNumber: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  department: string;
  description: string;
  doctorName: string | null;
  orderStatus: string | null;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  createdAt: string | null;
}

export interface SettleItemsPayload {
  items: { kind: string; id: number }[];
  payments: SplitPaymentTenderPayload[];
  discountType?: DiscountType;
  discountValue?: number;
  discountReason?: string;
  buyerPan?: string;
  notes?: string;
}

export interface SettledItemResult {
  kind: string;
  id: number;
  refNumber: string;
  department: string;
  description: string;
  discountApplied: number;
  amountCollected: number;
  invoiceId: number | null;
  invoiceNumber: string | null;
}

export interface SettleItemsResponse {
  receiptNumber: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  labName: string | null;
  labAddress: string | null;
  labPhone: string | null;
  labPan: string | null;
  totalDiscount: number;
  totalCollected: number;
  payments: SplitPaymentTenderPayload[];
  settledItems: SettledItemResult[];
  invoices: InvoiceDetail[];
}

export interface CounterDashboardStats {
  todayTotalCollected: number;
  todayCash: number;
  todayDigital: number;
  todayCard: number;
  todayRefunds: number;
  pendingDuesCount: number;
  pendingDuesTotal: number;
  todayBillsCount: number;
}

export interface CashierShiftSummary {
  id: number;
  counterName: string;
  cashierUsername: string;
  cashierName: string;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt: string | null;
  openingFloat: number;
  totalCashCollected: number;
  totalCardCollected: number;
  totalWalletCollected: number;
  totalBankCollected: number;
  totalChequeCollected: number;
  totalCollected: number;
  totalRefunds: number;
  netCollected: number;
  expectedCash: number;
  countedCash: number | null;
  cashVariance: number | null;
  transactionCount: number;
  denominationJson: string | null;
  closingNotes: string | null;
}

export const billingCounterApi = {
  catalog: (params?: { category?: string; query?: string }) =>
    httpClient.get<CounterCatalogItem[]>('/billing-counter/catalog', { params }).then((r) => r.data),

  stats: () =>
    httpClient.get<CounterDashboardStats>('/billing-counter/stats').then((r) => r.data),

  pendingDues: (query?: string) =>
    httpClient
      .get<PendingDueItem[]>('/billing-counter/pending-dues', { params: query ? { query } : undefined })
      .then((r) => r.data),

  quickBill: (payload: QuickBillPayload) =>
    httpClient.post<InvoiceDetail>('/billing-counter/quick-bill', payload).then((r) => r.data),

  collectSplit: (invoiceId: number, payments: SplitPaymentTenderPayload[]) =>
    httpClient
      .post<InvoiceDetail>(`/billing-counter/invoices/${invoiceId}/collect`, { payments })
      .then((r) => r.data),

  settleItems: (payload: SettleItemsPayload) =>
    httpClient.post<SettleItemsResponse>('/billing-counter/settle-items', payload).then((r) => r.data),

  declineItem: (payload: { kind: string; id: number; reason?: string }) =>
    httpClient.post<void>('/billing-counter/decline-item', payload).then((r) => r.data),

  getLabOrderItems: (orderId: number) =>
    httpClient
      .get<LabOrderLineItem[]>(`/billing-counter/lab-orders/${orderId}/items`)
      .then((r) => r.data),

  removeLabOrderItem: (orderId: number, itemId: number) =>
    httpClient
      .delete<void>(`/billing-counter/lab-orders/${orderId}/items/${itemId}`)
      .then((r) => r.data),

  activeShift: () =>
    httpClient.get<CashierShiftSummary | null>('/billing-counter/shifts/active').then((r) => r.data || null),

  shifts: () =>
    httpClient.get<CashierShiftSummary[]>('/billing-counter/shifts').then((r) => r.data),

  openShift: (payload: { counterName: string; openingFloat: number }) =>
    httpClient.post<CashierShiftSummary>('/billing-counter/shifts/open', payload).then((r) => r.data),

  closeShift: (
    shiftId: number,
    payload: { countedCash: number; denominationJson?: string; closingNotes?: string },
  ) =>
    httpClient
      .post<CashierShiftSummary>(`/billing-counter/shifts/${shiftId}/close`, payload)
      .then((r) => r.data),
};
