export interface RadiologyModality {
  id: number;
  code: string; // 'XRAY' | 'USG' | 'CT' | 'MRI' | 'MAMMOGRAPHY' | 'DEXA' | 'OPG';
  name: string;
  roomNumber?: string;
  machineModel?: string;
  aeTitle?: string;
  dicomPort?: number;
  isActive: boolean;
}

export interface RadiologyProcedure {
  id: number;
  code: string;
  name: string;
  modalityCode: string;
  bodyPart: string;
  preparationNotes?: string;
  isContrastRequired: boolean;
  estimatedRadiationDose?: string;
  standardDurationMinutes: number;
  price: number;
  isActive: boolean;
}

/** How soon an imaging order must be done. Mirrors the backend `RadiologyUrgency` enum. */
export type RadiologyUrgency = 'ROUTINE' | 'URGENT' | 'STAT_EMERGENCY';

export const RADIOLOGY_URGENCIES: readonly RadiologyUrgency[] = ['ROUTINE', 'URGENT', 'STAT_EMERGENCY'];

/** Narrows a raw `<select>` value to {@link RadiologyUrgency}; anything else is rejected rather than cast. */
export function isRadiologyUrgency(value: string): value is RadiologyUrgency {
  return (RADIOLOGY_URGENCIES as readonly string[]).includes(value);
}

export interface RadiologyOrderItem {
  id?: number;
  orderId?: number;
  procedureId: number;
  procedureCode: string;
  procedureName: string;
  modalityCode: string;
  price: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'ACQUIRED' | 'REPORTED';
}

export interface RadiologyOrder {
  id: number;
  orderNumber: string;
  patientId?: number;
  patientName: string;
  patientMrn?: string;
  patientPhone?: string;
  patientAgeGender?: string;
  referringDoctorId?: number;
  referringDoctorName?: string;
  clinicalIndication?: string;
  urgency: RadiologyUrgency;
  isPregnant: boolean;
  serumCreatinine?: number;
  contrastAllergyHistory?: string;
  status: 'ORDERED' | 'SCHEDULED' | 'ACQUIRED' | 'REPORTED' | 'VERIFIED' | 'COMPLETED' | 'CANCELLED';
  totalAmount: number;
  paidAmount?: number;
  paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID' | 'BILLED_TO_IPD';
  paymentMethod?: string;
  paidAt?: string;
  ipdAdmissionId?: number;
  notes?: string;
  createdAt: string;
  items: RadiologyOrderItem[];
}

export interface CreateRadiologyOrderRequest {
  patientId?: number;
  patientName: string;
  patientMrn?: string;
  patientPhone?: string;
  patientAgeGender?: string;
  referringDoctorId?: number;
  referringDoctorName?: string;
  clinicalIndication?: string;
  urgency?: RadiologyUrgency;
  isPregnant?: boolean;
  serumCreatinine?: number;
  contrastAllergyHistory?: string;
  notes?: string;
  chargeToIpd?: boolean;
  ipdAdmissionId?: number;
  items: {
    procedureId?: number;
    procedureCode: string;
    procedureName: string;
    modalityCode: string;
    price: number;
  }[];
}

export interface StudyImage {
  id?: number;
  seriesInstanceUid?: string;
  sopInstanceUid?: string;
  imageType: 'DICOM' | 'JPEG' | 'PNG';
  imageUrl: string;
  thumbnailUrl?: string;
  instanceNumber: number;
  seriesDescription?: string;
  fileSizeBytes?: number;
}

export interface RadiologyStudy {
  id: number;
  orderId: number;
  orderItemId?: number;
  accessionNumber: string;
  studyInstanceUid: string;
  modalityCode: string;
  bodyPart: string;
  techniqueProtocol?: string;
  kvp?: string;
  mas?: string;
  slicesCount: number;
  contrastAgentName?: string;
  contrastVolumeMl?: number;
  radiationDoseDlp?: string;
  technologistName?: string;
  studyDate: string;
  status: 'ACQUIRED' | 'IN_REVIEW' | 'REPORTED';
  patientName?: string;
  patientMrn?: string;
  patientAgeGender?: string;
  images: StudyImage[];
}

export interface AcquireStudyRequest {
  orderId: number;
  orderItemId?: number;
  accessionNumber?: string;
  modalityCode: string;
  bodyPart: string;
  techniqueProtocol?: string;
  kvp?: string;
  mas?: string;
  slicesCount?: number;
  contrastAgentName?: string;
  contrastVolumeMl?: number;
  radiationDoseDlp?: string;
  technologistName?: string;
  images: StudyImage[];
}

export interface RadiologyReport {
  id: number;
  studyId: number;
  orderId: number;
  reportNumber: string;
  radiologistId?: number;
  radiologistName: string;
  radiologistNmcNo?: string;
  clinicalHistory?: string;
  technique?: string;
  comparison?: string;
  findings: string;
  impression: string;
  recommendations?: string;
  biRadsScore?: string;
  isCritical: boolean;
  criticalNotifiedTo?: string;
  criticalNotifiedAt?: string;
  status: 'DRAFT' | 'PRELIMINARY' | 'FINAL' | 'ADDENDUM';
  verifiedAt?: string;
  createdAt: string;
}

export interface SaveReportRequest {
  studyId: number;
  orderId: number;
  radiologistName: string;
  radiologistNmcNo?: string;
  clinicalHistory?: string;
  technique?: string;
  comparison?: string;
  findings: string;
  impression: string;
  recommendations?: string;
  biRadsScore?: string;
  isCritical?: boolean;
  criticalNotifiedTo?: string;
  status?: 'DRAFT' | 'FINAL';
}

export interface RadiologyTemplate {
  id: number;
  templateName: string;
  modalityCode: string;
  bodyPart: string;
  clinicalHistoryTemplate?: string;
  techniqueTemplate?: string;
  findingsTemplate: string;
  impressionTemplate: string;
  recommendationsTemplate?: string;
  isActive: boolean;
}

export interface CreateTemplateRequest {
  templateName: string;
  modalityCode: string;
  bodyPart: string;
  clinicalHistoryTemplate?: string;
  techniqueTemplate?: string;
  findingsTemplate: string;
  impressionTemplate: string;
  recommendationsTemplate?: string;
}

export interface RadiologyStats {
  totalOrdersToday: number;
  pendingAcquisitions: number;
  pendingReports: number;
  verifiedToday: number;
  criticalAlertsCount: number;
}
