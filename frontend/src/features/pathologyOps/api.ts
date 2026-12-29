import { httpClient } from '@/api/client';
import type {
  B2bLedgerEntry,
  B2bStatementResponse,
  ClientReceivable,
  LabAnalyzer,
  LabAnalyzerMessage,
  LabB2bPartner,
  LabHistopathReport,
  LabHomeCollection,
  LabOutsourceOrder,
  LabWhatsappDispatch,
  PartnerPortalAccessInfo,
  PartnerCatalogItem,
  PartnerPortalSummary,
  PartnerRateItem,
  WorklistResponse,
} from './types';

export interface AnalyzerUpsertPayload {
  code: string;
  name: string;
  manufacturer?: string;
  protocol?: string;
  connectionInfo?: string;
  parameterMapJson?: string;
  autoApply?: boolean;
  bidirectionalEnabled?: boolean;
  qcBarcodePrefix?: string;
  active?: boolean;
}

export const pathologyOpsApi = {
  listAnalyzers: () => httpClient.get<LabAnalyzer[]>('/pathology-ops/analyzers').then((r) => r.data),
  createAnalyzer: (req: AnalyzerUpsertPayload) =>
    httpClient.post<LabAnalyzer>('/pathology-ops/analyzers', req).then((r) => r.data),
  updateAnalyzer: (id: number, req: AnalyzerUpsertPayload) =>
    httpClient.put<LabAnalyzer>(`/pathology-ops/analyzers/${id}`, req).then((r) => r.data),
  rotateAnalyzerKey: (id: number) =>
    httpClient.post<LabAnalyzer>(`/pathology-ops/analyzers/${id}/rotate-key`).then((r) => r.data),
  queryWorklist: (analyzerId: number, barcode: string) =>
    httpClient
      .get<WorklistResponse>(`/pathology-ops/analyzers/${analyzerId}/worklist`, { params: { barcode } })
      .then((r) => r.data),
  listAnalyzerMessages: () =>
    httpClient.get<LabAnalyzerMessage[]>('/pathology-ops/analyzers/messages').then((r) => r.data),
  ingestAnalyzerPayload: (req: {
    analyzerId: number;
    sampleBarcode?: string;
    format?: string;
    rawPayload?: string;
    results?: Record<string, string>;
  }) => httpClient.post<LabAnalyzerMessage[]>('/pathology-ops/analyzers/ingest', req).then((r) => r.data),
  markMessageApplied: (id: number) =>
    httpClient.post<LabAnalyzerMessage>(`/pathology-ops/analyzers/messages/${id}/apply`).then((r) => r.data),

  listPartners: (type?: string) =>
    httpClient.get<LabB2bPartner[]>('/pathology-ops/partners', { params: { type } }).then((r) => r.data),
  createPartner: (req: {
    partnerType: string;
    code: string;
    name: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    city?: string;
    panNumber?: string;
    discountPercent?: number;
    creditLimit?: number;
    portalPin?: string;
    enforceCreditLimit?: boolean;
    allowBlankLetterhead?: boolean;
    /** What this client already owed when the lab moved onto this system. */
    openingBalance?: number;
    /** The date that balance was true, so it posts to the right period. */
    openingBalanceAsOf?: string;
  }) => httpClient.post<LabB2bPartner>('/pathology-ops/partners', req).then((r) => r.data),
  rotatePartnerPortalToken: (id: number) =>
    httpClient.post<LabB2bPartner>(`/pathology-ops/partners/${id}/rotate-portal-token`).then((r) => r.data),
  setPartnerPortalEnabled: (id: number, enabled: boolean) =>
    httpClient
      .patch<LabB2bPartner>(`/pathology-ops/partners/${id}/portal-toggle`, null, { params: { enabled } })
      .then((r) => r.data),
  updatePartnerSettings: (
    id: number,
    req: {
      discountPercent?: number;
      creditLimit?: number;
      enforceCreditLimit?: boolean;
      allowBlankLetterhead?: boolean;
      portalPin?: string;
      clearPortalPin?: boolean;
      portalEnabled?: boolean;
      contactPerson?: string;
      phone?: string;
      email?: string;
      city?: string;
      panNumber?: string;
    },
  ) => httpClient.patch<LabB2bPartner>(`/pathology-ops/partners/${id}/settings`, req).then((r) => r.data),
  listPartnerRates: (id: number) =>
    httpClient.get<PartnerRateItem[]>(`/pathology-ops/partners/${id}/rates`).then((r) => r.data),
  upsertPartnerRate: (
    id: number,
    req: {
      labTestId: number;
      customPrice: number;
      discountType?: 'NONE' | 'PERCENT' | 'AMOUNT' | null;
      discountValue?: number | null;
    },
  ) => httpClient.put<PartnerRateItem>(`/pathology-ops/partners/${id}/rates`, req).then((r) => r.data),
  deletePartnerRate: (id: number, testId: number) =>
    httpClient.delete(`/pathology-ops/partners/${id}/rates/${testId}`).then((r) => r.data),
  getPartnerStatement: (id: number, from?: string, to?: string) =>
    httpClient
      .get<B2bStatementResponse>(`/pathology-ops/partners/${id}/ledger`, { params: { from, to } })
      .then((r) => r.data),
  recordPartnerPayment: (
    id: number,
    req: {
      amount: number;
      entryType?: 'PAYMENT' | 'CREDIT_NOTE' | 'ADJUSTMENT' | 'CHARGE';
      entryDate?: string;
      paymentMethod?: string;
      referenceNo?: string;
      description?: string;
    },
  ) => httpClient.post<B2bLedgerEntry>(`/pathology-ops/partners/${id}/payments`, req).then((r) => r.data),

  /** The catalogue priced for one client — what the order builder's picker should show. */
  getClientPriceList: (id: number) =>
    httpClient.get<PartnerCatalogItem[]>(`/pathology-ops/partners/${id}/price-list`).then((r) => r.data),

  /** Who owes money and how late, worst first; clients who are square are omitted. */
  listClientReceivables: () =>
    httpClient.get<ClientReceivable[]>('/pathology-ops/partners/receivables').then((r) => r.data),
  getClientReceivable: (id: number) =>
    httpClient.get<ClientReceivable>(`/pathology-ops/partners/${id}/receivables`).then((r) => r.data),

  listOutsourceOrders: () =>
    httpClient.get<LabOutsourceOrder[]>('/pathology-ops/outsource').then((r) => r.data),
  createOutsourceOrder: (req: {
    direction?: 'OUTBOUND' | 'INBOUND';
    sampleBarcode: string;
    patientName: string;
    patientAgeSex?: string;
    patientPhone?: string;
    referringDoctorId?: number | null;
    referringDoctorName?: string;
    testName: string;
    specimenType?: string;
    priority?: string;
    referenceLabId: number;
    sendOutCost?: number;
    patientPrice?: number;
    courierName?: string;
    courierTracking?: string;
    notes?: string;
  }) => httpClient.post<LabOutsourceOrder>('/pathology-ops/outsource', req).then((r) => r.data),
  updateOutsourceStatus: (
    id: number,
    req: {
      status: string;
      courierName?: string;
      courierTracking?: string;
      externalReportRef?: string;
      reportUrl?: string;
      reportFileName?: string;
      reportFileDataUri?: string;
      reportSummary?: string;
      linkedReportId?: number;
      notes?: string;
    },
  ) => httpClient.patch<LabOutsourceOrder>(`/pathology-ops/outsource/${id}/status`, req).then((r) => r.data),
  accessionInboundTransfer: (id: number) =>
    httpClient.post<LabOutsourceOrder>(`/pathology-ops/outsource/${id}/accession`).then((r) => r.data),

  // Public token-scoped Partner / Client Hospital Portal API
  partnerPortalAccess: (token: string) =>
    httpClient.get<PartnerPortalAccessInfo>(`/partner-portal/${token}/access`).then((r) => r.data),
  partnerPortalSummary: (token: string, pin?: string | null) =>
    httpClient
      .get<PartnerPortalSummary>(`/partner-portal/${token}`, {
        headers: pin ? { 'X-Partner-Pin': pin } : undefined,
      })
      .then((r) => r.data),
  partnerPortalStatement: (token: string, pin?: string | null, from?: string, to?: string) =>
    httpClient
      .get<B2bStatementResponse>(`/partner-portal/${token}/statement`, {
        params: { from, to },
        headers: pin ? { 'X-Partner-Pin': pin } : undefined,
      })
      .then((r) => r.data),
  partnerPortalSendSample: (
    token: string,
    req: {
      sampleBarcode?: string;
      patientName: string;
      patientAgeSex?: string;
      patientPhone?: string;
      testId?: number;
      testIds?: number[];
      testName?: string;
      specimenType?: string;
      priority?: string;
      courierName?: string;
      courierTracking?: string;
      markDispatched?: boolean;
      submittedByName?: string;
      notes?: string;
    },
    pin?: string | null,
  ) =>
    httpClient
      .post<LabOutsourceOrder>(`/partner-portal/${token}/samples`, req, {
        headers: pin ? { 'X-Partner-Pin': pin } : undefined,
      })
      .then((r) => r.data),
  partnerPortalUpdateTransfer: (
    token: string,
    id: number,
    req: {
      status: string;
      courierName?: string;
      courierTracking?: string;
      externalReportRef?: string;
      reportUrl?: string;
      reportFileName?: string;
      reportFileDataUri?: string;
      reportSummary?: string;
      submittedByName?: string;
      notes?: string;
    },
    pin?: string | null,
  ) =>
    httpClient
      .patch<LabOutsourceOrder>(`/partner-portal/${token}/samples/${id}/status`, req, {
        headers: pin ? { 'X-Partner-Pin': pin } : undefined,
      })
      .then((r) => r.data),

  listHomeCollections: () =>
    httpClient.get<LabHomeCollection[]>('/pathology-ops/home-collections').then((r) => r.data),
  createHomeCollection: (req: {
    patientName: string;
    patientPhone: string;
    address: string;
    landmark?: string;
    scheduledDate: string;
    timeSlot: string;
    requestedTests: string;
    phlebotomistName?: string;
    visitFee?: number;
    notes?: string;
  }) => httpClient.post<LabHomeCollection>('/pathology-ops/home-collections', req).then((r) => r.data),
  updateHomeCollectionStatus: (id: number, status: string, phlebotomistName?: string) =>
    httpClient
      .patch<LabHomeCollection>(`/pathology-ops/home-collections/${id}/status`, { status, phlebotomistName })
      .then((r) => r.data),

  listWhatsappDispatches: () =>
    httpClient.get<LabWhatsappDispatch[]>('/pathology-ops/whatsapp').then((r) => r.data),
  logWhatsappDispatch: (req: {
    recipientPhone: string;
    patientName: string;
    reportRef: string;
    portalUrl?: string;
    messageBody: string;
    channel?: string;
  }) => httpClient.post<LabWhatsappDispatch>('/pathology-ops/whatsapp/send', req).then((r) => r.data),

  listHistopathReports: (category?: 'HISTOPATHOLOGY' | 'IHC' | 'MOLECULAR') =>
    httpClient
      .get<LabHistopathReport[]>('/pathology-ops/histopathology', { params: category ? { category } : undefined })
      .then((r) => r.data),
  createHistopathReport: (req: {
    reportCategory?: 'HISTOPATHOLOGY' | 'IHC' | 'MOLECULAR';
    accessionNumber?: string;
    patientName: string;
    patientAgeSex?: string;
    referringPhysician?: string;
    specimenType: string;
    blockId?: string;
    fixationInfo?: string;
    procedurePerformed?: string;
    panelName?: string;
    methodology?: string;
    receiptDate?: string;
    dispatchDate?: string;
    clinicalHistory?: string;
    grossExamination?: string;
    microscopy?: string;
    specialStains?: string;
    markersJson?: string;
    controlsNote?: string;
    impression: string;
    clinicalComment?: string;
    pathologistName?: string;
    pathologistQualification?: string;
    pathologistCouncilNo?: string;
    imagesJson?: string;
    finalizeNow: boolean;
  }) => httpClient.post<LabHistopathReport>('/pathology-ops/histopathology', req).then((r) => r.data),
  updateHistopathReport: (
    id: number,
    req: {
      reportCategory?: 'HISTOPATHOLOGY' | 'IHC' | 'MOLECULAR';
      accessionNumber?: string;
      patientName: string;
      patientAgeSex?: string;
      referringPhysician?: string;
      specimenType: string;
      blockId?: string;
      fixationInfo?: string;
      procedurePerformed?: string;
      panelName?: string;
      methodology?: string;
      receiptDate?: string;
      dispatchDate?: string;
      clinicalHistory?: string;
      grossExamination?: string;
      microscopy?: string;
      specialStains?: string;
      markersJson?: string;
      controlsNote?: string;
      impression: string;
      clinicalComment?: string;
      pathologistName?: string;
      pathologistQualification?: string;
      pathologistCouncilNo?: string;
      imagesJson?: string;
      finalizeNow: boolean;
      /** Required when the report being edited is already FINALIZED — documents why it's changing. */
      amendReason?: string;
    },
  ) => httpClient.put<LabHistopathReport>(`/pathology-ops/histopathology/${id}`, req).then((r) => r.data),
  finalizeHistopathReport: (id: number) =>
    httpClient.post<LabHistopathReport>(`/pathology-ops/histopathology/${id}/finalize`).then((r) => r.data),
};
