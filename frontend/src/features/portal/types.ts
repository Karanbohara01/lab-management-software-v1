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

export interface PortalSummary {
  patientName: string;
  patientMrn: string;
  clinicName?: string | null;
  clinicPhone?: string | null;
  reports: PortalReportLine[];
  invoices: PortalInvoiceLine[];
  physioPlans?: PortalPhysioPlanLine[];
  physioExercises?: PortalPhysioExerciseLine[];
}
