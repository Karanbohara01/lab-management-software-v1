export type WardCategory =
  | 'ICU'
  | 'CCU'
  | 'NICU'
  | 'GENERAL_MALE'
  | 'GENERAL_FEMALE'
  | 'SEMI_PRIVATE'
  | 'DELUXE_CABIN'
  | 'POST_OP'
  | 'EMERGENCY_OBSERVATION';

export type BedStatus = 'VACANT' | 'OCCUPIED' | 'CLEANING_MAINTENANCE' | 'RESERVED';

export type BedType = 'STANDARD' | 'FOWLER' | 'ICU_VENTILATOR' | 'OXYGEN_ATTACHED' | 'ELECTRIC_CABIN';

export type TriageLevel = 'ROUTINE' | 'URGENT' | 'CRITICAL';

export type CodeStatus = 'FULL_CODE' | 'DNR' | 'DNI' | 'COMFORT_CARE';

export type AdmissionStatus =
  | 'ADMITTED'
  | 'TRANSFERRED'
  | 'DISCHARGED'
  | 'DISCHARGED_ON_REQUEST_LAMA'
  | 'ABSCONDED'
  | 'DECEASED';

export type NoteType = 'DOCTOR_ROUND' | 'CONSULTANT_REVIEW' | 'NURSE_NOTE' | 'ANESTHESIA_NOTE';

export type MedicationRoute = 'ORAL' | 'IV_INFUSION' | 'IV_BOLUS' | 'IM' | 'SC' | 'TOPICAL' | 'NEBULIZATION';

export type MedicationFrequency = 'OD' | 'BD' | 'TDS' | 'QID' | 'SOS' | 'STAT';

export type AdminStatus = 'SCHEDULED' | 'GIVEN' | 'WITHHELD' | 'REFUSED' | 'MISSED';

export type ChargeType =
  | 'BED_CHARGE'
  | 'NURSING_CARE'
  | 'DOCTOR_VISIT'
  | 'OXYGEN_THERAPY'
  | 'PROCEDURE_EQUIPMENT'
  | 'MEDICATION'
  | 'LAB_TEST'
  | 'RADIOLOGY_SCAN';

export type PaymentMethod = 'CASH' | 'CARD' | 'ESEWA' | 'KHALTI' | 'FONEPAY' | 'BANK_TRANSFER' | 'INSURANCE';

export type ShiftName = 'MORNING' | 'EVENING' | 'NIGHT';

export type News2Risk = 'LOW' | 'LOW_MEDIUM' | 'MEDIUM' | 'HIGH';

export type BillingStatus = 'OPEN' | 'PARTIALLY_PAID' | 'SETTLED' | 'REFUND_DUE';

export type DischargeType = 'PLANNED_RECOVERY' | 'LAMA' | 'DOR' | 'REFERRED_HIGHER_CENTER' | 'DEATH';

// ---- Responses (mirror IpdDtos.java) ----

export interface IpdWard {
  id: number;
  code: string;
  name: string;
  category: WardCategory;
  floorNumber?: string | null;
  inChargeNurse?: string | null;
  contactExt?: string | null;
  totalBeds: number;
  isActive: boolean;
  vacantBedsCount: number;
  occupiedBedsCount: number;
}

export interface IpdBed {
  id: number;
  wardId: number;
  wardName: string;
  bedNumber: string;
  roomNumber?: string | null;
  bedType: BedType;
  dailyRate: number;
  status: BedStatus;
  currentAdmissionId?: number | null;
  patientName?: string | null;
  patientMrn?: string | null;
  patientAgeGender?: string | null;
  admittingDoctorName?: string | null;
  admissionDate?: string | null;
  latestNews2Score?: number | null;
  latestNews2Risk?: News2Risk | null;
  lastVitalAt?: string | null;
  pendingMedsCount?: number;
}

export interface IpdBedTransfer {
  id: number;
  admissionId: number;
  fromWardId?: number | null;
  fromWardName?: string | null;
  fromBedId?: number | null;
  fromBedNumber?: string | null;
  toWardId?: number | null;
  toWardName?: string | null;
  toBedId?: number | null;
  toBedNumber?: string | null;
  transferReason: string;
  transferredBy: string;
  transferredAt: string;
}

export interface IpdStats {
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  cleaningBeds: number;
  criticalIcuBeds: number;
  occupancyRate: number;
  activeAdmissionsCount: number;
}

