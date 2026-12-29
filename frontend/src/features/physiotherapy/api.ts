import { httpClient } from '@/api/client';
import type { InvoiceDetail } from '@/features/billing/types';

export interface PhysioDashboardStats {
  todayVisits: number;
  waitingVisits: number;
  activePlans: number;
  todaySessions: number;
  todayRevenue: number;
  unpaidPendingCount: number;
}

export interface PhysioModality {
  id: number;
  code: string;
  name: string;
  category: string;
  description: string | null;
  hasTiers: boolean;
  priceP1: number;
  priceP2: number | null;
  priceP3: number | null;
  priceP4: number | null;
  priceP5: number | null;
  priceP6: number | null;
  defaultDurationMin: number;
  sortOrder: number;
  active: boolean;
}

export interface PhysioModalityPayload {
  code: string;
  name: string;
  category: string;
  description?: string;
  hasTiers: boolean;
  priceP1: number;
  priceP2?: number | null;
  priceP3?: number | null;
  priceP4?: number | null;
  priceP5?: number | null;
  priceP6?: number | null;
  defaultDurationMin?: number;
  sortOrder?: number;
  active?: boolean;
}

export type PhysioConcessionType = 'NONE' | 'SENIOR_CITIZEN' | 'INDIGENT_FREE' | 'STAFF';

export interface PhysioVisit {
  id: number;
  visitNumber: string;
  visitDate: string;
  tokenNumber: number | null;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  patientAgeGender: string | null;
  doctorId: number | null;
  doctorName: string;
  status: string;
  visitType: string;
  concessionType: PhysioConcessionType | string;
  concessionPercent: number;
  chiefComplaint: string | null;
  bodyRegion: string | null;
  diagnosis: string | null;
  vasPainScore: number | null;
  romNotes: string | null;
  mmtGrade: string | null;
  clinicalNotes: string | null;
  homeExercisePlan: string | null;
  followUpDate: string | null;
  consultationFee: number;
  discountAmount: number;
  netFee: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  createdAt: string | null;
}

export interface CreatePhysioVisitPayload {
  patientId?: number;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  doctorId?: number;
  doctorName?: string;
  visitType?: string;
  concessionType?: PhysioConcessionType;
  concessionPercent?: number;
  chiefComplaint?: string;
  bodyRegion?: string;
  consultationFee?: number;
  paidAmount?: number;
  paymentMethod?: string;
}

export interface UpdatePhysioVisitClinicalPayload {
  status?: string;
  chiefComplaint?: string;
  bodyRegion?: string;
  diagnosis?: string;
  vasPainScore?: number | null;
  romNotes?: string;
  mmtGrade?: string;
  clinicalNotes?: string;
  homeExercisePlan?: string;
  followUpDate?: string | null;
}

export interface PhysioTreatmentPlan {
  id: number;
  planNumber: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  visitId: number | null;
  therapistId: number | null;
  therapistName: string;
  diagnosis: string;
  bodyRegion: string | null;
  recommendedModalities: string | null;
  plannedSessions: number;
  completedSessions: number;
  frequency: string;
  concessionType: string;
  concessionPercent: number;
  baselineVasPain: number | null;
  latestVasPain: number | null;
  startDate: string;
  endDate: string | null;
  status: string;
  notes: string | null;
  createdAt: string | null;
}

export interface CreatePhysioPlanPayload {
  patientId?: number;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  visitId?: number;
  therapistName?: string;
  diagnosis: string;
  bodyRegion?: string;
  recommendedModalities?: string;
  plannedSessions: number;
  frequency?: string;
  concessionType?: PhysioConcessionType;
  concessionPercent?: number;
  baselineVasPain?: number | null;
  startDate?: string;
  notes?: string;
}

