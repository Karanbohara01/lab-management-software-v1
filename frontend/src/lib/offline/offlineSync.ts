import { useSyncExternalStore } from 'react';
import type { AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import {
  clearCachedGets,
  countCachedGets,
  deleteOutboxItem,
  getCachedGet,
  listOutboxItems,
  putCachedGet,
  putOutboxItem,
  type OutboxItem,
} from './offlineDb';

export interface OfflineSnapshot {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  cachedReadCount: number;
  lastSyncedAt: number | null;
  lastOfflineFallbackAt: number | null;
  items: OutboxItem[];
}

const listeners = new Set<() => void>();

let snapshot: OfflineSnapshot = {
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  isSyncing: false,
  pendingCount: 0,
  failedCount: 0,
  cachedReadCount: 0,
  lastSyncedAt: null,
  lastOfflineFallbackAt: null,
  items: [],
};

let boundHttpClient: AxiosInstance | null = null;
let syncRunning = false;
let toastNotifier: ((kind: 'info' | 'success' | 'error', msg: string) => void) | null = null;

function emit(patch: Partial<OfflineSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((l) => l());
}

export function registerOfflineToastNotifier(
  fn: (kind: 'info' | 'success' | 'error', msg: string) => void,
): void {
  toastNotifier = fn;
}

export function useOfflineStatus(): OfflineSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
}

