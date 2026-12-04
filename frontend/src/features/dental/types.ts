export type DentalVisitType =
  | 'CONSULTATION'
  | 'FOLLOW_UP'
  | 'EMERGENCY_PAIN'
  | 'ORTHO_ADJUSTMENT'
  | 'IMPLANT_STAGE'
  | 'ORAL_SURGERY';

export type DentalVisitStatus =
  | 'CHECKED_IN'
  | 'IN_CONSULTATION'
  | 'PROCEDURE_IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type DentalTreatmentStatus =
  | 'SCHEDULED'
  | 'CONSENT_SIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type DentalCategory =
  | 'RESTORATIVE'
  | 'ENDODONTICS'
  | 'PROSTHODONTICS'
  | 'ORTHODONTICS'
  | 'IMPLANTOLOGY'
  | 'ORAL_SURGERY'
  | 'PERIODONTICS'
  | 'PEDIATRIC'
  | 'RADIOLOGY_DENTAL'
  | 'CONSULTATION';

export type ToothStatus =
  | 'HEALTHY'
  | 'CARIES'
  | 'FILLED'
  | 'CROWN'
  | 'RCT'
  | 'MISSING'
  | 'IMPLANT'
  | 'EXTRACTION_NEEDED'
  | 'ORTHO_BRACKET';

export interface ToothChartEntry {
  fdi: string;
  status: ToothStatus;
  surfaces: string[];
  notes?: string;
}

export interface DentalStats {
  totalVisitsToday: number;
  activeTreatments: number;
  completedTreatmentsToday: number;
  activePackages: number;
  collectedRevenueToday: number;
  pendingDuesToday: number;
}

export interface DentalCatalogItem {
  id: number;
  code: string;
  name: string;
  category: string;
  defaultSessions: number;
  durationMinutes: number;
  unitPrice: number;
  packagePrice: number | null;
  toothRequired: boolean;
  contraindications: string | null;
  consumableItemId: number | null;
  consumableQty: number | null;
  active: boolean;
}

export interface DentalCatalogRequest {
  code: string;
  name: string;
  category: string;
  defaultSessions: number;
  durationMinutes: number;
  unitPrice: number;
  packagePrice?: number | null;
  toothRequired?: boolean;
  contraindications?: string;
  consumableItemId?: number | null;
  consumableQty?: number | null;
}

export interface DentalVisit {
  id: number;
  visitNumber: string;
  visitDate: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  patientAgeGender: string | null;
  doctorId: number | null;
  doctorName: string;
  status: DentalVisitStatus;
  visitType: DentalVisitType;
  chiefComplaint: string | null;
  medicalAlerts: string | null;
  oralHygieneStatus: string | null;
  periodontalNotes: string | null;
  occlusionType: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  odontogramJson: string | null;
  homeCareAdvice: string | null;
  followUpDate: string | null;
  consultationFee: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  createdAt: string;
}

export interface DentalTreatment {
  id: number;
  sessionNumber: string;
  visitId: number | null;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  procedureId: number | null;
  procedureName: string;
  category: string;
  packageCode: string | null;
  sessionIndex: number;
  totalSessions: number;
  toothNumbers: string | null;
  toothSurfaces: string | null;
  arch: string | null;
  scheduledDate: string;
  performedAt: string | null;
  performedBy: string | null;
  status: DentalTreatmentStatus;
  anesthesiaUsed: string | null;
  clinicalNotes: string | null;
  postOpInstructions: string | null;
  complications: string | null;
  consentSigned: boolean;
  consentSignatureData: string | null;
  consentSignedAt: string | null;
  consentSignedBy: string | null;
  consumableItemId: number | null;
  consumableQty: number | null;
  consumableDeducted: boolean;
  feeAmount: number;
  discountAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
}

export interface DentalPrescriptionLink {
  id: number;
  visitId: number;
  linkType: 'PHARMACY_RX' | 'LAB_ORDER';
  prescriptionId: number;
  prescriptionNumber: string;
  summary: string | null;
  orderedBy: string | null;
  createdAt: string;
}

export interface DentalVisitDetail {
  visit: DentalVisit;
  treatments: DentalTreatment[];
  prescriptions: DentalPrescriptionLink[];
}

export interface CreateDentalVisitRequest {
  patientId?: number | null;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  patientAgeGender?: string;
  doctorId?: number | null;
  doctorName?: string;
  visitType?: string;
  chiefComplaint?: string;
  medicalAlerts?: string;
  consultationFee?: number;
  collectPaymentNow?: boolean;
  paymentMethod?: string;
}

export interface UpdateDentalEmrRequest {
  chiefComplaint?: string;
  medicalAlerts?: string;
  oralHygieneStatus?: string;
  periodontalNotes?: string;
  occlusionType?: string;
  diagnosis?: string;
  treatmentPlan?: string;
  odontogramJson?: string;
  homeCareAdvice?: string;
  followUpDate?: string | null;
  status?: string;
}

export interface CreateDentalTreatmentRequest {
  visitId?: number | null;
  patientId: number;
  procedureId?: number | null;
  procedureName?: string;
  category?: string;
  scheduledDate?: string;
  performedBy?: string;
  toothNumbers?: string;
  toothSurfaces?: string;
  arch?: string;
  totalSessions?: number;
  feeAmount?: number;
  discountAmount?: number;
  collectPaymentNow?: boolean;
  paymentMethod?: string;
  usePackagePrice?: boolean;
  packageCode?: string;
}

export interface UpdateDentalTreatmentRequest {
  status?: string;
  toothNumbers?: string;
  toothSurfaces?: string;
  arch?: string;
  anesthesiaUsed?: string;
  clinicalNotes?: string;
  postOpInstructions?: string;
  complications?: string;
  consentSigned?: boolean;
  performedBy?: string;
  consumableItemId?: number | null;
  consumableQty?: number | null;
}

export interface CreateDentalLabOrderRequest {
  testIds: number[];
  priority?: string;
  clinicalNotes?: string;
  confirmOrder?: boolean;
}

export interface CreateDentalPrescriptionRequest {
  diagnosis?: string;
  validUntil?: string;
  notes?: string;
  items: {
    itemId: number;
    dosage: string;
    frequency?: string;
    durationDays?: number;
    quantityPrescribed: number;
    unitType?: string;
    instructions?: string;
  }[];
}

export interface IssueDentalInvoiceRequest {
  taxRate?: number | null;
  buyerPan?: string;
  notes?: string;
}
