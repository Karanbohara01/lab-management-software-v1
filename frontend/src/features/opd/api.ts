import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  AdmitFromOpdRequest,
  CreateOpdLabOrderRequest,
  CreateOpdPrescriptionRequest,
  CreateOpdProcedureFromVisitRequest,
  CreateOpdRadiologyOrderRequest,
  CreateOpdVisitRequest,
  OpdAnalytics,
  OpdClinicalTemplate,
  OpdConsultation,
  OpdFollowUpRow,
  OpdOrderLink,
  OpdPatientHistoryVisit,
  OpdProcedureCatalogItem,
  OpdProcedureCatalogPayload,
  OpdProcedureOrder,
  OpdProcedureOrderPayload,
  OpdStats,
  OpdVisit,
  OpdVisitDetail,
  OpdVital,
  RecordOpdVitalsRequest,
  SaveOpdConsultationRequest,
} from './types';

export const opdApi = {
  stats: (date?: string) =>
    httpClient.get<OpdStats>('/opd/stats', { params: date ? { date } : undefined }).then((r) => r.data),

  visits: {
    list: (params?: {
      visitDate?: string;
      status?: string;
      doctorId?: number;
      triagePriority?: string;
      search?: string;
      page?: number;
      size?: number;
    }) => httpClient.get<PageResponse<OpdVisit>>('/opd/visits', { params }).then((r) => r.data),

    queue: (date?: string) =>
      httpClient.get<OpdVisit[]>('/opd/queue', { params: date ? { date } : undefined }).then((r) => r.data),

    byPatient: (patientId: number) =>
      httpClient.get<OpdVisit[]>(`/opd/visits/by-patient/${patientId}`).then((r) => r.data),

    detail: (id: number) => httpClient.get<OpdVisitDetail>(`/opd/visits/${id}`).then((r) => r.data),

    create: (payload: CreateOpdVisitRequest) =>
      httpClient.post<OpdVisit>('/opd/visits', payload).then((r) => r.data),

    updateStatus: (id: number, payload: { status: string; roomNumber?: string; notes?: string }) =>
      httpClient.patch<OpdVisit>(`/opd/visits/${id}/status`, payload).then((r) => r.data),

    collectFee: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<OpdVisit>(`/opd/visits/${id}/collect-fee`, payload).then((r) => r.data),

    issueInvoice: (id: number) =>
      httpClient.post<OpdVisit>(`/opd/visits/${id}/issue-invoice`).then((r) => r.data),
  },

  analytics: (days = 14) =>
    httpClient.get<OpdAnalytics>('/opd/analytics', { params: { days } }).then((r) => r.data),

  followUps: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<OpdFollowUpRow[]>('/opd/follow-ups', { params }).then((r) => r.data),

  patientHistory: (patientId: number) =>
    httpClient.get<OpdPatientHistoryVisit[]>(`/opd/patients/${patientId}/history`).then((r) => r.data),

  templates: {
    list: () => httpClient.get<OpdClinicalTemplate[]>('/opd/templates').then((r) => r.data),
    create: (payload: Omit<OpdClinicalTemplate, 'id'>) =>
      httpClient.post<OpdClinicalTemplate>('/opd/templates', payload).then((r) => r.data),
    seedDefaults: () =>
      httpClient.post<OpdClinicalTemplate[]>('/opd/templates/seed-defaults').then((r) => r.data),
    delete: (id: number) => httpClient.delete(`/opd/templates/${id}`).then(() => undefined),
  },

  vitals: {
    record: (visitId: number, payload: RecordOpdVitalsRequest) =>
      httpClient.post<OpdVital>(`/opd/visits/${visitId}/vitals`, payload).then((r) => r.data),
  },

  consultation: {
    save: (visitId: number, payload: SaveOpdConsultationRequest) =>
      httpClient.put<OpdConsultation>(`/opd/visits/${visitId}/consultation`, payload).then((r) => r.data),
  },

  orders: {
    orderLab: (visitId: number, payload: CreateOpdLabOrderRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/orders/lab`, payload).then((r) => r.data),
    orderRadiology: (visitId: number, payload: CreateOpdRadiologyOrderRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/orders/radiology`, payload).then((r) => r.data),
    orderProcedures: (visitId: number, payload: CreateOpdProcedureFromVisitRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/orders/procedure`, payload).then((r) => r.data),
    createPrescription: (visitId: number, payload: CreateOpdPrescriptionRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/orders/prescription`, payload).then((r) => r.data),
    admitIpd: (visitId: number, payload: AdmitFromOpdRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/admit-ipd`, payload).then((r) => r.data),
  },

  procedures: {
    listCatalog: (activeOnly = false) =>
      httpClient.get<OpdProcedureCatalogItem[]>('/opd/procedures/catalog', { params: { activeOnly } }).then((r) => r.data),
    createCatalog: (payload: OpdProcedureCatalogPayload) =>
      httpClient.post<OpdProcedureCatalogItem>('/opd/procedures/catalog', payload).then((r) => r.data),
    updateCatalog: (id: number, payload: OpdProcedureCatalogPayload) =>
      httpClient.put<OpdProcedureCatalogItem>(`/opd/procedures/catalog/${id}`, payload).then((r) => r.data),
    seedDefaults: () =>
      httpClient.post<OpdProcedureCatalogItem[]>('/opd/procedures/catalog/seed-defaults').then((r) => r.data),
    listOrders: (orderDate?: string) =>
      httpClient.get<OpdProcedureOrder[]>('/opd/procedures/orders', { params: orderDate ? { orderDate } : undefined }).then((r) => r.data),
    createOrder: (payload: OpdProcedureOrderPayload) =>
      httpClient.post<OpdProcedureOrder>('/opd/procedures/orders', payload).then((r) => r.data),
    updateStatus: (id: number, status: string) =>
      httpClient.patch<OpdProcedureOrder>(`/opd/procedures/orders/${id}/status`, null, { params: { status } }).then((r) => r.data),
    collectPayment: (id: number, payload: { amount: number; paymentMethod?: string }) =>
      httpClient.post<OpdProcedureOrder>(`/opd/procedures/orders/${id}/collect`, payload).then((r) => r.data),
    issueInvoice: (id: number) =>
      httpClient.post<OpdProcedureOrder>(`/opd/procedures/orders/${id}/issue-invoice`).then((r) => r.data),
  },
};
