export type OpdVisitType = 'NEW' | 'FOLLOW_UP' | 'EMERGENCY' | 'REVIEW';
export type OpdTriagePriority = 'ROUTINE' | 'URGENT' | 'EMERGENCY';
export type OpdVisitStatus =
  | 'WAITING'
  | 'VITALS_DONE'
  | 'IN_CONSULTATION'
  | 'COMPLETED'
  | 'ADMITTED_TO_IPD'
  | 'CANCELLED';

export interface OpdStats {
  totalVisitsToday: number;
  waitingCount: number;
  vitalsDoneCount: number;
  inConsultationCount: number;
  completedCount: number;
  admittedCount: number;
  emergencyCount: number;
  collectedFeeToday: number;
  pendingFeeToday: number;
}

export interface OpdVital {
  id: number;
  visitId: number;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulseBpm: number | null;
  temperatureC: number | null;
  spo2Percent: number | null;
  respiratoryRate: number | null;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  bloodSugarMgdl: number | null;
  painScore: number | null;
  allergies: string | null;
  triageNotes: string | null;
  recordedBy: string | null;
  recordedAt: string;
}

export interface OpdConsultation {
  id: number;
  visitId: number;
  chiefComplaint: string | null;
  historyOfPresentIllness: string | null;
  pastMedicalHistory: string | null;
  physicalExamination: string | null;
  provisionalDiagnosis: string | null;
  finalDiagnosis: string | null;
  icd10Code: string | null;
  clinicalPlan: string | null;
  dietAndLifestyleAdvice: string | null;
  followUpDate: string | null;
  followUpNotes: string | null;
  referredToDepartment: string | null;
  doctorId: number | null;
  doctorName: string | null;
  doctorNmc: string | null;
  signedAt: string | null;
}

export interface OpdOrderLink {
  id: number;
  visitId: number;
  orderType: 'LAB' | 'RADIOLOGY' | 'PROCEDURE' | 'PHARMACY_RX' | 'IPD_ADMISSION';
  targetId: number | null;
  targetReference: string;
  summary: string | null;
  orderedBy: string | null;
  orderedAt: string;
}

export interface OpdVisit {
  id: number;
  visitNumber: string;
  tokenNumber: number;
  tokenDisplay: string;
  visitDate: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  patientAgeGender: string | null;
  doctorId: number | null;
  doctorName: string;
  doctorNmc: string | null;
  departmentName: string | null;
  roomNumber: string | null;
  appointmentId: number | null;
  visitType: OpdVisitType;
  triagePriority: OpdTriagePriority;
  status: OpdVisitStatus;
  chiefComplaint: string | null;
  consultationFee: number;
  discountAmount: number;
  netFee: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  paidAt: string | null;
  checkedInAt: string;
  calledAt: string | null;
  completedAt: string | null;
  followUpDate: string | null;
  linkedIpdAdmissionId: number | null;
  invoiceId?: number | null;
  invoiceNumber?: string | null;
  notes: string | null;
  latestVital: OpdVital | null;
}

export interface OpdVisitDetail {
  visit: OpdVisit;
  vitals: OpdVital[];
  consultation: OpdConsultation | null;
  linkedOrders: OpdOrderLink[];
}

export interface CreateOpdVisitRequest {
  patientId?: number | null;
  patientName: string;
  patientMrn?: string;
  patientPhone?: string;
  patientAgeGender?: string;
  doctorId?: number | null;
  doctorName?: string;
  doctorNmc?: string;
  departmentName?: string;
  roomNumber?: string;
  appointmentId?: number | null;
  visitType?: OpdVisitType;
  triagePriority?: OpdTriagePriority;
  chiefComplaint?: string;
  consultationFee?: number;
  discountAmount?: number;
  collectPaymentNow?: boolean;
  paymentMethod?: string;
  notes?: string;
}

export interface RecordOpdVitalsRequest {
  bpSystolic?: number | null;
  bpDiastolic?: number | null;
  pulseBpm?: number | null;
  temperatureC?: number | null;
  spo2Percent?: number | null;
  respiratoryRate?: number | null;
  weightKg?: number | null;
  heightCm?: number | null;
  bloodSugarMgdl?: number | null;
  painScore?: number | null;
  allergies?: string;
  triagePriority?: OpdTriagePriority;
  triageNotes?: string;
  recordedBy?: string;
}