export interface IpdAdmission {
  id: number;
  admissionNumber: string;
  patientId?: number | null;
  patientName: string;
  patientMrn?: string | null;
  patientPhone?: string | null;
  patientAgeGender?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  relationship?: string | null;
  attendingDoctorId?: number | null;
  attendingDoctorName: string;
  departmentId?: number | null;
  departmentName?: string | null;
  admittingDiagnosis: string;
  initialVitals?: string | null;
  triageLevel: TriageLevel;
  wardId: number;
  wardName: string;
  bedId: number;
  bedNumber: string;
  roomNumber?: string | null;
  admissionDate: string;
  dischargeDate?: string | null;
  initialDepositAmount: number;
  totalDepositsPaid: number;
  runningChargesTotal: number;
  discountAmount: number;
  discountReason?: string | null;
  billingStatus: BillingStatus;
  finalBillNumber?: string | null;
  settledAt?: string | null;
  settledBy?: string | null;
  status: AdmissionStatus;
  dischargeType?: string | null;
  notes?: string | null;
  allergies?: string | null;
  dietOrder?: string | null;
  codeStatus: CodeStatus;
  insuranceProvider?: string | null;
  insurancePolicyNo?: string | null;
  creditLimit: number;
  losDays: number;
}

export interface IpdClinicalNote {
  id: number;
  admissionId: number;
  noteType: NoteType;
  doctorName: string;
  subjective?: string | null;
  objective?: string | null;
  assessment?: string | null;
  plan?: string | null;
  isConfidential: boolean;
  recordedAt: string;
}

export interface IpdVitalSign {
  id: number;
  admissionId: number;
  temperatureC?: number | null;
  pulseBpm?: number | null;
  bpSystolic?: number | null;
  bpDiastolic?: number | null;
  spo2Percent?: number | null;
  respiratoryRate?: number | null;
  bloodGlucoseMgdl?: number | null;
  painScore?: number | null;
  gcsScore?: number | null;
  ivIntakeMl?: number | null;
  oralIntakeMl?: number | null;
  urineOutputMl?: number | null;
  drainOutputMl?: number | null;
  isAbnormal: boolean;
  news2Score: number;
  news2Risk: News2Risk;
  recordedBy: string;
  recordedAt: string;
}

export interface IpdMedicationAdmin {
  id: number;
  admissionId: number;
  medicationName: string;
  dose: string;
  route: MedicationRoute;
  frequency: MedicationFrequency;
  scheduledTime?: string | null;
  administeredTime?: string | null;
  status: AdminStatus;
  administeredBy?: string | null;
  notes?: string | null;
}

export interface IpdCharge {
  id: number;
  admissionId: number;
  chargeType: ChargeType;
  description: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  chargeDate: string;
  isBilled: boolean;
  isVoided: boolean;
  voidReason?: string | null;
  voidedBy?: string | null;
  voidedAt?: string | null;
}

export interface IpdDeposit {
  id: number;
  admissionId: number;
  receiptNumber: string;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNo?: string | null;
  receivedBy: string;
  receivedAt: string;
  notes?: string | null;
}

export interface IpdHandover {
  id: number;
  admissionId: number;
  shiftName: ShiftName;
  handedOverBy: string;
  receivedBy: string;
  situation: string;
  background?: string | null;
  assessment?: string | null;
  recommendation: string;
  pendingTasks?: string | null;
  handedOverAt: string;
}

export interface IpdDischargeSummary {
  id: number;
  admissionId: number;
  dischargeNumber: string;
  dischargeDate?: string | null;
  dischargeType: DischargeType;
  finalDiagnosis: string;
  icd10Code?: string | null;
  clinicalSummary: string;
  hospitalCourse: string;
  proceduresPerformed?: string | null;
  conditionAtDischarge: string;
  labInvestigationsSummary?: string | null;
  radiologySummary?: string | null;
  dischargeMedications?: string | null;
  followUpInstructions?: string | null;
  warningSigns?: string | null;
  verifiedByDoctor: string;
  verifiedAt?: string | null;
}

export interface DailyBillingRunResponse {
  postedCount: number;
  totalAmountPosted: number;
  runDate: string;
}

export interface NursingMedTask {
  medId: number;
  admissionId: number;
  admissionNumber: string;
  patientName: string;
  wardName: string;
  bedNumber: string;
  triageLevel: TriageLevel;
  allergies?: string | null;
  medicationName: string;
  dose: string;
  route: MedicationRoute;
  frequency: MedicationFrequency;
  scheduledTime?: string | null;
  overdue: boolean;
}

