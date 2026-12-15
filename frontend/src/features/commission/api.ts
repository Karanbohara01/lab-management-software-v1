import { httpClient } from '@/api/client';
import type {
  AdjustmentPayload,
  CatalogRateUpdateItem,
  CatalogTestCommissionRow,
  CommissionEntryRow,
  CommissionPayoutRow,
  CommissionRulePayload,
  CommissionRuleRow,
  DateRangeParams,
  DoctorCommissionSummary,
  DoctorPortalView,
  DoctorTestRatePayload,
  DoctorTestRateRow,
  PayoutPayload,
} from './types';

function cleanParams(params?: DateRangeParams): Record<string, string> | undefined {
  if (!params) return undefined;
  const out: Record<string, string> = {};
  if (params.fromDate) out.fromDate = params.fromDate;
  if (params.toDate) out.toDate = params.toDate;
  return Object.keys(out).length ? out : undefined;
}

export const commissionApi = {
  summary: (params?: DateRangeParams) =>
    httpClient
      .get<DoctorCommissionSummary[]>('/commissions/summary', { params: cleanParams(params) })
      .then((r) => r.data),

  entries: (doctorId: number, params?: DateRangeParams) =>
    httpClient
      .get<CommissionEntryRow[]>(`/commissions/doctors/${doctorId}/entries`, { params: cleanParams(params) })
      .then((r) => r.data),

  payouts: (doctorId: number, params?: DateRangeParams) =>
    httpClient
      .get<CommissionPayoutRow[]>(`/commissions/doctors/${doctorId}/payouts`, { params: cleanParams(params) })
      .then((r) => r.data),

  allPayouts: (params?: DateRangeParams) =>
    httpClient
      .get<CommissionPayoutRow[]>('/commissions/payouts', { params: cleanParams(params) })
      .then((r) => r.data),

  recordPayout: (payload: PayoutPayload) =>
    httpClient.post<CommissionPayoutRow>('/commissions/payouts', payload).then((r) => r.data),

  createAdjustment: (payload: AdjustmentPayload) =>
    httpClient.post<CommissionEntryRow>('/commissions/adjustments', payload).then((r) => r.data),

  listRules: () => httpClient.get<CommissionRuleRow[]>('/commissions/rules').then((r) => r.data),

  createRule: (payload: CommissionRulePayload) =>
    httpClient.post<CommissionRuleRow>('/commissions/rules', payload).then((r) => r.data),

  updateRule: (id: number, payload: CommissionRulePayload) =>
    httpClient.put<CommissionRuleRow>(`/commissions/rules/${id}`, payload).then((r) => r.data),

  deleteRule: (id: number) => httpClient.delete(`/commissions/rules/${id}`).then((r) => r.data),

  catalogRates: () =>
    httpClient.get<CatalogTestCommissionRow[]>('/commissions/catalog-rates').then((r) => r.data),

  bulkUpdateCatalogRates: (items: CatalogRateUpdateItem[]) =>
    httpClient
      .put<CatalogTestCommissionRow[]>('/commissions/catalog-rates/bulk', { items })
      .then((r) => r.data),

  listDoctorTestRates: (doctorId: number) =>
    httpClient.get<DoctorTestRateRow[]>(`/commissions/doctors/${doctorId}/test-rates`).then((r) => r.data),

  upsertDoctorTestRate: (doctorId: number, payload: DoctorTestRatePayload) =>
    httpClient.put<DoctorTestRateRow>(`/commissions/doctors/${doctorId}/test-rates`, payload).then((r) => r.data),

  deleteDoctorTestRate: (doctorId: number, labTestId: number) =>
    httpClient.delete(`/commissions/doctors/${doctorId}/test-rates/${labTestId}`).then((r) => r.data),

  bulkUpdateDoctorTestRates: (doctorId: number, items: CatalogRateUpdateItem[]) =>
    httpClient
      .put<DoctorTestRateRow[]>(`/commissions/doctors/${doctorId}/test-rates/bulk`, { items })
      .then((r) => r.data),

  myPortal: (params?: DateRangeParams) =>
    httpClient
      .get<DoctorPortalView>('/commissions/my-portal', { params: cleanParams(params) })
      .then((r) => r.data),
};
