import { httpClient } from '@/api/client';

export type EncounterType =
  | 'OPD'
  | 'IPD'
  | 'EMERGENCY'
  | 'DAY_CARE'
  | 'DENTAL'
  | 'DERMATOLOGY'
  | 'LAB_ONLY';

export type EncounterStatus = 'OPEN' | 'CLOSED' | 'CANCELLED';

export interface EncounterListItem {
  id: number;
  encounterNumber: string;
  type: EncounterType;
  status: EncounterStatus;
  startedAt: string | null;
  endedAt: string | null;
  originReference: string | null;
  originStatus: string | null;
  departmentName: string | null;
  doctorName: string | null;
  wardBed: string | null;
  clinicalSummary: string | null;
  labOrderCount: number;
  radiologyOrderCount: number;
  prescriptionCount: number;
  pharmacySaleCount: number;
  invoiceCount: number;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
}

export interface DepartmentChargeBreakdown {
  department: string;
  itemCount: number;
  billed: number;
  paid: number;
  balance: number;
}

export interface LinkedLabOrder {
  id: number;
  orderNumber: string;
  status: string;
  orderedAt: string | null;
  totalAmount: number;
  billedToIpd: boolean;
  testNames: string[];
}

export interface LinkedRadiologyOrder {
  id: number;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  createdAt: string | null;
  totalAmount: number;
  paidAmount: number;
  procedures: string[];
}

export interface LinkedPrescription {
  id: number;
  prescriptionNumber: string;
  status: string;
  doctorName: string;
  diagnosis: string | null;
  createdAt: string | null;
  itemCount: number;
}

export interface LinkedPharmacySale {
  id: number;
  invoiceNumber: string;
  status: string;
  paymentMethod: string;
  createdAt: string | null;
  netTotal: number;
  paidAmount: number;
}

export interface LinkedInvoice {
  id: number;
  invoiceNumber: string | null;
  sourceModule: string;
  sourceReference: string | null;
  status: string;
  issuedAt: string | null;
  totalAmount: number;
  amountPaid: number;
  balance: number;
}

export interface LinkedIpdCharge {
  id: number;
  chargeType: string;
  description: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  chargeDate: string | null;
}

export interface LinkedIpdDeposit {
  id: number;
  receiptNumber: string;
  amount: number;
  paymentMethod: string;
  receivedBy: string;
  receivedAt: string | null;
}

export interface EncounterSummaryResponse {
  id: number;
  encounterNumber: string;
  type: EncounterType;
  status: EncounterStatus;
  startedAt: string | null;
  endedAt: string | null;
  patientId: number | null;
  originReference: string | null;
  originStatus: string | null;
  departmentName: string | null;
  doctorName: string | null;
  wardBed: string | null;
  chiefComplaint: string | null;
  diagnosis: string | null;
  labOrders: LinkedLabOrder[];
  radiologyOrders: LinkedRadiologyOrder[];
  prescriptions: LinkedPrescription[];
  pharmacySales: LinkedPharmacySale[];
  invoices: LinkedInvoice[];
  ipdCharges: LinkedIpdCharge[];
  ipdDeposits: LinkedIpdDeposit[];
  departmentBreakdown: DepartmentChargeBreakdown[];
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
}

export const encountersApi = {
  byPatient: (patientId: number) =>
    httpClient.get<EncounterListItem[]>(`/encounters/patient/${patientId}`).then((r) => r.data),

  summary: (encounterId: number) =>
    httpClient.get<EncounterSummaryResponse>(`/encounters/${encounterId}/summary`).then((r) => r.data),
};
