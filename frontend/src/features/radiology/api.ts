import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  RadiologyModality,
  RadiologyProcedure,
  RadiologyOrder,
  CreateRadiologyOrderRequest,
  RadiologyStudy,
  AcquireStudyRequest,
  RadiologyReport,
  SaveReportRequest,
  RadiologyTemplate,
  CreateTemplateRequest,
  RadiologyStats,
} from './types';

export const radiologyApi = {
  // Telemetry & Stats
  stats: () => httpClient.get<RadiologyStats>('/radiology/stats').then((r) => r.data),

  // Modalities
  modalities: {
    list: () => httpClient.get<RadiologyModality[]>('/radiology/modalities').then((r) => r.data),
    create: (payload: Partial<RadiologyModality>) =>
      httpClient.post<RadiologyModality>('/radiology/modalities', payload).then((r) => r.data),
  },

  // Procedures
  procedures: {
    list: (modalityCode?: string) =>
      httpClient.get<RadiologyProcedure[]>('/radiology/procedures', { params: { modalityCode } }).then((r) => r.data),
    create: (payload: Partial<RadiologyProcedure>) =>
      httpClient.post<RadiologyProcedure>('/radiology/procedures', payload).then((r) => r.data),
  },

  // Orders
  orders: {
    list: (params?: { status?: string; urgency?: string; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<RadiologyOrder>>('/radiology/orders', { params }).then((r) => r.data),
    get: (id: number) => httpClient.get<RadiologyOrder>(`/radiology/orders/${id}`).then((r) => r.data),
    byPatient: (patientId: number) =>
      httpClient.get<RadiologyOrder[]>(`/radiology/orders/by-patient/${patientId}`).then((r) => r.data),
    create: (payload: CreateRadiologyOrderRequest) =>
      httpClient.post<RadiologyOrder>('/radiology/orders', payload).then((r) => r.data),
    recordPayment: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<RadiologyOrder>(`/radiology/orders/${id}/record-payment`, payload).then((r) => r.data),
    updateStatus: (id: number, status: string) =>
      httpClient.patch<RadiologyOrder>(`/radiology/orders/${id}/status`, null, { params: { status } }).then((r) => r.data),
  },

  // Studies / PACS
  studies: {
    list: (params?: { modalityCode?: string; status?: string; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<RadiologyStudy>>('/radiology/studies', { params }).then((r) => r.data),
    get: (id: number) => httpClient.get<RadiologyStudy>(`/radiology/studies/${id}`).then((r) => r.data),
    acquire: (payload: AcquireStudyRequest) =>
      httpClient.post<RadiologyStudy>('/radiology/studies/acquire', payload).then((r) => r.data),
  },

  // Reports
  reports: {
    list: (params?: { status?: string; isCritical?: boolean; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<RadiologyReport>>('/radiology/reports', { params }).then((r) => r.data),
    get: (id: number) => httpClient.get<RadiologyReport>(`/radiology/reports/${id}`).then((r) => r.data),
    byStudy: (studyId: number) => httpClient.get<RadiologyReport>(`/radiology/reports/study/${studyId}`).then((r) => r.data),
    save: (payload: SaveReportRequest) =>
      httpClient.post<RadiologyReport>('/radiology/reports', payload).then((r) => r.data),
  },

  // DICOM Modality Worklist (MWL) & PACS Manifest
  mwl: (modalityCode?: string) =>
    httpClient.get<Record<string, unknown>[]>('/radiology/mwl', { params: { modalityCode } }).then((r) => r.data),
  dicomManifest: (studyId: number) =>
    httpClient.get<Record<string, unknown>>(`/radiology/studies/${studyId}/dicom-manifest`).then((r) => r.data),

  // Templates
  templates: {
    list: (modalityCode?: string) =>
      httpClient.get<RadiologyTemplate[]>('/radiology/templates', { params: { modalityCode } }).then((r) => r.data),
    create: (payload: CreateTemplateRequest) =>
      httpClient.post<RadiologyTemplate>('/radiology/templates', payload).then((r) => r.data),
  },
};
