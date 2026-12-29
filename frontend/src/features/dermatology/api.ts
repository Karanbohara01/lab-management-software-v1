import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import { compressClinicalImage } from './compressImage';
import type {
  CreateDermLabOrderRequest,
  CreateDermPrescriptionRequest,
  CreateDermSessionRequest,
  CreateDermVisitRequest,
  DermAnalytics,
  DermCatalogItem,
  DermCatalogRequest,
  DermPayout,
  DermPayoutCreatePayload,
  DermPayoutPreview,
  DermPhoto,
  DermPrescriptionLink,
  DermSession,
  DermStats,
  DermVisit,
  DermVisitDetail,
  HairTransplantCase,
  HairTransplantPayload,
  IssueDermInvoiceRequest,
  UpdateDermEmrRequest,
  UpdateDermSessionRequest,
} from './types';

export const dermatologyApi = {
  stats: (date?: string) =>
    httpClient.get<DermStats>('/dermatology/stats', { params: date ? { date } : undefined }).then((r) => r.data),

  catalog: {
    list: (params?: { category?: string; activeOnly?: boolean }) =>
      httpClient.get<DermCatalogItem[]>('/dermatology/catalog', { params }).then((r) => r.data),
    create: (payload: DermCatalogRequest) =>
      httpClient.post<DermCatalogItem>('/dermatology/catalog', payload).then((r) => r.data),
    update: (id: number, payload: DermCatalogRequest) =>
      httpClient.put<DermCatalogItem>(`/dermatology/catalog/${id}`, payload).then((r) => r.data),
    toggleActive: (id: number) =>
      httpClient.patch<DermCatalogItem>(`/dermatology/catalog/${id}/toggle-active`).then((r) => r.data),
    seedDefaults: () =>
      httpClient.post<DermCatalogItem[]>('/dermatology/catalog/seed-defaults').then((r) => r.data),
  },

  visits: {
    list: (params?: { visitDate?: string; status?: string; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<DermVisit>>('/dermatology/visits', { params }).then((r) => r.data),
    byPatient: (patientId: number) =>
      httpClient.get<DermVisit[]>(`/dermatology/visits/by-patient/${patientId}`).then((r) => r.data),
    detail: (id: number) =>
      httpClient.get<DermVisitDetail>(`/dermatology/visits/${id}`).then((r) => r.data),
    create: (payload: CreateDermVisitRequest) =>
      httpClient.post<DermVisit>('/dermatology/visits', payload).then((r) => r.data),
    updateStatus: (id: number, status: string) =>
      httpClient.patch<DermVisit>(`/dermatology/visits/${id}/status`, null, { params: { status } }).then((r) => r.data),
    saveEmr: (id: number, payload: UpdateDermEmrRequest) =>
      httpClient.put<DermVisit>(`/dermatology/visits/${id}/emr`, payload).then((r) => r.data),
    collectFee: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<DermVisit>(`/dermatology/visits/${id}/collect-fee`, payload).then((r) => r.data),
    issueInvoice: (id: number, payload?: IssueDermInvoiceRequest) =>
      httpClient.post<DermVisit>(`/dermatology/visits/${id}/issue-invoice`, payload ?? {}).then((r) => r.data),
    createPrescription: (id: number, payload: CreateDermPrescriptionRequest) =>
      httpClient.post<DermPrescriptionLink>(`/dermatology/visits/${id}/prescription`, payload).then((r) => r.data),
    orderLab: (id: number, payload: CreateDermLabOrderRequest) =>
      httpClient.post<DermPrescriptionLink>(`/dermatology/visits/${id}/lab-order`, payload).then((r) => r.data),
    linkPatient: (id: number, patientId: number) =>
      httpClient.post<DermVisit>(`/dermatology/visits/${id}/link-patient`, { patientId }).then((r) => r.data),
  },

  sessions: {
    list: (params?: { status?: string; category?: string; patientId?: number; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<DermSession>>('/dermatology/sessions', { params }).then((r) => r.data),
    create: (payload: CreateDermSessionRequest) =>
      httpClient.post<DermSession>('/dermatology/sessions', payload).then((r) => r.data),
    bookNextSession: (id: number, payload?: { scheduledDate?: string; bodyArea?: string; performedBy?: string }) =>
      httpClient.post<DermSession>(`/dermatology/sessions/${id}/next-session`, payload ?? {}).then((r) => r.data),
    update: (id: number, payload: UpdateDermSessionRequest) =>
      httpClient.put<DermSession>(`/dermatology/sessions/${id}`, payload).then((r) => r.data),
    collectPayment: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<DermSession>(`/dermatology/sessions/${id}/collect-payment`, payload).then((r) => r.data),
    issueInvoice: (id: number, payload?: IssueDermInvoiceRequest) =>
      httpClient.post<DermSession>(`/dermatology/sessions/${id}/issue-invoice`, payload ?? {}).then((r) => r.data),
    signConsent: (id: number, payload: { signatureDataUrl: string; signedBy?: string }) =>
      httpClient.post<DermSession>(`/dermatology/sessions/${id}/sign-consent`, payload).then((r) => r.data),
  },

  photos: {
    list: (params?: { patientId?: number; visitId?: number; phase?: string }) =>
      httpClient.get<DermPhoto[]>('/dermatology/photos', { params }).then((r) => r.data),
    upload: async (payload: {
      patientId: number;
      visitId?: number | null;
      sessionId?: number | null;
      phase: string;
      bodyArea?: string;
      caption?: string;
      takenDate?: string;
      file: File;
    }) => {
      const optimizedFile = await compressClinicalImage(payload.file);
      const formData = new FormData();
      formData.append('patientId', String(payload.patientId));
      if (payload.visitId) formData.append('visitId', String(payload.visitId));
      if (payload.sessionId) formData.append('sessionId', String(payload.sessionId));
      formData.append('phase', payload.phase);
      if (payload.bodyArea) formData.append('bodyArea', payload.bodyArea);
      if (payload.caption) formData.append('caption', payload.caption);
      if (payload.takenDate) formData.append('takenDate', payload.takenDate);
      formData.append('file', optimizedFile);
      return httpClient
        .post<DermPhoto>('/dermatology/photos/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((r) => r.data);
    },
    getBlobUrl: async (photoId: number) => {
      const res = await httpClient.get<Blob>(`/dermatology/photos/${photoId}/file`, {
        responseType: 'blob',
      });
      return URL.createObjectURL(res.data);
    },
    remove: (photoId: number) =>
      httpClient.delete(`/dermatology/photos/${photoId}`),
  },

  analytics: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<DermAnalytics>('/dermatology/analytics', { params }).then((r) => r.data),

  hairTransplants: {
    list: () =>
      httpClient.get<HairTransplantCase[]>('/dermatology/hair-transplants').then((r) => r.data),
    byPatient: (patientId: number) =>
      httpClient.get<HairTransplantCase[]>(`/dermatology/hair-transplants/by-patient/${patientId}`).then((r) => r.data),
    create: (payload: HairTransplantPayload) =>
      httpClient.post<HairTransplantCase>('/dermatology/hair-transplants', payload).then((r) => r.data),
    update: (id: number, payload: HairTransplantPayload) =>
      httpClient.put<HairTransplantCase>(`/dermatology/hair-transplants/${id}`, payload).then((r) => r.data),
    collectPayment: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<HairTransplantCase>(`/dermatology/hair-transplants/${id}/collect-payment`, payload).then((r) => r.data),
    issueInvoice: (id: number, payload?: IssueDermInvoiceRequest) =>
      httpClient.post<HairTransplantCase>(`/dermatology/hair-transplants/${id}/issue-invoice`, payload ?? {}).then((r) => r.data),
  },

  payouts: {
    list: () =>
      httpClient.get<DermPayout[]>('/dermatology/payouts').then((r) => r.data),
    preview: (params: {
      providerId?: number | null;
      providerName: string;
      fromDate?: string;
      toDate?: string;
      commissionPct?: number;
      consumableDeduction?: number;
      tdsPct?: number;
    }) =>
      httpClient.get<DermPayoutPreview>('/dermatology/payouts/preview', { params }).then((r) => r.data),
    create: (payload: DermPayoutCreatePayload) =>
      httpClient.post<DermPayout>('/dermatology/payouts', payload).then((r) => r.data),
    pay: (id: number, paymentMethod: string) =>
      httpClient.post<DermPayout>(`/dermatology/payouts/${id}/pay`, { paymentMethod }).then((r) => r.data),
  },
};
