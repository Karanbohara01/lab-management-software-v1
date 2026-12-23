import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  Gender,
  MatchCandidate,
  MatchQuery,
  MergePreview,
  PatientCategory,
  PatientDetail,
  PatientDocument,
  PatientListItem,
  PatientSummary,
  PatientUpsertPayload,
  UploadPatientDocumentRequest,
} from './types';

export interface PatientQuery {
  query?: string;
  category?: PatientCategory;
  activeOnly?: boolean;
  status?: 'ACTIVE' | 'INACTIVE' | 'DECEASED';
  gender?: Gender;
  vipOnly?: boolean;
  missingPhoneOnly?: boolean;
  from?: string;
  to?: string;
  branchId?: number;
  sort?: string;
  page?: number;
  size?: number;
}

/** Shape of `POST /auth/download-token` (see `DownloadTokenResponse` on the backend). */
interface DownloadTokenResponse {
  token: string;
  /** ISO-8601 instant; two minutes after minting. */
  expiresAt: string;
}

/**
 * Mints the short-lived token the backend accepts as `?token=` on a GET. One token per URL:
 * it is cheap to mint and the alternative — caching one and racing its two-minute expiry —
 * produced flaky "open in new tab" clicks for no saving.
 */
async function mintDownloadToken(): Promise<string> {
  const { data } = await httpClient.post<DownloadTokenResponse>('/auth/download-token');
  return data.token;
}

export const patientsApi = {
  list: (params: PatientQuery) =>
    httpClient.get<PageResponse<PatientListItem>>('/patients', { params }).then((r) => r.data),

  summary: (branchId?: number) =>
    httpClient.get<PatientSummary>('/patients/summary', { params: branchId ? { branchId } : undefined }).then((r) => r.data),

  get: (id: number) => httpClient.get<PatientDetail>(`/patients/${id}`).then((r) => r.data),

  match: (payload: MatchQuery) =>
    httpClient.post<MatchCandidate[]>('/patients/match', payload).then((r) => r.data),

  create: (payload: PatientUpsertPayload) =>
    httpClient.post<PatientDetail>('/patients', payload).then((r) => r.data),

  update: (id: number, payload: PatientUpsertPayload) =>
    httpClient.put<PatientDetail>(`/patients/${id}`, payload).then((r) => r.data),

  setActive: (id: number, value: boolean) =>
    httpClient.patch<PatientDetail>(`/patients/${id}/active`, null, { params: { value } }).then((r) => r.data),

  mergePreview: (survivorId: number, duplicateId: number) =>
    httpClient
      .get<MergePreview>(`/patients/${survivorId}/merge-preview`, { params: { duplicateId } })
      .then((r) => r.data),

  merge: (survivorId: number, payload: { duplicateId: number; reason: string }) =>
    httpClient.post<PatientDetail>(`/patients/${survivorId}/merge`, payload).then((r) => r.data),

  /** Generates (on first call) and returns this patient's self-service portal link, to share manually. */
  portalLink: (id: number) =>
    httpClient.get<{ url: string; expiresAt: string | null }>(`/patients/${id}/portal-link`).then((r) => r.data),
  /** Revokes the current portal token and mints a fresh link (the old one stops working immediately). */
  rotatePortalLink: (id: number) =>
    httpClient
      .post<{ url: string; expiresAt: string | null }>(`/patients/${id}/portal-link/rotate`)
      .then((r) => r.data),

  documents: {
    list: (patientId: number) =>
      httpClient.get<PatientDocument[]>(`/patients/${patientId}/documents`).then((r) => r.data),

    upload: (patientId: number, data: UploadPatientDocumentRequest, file: File) => {
      const formData = new FormData();
      formData.append(
        'data',
        new Blob([JSON.stringify(data)], { type: 'application/json' })
      );
      formData.append('file', file);
      return httpClient
        .post<PatientDocument>(`/patients/${patientId}/documents`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((r) => r.data);
    },

    /**
     * Builds a URL the browser can open WITHOUT an Authorization header (new tab, `<img src>`,
     * `<a href>`). Async because it first mints a dedicated two-minute download token from
     * `POST /auth/download-token`; the backend accepts only that token type as `?token=`, never
     * the session's access token, so a 30-minute credential never lands in proxy logs or browser
     * history. Mint right before use — a URL built earlier may already have expired. Prefer
     * `download` / `getBlobUrl` (header-authenticated) wherever a fetch is possible.
     */
    downloadUrl: async (patientId: number, documentId: number, inline = false) => {
      const token = await mintDownloadToken();
      return `/api/patients/${patientId}/documents/${documentId}/download?inline=${inline}&token=${encodeURIComponent(token)}`;
    },

    download: async (patientId: number, documentId: number, fileName: string) => {
      const res = await httpClient.get<Blob>(`/patients/${patientId}/documents/${documentId}/download`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    },

    getBlobUrl: async (patientId: number, documentId: number) => {
      const res = await httpClient.get<Blob>(
        `/patients/${patientId}/documents/${documentId}/download?inline=true`,
        { responseType: 'blob' }
      );
      return URL.createObjectURL(res.data);
    },

    delete: (patientId: number, documentId: number) =>
      httpClient.delete<void>(`/patients/${patientId}/documents/${documentId}`).then((r) => r.data),
  },
};