export interface PhysioSessionItem {
  id: number;
  modalityId: number | null;
  modalityCode: string;
  modalityName: string;
  tierCode: string;
  bodyArea: string | null;
  durationMin: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface PhysioSession {
  id: number;
  sessionNumber: string;
  sessionDate: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  planId: number | null;
  visitId: number | null;
  sessionIndex: number | null;
  therapistId: number | null;
  therapistName: string;
  status: string;
  preVasPain: number | null;
  postVasPain: number | null;
  romProgress: string | null;
  sessionNotes: string | null;
  concessionType: string;
  concessionPercent: number;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  items: PhysioSessionItem[];
  createdAt: string | null;
}

export interface CreatePhysioSessionPayload {
  patientId?: number;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  planId?: number;
  visitId?: number;
  therapistName?: string;
  preVasPain?: number | null;
  postVasPain?: number | null;
  romProgress?: string;
  sessionNotes?: string;
  concessionType?: PhysioConcessionType;
  concessionPercent?: number;
  paidAmount?: number;
  paymentMethod?: string;
  items: {
    modalityId?: number;
    modalityCode: string;
    modalityName: string;
    tierCode: string;
    bodyArea?: string;
    durationMin?: number;
    unitPrice: number;
    quantity: number;
  }[];
}

export const physioApi = {
  stats: () => httpClient.get<PhysioDashboardStats>('/physiotherapy/stats').then((r) => r.data),

  listCatalog: (includeInactive = false) =>
    httpClient
      .get<PhysioModality[]>('/physiotherapy/catalog', { params: { includeInactive } })
      .then((r) => r.data),

  createModality: (payload: PhysioModalityPayload) =>
    httpClient.post<PhysioModality>('/physiotherapy/catalog', payload).then((r) => r.data),

  updateModality: (id: number, payload: PhysioModalityPayload) =>
    httpClient.put<PhysioModality>(`/physiotherapy/catalog/${id}`, payload).then((r) => r.data),

  seedStandardRateCard: () =>
    httpClient.post<PhysioModality[]>('/physiotherapy/catalog/seed-standard').then((r) => r.data),

  listVisits: (date?: string) =>
    httpClient
      .get<PhysioVisit[]>('/physiotherapy/visits', { params: date ? { date } : undefined })
      .then((r) => r.data),

  createVisit: (payload: CreatePhysioVisitPayload) =>
    httpClient.post<PhysioVisit>('/physiotherapy/visits', payload).then((r) => r.data),

  updateVisitClinical: (id: number, payload: UpdatePhysioVisitClinicalPayload) =>
    httpClient.put<PhysioVisit>(`/physiotherapy/visits/${id}/clinical`, payload).then((r) => r.data),

  collectVisitPayment: (id: number, amount: number, paymentMethod: string) =>
    httpClient
      .post<PhysioVisit>(`/physiotherapy/visits/${id}/pay`, { amount, paymentMethod })
      .then((r) => r.data),

  issueVisitInvoice: (id: number) =>
    httpClient.post<InvoiceDetail>(`/physiotherapy/visits/${id}/invoice`).then((r) => r.data),

  listPlans: (status?: string) =>
    httpClient
      .get<PhysioTreatmentPlan[]>('/physiotherapy/plans', { params: status ? { status } : undefined })
      .then((r) => r.data),

  createPlan: (payload: CreatePhysioPlanPayload) =>
    httpClient.post<PhysioTreatmentPlan>('/physiotherapy/plans', payload).then((r) => r.data),

  updatePlanStatus: (id: number, status: string) =>
    httpClient.patch<PhysioTreatmentPlan>(`/physiotherapy/plans/${id}/status`, { status }).then((r) => r.data),

  listSessions: (params?: { date?: string; planId?: number }) =>
    httpClient.get<PhysioSession[]>('/physiotherapy/sessions', { params }).then((r) => r.data),

  createSession: (payload: CreatePhysioSessionPayload) =>
    httpClient.post<PhysioSession>('/physiotherapy/sessions', payload).then((r) => r.data),

  collectSessionPayment: (id: number, amount: number, paymentMethod: string) =>
    httpClient
      .post<PhysioSession>(`/physiotherapy/sessions/${id}/pay`, { amount, paymentMethod })
      .then((r) => r.data),

  issueSessionInvoice: (id: number) =>
    httpClient.post<InvoiceDetail>(`/physiotherapy/sessions/${id}/invoice`).then((r) => r.data),
};
