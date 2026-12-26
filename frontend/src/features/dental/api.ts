import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  CreateDentalLabCaseRequest,
  CreateDentalLabOrderRequest,
  CreateDentalPrescriptionRequest,
  CreateDentalRadiologyOrderRequest,
  CreateDentalRecallRequest,
  CreateDentalTreatmentRequest,
  CreateDentalVisitRequest,
  DentalAnalytics,
  DentalCatalogItem,
  DentalCatalogRequest,
  DentalClinicalPhoto,
  DentalLabCase,
  DentalPayoutSettlement,
  DentalPayoutSummary,
  DentalPrescriptionLink,
  DentalRecallLog,
  DentalStats,
  DentalTreatment,
  DentalVisit,
  DentalVisitDetail,
  IssueDentalInvoiceRequest,
  SaveSpecialistRuleRequest,
  SettleDoctorPayoutRequest,
  UpdateDentalEmrRequest,
  UpdateDentalLabCaseRequest,
  UpdateDentalTreatmentRequest,
} from './types';

export const dentalApi = {
  stats: (date?: string) =>
    httpClient.get<DentalStats>('/dental/stats', { params: date ? { date } : undefined }).then((r) => r.data),

  analytics: (days = 14) =>
    httpClient.get<DentalAnalytics>('/dental/analytics', { params: { days } }).then((r) => r.data),

  catalog: {
    list: (params?: { category?: string; activeOnly?: boolean }) =>
      httpClient.get<DentalCatalogItem[]>('/dental/catalog', { params }).then((r) => r.data),
    create: (payload: DentalCatalogRequest) =>
      httpClient.post<DentalCatalogItem>('/dental/catalog', payload).then((r) => r.data),
    update: (id: number, payload: DentalCatalogRequest) =>
      httpClient.put<DentalCatalogItem>(`/dental/catalog/${id}`, payload).then((r) => r.data),
    toggleActive: (id: number) =>
      httpClient.patch<DentalCatalogItem>(`/dental/catalog/${id}/toggle-active`).then((r) => r.data),
    seedDefaults: () =>
      httpClient.post<DentalCatalogItem[]>('/dental/catalog/seed-defaults').then((r) => r.data),
  },

  visits: {
    list: (params?: { visitDate?: string; status?: string; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<DentalVisit>>('/dental/visits', { params }).then((r) => r.data),
    byPatient: (patientId: number) =>
      httpClient.get<DentalVisit[]>(`/dental/visits/by-patient/${patientId}`).then((r) => r.data),
    detail: (id: number) =>
      httpClient.get<DentalVisitDetail>(`/dental/visits/${id}`).then((r) => r.data),
    create: (payload: CreateDentalVisitRequest) =>
      httpClient.post<DentalVisit>('/dental/visits', payload).then((r) => r.data),
    updateStatus: (id: number, status: string) =>
      httpClient.patch<DentalVisit>(`/dental/visits/${id}/status`, null, { params: { status } }).then((r) => r.data),
    saveEmr: (id: number, payload: UpdateDentalEmrRequest) =>
      httpClient.put<DentalVisit>(`/dental/visits/${id}/emr`, payload).then((r) => r.data),
    collectFee: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<DentalVisit>(`/dental/visits/${id}/collect-fee`, payload).then((r) => r.data),
    issueInvoice: (id: number, payload?: IssueDentalInvoiceRequest) =>
      httpClient.post<DentalVisit>(`/dental/visits/${id}/issue-invoice`, payload ?? {}).then((r) => r.data),
    createPrescription: (id: number, payload: CreateDentalPrescriptionRequest) =>
      httpClient.post<DentalPrescriptionLink>(`/dental/visits/${id}/prescription`, payload).then((r) => r.data),
    orderLab: (id: number, payload: CreateDentalLabOrderRequest) =>
      httpClient.post<DentalPrescriptionLink>(`/dental/visits/${id}/lab-order`, payload).then((r) => r.data),
    orderRadiology: (id: number, payload: CreateDentalRadiologyOrderRequest) =>
      httpClient.post<DentalPrescriptionLink>(`/dental/visits/${id}/radiology-order`, payload).then((r) => r.data),
    linkPatient: (id: number, patientId: number) =>
      httpClient.post<DentalVisit>(`/dental/visits/${id}/link-patient`, { patientId }).then((r) => r.data),
  },

  labCases: {
    list: (params?: { stage?: string; patientId?: number; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<DentalLabCase>>('/dental/lab-cases', { params }).then((r) => r.data),
    create: (payload: CreateDentalLabCaseRequest) =>
      httpClient.post<DentalLabCase>('/dental/lab-cases', payload).then((r) => r.data),
    update: (id: number, payload: UpdateDentalLabCaseRequest) =>
      httpClient.put<DentalLabCase>(`/dental/lab-cases/${id}`, payload).then((r) => r.data),
  },

  photos: {
    list: (params: { visitId?: number; patientId?: number }) =>
      httpClient.get<DentalClinicalPhoto[]>('/dental/photos', { params }).then((r) => r.data),
    upload: (formData: FormData) =>
      httpClient
        .post<DentalClinicalPhoto>('/dental/photos', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((r) => r.data),
    fetchBlob: (id: number) =>
      httpClient.get<Blob>(`/dental/photos/${id}/image`, { responseType: 'blob' }).then((r) => r.data),
    remove: (id: number) => httpClient.delete(`/dental/photos/${id}`),
  },

  treatments: {
    list: (params?: { status?: string; category?: string; patientId?: number; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<DentalTreatment>>('/dental/treatments', { params }).then((r) => r.data),
    create: (payload: CreateDentalTreatmentRequest) =>
      httpClient.post<DentalTreatment>('/dental/treatments', payload).then((r) => r.data),
    bookNextSession: (id: number, payload?: { scheduledDate?: string; toothNumbers?: string; performedBy?: string }) =>
      httpClient.post<DentalTreatment>(`/dental/treatments/${id}/next-session`, payload ?? {}).then((r) => r.data),
    update: (id: number, payload: UpdateDentalTreatmentRequest) =>
      httpClient.put<DentalTreatment>(`/dental/treatments/${id}`, payload).then((r) => r.data),
    collectPayment: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<DentalTreatment>(`/dental/treatments/${id}/collect-payment`, payload).then((r) => r.data),
    issueInvoice: (id: number, payload?: IssueDentalInvoiceRequest) =>
      httpClient.post<DentalTreatment>(`/dental/treatments/${id}/issue-invoice`, payload ?? {}).then((r) => r.data),
    signConsent: (id: number, payload: { signatureDataUrl: string; signedBy?: string; consentTemplateType?: string }) =>
      httpClient.post<DentalTreatment>(`/dental/treatments/${id}/sign-consent`, payload).then((r) => r.data),
  },

  payouts: {
    summary: (params?: { from?: string; to?: string }) =>
      httpClient.get<DentalPayoutSummary>('/dental/payouts/summary', { params }).then((r) => r.data),
    saveRule: (payload: SaveSpecialistRuleRequest) =>
      httpClient.put('/dental/payouts/rules', payload).then((r) => r.data),
    settle: (payload: SettleDoctorPayoutRequest) =>
      httpClient.post<DentalPayoutSettlement>('/dental/payouts/settle', payload).then((r) => r.data),
  },

  recalls: {
    list: () => httpClient.get<DentalRecallLog[]>('/dental/recalls').then((r) => r.data),
    create: (payload: CreateDentalRecallRequest) =>
      httpClient.post<DentalRecallLog>('/dental/recalls', payload).then((r) => r.data),
  },
};
