import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  ReportDetail,
  ReportListItem,
  ReportPageLayout,
  ReportStatus,
  VerificationResult,
} from './types';

export interface ReportQuery {
  status?: ReportStatus;
  patientId?: number;
  query?: string;
  page?: number;
  size?: number;
  /**
   * `property,direction`, as Spring's Pageable parses it. A single string rather than the array
   * Spring also accepts: one value needs no custom axios serializer, and the stable tiebreak that
   * would have been the second element is added on the server (see SortGuard).
   */
  sort?: string;
}

export interface GenerateReportOptions {
  resultIds?: number[];
  createNew?: boolean;
  reportId?: number;
  includePendingNote?: boolean;
}

export const reportsApi = {
  list: (params: ReportQuery) =>
    httpClient.get<PageResponse<ReportListItem>>('/reports', { params }).then((r) => r.data),

  summary: () =>
    httpClient.get<{ counts: Record<string, number> }>('/reports/summary').then((r) => r.data.counts),

  get: (id: number) => httpClient.get<ReportDetail>(`/reports/${id}`).then((r) => r.data),

  getByOrder: (orderId: number) =>
    httpClient.get<ReportDetail>(`/reports/by-order/${orderId}`).then((r) => r.data),

  listByOrder: (orderId: number) =>
    httpClient.get<ReportDetail[]>(`/reports/by-order/${orderId}/all`).then((r) => r.data),

  generate: (orderId: number, preliminary = false, options?: GenerateReportOptions) =>
    httpClient
      .post<ReportDetail>('/reports/generate', {
        orderId,
        preliminary,
        ...(options ?? {}),
      })
      .then((r) => r.data),

  release: (id: number, signerCredentials?: string, selectedSignatoryIds?: number[]) =>
    httpClient
      .post<ReportDetail>(`/reports/${id}/release`, { signerCredentials, selectedSignatoryIds })
      .then((r) => r.data),

  verify: (token: string) =>
    httpClient.get<VerificationResult>(`/reports/verify/${token}`).then((r) => r.data),

  getDocumentByToken: (token: string, letterhead?: boolean) =>
    httpClient
      .get<ReportDetail>(`/reports/verify/${token}/document`, {
        params: letterhead === undefined ? undefined : { letterhead },
      })
      .then((r) => r.data),

  deliver: (id: number, method: string, recipient?: string) =>
    httpClient.post<ReportDetail>(`/reports/${id}/deliver`, { method, recipient }).then((r) => r.data),

  /**
   * The report as a real PDF, rendered on the server.
   *
   * <p>Until this existed the only way to get a file was the browser's print dialog, which gave a
   * page-sized screenshot of the web page rather than the laboratory's own document.
   */
  downloadPdf: (
    id: number,
    reportNumber: string,
    layout: ReportPageLayout = 'CONTINUOUS',
    letterhead?: boolean,
  ) => {
    const lh = letterhead === undefined ? '' : `&letterhead=${letterhead}`;
    const suffix = letterhead === false ? '-no-letterhead' : '';
    return downloadBlob(`/reports/${id}/pdf?layout=${layout}${lh}`, `${reportNumber}${suffix}.pdf`);
  },

  /** The same document by public verification token — no login, for patients and referring clinics. */
  downloadPdfByToken: (
    token: string,
    reportNumber: string,
    layout: ReportPageLayout = 'CONTINUOUS',
    letterhead?: boolean,
  ) => {
    const lh = letterhead === undefined ? '' : `&letterhead=${letterhead}`;
    const suffix = letterhead === false ? '-no-letterhead' : '';
    return downloadBlob(
      `/reports/verify/${token}/document.pdf?layout=${layout}${lh}`,
      `${reportNumber}${suffix}.pdf`,
    );
  },
};

async function downloadBlob(url: string, fileName: string): Promise<void> {
  const res = await httpClient.get<Blob>(url, { responseType: 'blob' });
  const objectUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}
