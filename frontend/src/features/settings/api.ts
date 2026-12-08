import { httpClient } from '@/api/client';

export interface LaboratoryProfile {
  name: string;
  addressLine: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  panNumber: string | null;
  accreditationNumber: string | null;
  reportFooter: string | null;
  logoDataUri: string | null;
  fiscalYear: string;
  invoicePrefix: string;
  defaultTaxRate: number;
  inventoryExpiryAlertDays: number;
  requirePaymentBeforeCollection: boolean;
  printReportLetterhead: boolean;
  printInvoiceLetterhead: boolean;
}

/**
 * The clinic identity every signed-in role may read: the app header and every printed letterhead
 * (receipts, labels, reports). Never the full profile, which carries tax and gateway settings a
 * receptionist or pharmacist has no business seeing.
 */
export interface Branding {
  name: string;
  logoDataUri: string | null;
  addressLine: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  panNumber: string | null;
  accreditationNumber: string | null;
  reportFooter: string | null;
  printReportLetterhead: boolean;
  printInvoiceLetterhead: boolean;
}

/** The branding a freshly saved profile implies, so the header and print letterhead follow a save at once. */
export function brandingOf(p: LaboratoryProfile): Branding {
  return {
    name: p.name,
    logoDataUri: p.logoDataUri,
    addressLine: p.addressLine,
    city: p.city,
    phone: p.phone,
    email: p.email,
    panNumber: p.panNumber,
    accreditationNumber: p.accreditationNumber,
    reportFooter: p.reportFooter,
    printReportLetterhead: p.printReportLetterhead,
    printInvoiceLetterhead: p.printInvoiceLetterhead,
  };
}

/** One named signature line printed on released reports, in print order. */
export interface ReportSignatory {
  id: number;
  title: string;
  signatoryName: string | null;
  qualification: string | null;
  councilRegNo: string | null;
  signatureDataUri: string | null;
  displayOrder: number;
}

export interface PaymentCredentials {
  esewaEnabled: boolean;
  esewaMerchantCode: string | null;
  esewaSecretConfigured: boolean;
  khaltiEnabled: boolean;
  khaltiSecretConfigured: boolean;
  fonepayEnabled: boolean;
  fonepayMerchantCode: string | null;
  fonepaySecretConfigured: boolean;
}

export interface IrdCredentials {
  enabled: boolean;
  username: string | null;
  sellerPan: string | null;
  passwordConfigured: boolean;
}

export interface SmsCredentials {
  enabled: boolean;
  from: string | null;
  tokenConfigured: boolean;
}

export interface WhatsAppCredentials {
  enabled: boolean;
  phoneNumberId: string | null;
  accessTokenConfigured: boolean;
}

export const settingsApi = {
  getLaboratory: () => httpClient.get<LaboratoryProfile>('/settings/laboratory').then((r) => r.data),

  getBranding: () => httpClient.get<Branding>('/settings/laboratory/branding').then((r) => r.data),

  updateLaboratory: (payload: LaboratoryProfile) =>
    httpClient.put<LaboratoryProfile>('/settings/laboratory', payload).then((r) => r.data),

  getReportSignatories: () =>
    httpClient.get<ReportSignatory[]>('/settings/report-signatories').then((r) => r.data),

  createReportSignatory: (payload: {
    title: string;
    signatoryName?: string | null;
    qualification?: string | null;
    councilRegNo?: string | null;
    signatureDataUri: string | null;
    displayOrder: number;
  }) => httpClient.post<ReportSignatory>('/settings/report-signatories', payload).then((r) => r.data),

  updateReportSignatory: (
    id: number,
    payload: {
      title: string;
      signatoryName?: string | null;
      qualification?: string | null;
      councilRegNo?: string | null;
      signatureDataUri: string | null;
      displayOrder: number;
    },
  ) => httpClient.put<ReportSignatory>(`/settings/report-signatories/${id}`, payload).then((r) => r.data),

  deleteReportSignatory: (id: number) => httpClient.delete(`/settings/report-signatories/${id}`),

  getPaymentCredentials: () =>
    httpClient.get<PaymentCredentials>('/settings/payment-credentials').then((r) => r.data),

  updatePaymentCredentials: (payload: {
    esewaEnabled: boolean;
    esewaMerchantCode?: string;
    esewaSecretKey?: string;
    khaltiEnabled: boolean;
    khaltiSecretKey?: string;
    fonepayEnabled: boolean;
    fonepayMerchantCode?: string;
    fonepaySecretKey?: string;
  }) => httpClient.put<PaymentCredentials>('/settings/payment-credentials', payload).then((r) => r.data),

  getIrdCredentials: () => httpClient.get<IrdCredentials>('/settings/ird-credentials').then((r) => r.data),

  updateIrdCredentials: (payload: { enabled: boolean; username?: string; sellerPan?: string; password?: string }) =>
    httpClient.put<IrdCredentials>('/settings/ird-credentials', payload).then((r) => r.data),

  getSmsCredentials: () => httpClient.get<SmsCredentials>('/settings/sms-credentials').then((r) => r.data),

  updateSmsCredentials: (payload: { enabled: boolean; from?: string; token?: string }) =>
    httpClient.put<SmsCredentials>('/settings/sms-credentials', payload).then((r) => r.data),

  getWhatsAppCredentials: () =>
    httpClient.get<WhatsAppCredentials>('/settings/whatsapp-credentials').then((r) => r.data),

  updateWhatsAppCredentials: (payload: { enabled: boolean; phoneNumberId?: string; accessToken?: string }) =>
    httpClient.put<WhatsAppCredentials>('/settings/whatsapp-credentials', payload).then((r) => r.data),
};
