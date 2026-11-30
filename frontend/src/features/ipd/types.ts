export type WardType =
  | 'GENERAL_MALE'
  | 'GENERAL_FEMALE'
  | 'ICU'
  | 'CCU'
  | 'NICU'
  | 'PEDIATRIC'
  | 'POST_OPERATIVE'
  | 'MATERNITY'
  | 'DELUXE_CABIN'
  | 'EMERGENCY_OBSERVATION';

export type BedType = 'STANDARD' | 'ICU_ELECTRIC' | 'VENTILATOR' | 'DELUXE' | 'ISOLATION';

export type BedStatus = 'VACANT' | 'OCCUPIED' | 'MAINTENANCE' | 'CLEANING' | 'RESERVED';

export type AdmissionStatus = 'ADMITTED' | 'TRANSFERRED' | 'PENDING_DISCHARGE' | 'DISCHARGED' | 'ABSCONDED' | 'DECEASED';

export type TriageCategory = 'RED' | 'ORANGE' | 'YELLOW' | 'GREEN' | 'BLUE';

export type NoteType = 'DOCTOR_ROUND' | 'NURSE_NOTE' | 'CONSULTATION' | 'POST_OP' | 'CRITICAL_EVENT';

export type MedicationRoute = 'ORAL' | 'IV' | 'IM' | 'SC' | 'INHALATION' | 'TOPICAL' | 'RECTAL';

export type AdminStatus = 'SCHEDULED' | 'GIVEN' | 'WITHHELD' | 'REFUSED' | 'MISSED';

export type ChargeType = 'BED_TARIFF' | 'NURSING_FEE' | 'DOCTOR_VISIT' | 'MEDICATION' | 'PROCEDURE' | 'LABORATORY' | 'RADIOLOGY' | 'DEPOSIT' | 'OTHER';

export type DischargeType = 'ROUTINE' | 'LAMA' | 'TRANSFERRED_OUT' | 'DEATH' | 'HOME_CARE';

export interface IpdBed {
  id: number;
  wardId: number;
  wardName: string;
  bedNumber: string;
  bedType: BedType;
  status: BedStatus;
  dailyRate: number;
  hasOxygen: boolean;
  hasVentilator: boolean;
  hasMonitor: boolean;
  notes?: string;
  isActive: boolean;
  patientName?: string;
  ipdNumber?: string;
  admissionId?: number;
}

export interface IpdWard {
  id: number;
  wardCode: string;
  wardName: string;
  wardType: WardType;
  floor: string;
  building?: string;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  maintenanceBeds: number;
  chargePerDay: number;
  nurseInCharge?: string;
  description?: string;
  isActive: boolean;
  beds: IpdBed[];
}

export interface IpdStats {
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  maintenanceBeds: number;
  reservedBeds: number;
  occupancyRate: number;
  activeAdmissions: number;
  pendingDischarges: number;
  admissionsToday: number;
  dischargesToday: number;
  criticalPatients: number;
}

export interface IpdAdmissionListItem {
  id: number;
  ipdNumber: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  gender: string;
  age: number;
  wardId: number;
  wardName: string;
  bedId: number;
  bedNumber: string;
  attendingDoctorName: string;
  admittedAt: string;
  dischargedAt?: string;
  status: AdmissionStatus;
  triageCategory: TriageCategory;
  admissionType: string;
  provisionalDiagnosis?: string;
  totalCharges: number;
  totalPaid: number;
  netBalance: number;
  lengthOfStayDays: number;
}

export interface IpdBedTransfer {
  id: number;
  fromWardName: string;
  fromBedNumber: string;
  toWardName: string;
  toBedNumber: string;
  transferredAt: string;
  transferReason?: string;
  authorizedBy: string;
}

export interface IpdClinicalNote {
  id: number;
  noteType: NoteType;
  recordedAt: string;
  authorName: string;
  authorRole: string;
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  generalNote?: string;
  isCritical: boolean;
}

export interface IpdVitalSign {
  id: number;
  recordedAt: string;
  recordedBy: string;
  temperatureCelsius?: number;
  heartRate?: number;
  respiratoryRate?: number;
  bloodPressureSystolic?: number;
  bloodPressureDiastolic?: number;
  oxygenSaturation?: number;
  bloodGlucoseMgDl?: number;
  consciousnessGcs?: number;
  painScore?: number;
  intakeFluidMl?: number;
  outputUrineMl?: number;
  drainOutputMl?: number;
  notes?: string;
  isAbnormal: boolean;
}

