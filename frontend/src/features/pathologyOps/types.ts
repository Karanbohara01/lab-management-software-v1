export interface LabAnalyzer {
  id: number;
  code: string;
  name: string;
  manufacturer: string | null;
  protocol: string;
  connectionInfo: string | null;
  apiKey: string;
  parameterMapJson: string | null;
  autoApply: boolean;
  bidirectionalEnabled: boolean;
  qcBarcodePrefix: string | null;
  active: boolean;
  lastSeenAt: string | null;
}

export interface LabAnalyzerMessage {
  id: number;
  analyzerId: number;
  analyzerName: string;
  sampleBarcode: string;
  messageFormat: string;
  rawPayload: string | null;
  parsedResultsJson: string;
  status: string;
  statusNote: string | null;
  matchedSampleId: number | null;
  matchedPatientName: string | null;
  matchedCount: number;
  unmatchedCodes: string | null;
  qc: boolean;
  receivedAt: string;
  appliedAt: string | null;
  appliedBy: string | null;
}

export interface WorklistTestItem {
  testCode: string;
  testName: string;
  parameterCodes: string[];
  machineCodes: string[];
}

export interface WorklistResponse {
  found: boolean;
  sampleBarcode: string;
  accessionNumber: string | null;
  sampleStatus: string | null;
  specimenType: string | null;
  orderNumber: string | null;
  patientMrn: string | null;
  patientName: string | null;
  patientGender: string | null;
  patientAgeYears: number | null;
  tests: WorklistTestItem[];
  astmOrderSnippet: string | null;
  hl7OrmSnippet: string | null;
}

export interface LabB2bPartner {
  id: number;
  partnerType: string;
  code: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  panNumber: string | null;
  discountPercent: number;
  creditLimit: number;
  currentBalance: number;
  active: boolean;
  portalToken: string | null;
  portalEnabled: boolean;
  pinProtected: boolean;
  enforceCreditLimit: boolean;
  allowBlankLetterhead: boolean;
}

export type B2bDiscountType = 'NONE' | 'PERCENT' | 'AMOUNT';

export interface PartnerRateItem {
  id: number;
  labTestId: number;
  testCode: string;
  testName: string;
  departmentName: string;
  retailPrice: number;
  defaultPartnerPrice: number;
  /** Contract / patient-facing billed price for this client. */
  customPrice: number;
  /** Per-test B2B discount override for this client; null inherits catalog default -> client flat %. */
  discountType?: B2bDiscountType | null;
  discountValue?: number | null;
  /** Resolved discount amount deducted from customPrice per test. */
  discountAmount?: number;
  /** Net ledger charge to this client (customPrice - discountAmount). */
  netPrice?: number;
  discountSource?: 'CLIENT_TEST' | 'CATALOG_TEST' | 'CLIENT_DEFAULT' | 'NONE' | string;
  catalogB2bDiscountType?: B2bDiscountType | null;
  catalogB2bDiscountValue?: number | null;
}

export interface B2bLedgerEntry {
  id: number;
  entryType: 'CHARGE' | 'PAYMENT' | 'CREDIT_NOTE' | 'ADJUSTMENT' | string;
  entryDate: string;
  amount: number;
  runningBalance: number;
  paymentMethod: string | null;
  referenceNo: string | null;
  transferId: number | null;
  description: string;
  postedBy: string | null;
  createdAt: string | null;
}

export interface B2bStatementResponse {
  partner: LabB2bPartner;
  hostLab: PartnerPortalHostLab;
  fromDate: string;
  toDate: string;
  openingBalance: number;
  totalCharges: number;
  totalPayments: number;
  closingBalance: number;
  entries: B2bLedgerEntry[];
}

export interface LabOutsourceOrder {
  id: number;
  outsourceNumber: string;
  direction: 'OUTBOUND' | 'INBOUND' | string;
  sampleBarcode: string;
  patientName: string;
  patientAgeSex: string | null;
  patientPhone: string | null;
  referringDoctorId: number | null;
  referringDoctorName: string | null;
  testName: string;
  requestedTestIds: number[];
  specimenType: string | null;
  priority: string;
  referenceLabId: number;
  referenceLabName: string;
  partnerType: string | null;
  sendOutCost: number;
  patientPrice: number;
  margin: number;
  courierName: string | null;
  courierTracking: string | null;
  status: string;
  createdAt: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
  reportedAt: string | null;
  externalReportRef: string | null;
  reportUrl: string | null;
  reportFileName: string | null;
  reportFileDataUri: string | null;
  reportSummary: string | null;
  linkedReportId: number | null;
  linkedPatientId: number | null;
  linkedOrderId: number | null;
  linkedOrderNumber: string | null;
  linkedSampleId: number | null;
  submittedByName: string | null;
  ledgerPosted: boolean;
  notes: string | null;
}

export interface PartnerPortalAccessInfo {
  partnerName: string;
  partnerCode: string;
  partnerType: string;
  hostLabName: string;
  hostLabLogoDataUri: string | null;
  pinRequired: boolean;
}

export interface PartnerPortalHostLab {
  name: string;
  addressLine: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  logoDataUri: string | null;
}

