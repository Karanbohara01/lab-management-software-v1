import { httpClient } from '@/api/client';

export type InsuranceScheme = 'HIB' | 'SSF' | 'PRIVATE_INSURANCE';
export type InsuranceClaimStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'SETTLED';

export interface InsuranceClaimRow {
  id: number;
  claimNumber: string;
  schemeType: InsuranceScheme;
  policyNumber: string;
  claimCode: string | null;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  serviceDate: string;
  department: string;
  diagnosisCode: string | null;
  diagnosisName: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  totalBilled: number;
  copayPercent: number;
  patientCopayAmount: number;
  claimedAmount: number;
  approvedAmount: number;
  settledAmount: number;
  status: InsuranceClaimStatus;
  batchNumber: string | null;
  submittedAt: string | null;
  settledAt: string | null;
  settlementReference: string | null;
  rejectionReason: string | null;
  notes: string | null;
}

export interface InsuranceClaimSummary {
  totalClaims: number;
  draftCount: number;
  submittedCount: number;
  approvedCount: number;
  settledCount: number;
  rejectedCount: number;
  totalBilled: number;
  totalPatientCopay: number;
  totalClaimed: number;
  totalApproved: number;
  totalSettled: number;
  pendingReceivable: number;
  hibCount: number;
  ssfCount: number;
  privateCount: number;
}

export const insuranceApi = {
  summary: (from?: string, to?: string) =>
    httpClient
      .get<InsuranceClaimSummary>('/insurance-claims/summary', { params: { from, to } })
      .then((r) => r.data),

  list: (params?: { schemeType?: string; status?: string; from?: string; to?: string; query?: string }) =>
    httpClient.get<InsuranceClaimRow[]>('/insurance-claims', { params }).then((r) => r.data),

  create: (payload: {
    schemeType: InsuranceScheme;
    policyNumber: string;
    claimCode?: string;
    patientId?: number | null;
    patientName: string;
    patientMrn?: string | null;
    patientPhone?: string | null;
    serviceDate?: string;
    department?: string;
    diagnosisCode?: string;
    diagnosisName?: string;
    invoiceNumber?: string;
    totalBilled: number;
    copayPercent?: number;
    notes?: string;
  }) => httpClient.post<InsuranceClaimRow>('/insurance-claims', payload).then((r) => r.data),

  updateStatus: (
    id: number,
    payload: {
      status: InsuranceClaimStatus;
      approvedAmount?: number;
      settledAmount?: number;
      batchNumber?: string;
      settlementReference?: string;
      rejectionReason?: string;
      notes?: string;
    },
  ) => httpClient.post<InsuranceClaimRow>(`/insurance-claims/${id}/status`, payload).then((r) => r.data),

  batchSubmit: (batchNumber: string, claimIds: number[]) =>
    httpClient
      .post<InsuranceClaimRow[]>('/insurance-claims/batch-submit', { batchNumber, claimIds })
      .then((r) => r.data),
};
