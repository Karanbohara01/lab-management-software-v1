import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  AdmitFromOpdRequest,
  CreateOpdLabOrderRequest,
  CreateOpdPrescriptionRequest,
  CreateOpdRadiologyOrderRequest,
  CreateOpdVisitRequest,
  OpdConsultation,
  OpdOrderLink,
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
    createPrescription: (visitId: number, payload: CreateOpdPrescriptionRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/orders/prescription`, payload).then((r) => r.data),
    admitIpd: (visitId: number, payload: AdmitFromOpdRequest) =>
      httpClient.post<OpdOrderLink>(`/opd/visits/${visitId}/admit-ipd`, payload).then((r) => r.data),
  },
};
