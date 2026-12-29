export interface PortalReportLine {
  id: number;
  reportNumber: string;
  reportType: string;
  status: 'GENERATED' | 'RELEASED' | 'DELIVERED';
  releasedAt: string | null;
}

export interface PortalInvoiceLine {
  id: number;
  invoiceNumber: string | null;
  status: 'DRAFT' | 'ISSUED' | 'CANCELLED';
  totalAmount: number;
  balance: number;
  issuedAt: string | null;
}

export interface PortalPhysioPlanLine {
  id: number;
  planNumber: string;
  diagnosis: string;
  bodyRegion: string | null;
  recommendedModalities: string | null;
  plannedSessions: number;
  completedSessions: number;
  frequency: string;
  billingMode: string;
  packagePaymentStatus: string;
  baselineVasPain: number | null;
  latestVasPain: number | null;
  therapistName: string;
  startDate: string;
  status: string;
}

export interface PortalPhysioExerciseLine {
  id: number;
  visitNumber: string;
  visitDate: string;
  bodyRegion: string | null;
  diagnosis: string | null;
  doctorName: string;
  vasPainScore: number | null;
  outcomeScale: string | null;
  outcomeScore: number | null;
  homeExercisePlan: string | null;
}

export interface PortalDentalVisitLine {
  id: number;
  visitNumber: string;
  visitDate: string;
  doctorName: string;
  diagnosis: string | null;
  treatmentPlan: string | null;
  homeCareAdvice: string | null;
  followUpDate: string | null;
  status: string;
}

export interface PortalDentalTreatmentLine {
  id: number;
  sessionNumber: string;
  scheduledDate: string;
  procedureName: string;
  category: string;
  toothNumbers: string | null;
  toothSurfaces: string | null;
  performedBy: string | null;
  postOpInstructions: string | null;
  sessionIndex: number;
  totalSessions: number;
  status: string;
}

export interface PortalDermVisitLine {
  id: number;
  visitNumber: string;
  visitDate: string;
  doctorName: string;
  fitzpatrickType: string | null;
  skinType: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  homeCareRegimen: string | null;
  sunscreenAdvice: string | null;
  followUpDate: string | null;
  status: string;
}

export interface PortalDermProcedureLine {
  id: number;
  sessionNumber: string;
  scheduledDate: string;
  procedureName: string;
  category: string;
  bodyArea: string | null;
  performedBy: string | null;
  postCareNotes: string | null;
  sessionIndex: number;
  totalSessions: number;
  status: string;
}

export interface PortalSummary {
  patientName: string;
  patientMrn: string;
  clinicName?: string | null;
  clinicPhone?: string | null;
  reports: PortalReportLine[];
  invoices: PortalInvoiceLine[];
  physioPlans?: PortalPhysioPlanLine[];
  physioExercises?: PortalPhysioExerciseLine[];
  dentalVisits?: PortalDentalVisitLine[];
  dentalTreatments?: PortalDentalTreatmentLine[];
  dermVisits?: PortalDermVisitLine[];
  dermProcedures?: PortalDermProcedureLine[];
}
