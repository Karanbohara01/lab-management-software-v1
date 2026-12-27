/**
 * Zero-dependency IndexedDB storage for offline GET read cache + FIFO mutation outbox.
 * Falls back cleanly to in-memory Maps when IndexedDB is unavailable (e.g., jsdom tests or strict private mode).
 */

const DB_NAME = 'lims-offline-v1';
const DB_VERSION = 1;
const STORE_CACHE = 'get_cache';
const STORE_OUTBOX = 'outbox';
const MAX_CACHE_ENTRIES = 400;

export interface CachedGetEntry {
  key: string;
  url: string;
  data: unknown;
  savedAt: number;
}

export type OutboxStatus = 'PENDING' | 'SYNCING' | 'FAILED';

export interface OutboxItem {
  id: string;
  idempotencyKey: string;
  provisionalRef: string;
  method: 'POST' | 'PUT' | 'PATCH';
  url: string;
  data: unknown;
  branchId: number | null;
  module: string;
  label: string;
  createdAt: number;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
}

const memCache = new Map<string, CachedGetEntry>();
const memOutbox = new Map<string, OutboxItem>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          const store = db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
          store.createIndex('savedAt', 'savedAt');
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putCachedGet(entry: CachedGetEntry): Promise<void> {
  memCache.set(entry.key, entry);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    const store = tx.objectStore(STORE_CACHE);
    store.put(entry);
    const count = await idbReq(store.count());
    if (count > MAX_CACHE_ENTRIES) {
      // Evict oldest 40 entries to keep IndexedDB fast & small
      const idx = store.index('savedAt');
      let removed = 0;
      idx.openCursor().onsuccess = (ev) => {
        const cursor = (ev.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor && removed < 40) {
          cursor.delete();
          removed++;
          cursor.continue();
        }
      };
    }
  } catch {
    // Non-fatal: in-memory copy already stored
  }
}

export async function getCachedGet(key: string): Promise<CachedGetEntry | null> {
  const inMem = memCache.get(key);
  if (inMem) return inMem;
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const found = await idbReq<CachedGetEntry | undefined>(tx.objectStore(STORE_CACHE).get(key));
    if (found) {
      memCache.set(key, found);
      return found;
    }
    return null;
  } catch {
    return null;
  }
}

export async function countCachedGets(): Promise<number> {
  const db = await openDb();
  if (!db) return memCache.size;
  try {
    const tx = db.transaction(STORE_CACHE, 'readonly');
    return await idbReq(tx.objectStore(STORE_CACHE).count());
  } catch {
    return memCache.size;
  }
}

export async function clearCachedGets(): Promise<void> {
  memCache.clear();
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).clear();
  } catch {
    // ignore
  }
}

export async function putOutboxItem(item: OutboxItem): Promise<void> {
  memOutbox.set(item.id, item);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).put(item);
  } catch {
    // ignore
  }
}

export async function deleteOutboxItem(id: string): Promise<void> {
  memOutbox.delete(id);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).delete(id);
  } catch {
    // ignore
  }
}

export async function listOutboxItems(): Promise<OutboxItem[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(memOutbox.values()).sort((a, b) => a.createdAt - b.createdAt);
  }
  try {
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    const items = await idbReq<OutboxItem[]>(tx.objectStore(STORE_OUTBOX).getAll());
    items.sort((a, b) => a.createdAt - b.createdAt);
    memOutbox.clear();
    for (const item of items) memOutbox.set(item.id, item);
    return items;
  } catch {
    return Array.from(memOutbox.values()).sort((a, b) => a.createdAt - b.createdAt);
  }
}
