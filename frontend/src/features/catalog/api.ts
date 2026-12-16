import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type { TestCsvImportResult, TestDetail, TestListItem, TestUpsertPayload } from './types';

export interface TestQuery {
  query?: string;
  departmentId?: number;
  activeOnly?: boolean;
  page?: number;
  size?: number;
}

const UPLOAD_TIMEOUT_MS = 10 * 60 * 1000;

/** Hands the browser a file the server generated, without leaving the page. */
async function download(url: string, fallbackName: string): Promise<void> {
  const response = await httpClient.get<Blob>(url, { responseType: 'blob' });
  const header = response.headers['content-disposition'];
  const matched = typeof header === 'string' ? /filename="?([^"]+)"?/.exec(header) : null;
  const objectUrl = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = matched?.[1] ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export const testCatalogApi = {
  list: (params: TestQuery) =>
    httpClient.get<PageResponse<TestListItem>>('/tests', { params }).then((r) => r.data),

  /**
   * Fetches every matching test across all pages (Spring caps `size` at `max-page-size=100`),
   * so searchable test pickers always include the entire lab catalog.
   */
  listAll: async (params: Omit<TestQuery, 'page' | 'size'> = {}): Promise<TestListItem[]> => {
    const first = await testCatalogApi.list({ ...params, page: 0, size: 100 });
    const totalPages = first.totalPages ?? 1;
    if (totalPages <= 1) return first.content;
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        testCatalogApi.list({ ...params, page: idx + 1, size: 100 }).then((p) => p.content),
      ),
    );
    return [...first.content, ...rest.flat()];
  },

  get: (id: number) => httpClient.get<TestDetail>(`/tests/${id}`).then((r) => r.data),

  create: (payload: TestUpsertPayload) =>
    httpClient.post<TestDetail>('/tests', payload).then((r) => r.data),

  update: (id: number, payload: Omit<TestUpsertPayload, 'code'>) =>
    httpClient.put<TestDetail>(`/tests/${id}`, payload).then((r) => r.data),

  setActive: (id: number, value: boolean) =>
    httpClient.patch<TestDetail>(`/tests/${id}/active`, null, { params: { value } }).then((r) => r.data),

  exportCsv: () => download('/tests/export', 'test-catalog.csv'),

  downloadImportTemplate: () => download('/tests/import/template', 'test-catalog-template.csv'),

  importCsv: (file: File, onProgress?: (percent: number) => void) => {
    const body = new FormData();
    body.append('file', file);
    return httpClient
      .post<TestCsvImportResult>('/tests/import', body, {
        headers: { 'Content-Type': undefined },
        timeout: UPLOAD_TIMEOUT_MS,
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        },
      })
      .then((r) => r.data);
  },
};
