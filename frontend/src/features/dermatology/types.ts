export type DermVisitType = 'CONSULTATION' | 'FOLLOW_UP' | 'LASER_SESSION' | 'AESTHETIC_PROCEDURE';
export type DermVisitStatus =
  | 'CHECKED_IN'
  | 'IN_CONSULTATION'
  | 'PROCEDURE_IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type DermSessionStatus =
  | 'SCHEDULED'
  | 'CONSENT_SIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type DermPhotoPhase = 'BEFORE' | 'AFTER' | 'DERMOSCOPY' | 'FOLLOW_UP';
export type DermCategory =
  | 'LASER'
  | 'PEEL'
  | 'INJECTABLE'
  | 'HAIR_PRP'
  | 'FACIAL'
  | 'SURGICAL'
  | 'CONSULTATION';

export interface DermStats {
  totalVisitsToday: number;
  activeProcedures: number;
  completedSessionsToday: number;
  totalPhotos: number;
  collectedRevenueToday: number;
  pendingDuesToday: number;
}

export interface DermCatalogItem {
  id: number;
  code: string;
  name: string;
  category: string;
  defaultSessions: number;
  durationMinutes: number;
  unitPrice: number;
  packagePrice: number | null;
  deviceName: string | null;
  wavelengthNm: string | null;
  contraindications: string | null;
  consumableItemId: number | null;
  consumableQty: number | null;
  active: boolean;
}

export interface DermCatalogRequest {
  code: string;
  name: string;
  category: string;
  defaultSessions: number;
  durationMinutes: number;
  unitPrice: number;
  packagePrice?: number | null;
  deviceName?: string;
  wavelengthNm?: string;
  contraindications?: string;
  consumableItemId?: number | null;
  consumableQty?: number | null;
}

export interface DermVisit {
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
  status: DermVisitStatus;
  visitType: DermVisitType;
  fitzpatrickType: string | null;
  skinType: string | null;
  hairScalpType: string | null;
  chiefComplaint: string | null;
  lesionLocation: string | null;
  lesionMorphology: string | null;
  dermoscopyFindings: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  homeCareRegimen: string | null;
  sunscreenAdvice: string | null;
  followUpDate: string | null;
  consultationFee: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  createdAt: string;
}

export interface DermSession {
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
  scheduledDate: string;
  performedAt: string | null;
  performedBy: string | null;
  status: DermSessionStatus;
  bodyArea: string | null;
  deviceUsed: string | null;
  fluenceJCm2: string | null;
  pulseWidthMs: string | null;
  spotSizeMm: string | null;
  wavelengthNm: string | null;
  passesCount: number | null;
  coolingMethod: string | null;
  consentSigned: boolean;
  consentSignatureData: string | null;
  consentSignedAt: string | null;
  consentSignedBy: string | null;
  patchTestDone: boolean;
  postCareNotes: string | null;
  adverseReaction: string | null;
  consumableItemId: number | null;
  consumableQty: number | null;
  consumableDeducted: boolean;
  injectionMapJson: string | null;
  safetyChecklistJson?: string | null;
  feeAmount: number;
  discountAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
}

export interface IssueDermInvoiceRequest {
  taxRate?: number | null;
  buyerPan?: string;
  notes?: string;
}

