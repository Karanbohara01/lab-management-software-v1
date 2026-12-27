import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import {
  buildGetCacheKey,
  clearOfflineReadCache,
  discardOutboxItem,
  enqueueOfflineMutation,
  getOfflineSnapshot,
  initOfflineEngine,
  isQueueableMutation,
  readCachedGetResponse,
  rememberGetResponse,
  syncOutboxNow,
} from './offlineSync';

describe('offlineSync engine', () => {
  beforeEach(async () => {
    await clearOfflineReadCache();
    for (const item of getOfflineSnapshot().items) {
      await discardOutboxItem(item.id);
    }
  });

  it('caches and retrieves GET responses scoped by branch and sorted query params', async () => {
    const keyA = buildGetCacheKey('/patients', { page: 0, search: 'bhima' }, 7);
    const keyB = buildGetCacheKey('/patients', { search: 'bhima', page: 0 }, 7);
    expect(keyA).toBe(keyB);

    await rememberGetResponse('/patients', { page: 0, search: 'bhima' }, 7, { content: [{ id: 296 }] });
    const hit = await readCachedGetResponse('/patients', { search: 'bhima', page: 0 }, 7);
    expect(hit).toEqual({ content: [{ id: 296 }] });

    const otherBranch = await readCachedGetResponse('/patients', { search: 'bhima', page: 0 }, 8);
    expect(otherBranch).toBeUndefined();
  });

  it('excludes auth endpoints and FormData uploads from offline queueing', () => {
    expect(isQueueableMutation({ method: 'post', url: '/auth/login', data: {} } as InternalAxiosRequestConfig)).toBe(false);
    expect(isQueueableMutation({ method: 'post', url: '/dermatology/photos/upload', data: {} } as InternalAxiosRequestConfig)).toBe(false);
    expect(isQueueableMutation({ method: 'post', url: '/pharmacy/sales', data: { items: [] } } as InternalAxiosRequestConfig)).toBe(true);
  });

  it('queues mutations in FIFO order and replays with X-Idempotency-Key on reconnect', async () => {
    const requestMock = vi.fn().mockResolvedValue({ status: 200, data: { ok: true } });
    initOfflineEngine({ request: requestMock } as unknown as AxiosInstance);

    const first = await enqueueOfflineMutation('POST', '/pharmacy/sales', { customerName: 'Sita', total: 450 }, 7);
    const second = await enqueueOfflineMutation('PUT', '/results/548/values', { values: [] }, 7);

    expect(first.provisionalRef).toMatch(/^OFFLINE-/);
    expect(getOfflineSnapshot().pendingCount).toBe(2);

    const res = await syncOutboxNow();
    expect(res).toEqual({ synced: 2, failed: 0 });
    expect(requestMock).toHaveBeenCalledTimes(2);
    expect(requestMock.mock.calls[0]?.[0]?.url).toBe('/pharmacy/sales');
    expect(requestMock.mock.calls[0]?.[0]?.headers?.['X-Idempotency-Key']).toBe(first.idempotencyKey);
    expect(requestMock.mock.calls[1]?.[0]?.url).toBe('/results/548/values');
    expect(requestMock.mock.calls[1]?.[0]?.headers?.['X-Idempotency-Key']).toBe(second.idempotencyKey);
    expect(getOfflineSnapshot().pendingCount).toBe(0);
  });

  it('marks 4xx server conflicts as FAILED without losing the queued payload', async () => {
    const requestMock = vi.fn().mockRejectedValue({ status: 409, message: 'Insufficient batch stock' });
    initOfflineEngine({ request: requestMock } as unknown as AxiosInstance);

    await enqueueOfflineMutation('POST', '/pharmacy/sales', { customerName: 'Ram' }, 7);
    const res = await syncOutboxNow();
    expect(res).toEqual({ synced: 0, failed: 1 });
    expect(getOfflineSnapshot().failedCount).toBe(1);
    expect(getOfflineSnapshot().items[0]?.lastError).toBe('Insufficient batch stock');
  });
});
