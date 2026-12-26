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
  openLabCases?: number;
  overdueLabCases?: number;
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
  chairName?: string | null;
  scheduledTime?: string | null;
  chiefComplaint: string | null;
  medicalAlerts: string | null;
  oralHygieneStatus: string | null;
  periodontalNotes: string | null;
  occlusionType: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  treatmentQuoteJson?: string | null;
  odontogramJson: string | null;
  perioChartJson?: string | null;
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
  consentTemplateType?: string | null;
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
  linkType: 'PHARMACY_RX' | 'LAB_ORDER' | 'RADIOLOGY_ORDER';
  prescriptionId: number;
  prescriptionNumber: string;
  summary: string | null;
  orderedBy: string | null;
  createdAt: string;
}

export type DentalLabStage =
  | 'IMPRESSION_TAKEN'
  | 'SENT_TO_LAB'
  | 'TRY_IN'
  | 'RECEIVED'
  | 'SEATED'
  | 'REMAKE'
  | 'CANCELLED';

export interface DentalLabCase {
  id: number;
  caseNumber: string;
  visitId: number | null;
  treatmentSessionId: number | null;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  doctorName: string;
  labName: string;
  labContact: string | null;
  prosthesisType: string;
  material: string;
  shade: string | null;
  toothNumbers: string | null;
  arch: string | null;
  stage: DentalLabStage;
  sentDate: string | null;
  dueDate: string | null;
  receivedDate: string | null;
  seatedDate: string | null;
  labCost: number;
  notes: string | null;
  overdue: boolean;
  createdAt: string;
}

export interface CreateDentalLabCaseRequest {
  visitId?: number | null;
  treatmentSessionId?: number | null;
  patientId?: number | null;
  patientName?: string;
  patientMrn?: string;
  doctorName?: string;
  labName: string;
  labContact?: string;
  prosthesisType: string;
  material: string;
  shade?: string;
  toothNumbers?: string;
  arch?: string;
  sentDate?: string;
  dueDate?: string;
  labCost?: number;
  notes?: string;
}

export interface UpdateDentalLabCaseRequest {
  labName?: string;
  labContact?: string;
  prosthesisType?: string;
  material?: string;
  shade?: string;
  toothNumbers?: string;
  arch?: string;
  stage?: DentalLabStage;
  sentDate?: string;
  dueDate?: string;
  receivedDate?: string;
  seatedDate?: string;
  labCost?: number;
  notes?: string;
}

export type DentalPhotoModality =
  | 'IOPA_XRAY'
  | 'OPG'
  | 'CBCT'
  | 'BITEWING'
  | 'INTRAORAL_PHOTO'
  | 'SMILE_BEFORE'
  | 'SMILE_AFTER';

export interface DentalClinicalPhoto {
  id: number;
  visitId: number | null;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  toothNumber: string | null;
  modality: DentalPhotoModality | string;
  caption: string | null;
  takenDate: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface CreateDentalRadiologyOrderRequest {
  clinicalIndication?: string;
  urgency?: string;
  notes?: string;
  items: {
    procedureId?: number | null;
    procedureCode: string;
    procedureName: string;
    modalityCode: string;
    price?: number;
  }[];
}

export interface DentalDailyTrendPoint {
  date: string;
  visits: number;
  treatments: number;
  collectedRevenue: number;
  billedRevenue: number;
}

export interface DentalCategoryBreakdownPoint {
  category: string;
  count: number;
  revenue: number;
}

export interface DentalStageCountPoint {
  stage: string;
  count: number;
}

export interface DentalChairLoadPoint {
  chairName: string;
  scheduledCount: number;
  activeCount: number;
  completedCount: number;
}

export interface DentalAnalytics {
  days: number;
  totalCollected: number;
  totalPending: number;
  totalVisits: number;
  totalTreatments: number;
  dailyTrend: DentalDailyTrendPoint[];
  categoryBreakdown: DentalCategoryBreakdownPoint[];
  labCaseStages: DentalStageCountPoint[];
  chairLoads: DentalChairLoadPoint[];
}

export interface DentalVisitDetail {
  visit: DentalVisit;
  treatments: DentalTreatment[];
  prescriptions: DentalPrescriptionLink[];
  labCases?: DentalLabCase[];
  photos?: DentalClinicalPhoto[];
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
  chairName?: string;
  scheduledTime?: string;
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
  treatmentQuoteJson?: string;
  odontogramJson?: string;
  perioChartJson?: string;
  homeCareAdvice?: string;
  followUpDate?: string | null;
  status?: string;
  chairName?: string;
  scheduledTime?: string;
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

export type DentalConsentTemplateType =
  | 'GENERAL_DENTAL'
  | 'SURGICAL_EXTRACTION'
  | 'DENTAL_IMPLANT'
  | 'ROOT_CANAL'
  | 'ORTHODONTICS';

export interface DoctorPayoutRow {
  doctorName: string;
  specialization: string;
  sessionsCount: number;
  labCasesCount: number;
  grossRevenue: number;
  labCostDeducted: number;
  netRevenue: number;
  sharePercent: number;
  deductLabCost: boolean;
  specialistPayable: number;
  clinicRetained: number;
  alreadySettled: number;
  balancePayable: number;
}

export interface DentalPayoutSettlement {
  id: number;
  settlementNumber: string;
  doctorName: string;
  periodFrom: string;
  periodTo: string;
  sessionsCount: number;
  grossRevenue: number;
  labCostDeducted: number;
  netRevenue: number;
  sharePercent: number;
  payableAmount: number;
  paymentMethod: string;
  referenceNumber: string | null;
  status: string;
  settledAt: string;
  settledBy: string | null;
  notes: string | null;
}

export interface DentalPayoutSummary {
  periodFrom: string;
  periodTo: string;
  totalGrossRevenue: number;
  totalLabCost: number;
  totalNetRevenue: number;
  totalSpecialistPayable: number;
  totalClinicRetained: number;
  doctors: DoctorPayoutRow[];
  recentSettlements: DentalPayoutSettlement[];
}

export interface SaveSpecialistRuleRequest {
  doctorName: string;
  doctorId?: number | null;
  specialization?: string;
  sharePercent: number;
  deductLabCost: boolean;
  notes?: string;
}

export interface SettleDoctorPayoutRequest {
  doctorName: string;
  periodFrom: string;
  periodTo: string;
  sessionsCount: number;
  grossRevenue: number;
  labCostDeducted: number;
  netRevenue: number;
  sharePercent: number;
  payableAmount: number;
  paymentMethod?: string;
  referenceNumber?: string;
  notes?: string;
}

export type DentalRecallType = 'FOLLOW_UP' | 'LAB_READY' | 'SIX_MONTH_RECALL' | 'ORTHO_ADJUSTMENT';
export type DentalRecallChannel = 'WHATSAPP' | 'SMS' | 'PHONE';

export interface DentalRecallLog {
  id: number;
  patientId: number | null;
  patientName: string;
  patientPhone: string | null;
  visitId: number | null;
  labCaseId: number | null;
  recallType: DentalRecallType;
  channel: DentalRecallChannel;
  language: 'EN' | 'NE';
  messageBody: string;
  sentBy: string | null;
  sentAt: string;
}

export interface CreateDentalRecallRequest {
  patientId?: number | null;
  patientName: string;
  patientPhone?: string | null;
  visitId?: number | null;
  labCaseId?: number | null;
  recallType?: DentalRecallType;
  channel?: DentalRecallChannel;
  language?: 'EN' | 'NE';
  messageBody: string;
}
