import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type { PaymentMethod } from '@/features/billing/types';
import type {
  Granularity,
  HospitalRevenueSummary,
  OutstandingRow,
  OutstandingScope,
  PaymentRow,
  RefundRow,
  RevenueBreakdown,
  RevenuePreset,
  RevenueReport,
  RevenueSummary,
  RevenueTrend,
} from './types';

export type RevenueSourceModule =
  | 'LAB'
  | 'OPD'
  | 'IPD'
  | 'PHARMACY'
  | 'RADIOLOGY'
  | 'DERMATOLOGY'
  | 'DENTAL';

export type RevenuePayerMode = 'SELF_PAY' | 'B2B';

/**
 * The window and optional global filters every call is cut by. A preset is resolved on the server
 * against the laboratory's calendar; explicit dates are inclusive. Exactly one of the two is sent.
 */
export interface RevenueWindow {
  preset?: RevenuePreset;
  from?: string;
  to?: string;
  branchId?: number;
  sourceModule?: RevenueSourceModule;
  payerMode?: RevenuePayerMode;
  partnerId?: number;
  doctorId?: number;
  payMethod?: PaymentMethod;
  cashier?: string;
}

function windowParams(w: RevenueWindow) {
  const base = w.preset ? { preset: w.preset } : { from: w.from, to: w.to };
  return {
    ...base,
    branchId: w.branchId,
    sourceModule: w.sourceModule || undefined,
    payerMode: w.payerMode || undefined,
    partnerId: w.partnerId,
    doctorId: w.doctorId,
    payMethod: w.payMethod || undefined,
    cashier: w.cashier || undefined,
  };
}

export interface RegisterQuery {
  page?: number;
  size?: number;
  sort?: string;
  dir?: 'asc' | 'desc';
  search?: string;
}

export const revenueApi = {
  summary: (w: RevenueWindow) =>
    httpClient.get<RevenueSummary>('/revenue/summary', { params: windowParams(w) }).then((r) => r.data),

  breakdown: (w: RevenueWindow) =>
    httpClient.get<RevenueBreakdown>('/revenue/breakdown', { params: windowParams(w) }).then((r) => r.data),

  trend: (w: RevenueWindow, granularity?: Granularity) =>
    httpClient
      .get<RevenueTrend>('/revenue/trend', { params: { ...windowParams(w), granularity } })
      .then((r) => r.data),

  payments: (w: RevenueWindow, q: RegisterQuery & { method?: PaymentMethod | ''; receivedBy?: string }) =>
    httpClient
      .get<PageResponse<PaymentRow>>('/revenue/payments', {
        params: {
          ...windowParams(w),
          ...q,
          method: q.method || undefined,
          receivedBy: q.receivedBy || undefined,
          search: q.search || undefined,
        },
      })
      .then((r) => r.data),

  refunds: (w: RevenueWindow, q: RegisterQuery) =>
    httpClient
      .get<PageResponse<RefundRow>>('/revenue/refunds', {
        params: { ...windowParams(w), ...q, search: q.search || undefined },
      })
      .then((r) => r.data),

  outstanding: (
    w: RevenueWindow,
    q: RegisterQuery & { scope?: OutstandingScope; minDays?: number; maxDays?: number | null },
  ) =>
    httpClient
      .get<PageResponse<OutstandingRow>>('/revenue/outstanding', {
        params: {
          ...windowParams(w),
          ...q,
          minDays: q.minDays ?? undefined,
          maxDays: q.maxDays ?? undefined,
          search: q.search || undefined,
        },
      })
      .then((r) => r.data),

  /** Cross-department financial rollup across Pathology, OPD, IPD, Pharmacy, Radiology, Dermatology & Dental. */
  hospitalSummary: (w: RevenueWindow) =>
    httpClient.get<HospitalRevenueSummary>('/revenue/hospital-summary', { params: windowParams(w) }).then((r) => r.data),

  /** The whole printable report in one call — the same figures & filters the dashboard shows. */
  report: (w: RevenueWindow) =>
    httpClient.get<RevenueReport>('/revenue/report', { params: windowParams(w) }).then((r) => r.data),
};