export interface SaveOpdConsultationRequest {
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  pastMedicalHistory?: string;
  physicalExamination?: string;
  provisionalDiagnosis?: string;
  finalDiagnosis?: string;
  icd10Code?: string;
  clinicalPlan?: string;
  dietAndLifestyleAdvice?: string;
  followUpDate?: string | null;
  followUpNotes?: string;
  referredToDepartment?: string;
  completeVisit?: boolean;
}

export interface CreateOpdLabOrderRequest {
  testIds: number[];
  priority?: 'ROUTINE' | 'URGENT' | 'STAT';
  clinicalNotes?: string;
  confirmOrder?: boolean;
}

export interface CreateOpdRadiologyOrderRequest {
  items: {
    procedureId?: number;
    procedureCode: string;
    procedureName: string;
    modalityCode: string;
    price: number;
  }[];
  urgency?: string;
  clinicalIndication?: string;
  notes?: string;
}

export interface CreateOpdPrescriptionRequest {
  items: {
    itemId: number;
    dosage: string;
    frequency?: string;
    durationDays?: number;
    quantityPrescribed: number;
    unitType?: string;
    instructions?: string;
  }[];
  diagnosis?: string;
  validUntil?: string | null;
  notes?: string;
}

export interface AdmitFromOpdRequest {
  wardId: number;
  bedId: number;
  admittingDiagnosis: string;
  triageLevel?: string;
  initialDepositAmount?: number;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  relationship?: string;
  dietOrder?: string;
  notes?: string;
}

export interface OpdClinicalTemplate {
  id: number;
  name: string;
  specialty: string;
  chiefComplaint: string | null;
  historyOfPresentIllness: string | null;
  physicalExamination: string | null;
  provisionalDiagnosis: string | null;
  finalDiagnosis: string | null;
  icd10Code: string | null;
  clinicalPlan: string | null;
  dietAndLifestyleAdvice: string | null;
  defaultFollowUpDays: number | null;
}

export interface OpdAnalytics {
  days: number;
  totalVisits: number;
  completedVisits: number;
  emergencyVisits: number;
  totalNetFees: number;
  totalCollected: number;
  avgWaitMinutes: number;
  avgConsultMinutes: number;
  dailyTrend: { date: string; label: string; visits: number; revenue: number }[];
  doctorWorkload: { doctorName: string; departmentName: string; visits: number; revenue: number }[];
  departmentMix: { department: string; visits: number; revenue: number; percent: number }[];
}

export interface OpdFollowUpRow {
  visitId: number;
  visitNumber: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  doctorName: string;
  departmentName: string | null;
  lastVisitDate: string;
  followUpDate: string;
  daysUntilDue: number;
  diagnosis: string | null;
  followUpNotes: string | null;
}

export interface OpdPatientHistoryVisit {
  visitId: number;
  visitNumber: string;
  visitDate: string;
  doctorName: string;
  departmentName: string | null;
  status: string;
  chiefComplaint: string | null;
  finalDiagnosis: string | null;
  icd10Code: string | null;
  clinicalPlan: string | null;
  followUpDate: string | null;
  vital: OpdVital | null;
}

export interface OpdProcedureCatalogItem {
  id: number;
  code: string;
  name: string;
  category: string;
  departmentName: string | null;
  unitPrice: number;
  durationMinutes: number;
  active: boolean;
}

export interface OpdProcedureCatalogPayload {
  code: string;
  name: string;
  category: string;
  departmentName?: string;
  unitPrice: number;
  durationMinutes: number;
  active?: boolean;
}

export interface OpdProcedureOrder {
  id: number;
  orderNumber: string;
  orderDate: string;
  opdVisitId: number | null;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  procedureId: number | null;
  procedureCode: string | null;
  procedureName: string;
  category: string;
  departmentName: string | null;
  doctorId: number | null;
  doctorName: string | null;
  performedBy: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  netAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  status: 'ORDERED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  invoiceId: number | null;
  invoiceNumber: string | null;
  clinicalNotes: string | null;
  createdAt: string;
}

export interface CreateOpdProcedureFromVisitRequest {
  items: {
    procedureId?: number;
    procedureName?: string;
    category?: string;
    unitPrice?: number;
    quantity?: number;
  }[];
  clinicalNotes?: string;
}

export interface OpdProcedureOrderPayload {
  opdVisitId?: number | null;
  patientId?: number | null;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  procedureId?: number | null;
  procedureName?: string;
  category?: string;
  departmentName?: string;
  doctorId?: number | null;
  doctorName?: string;
  performedBy?: string;
  quantity?: number;
  unitPrice?: number;
  discountAmount?: number;
  collectPaymentNow?: boolean;
  paymentMethod?: string;
  clinicalNotes?: string;
}
