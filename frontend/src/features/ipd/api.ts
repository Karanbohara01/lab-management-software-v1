import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  IpdStats,
  IpdWard,
  IpdBed,
  IpdBedTransfer,
  IpdAdmission,
  IpdClinicalNote,
  IpdVitalSign,
  IpdMedicationAdmin,
  IpdCharge,
  IpdDeposit,
  IpdHandover,
  IpdDischargeSummary,
  DailyBillingRunResponse,
  NursingWorklistResponse,
  WardRequest,
  BedRequest,
  BedStatus,
  AdmissionCreateRequest,
  ClinicalProfileRequest,
  BedTransferRequest,
  ClinicalNoteRequest,
  VitalSignRequest,
  MedicationAdminRequest,
  ChargeRequest,
  VoidChargeRequest,
  DepositRequest,
  SettleBillRequest,
  HandoverRequest,
  DischargeSummaryRequest,
} from './types';

export const ipdApi = {
  stats: () => httpClient.get<IpdStats>('/ipd/stats').then((r) => r.data),

  wards: {
    list: () => httpClient.get<IpdWard[]>('/ipd/wards').then((r) => r.data),
    create: (payload: WardRequest) => httpClient.post<IpdWard>('/ipd/wards', payload).then((r) => r.data),
    update: (wardId: number, payload: WardRequest) =>
      httpClient.put<IpdWard>(`/ipd/wards/${wardId}`, payload).then((r) => r.data),
  },

  beds: {
    list: (wardId?: number) =>
      httpClient.get<IpdBed[]>('/ipd/beds', { params: wardId ? { wardId } : undefined }).then((r) => r.data),
    create: (payload: BedRequest) => httpClient.post<IpdBed>('/ipd/beds', payload).then((r) => r.data),
    update: (bedId: number, payload: BedRequest) =>
      httpClient.put<IpdBed>(`/ipd/beds/${bedId}`, payload).then((r) => r.data),
    updateStatus: (bedId: number, status: BedStatus) =>
      httpClient.patch<IpdBed>(`/ipd/beds/${bedId}/status`, null, { params: { status } }).then((r) => r.data),
  },

  nursingWorklist: (wardId?: number) =>
    httpClient
      .get<NursingWorklistResponse>('/ipd/nursing-worklist', { params: wardId ? { wardId } : undefined })
      .then((r) => r.data),

  admissions: {
    list: (params?: { status?: string; wardId?: number; search?: string; page?: number; size?: number }) =>
      httpClient.get<PageResponse<IpdAdmission>>('/ipd/admissions', { params }).then((r) => r.data),
    get: (id: number) => httpClient.get<IpdAdmission>(`/ipd/admissions/${id}`).then((r) => r.data),
    byPatient: (patientId: number) =>
      httpClient.get<IpdAdmission[]>(`/ipd/admissions/by-patient/${patientId}`).then((r) => r.data),
    admit: (payload: AdmissionCreateRequest) =>
      httpClient.post<IpdAdmission>('/ipd/admissions', payload).then((r) => r.data),
    updateClinicalProfile: (id: number, payload: ClinicalProfileRequest) =>
      httpClient.patch<IpdAdmission>(`/ipd/admissions/${id}/clinical-profile`, payload).then((r) => r.data),
  },

  transfers: {
    list: (admissionId: number) =>
      httpClient.get<IpdBedTransfer[]>(`/ipd/admissions/${admissionId}/transfers`).then((r) => r.data),
    create: (payload: BedTransferRequest) =>
      httpClient.post<IpdAdmission>('/ipd/transfers', payload).then((r) => r.data),
  },

  notes: {
    list: (admissionId: number) =>
      httpClient.get<IpdClinicalNote[]>(`/ipd/admissions/${admissionId}/notes`).then((r) => r.data),
    create: (admissionId: number, payload: ClinicalNoteRequest) =>
      httpClient.post<IpdClinicalNote>(`/ipd/admissions/${admissionId}/notes`, payload).then((r) => r.data),
  },

  vitals: {
    list: (admissionId: number) =>
      httpClient.get<IpdVitalSign[]>(`/ipd/admissions/${admissionId}/vitals`).then((r) => r.data),
    record: (admissionId: number, payload: VitalSignRequest) =>
      httpClient.post<IpdVitalSign>(`/ipd/admissions/${admissionId}/vitals`, payload).then((r) => r.data),
  },

  medications: {
    list: (admissionId: number) =>
      httpClient.get<IpdMedicationAdmin[]>(`/ipd/admissions/${admissionId}/medications`).then((r) => r.data),
    schedule: (admissionId: number, payload: MedicationAdminRequest) =>
      httpClient.post<IpdMedicationAdmin>(`/ipd/admissions/${admissionId}/medications`, payload).then((r) => r.data),
    administer: (medId: number, payload: MedicationAdminRequest) =>
      httpClient.patch<IpdMedicationAdmin>(`/ipd/medications/${medId}/administer`, payload).then((r) => r.data),
  },

  handovers: {
    list: (admissionId: number) =>
      httpClient.get<IpdHandover[]>(`/ipd/admissions/${admissionId}/handovers`).then((r) => r.data),
    create: (admissionId: number, payload: HandoverRequest) =>
      httpClient.post<IpdHandover>(`/ipd/admissions/${admissionId}/handovers`, payload).then((r) => r.data),
  },

  charges: {
    list: (admissionId: number) =>
      httpClient.get<IpdCharge[]>(`/ipd/admissions/${admissionId}/charges`).then((r) => r.data),
    add: (admissionId: number, payload: ChargeRequest) =>
      httpClient.post<IpdCharge>(`/ipd/admissions/${admissionId}/charges`, payload).then((r) => r.data),
    voidCharge: (chargeId: number, payload: VoidChargeRequest) =>
      httpClient.patch<IpdCharge>(`/ipd/charges/${chargeId}/void`, payload).then((r) => r.data),
  },

  deposits: {
    list: (admissionId: number) =>
      httpClient.get<IpdDeposit[]>(`/ipd/admissions/${admissionId}/deposits`).then((r) => r.data),
    add: (admissionId: number, payload: DepositRequest) =>
      httpClient.post<IpdDeposit>(`/ipd/admissions/${admissionId}/deposits`, payload).then((r) => r.data),
  },

  billing: {
    postDailyBedCharges: () =>
      httpClient.post<DailyBillingRunResponse>('/ipd/billing/post-daily-bed-charges').then((r) => r.data),
    settleBill: (admissionId: number, payload: SettleBillRequest) =>
      httpClient.post<IpdAdmission>(`/ipd/admissions/${admissionId}/settle-bill`, payload).then((r) => r.data),
  },

  discharge: {
    getSummary: (admissionId: number) =>
      httpClient.get<IpdDischargeSummary>(`/ipd/admissions/${admissionId}/discharge-summary`).then((r) => r.data),
    saveSummary: (admissionId: number, payload: DischargeSummaryRequest) =>
      httpClient
        .post<IpdDischargeSummary>(`/ipd/admissions/${admissionId}/discharge-summary`, payload)
        .then((r) => r.data),
    finalize: (admissionId: number) =>
      httpClient.post<IpdAdmission>(`/ipd/admissions/${admissionId}/discharge`).then((r) => r.data),
  },
};