export interface DermPhoto {
  id: number;
  visitId: number | null;
  sessionId: number | null;
  patientId: number;
  patientName: string;
  patientMrn: string | null;
  phase: DermPhotoPhase;
  bodyArea: string | null;
  caption: string | null;
  takenDate: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface DermPrescriptionLink {
  id: number;
  visitId: number;
  linkType: 'PHARMACY_RX' | 'LAB_ORDER';
  prescriptionId: number;
  prescriptionNumber: string;
  summary: string | null;
  orderedBy: string | null;
  createdAt: string;
}

export interface CreateDermLabOrderRequest {
  testIds: number[];
  priority?: string;
  clinicalNotes?: string;
  confirmOrder?: boolean;
}

export interface DermVisitDetail {
  visit: DermVisit;
  sessions: DermSession[];
  photos: DermPhoto[];
  prescriptions: DermPrescriptionLink[];
}

export interface CreateDermVisitRequest {
  patientId?: number | null;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  patientAgeGender?: string;
  doctorId?: number | null;
  doctorName?: string;
  visitType?: string;
  fitzpatrickType?: string;
  chiefComplaint?: string;
  consultationFee?: number;
  collectPaymentNow?: boolean;
  paymentMethod?: string;
}

export interface UpdateDermEmrRequest {
  fitzpatrickType?: string;
  skinType?: string;
  hairScalpType?: string;
  chiefComplaint?: string;
  lesionLocation?: string;
  lesionMorphology?: string;
  dermoscopyFindings?: string;
  diagnosis?: string;
  treatmentPlan?: string;
  homeCareRegimen?: string;
  sunscreenAdvice?: string;
  followUpDate?: string | null;
  status?: string;
}

export interface CreateDermSessionRequest {
  visitId?: number | null;
  patientId: number;
  procedureId?: number | null;
  procedureName?: string;
  category?: string;
  scheduledDate?: string;
  performedBy?: string;
  bodyArea?: string;
  deviceUsed?: string;
  wavelengthNm?: string;
  totalSessions?: number;
  feeAmount?: number;
  discountAmount?: number;
  collectPaymentNow?: boolean;
  paymentMethod?: string;
  usePackagePrice?: boolean;
  packageCode?: string;
}

export interface UpdateDermSessionRequest {
  status?: string;
  bodyArea?: string;
  deviceUsed?: string;
  fluenceJCm2?: string;
  pulseWidthMs?: string;
  spotSizeMm?: string;
  wavelengthNm?: string;
  passesCount?: number | null;
  coolingMethod?: string;
  consentSigned?: boolean;
  patchTestDone?: boolean;
  performedBy?: string;
  postCareNotes?: string;
  adverseReaction?: string;
  consumableItemId?: number | null;
  consumableQty?: number | null;
  injectionMapJson?: string | null;
  safetyChecklistJson?: string | null;
}

export interface InjectionPoint {
  id: string;
  x: number;
  y: number;
  zone: string;
  units: string;
  product?: string;
  view?: 'face' | 'scalp' | 'body';
}

export interface CreateDermPrescriptionRequest {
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

export interface CategoryRevenueRow {
  category: string;
  sessions: number;
  collected: number;
  dues: number;
}

export interface ProcedurePerformanceRow {
  procedureName: string;
  category: string;
  sessions: number;
  collected: number;
}

export interface ProviderPerformanceRow {
  providerName: string;
  visits: number;
  sessions: number;
  collected: number;
}

export interface DailyRevenuePoint {
  date: string;
  visits: number;
  sessions: number;
  collected: number;
}

export interface DermAnalytics {
  fromDate: string;
  toDate: string;
  totalVisits: number;
  totalSessions: number;
  completedSessions: number;
  consultationRevenue: number;
  procedureRevenue: number;
  transplantRevenue: number;
  totalCollected: number;
  totalDues: number;
  activePackages: number;
  completedPackages: number;
  packageCompletionRatePct: number;
  hairTransplantCases: number;
  totalTransplantGrafts: number;
  revenueByCategory: CategoryRevenueRow[];
  topProcedures: ProcedurePerformanceRow[];
  providerPerformance: ProviderPerformanceRow[];
  dailyTrend: DailyRevenuePoint[];
}

export interface HairTransplantCase {
  id: number;
  caseNumber: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  visitId: number | null;
  encounterId: number | null;
  procedureDate: string;
  technique: string;
  norwoodStage: string | null;
  leadSurgeon: string;
  assistantTeam: string | null;
  donorArea: string;
  punchSizeMm: number | null;
  anesthesiaType: string | null;
  graftsSingle: number;
  graftsDouble: number;
  graftsTriple: number;
  graftsQuad: number;
  totalGrafts: number;
  totalHairs: number;
  transectionRatePct: number | null;
  zoneBreakdownJson: string | null;
  extractionStartTime: string | null;
  extractionEndTime: string | null;
  implantationStartTime: string | null;
  implantationEndTime: string | null;
  prpAdjunct: boolean;
  graftPricePerUnit: number;
  packageFee: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMethod: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  status: string;
  operativeNotes: string | null;
  postOpInstructions: string | null;
  createdAt: string;
}

export interface HairTransplantPayload {
  patientId?: number | null;
  patientName?: string;
  patientMrn?: string;
  patientPhone?: string;
  visitId?: number | null;
  procedureDate: string;
  technique: string;
  norwoodStage?: string;
  leadSurgeon: string;
  assistantTeam?: string;
  donorArea: string;
  punchSizeMm?: number | null;
  anesthesiaType?: string;
  graftsSingle: number;
  graftsDouble: number;
  graftsTriple: number;
  graftsQuad: number;
  transectionRatePct?: number | null;
  zoneBreakdownJson?: string;
  extractionStartTime?: string;
  extractionEndTime?: string;
  implantationStartTime?: string;
  implantationEndTime?: string;
  prpAdjunct: boolean;
  graftPricePerUnit: number;
  packageFee: number;
  paidAmount: number;
  paymentMethod?: string;
  status: string;
  operativeNotes?: string;
  postOpInstructions?: string;
}

export interface DermPayoutPreview {
  providerId: number | null;
  providerName: string;
  periodFrom: string;
  periodTo: string;
  sessionsCount: number;
  grossProcedureRevenue: number;
  consumableDeduction: number;
  netCommissionableBase: number;
  commissionPct: number;
  payoutAmount: number;
  tdsPct: number;
  tdsAmount: number;
  netPayableAmount: number;
}

export interface DermPayout {
  id: number;
  payoutNumber: string;
  providerId: number | null;
  providerName: string;
  providerRole: string;
  periodFrom: string;
  periodTo: string;
  sessionsCount: number;
  grossProcedureRevenue: number;
  consumableDeduction: number;
  netCommissionableBase: number;
  commissionPct: number;
  payoutAmount: number;
  tdsPct: number;
  tdsAmount: number;
  netPayableAmount: number;
  status: string;
  paymentMethod: string | null;
  paidAt: string | null;
  journalEntryId: number | null;
  notes: string | null;
  createdAt: string;
}

export interface DermPayoutCreatePayload {
  providerId?: number | null;
  providerName: string;
  providerRole: string;
  periodFrom: string;
  periodTo: string;
  sessionsCount?: number;
  grossProcedureRevenue?: number;
  consumableDeduction: number;
  commissionPct: number;
  tdsPct?: number;
  notes?: string;
}