export interface IpdMedicationAdmin {
  id: number;
  medicationName: string;
  dosage: string;
  route: MedicationRoute;
  frequency: string;
  scheduledTime: string;
  administeredTime?: string;
  status: AdminStatus;
  administeredBy?: string;
  prescribedBy?: string;
  notes?: string;
  instructions?: string;
}

export interface IpdCharge {
  id: number;
  chargeType: ChargeType;
  itemDescription: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  chargeDate: string;
  billedBy: string;
  isPaid: boolean;
}

export interface IpdDischargeSummary {
  id: number;
  admissionId: number;
  dischargeType: DischargeType;
  dischargedAt: string;
  hospitalCourse?: string;
  finalDiagnosis?: string;
  secondaryDiagnosis?: string;
  proceduresPerformed?: string;
  dischargeCondition?: string;
  dischargeMedications?: string;
  dietaryAdvice?: string;
  activityRestrictions?: string;
  followUpDate?: string;
  followUpInstructions?: string;
  emergencyRedFlags?: string;
  preparedBy: string;
}

export interface IpdAdmissionDetail {
  id: number;
  ipdNumber: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  gender: string;
  age: number;
  phone?: string;
  bloodGroup?: string;
  wardId: number;
  wardName: string;
  bedId: number;
  bedNumber: string;
  admittingDoctorName?: string;
  attendingDoctorName?: string;
  admittedAt: string;
  dischargedAt?: string;
  status: AdmissionStatus;
  triageCategory: TriageCategory;
  admissionType: string;
  provisionalDiagnosis?: string;
  chiefComplaints?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  advanceDeposit: number;
  totalCharges: number;
  totalPaid: number;
  netBalance: number;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  admissionNotes?: string;
  lengthOfStayDays: number;
  transfers: IpdBedTransfer[];
  notes: IpdClinicalNote[];
  vitals: IpdVitalSign[];
  mars: IpdMedicationAdmin[];
  charges: IpdCharge[];
  dischargeSummary?: IpdDischargeSummary;
}

// Request Types
export interface CreateWardRequest {
  wardCode: string;
  wardName: string;
  wardType: WardType;
  floor: string;
  building?: string;
  totalBeds: number;
  chargePerDay: number;
  nurseInCharge?: string;
  description?: string;
}

export interface CreateBedRequest {
  wardId: number;
  bedNumber: string;
  bedType: BedType;
  dailyRate?: number;
  hasOxygen?: boolean;
  hasVentilator?: boolean;
  hasMonitor?: boolean;
  notes?: string;
}

export interface UpdateBedStatusRequest {
  status: BedStatus;
  notes?: string;
}

export interface AdmitPatientRequest {
  patientId: number;
  bedId: number;
  admittingDoctorId?: number;
  attendingDoctorId?: number;
  admittedAt?: string;
  admissionType: string;
  triageCategory: TriageCategory;
  provisionalDiagnosis?: string;
  chiefComplaints?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  advanceDeposit?: number;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  admissionNotes?: string;
}

export interface BedTransferRequest {
  toBedId: number;
  transferReason?: string;
}

export interface CreateClinicalNoteRequest {
  noteType: NoteType;
  authorRole: string;
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  generalNote?: string;
  isCritical?: boolean;
}

export interface RecordVitalsRequest {
  recordedAt?: string;
  temperatureCelsius?: number;
  heartRate?: number;
  respiratoryRate?: number;
  bloodPressureSystolic?: number;
  bloodPressureDiastolic?: number;
  oxygenSaturation?: number;
  bloodGlucoseMgDl?: number;
  consciousnessGcs?: number;
  painScore?: number;
  intakeFluidMl?: number;
  outputUrineMl?: number;
  drainOutputMl?: number;
  notes?: string;
  isAbnormal?: boolean;
}

export interface ScheduleMedicationRequest {
  medicationName: string;
  dosage: string;
  route: MedicationRoute;
  frequency: string;
  scheduledTime?: string;
  instructions?: string;
}

export interface AdministerMedicationRequest {
  status: AdminStatus;
  notes?: string;
}

export interface AddChargeRequest {
  chargeType: ChargeType;
  itemDescription: string;
  quantity: number;
  unitPrice: number;
}

export interface DischargeSummaryRequest {
  dischargeType: DischargeType;
  dischargedAt?: string;
  hospitalCourse?: string;
  finalDiagnosis?: string;
  secondaryDiagnosis?: string;
  proceduresPerformed?: string;
  dischargeCondition?: string;
  dischargeMedications?: string;
  dietaryAdvice?: string;
  activityRestrictions?: string;
  followUpDate?: string;
  followUpInstructions?: string;
  emergencyRedFlags?: string;
}
