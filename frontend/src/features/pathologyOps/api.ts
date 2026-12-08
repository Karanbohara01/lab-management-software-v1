import { httpClient } from '@/api/client';
import type {
  LabAnalyzer,
  LabAnalyzerMessage,
  LabB2bPartner,
  LabHistopathReport,
  LabHomeCollection,
  LabOutsourceOrder,
  LabWhatsappDispatch,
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
  }) => httpClient.post<LabB2bPartner>('/pathology-ops/partners', req).then((r) => r.data),

  listOutsourceOrders: () =>
    httpClient.get<LabOutsourceOrder[]>('/pathology-ops/outsource').then((r) => r.data),
  createOutsourceOrder: (req: {
    sampleBarcode: string;
    patientName: string;
    testName: string;
    referenceLabId: number;
    sendOutCost?: number;
    patientPrice?: number;
    courierTracking?: string;
    notes?: string;
  }) => httpClient.post<LabOutsourceOrder>('/pathology-ops/outsource', req).then((r) => r.data),
  updateOutsourceStatus: (id: number, status: string, externalReportRef?: string) =>
    httpClient
      .patch<LabOutsourceOrder>(`/pathology-ops/outsource/${id}/status`, { status, externalReportRef })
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

  listHistopathReports: () =>
    httpClient.get<LabHistopathReport[]>('/pathology-ops/histopathology').then((r) => r.data),
  createHistopathReport: (req: {
    accessionNumber?: string;
    patientName: string;
    patientAgeSex?: string;
    referringPhysician?: string;
    specimenType: string;
    procedurePerformed?: string;
    receiptDate?: string;
    dispatchDate?: string;
    clinicalHistory?: string;
    grossExamination?: string;
    microscopy?: string;
    specialStains?: string;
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
      accessionNumber?: string;
      patientName: string;
      patientAgeSex?: string;
      referringPhysician?: string;
      specimenType: string;
      procedurePerformed?: string;
      receiptDate?: string;
      dispatchDate?: string;
      clinicalHistory?: string;
      grossExamination?: string;
      microscopy?: string;
      specialStains?: string;
      impression: string;
      clinicalComment?: string;
      pathologistName?: string;
      pathologistQualification?: string;
      pathologistCouncilNo?: string;
      imagesJson?: string;
      finalizeNow: boolean;
    },
  ) => httpClient.put<LabHistopathReport>(`/pathology-ops/histopathology/${id}`, req).then((r) => r.data),
  finalizeHistopathReport: (id: number) =>
    httpClient.post<LabHistopathReport>(`/pathology-ops/histopathology/${id}/finalize`).then((r) => r.data),
};
