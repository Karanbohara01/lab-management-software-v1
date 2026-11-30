import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  IpdStats,
  IpdWard,
  IpdBed,
  IpdAdmissionListItem,
  IpdAdmissionDetail,
  IpdBedTransfer,
  IpdClinicalNote,
  IpdVitalSign,
  IpdMedicationAdmin,
  IpdCharge,
  IpdDischargeSummary,
  CreateWardRequest,
  CreateBedRequest,
  UpdateBedStatusRequest,
  AdmitPatientRequest,
  BedTransferRequest,
  CreateClinicalNoteRequest,
  RecordVitalsRequest,
  ScheduleMedicationRequest,
  AdministerMedicationRequest,
  AddChargeRequest,
  DischargeSummaryRequest,
} from './types';

export const ipdApi = {
  // Telemetry & Stats
  stats: () => httpClient.get<IpdStats>('/ipd/stats').then((r) => r.data),

  // Wards & Bed Census
  wards: {
    list: () => httpClient.get<IpdWard[]>('/ipd/wards').then((r) => r.data),
    create: (payload: CreateWardRequest) => httpClient.post<IpdWard>('/ipd/wards', payload).then((r) => r.data),
  },

  beds: {
    create: (payload: CreateBedRequest) => httpClient.post<IpdBed>('/ipd/beds', payload).then((r) => r.data),
    updateStatus: (bedId: number, payload: UpdateBedStatusRequest) =>
      httpClient.patch<IpdBed>(`/ipd/beds/${bedId}/status`, payload).then((r) => r.data),
  },

  // Admissions
  admissions: {
    list: (params?: { status?: string; wardId?: number; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<IpdAdmissionListItem>>('/ipd/admissions', { params }).then((r) => r.data),
    get: (id: number) => httpClient.get<IpdAdmissionDetail>(`/ipd/admissions/${id}`).then((r) => r.data),
    admit: (payload: AdmitPatientRequest) =>
      httpClient.post<IpdAdmissionDetail>('/ipd/admissions', payload).then((r) => r.data),
    transfer: (id: number, payload: BedTransferRequest) =>
      httpClient.post<IpdBedTransfer>(`/ipd/admissions/${id}/transfers`, payload).then((r) => r.data),
  },

  // Clinical Notes (SOAP)
  notes: {
    list: (admissionId: number) =>
      httpClient.get<IpdClinicalNote[]>(`/ipd/admissions/${admissionId}/notes`).then((r) => r.data),
    create: (admissionId: number, payload: CreateClinicalNoteRequest) =>
      httpClient.post<IpdClinicalNote>(`/ipd/admissions/${admissionId}/notes`, payload).then((r) => r.data),
  },

  // Vitals & Intake/Output
  vitals: {
    list: (admissionId: number) =>
      httpClient.get<IpdVitalSign[]>(`/ipd/admissions/${admissionId}/vitals`).then((r) => r.data),
    record: (admissionId: number, payload: RecordVitalsRequest) =>
      httpClient.post<IpdVitalSign>(`/ipd/admissions/${admissionId}/vitals`, payload).then((r) => r.data),
  },

  // Medication Administration Record (MAR)
  medications: {
    list: (admissionId: number) =>
      httpClient.get<IpdMedicationAdmin[]>(`/ipd/admissions/${admissionId}/medications`).then((r) => r.data),
    schedule: (admissionId: number, payload: ScheduleMedicationRequest) =>
      httpClient.post<IpdMedicationAdmin>(`/ipd/admissions/${admissionId}/medications`, payload).then((r) => r.data),
    administer: (adminId: number, payload: AdministerMedicationRequest) =>
      httpClient.patch<IpdMedicationAdmin>(`/ipd/medications/${adminId}/administer`, payload).then((r) => r.data),
  },

  // Inpatient Billing & Folio Charges
  charges: {
    list: (admissionId: number) =>
      httpClient.get<IpdCharge[]>(`/ipd/admissions/${admissionId}/charges`).then((r) => r.data),
    add: (admissionId: number, payload: AddChargeRequest) =>
      httpClient.post<IpdCharge>(`/ipd/admissions/${admissionId}/charges`, payload).then((r) => r.data),
  },

  // Discharge & Summary
  discharge: {
    saveSummary: (admissionId: number, payload: DischargeSummaryRequest) =>
      httpClient.post<IpdDischargeSummary>(`/ipd/admissions/${admissionId}/discharge-summary`, payload).then((r) => r.data),
    finalize: (admissionId: number) =>
      httpClient.post<IpdAdmissionDetail>(`/ipd/admissions/${admissionId}/finalize-discharge`).then((r) => r.data),
  },
};
