import type { ResultFlag } from '@/features/results/types';

export type ReportStatus = 'GENERATED' | 'RELEASED' | 'DELIVERED';

export interface LabHeader {
  name: string;
  addressLine: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  panNumber: string | null;
  accreditationNumber: string | null;
  reportFooter: string | null;
  logoDataUri: string | null;
  printLetterhead: boolean;
}

export interface ReportSignatoryLine {
  id?: number;
  title: string;
  signatoryName?: string | null;
  qualification?: string | null;
  councilRegNo?: string | null;
  signatureDataUri: string | null;
}

export interface ReportParameterLine {
  name: string;
  unit: string | null;
  value: string | null;
  flag: ResultFlag;
  referenceText: string | null;
  comment: string | null;
  groupHeading: string | null;
}

export interface ReportTestBlock {
  sourceResultId?: number | null;
  testCode: string;
  testName: string;
  departmentName: string;
  method: string | null;
  reportLayout?: 'STANDARD' | 'SEMI_QUANT_PROFILE' | string | null;
  cutoffLegendJson?: string | null;
  clinicalInterpretation?: string | null;
  cultureJson?: string | null;
  stripImageDataUri?: string | null;
  lotNumber?: string | null;
  incubationDate?: string | null;
  specimen: string | null;
  accessionNumber: string | null;
  collectedAt: string | null;
  receivedAt: string | null;
  comment: string | null;
  verifiedBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  parameters: ReportParameterLine[];
}

export interface ReportListItem {
  id: number;
  reportNumber: string;
  orderId: number;
  orderNumber: string;
  patientId: number;
  patientName: string;
  patientMrn: string;
  patientPhone?: string | null;
  status: ReportStatus;
  reportType: 'PRELIMINARY' | 'FINAL';
  reportVersion: number;
  testCount: number;
  testNames?: string[];
  hasCritical: boolean;
  verificationToken?: string | null;
  generatedAt: string;
}

export interface ReportStatusSummary {
  counts: Record<string, number>;
}

export interface ReportDetail {
  id: number;
  reportNumber: string;
  orderId: number;
  orderNumber: string;
  patientId: number;
  patientName: string;
  patientMrn: string;
  patientGender: string;
  patientAgeYears: number | null;
  patientPhone?: string | null;
  referringDoctorName: string | null;
  status: ReportStatus;
  reportType: 'PRELIMINARY' | 'FINAL';
  pendingTestsNote?: string | null;
  verificationToken: string | null;
  contentHash: string | null;
  signedBy: string | null;
  signerCredentials: string | null;
  signedAt: string | null;
  reportVersion: number;
  hasCritical: boolean;
  generatedAt: string;
  generatedBy: string;
  releasedAt: string | null;
  releasedBy: string | null;
  deliveredAt: string | null;
  deliveredBy: string | null;
  deliveryMethod: string | null;
  deliveryRecipient: string | null;
  laboratory: LabHeader;
  signatories: ReportSignatoryLine[];
  /**
   * Record that each critical value was actually communicated. Empty on the public verification
   * view, which deliberately omits it — who the lab phoned is a third party's details.
   */
  criticalNotices?: ReportCriticalNotice[];
  tests: ReportTestBlock[];
}

/** One logged critical-value callback, printed as evidence the protocol was followed. */
export interface ReportCriticalNotice {
  testName: string | null;
  notifiedName: string | null;
  notifiedRole: string | null;
  contactMethod: string | null;
  readBackConfirmed: boolean;
  notifiedAt: string | null;
  loggedBy: string | null;
  waived: boolean;
  waivedReason: string | null;
}

export const REPORT_STATUS_TONE: Record<ReportStatus, 'neutral' | 'info' | 'success'> = {
  GENERATED: 'neutral',
  RELEASED: 'info',
  DELIVERED: 'success',
};

/**
 * Printable wording for the wire enums. A clinical report is read by patients and referring
 * doctors, so it must never show the raw constant — `RELEASED` / `FINAL` / `FEMALE` read as a
 * database dump, and being outside the translation dictionary they stayed English even in Nepali.
 */
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  GENERATED: 'Generated',
  RELEASED: 'Released',
  DELIVERED: 'Delivered',
};

export const REPORT_TYPE_LABEL: Record<ReportDetail['reportType'], string> = {
  PRELIMINARY: 'Preliminary',
  FINAL: 'Final',
};

/** How a multi-test report is broken across printed sheets. Mirrors the server's PageLayout. */
export type ReportPageLayout = 'CONTINUOUS' | 'TEST_PER_PAGE';

export const REPORT_PAGE_LAYOUTS: { value: ReportPageLayout; label: string }[] = [
  { value: 'CONTINUOUS', label: 'Tests run on' },
  { value: 'TEST_PER_PAGE', label: 'One test per page' },
];

export interface VerificationResult {
  found?: boolean;
  valid?: boolean;
  reportNumber: string;
  reportVersion: number;
  reportType: string;
  status: string;
  patientMrn: string | null;
  patientNameMasked?: string | null;
  maskedPatientName?: string | null;
  patientGender: string | null;
  patientAgeYears: number | null;
  orderNumber: string | null;
  testNames: string[];
  labName?: string | null;
  laboratoryName?: string | null;
  labAddress?: string | null;
  laboratoryAddress?: string | null;
  labPhone?: string | null;
  laboratoryPhone?: string | null;
  labEmail?: string | null;
  laboratoryEmail?: string | null;
  panNumber: string | null;
  accreditationNumber: string | null;
  contentHash: string | null;
  signedBy: string | null;
  signerCredentials: string | null;
  signedAt: string | null;
  generatedAt?: string | null;
  releasedAt: string | null;
}