export interface PartnerCatalogItem {
  id: number;
  code: string;
  name: string;
  departmentName: string;
  specimenType: string;
  retailPrice: number;
  /** Patient-facing contract price billed for this client (defaults to retailPrice). */
  contractPrice?: number;
  /** Per-test B2B discount deducted from contractPrice. */
  discountAmount?: number;
  /** Net ledger amount charged to the client (contractPrice - discountAmount). */
  partnerPrice: number;
  customRate: boolean;
  discountSource?: 'CLIENT_TEST' | 'CATALOG_TEST' | 'CLIENT_DEFAULT' | 'NONE' | string;
  turnaroundHours: number | null;
}

export interface PartnerReportLink {
  id: number;
  reportNumber: string;
  reportType: string;
  status: string;
  reportVersion: number;
  testNames: string[];
  pendingTestsNote: string | null;
  hasCritical: boolean;
  verificationToken: string;
  releasedAt: string | null;
}

export interface PartnerOrderRecord {
  key: string;
  source: 'DESK' | 'PORTAL' | string;
  orderId: number | null;
  orderNumber: string | null;
  outsourceId: number | null;
  outsourceNumber: string | null;
  sampleBarcode: string | null;
  patientName: string;
  patientMrn: string | null;
  patientAgeSex: string | null;
  patientPhone: string | null;
  testNames: string[];
  specimenType: string | null;
  priority: string;
  totalTests: number;
  approvedTests: number;
  reportedTests: number;
  contractTotal: number;
  netB2bFee: number;
  status: string;
  courierName: string | null;
  courierTracking: string | null;
  submittedByName: string | null;
  notes: string | null;
  orderedAt: string | null;
  reports: PartnerReportLink[];
}

export interface PartnerPortalSummary {
  hostLab: PartnerPortalHostLab;
  partner: LabB2bPartner;
  catalog: PartnerCatalogItem[];
  inboundTransfers: LabOutsourceOrder[];
  outboundTransfers: LabOutsourceOrder[];
  ledgerEntries: B2bLedgerEntry[];
  clientOrders?: PartnerOrderRecord[];
}

export interface LabHomeCollection {
  id: number;
  bookingNumber: string;
  patientName: string;
  patientPhone: string;
  address: string;
  landmark: string | null;
  scheduledDate: string;
  timeSlot: string;
  requestedTests: string;
  phlebotomistName: string | null;
  visitFee: number;
  status: string;
  collectedAt: string | null;
  notes: string | null;
}

export interface LabWhatsappDispatch {
  id: number;
  recipientPhone: string;
  patientName: string;
  reportRef: string;
  portalUrl: string | null;
  messageBody: string;
  channel: string;
  status: string;
  sentBy: string | null;
  sentAt: string;
}

export type PathologyReportCategory = 'HISTOPATHOLOGY' | 'IHC' | 'MOLECULAR';

export interface HistopathImage {
  caption: string;
  dataUri: string;
}

export interface IhcMarkerRow {
  marker: string;
  clone: string;
  platform: string;
  result: string;
  score: string;
  pattern: string;
  remarks: string;
}

export interface MolecularTargetRow {
  target: string;
  gene: string;
  result: string;
  value: string;
  unit: string;
  interpretation: string;
}

export interface LabHistopathReport {
  id: number;
  caseNumber: string;
  reportCategory: PathologyReportCategory;
  accessionNumber: string | null;
  patientName: string;
  patientAgeSex: string | null;
  referringPhysician: string | null;
  specimenType: string;
  blockId: string | null;
  fixationInfo: string | null;
  procedurePerformed: string | null;
  panelName: string | null;
  methodology: string | null;
  receiptDate: string | null;
  dispatchDate: string | null;
  clinicalHistory: string | null;
  grossExamination: string | null;
  microscopy: string | null;
  specialStains: string | null;
  markersJson: string | null;
  controlsNote: string | null;
  impression: string;
  clinicalComment: string | null;
  pathologistName: string | null;
  pathologistQualification: string | null;
  pathologistCouncilNo: string | null;
  status: string;
  imagesJson: string | null;
  finalizedAt: string | null;
  verificationToken: string | null;
}

/** One of a client's unpaid invoices, with how late it is. */
export interface ClientOutstandingInvoice {
  invoiceId: number;
  invoiceNumber: string | null;
  issuedOn: string | null;
  dueDate: string | null;
  total: number;
  balance: number;
  daysOverdue: number;
}

/**
 * What a client owes, split by how overdue it is.
 *
 * The buckets plus `notYetDue` cover every open invoice; `unInvoiced` is the rest of their ledger
 * balance (legacy transfer charges, or an advance they are holding, which is negative). The two
 * together always reconcile to `balance`.
 */
export interface ClientReceivable {
  clientId: number;
  clientCode: string;
  clientName: string;
  creditDays: number;
  balance: number;
  notYetDue: number;
  overdue1to30: number;
  overdue31to60: number;
  overdue61to90: number;
  overdue90plus: number;
  unInvoiced: number;
  creditLimit: number;
  overLimit: boolean;
  invoices: ClientOutstandingInvoice[];
}