export interface NursingVitalTask {
  admissionId: number;
  admissionNumber: string;
  patientName: string;
  wardName: string;
  bedNumber: string;
  triageLevel: TriageLevel;
  admittingDiagnosis?: string | null;
  allergies?: string | null;
  latestNews2Score?: number | null;
  latestNews2Risk?: News2Risk | null;
  lastVitalAt?: string | null;
  hoursSinceVital?: number | null;
  vitalsOverdue: boolean;
  pendingMedsCount: number;
  hasRecentHandover: boolean;
}

export interface NursingWorklistResponse {
  dueMedications: NursingMedTask[];
  patientTasks: NursingVitalTask[];
}

// ---- Requests ----

export interface WardRequest {
  code: string;
  name: string;
  category: WardCategory;
  floorNumber?: string;
  inChargeNurse?: string;
  contactExt?: string;
  totalBeds?: number;
}

export interface BedRequest {
  wardId: number;
  bedNumber: string;
  roomNumber?: string;
  bedType?: BedType;
  dailyRate: number;
  status?: BedStatus;
}

export interface BedTransferRequest {
  admissionId: number;
  toWardId: number;
  toBedId: number;
  transferReason: string;
  transferredBy: string;
}

export interface AdmissionCreateRequest {
  patientId?: number;
  patientName: string;
  patientMrn?: string;
  patientPhone?: string;
  patientAgeGender?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  relationship?: string;
  attendingDoctorId?: number;
  attendingDoctorName: string;
  departmentId?: number;
  departmentName?: string;
  admittingDiagnosis: string;
  initialVitals?: string;
  triageLevel?: TriageLevel;
  wardId: number;
  bedId: number;
  initialDepositAmount?: number;
  allergies?: string;
  dietOrder?: string;
  codeStatus?: CodeStatus;
  insuranceProvider?: string;
  insurancePolicyNo?: string;
  creditLimit?: number;
  notes?: string;
}

export interface ClinicalProfileRequest {
  allergies?: string;
  dietOrder?: string;
  codeStatus?: CodeStatus;
  insuranceProvider?: string;
  insurancePolicyNo?: string;
  creditLimit?: number;
}

export interface ClinicalNoteRequest {
  noteType?: NoteType;
  doctorName: string;
  subjective?: string;
  objective?: string;
  assessment: string;
  plan: string;
  isConfidential?: boolean;
}

export interface VitalSignRequest {
  temperatureC?: number;
  pulseBpm?: number;
  bpSystolic?: number;
  bpDiastolic?: number;
  spo2Percent?: number;
  respiratoryRate?: number;
  bloodGlucoseMgdl?: number;
  painScore?: number;
  gcsScore?: number;
  ivIntakeMl?: number;
  oralIntakeMl?: number;
  urineOutputMl?: number;
  drainOutputMl?: number;
  isAbnormal?: boolean;
  recordedBy: string;
}

export interface MedicationAdminRequest {
  medicationName: string;
  dose: string;
  route?: MedicationRoute;
  frequency?: MedicationFrequency;
  scheduledTime?: string;
  administeredTime?: string;
  status?: AdminStatus;
  administeredBy?: string;
  notes?: string;
}

export interface ChargeRequest {
  chargeType: ChargeType;
  description: string;
  quantity?: number;
  unitPrice: number;
  totalAmount?: number;
}

export interface VoidChargeRequest {
  reason: string;
  voidedBy?: string;
}

export interface DepositRequest {
  amount: number;
  paymentMethod?: PaymentMethod;
  referenceNo?: string;
  receivedBy?: string;
  notes?: string;
}

export interface SettleBillRequest {
  discountAmount?: number;
  discountReason?: string;
  paymentAmount?: number;
  paymentMethod?: PaymentMethod;
  referenceNo?: string;
  receivedBy?: string;
  notes?: string;
}

export interface HandoverRequest {
  shiftName?: ShiftName;
  handedOverBy: string;
  receivedBy: string;
  situation: string;
  background?: string;
  assessment?: string;
  recommendation: string;
  pendingTasks?: string;
}

export interface DischargeSummaryRequest {
  dischargeType: DischargeType;
  finalDiagnosis: string;
  icd10Code?: string;
  clinicalSummary: string;
  hospitalCourse: string;
  proceduresPerformed?: string;
  conditionAtDischarge: string;
  labInvestigationsSummary?: string;
  radiologySummary?: string;
  dischargeMedications?: string;
  followUpInstructions?: string;
  warningSigns?: string;
  verifiedByDoctor: string;
}