export function getOfflineSnapshot(): OfflineSnapshot {
  return snapshot;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function makeProvisionalRef(): string {
  const num = String(Date.now()).slice(-6);
  const rand = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `OFFLINE-${num}${rand}`;
}

export function inferModuleFromUrl(url: string): string {
  const u = url.toLowerCase();
  if (u.includes('/pharmacy')) return 'Pharmacy POS';
  if (u.includes('/orders')) return 'Lab Orders';
  if (u.includes('/results')) return 'Lab Results';
  if (u.includes('/reports')) return 'Lab Reports';
  if (u.includes('/patients')) return 'Patients';
  if (u.includes('/opd')) return 'OPD';
  if (u.includes('/ipd')) return 'IPD';
  if (u.includes('/dental')) return 'Dental';
  if (u.includes('/dermatology')) return 'Dermatology';
  if (u.includes('/radiology')) return 'Radiology';
  if (u.includes('/billing') || u.includes('/invoices')) return 'Billing';
  if (u.includes('/accounting')) return 'Accounting';
  if (u.includes('/hr')) return 'HR & Payroll';
  return 'Hospital';
}

function describeAction(method: string, url: string, payload: unknown): string {
  const cleanUrl = url.split('?')[0] ?? url;
  const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const hint =
    (typeof obj?.patientName === 'string' && obj.patientName) ||
    (typeof obj?.fullName === 'string' && obj.fullName) ||
    (typeof obj?.customerName === 'string' && obj.customerName) ||
    (typeof obj?.diagnosis === 'string' && obj.diagnosis.slice(0, 40)) ||
    '';
  const action = method === 'POST' ? 'Create' : method === 'PUT' ? 'Update' : 'Patch';
  return hint ? `${action} ${cleanUrl} (${hint})` : `${action} ${cleanUrl}`;
}

export function buildGetCacheKey(url: string, params: unknown, branchId: number | null): string {
  let qs = '';
  if (params && typeof params === 'object') {
    const entries = Object.entries(params as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .sort(([a], [b]) => a.localeCompare(b));
    if (entries.length > 0) {
      qs = '?' + entries.map(([k, v]) => `${k}=${String(v)}`).join('&');
    }
  }
  return `b${branchId ?? 'all'}:${url}${qs}`;
}

export function isCacheableGet(config: InternalAxiosRequestConfig): boolean {
  const method = (config.method ?? 'get').toLowerCase();
  if (method !== 'get') return false;
  if (config.responseType === 'blob' || config.responseType === 'arraybuffer') return false;
  const url = config.url ?? '';
  if (url.includes('/auth/refresh') || url.includes('/actuator/')) return false;
  return true;
}

export function isQueueableMutation(config: InternalAxiosRequestConfig): boolean {
  const method = (config.method ?? '').toUpperCase();
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') return false;
  if ((config as { _skipOfflineQueue?: boolean })._skipOfflineQueue) return false;
  const url = config.url ?? '';
  if (url.includes('/auth/') || url.includes('/upload') || url.includes('/import')) return false;
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) return false;
  return true;
}

export async function rememberGetResponse(
  url: string,
  params: unknown,
  branchId: number | null,
  data: unknown,
): Promise<void> {
  const key = buildGetCacheKey(url, params, branchId);
  await putCachedGet({ key, url, data, savedAt: Date.now() });
  const count = await countCachedGets();
  if (count !== snapshot.cachedReadCount) {
    emit({ cachedReadCount: count });
  }
}

export async function readCachedGetResponse(
  url: string,
  params: unknown,
  branchId: number | null,
): Promise<unknown | undefined> {
  const key = buildGetCacheKey(url, params, branchId);
  const hit = await getCachedGet(key);
  if (!hit) return undefined;
  emit({ lastOfflineFallbackAt: Date.now() });
  return hit.data;
}

export async function refreshOutboxState(): Promise<void> {
  const items = await listOutboxItems();
  const cachedReadCount = await countCachedGets();
  const pendingCount = items.filter((i) => i.status === 'PENDING' || i.status === 'SYNCING').length;
  const failedCount = items.filter((i) => i.status === 'FAILED').length;
  emit({ items, pendingCount, failedCount, cachedReadCount });
}

export async function enqueueOfflineMutation(
  method: 'POST' | 'PUT' | 'PATCH',
  url: string,
  data: unknown,
  branchId: number | null,
): Promise<OutboxItem> {
  let parsedData = data;
  if (typeof data === 'string') {
    try {
      parsedData = JSON.parse(data);
    } catch {
      parsedData = data;
    }
  }
  const item: OutboxItem = {
    id: makeUuid(),
    idempotencyKey: makeUuid(),
    provisionalRef: makeProvisionalRef(),
    method,
    url,
    data: parsedData,
    branchId,
    module: inferModuleFromUrl(url),
    label: describeAction(method, url, parsedData),
    createdAt: Date.now(),
    status: 'PENDING',
    attempts: 0,
    lastError: null,
  };
  await putOutboxItem(item);
  await refreshOutboxState();
  toastNotifier?.('info', `Saved offline (${item.provisionalRef}) — will auto-sync when internet returns.`);
  return item;
}

export async function discardOutboxItem(id: string): Promise<void> {
  await deleteOutboxItem(id);
  await refreshOutboxState();
}

export async function clearOfflineReadCache(): Promise<void> {
  await clearCachedGets();
  await refreshOutboxState();
}

export async function retryFailedOutboxItems(): Promise<void> {
  const items = await listOutboxItems();
  for (const item of items) {
    if (item.status === 'FAILED') {
      await putOutboxItem({ ...item, status: 'PENDING', lastError: null });
    }
  }
  await refreshOutboxState();
  await syncOutboxNow();
}

export async function syncOutboxNow(): Promise<{ synced: number; failed: number }> {
  if (!boundHttpClient || syncRunning) return { synced: 0, failed: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { synced: 0, failed: 0 };

  const items = await listOutboxItems();
  const pending = items.filter((i) => i.status === 'PENDING');
  if (pending.length === 0) {
    await refreshOutboxState();
    return { synced: 0, failed: 0 };
  }

  syncRunning = true;
  emit({ isSyncing: true });

  let synced = 0;
  let failed = 0;

  try {
    for (const item of pending) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break;
      await putOutboxItem({ ...item, status: 'SYNCING', attempts: item.attempts + 1 });
      await refreshOutboxState();

      try {
        await boundHttpClient.request({
          method: item.method,
          url: item.url,
          data: item.data,
          headers: {
            'X-Idempotency-Key': item.idempotencyKey,
            ...(item.branchId != null ? { 'X-Branch-Id': String(item.branchId) } : {}),
          },
          _skipOfflineQueue: true,
        } as AxiosRequestConfig & { _skipOfflineQueue: boolean });

        await deleteOutboxItem(item.id);
        synced++;
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status ?? 0;
        const message = (err as { message?: string })?.message ?? 'Sync failed';
        // Network dropped again mid-sync -> leave as PENDING and stop loop cleanly
        if (status === 0 || (err as { code?: string })?.code === 'NETWORK_ERROR') {
          await putOutboxItem({ ...item, status: 'PENDING', lastError: 'Waiting for internet connection' });
          break;
        }
        // Server rejected (4xx/5xx conflict) -> mark FAILED so staff can review in drawer
        await putOutboxItem({ ...item, status: 'FAILED', lastError: message });
        failed++;
      }
    }
  } finally {
    syncRunning = false;
    await refreshOutboxState();
    emit({
      isSyncing: false,
      ...(synced > 0 ? { lastSyncedAt: Date.now() } : {}),
    });
    if (synced > 0 && failed === 0) {
      toastNotifier?.('success', `Synced ${synced} offline ${synced === 1 ? 'record' : 'records'} to server.`);
    } else if (failed > 0) {
      toastNotifier?.('error', `Synced ${synced}, ${failed} offline ${failed === 1 ? 'item needs' : 'items need'} attention.`);
    }
  }

  return { synced, failed };
}

export function initOfflineEngine(client: AxiosInstance): void {
  boundHttpClient = client;
  refreshOutboxState().catch(() => undefined);

  if (typeof window !== 'undefined') {
    const handleOnline = () => {
      emit({ isOnline: true });
      syncOutboxNow().catch(() => undefined);
    };
    const handleOffline = () => {
      emit({ isOnline: false });
      toastNotifier?.('info', 'Internet disconnected — Offline Mode active. Cached data & auto-sync queue enabled.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }
}
