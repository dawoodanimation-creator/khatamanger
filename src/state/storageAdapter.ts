import type { Ledger } from '../models/ledger';
import type { QuarantineItem, SyncOutboxItem } from '../models/journal';
import { decodeLedger } from '../utils/backup';

export const STORAGE_KEY = 'khata-preview.ledger.v1';
export const IDB_MIGRATED_KEY = 'khata-preview.idb_migrated';
export const IDB_LOAD_CONFIRMED_KEY = 'khata-preview.idb_load_confirmed';
export const STORAGE_KEY_PRE_IDB = `${STORAGE_KEY}_pre_idb`;

export const DB_NAME = 'khata_db';
export const DB_VERSION = 2;
export const STORE_LEDGER = 'ledger_store';
export const STORE_PHOTOS = 'photo_store';
export const STORE_JOURNAL_ENTRIES = 'journalEntries';
export const STORE_JOURNAL_LINES = 'journalLines';
export const STORE_ACCOUNTS = 'accounts';
export const STORE_SYNC_OUTBOX = 'syncOutbox';
export const STORE_QUARANTINE = 'quarantine';

export interface StorageAdapter {
  name: 'indexeddb' | 'localstorage' | 'memory';
  isAvailable(): Promise<boolean>;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getBlob?(key: string): Promise<Blob | null>;
  setBlob?(key: string, blob: Blob): Promise<void>;
  deleteBlob?(key: string): Promise<void>;
  getAllBlobs?(): Promise<Record<string, Blob>>;
}

let dbInstance: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbInstance) return dbInstance;
  dbInstance = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LEDGER)) {
        db.createObjectStore(STORE_LEDGER);
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS);
      }
      if (!db.objectStoreNames.contains(STORE_JOURNAL_ENTRIES)) {
        db.createObjectStore(STORE_JOURNAL_ENTRIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_JOURNAL_LINES)) {
        db.createObjectStore(STORE_JOURNAL_LINES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ACCOUNTS)) {
        db.createObjectStore(STORE_ACCOUNTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_OUTBOX)) {
        db.createObjectStore(STORE_SYNC_OUTBOX, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUARANTINE)) {
        db.createObjectStore(STORE_QUARANTINE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbInstance = null;
      reject(req.error || new Error('Failed to open IndexedDB'));
    };
  });
  return dbInstance;
}

export class IndexedDBStorageAdapter implements StorageAdapter {
  name = 'indexeddb' as const;

  async isAvailable(): Promise<boolean> {
    try {
      if (typeof indexedDB === 'undefined') return false;
      const db = await openDatabase();
      return !!db;
    } catch {
      return false;
    }
  }

  async getItem(key: string): Promise<string | null> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_LEDGER, 'readonly');
        const store = tx.objectStore(STORE_LEDGER);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as string) ?? null);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async setItem(key: string, value: string): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_LEDGER, 'readwrite');
        const store = tx.objectStore(STORE_LEDGER);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async removeItem(key: string): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_LEDGER, 'readwrite');
        const store = tx.objectStore(STORE_LEDGER);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async getBlob(key: string): Promise<Blob | null> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readonly');
        const store = tx.objectStore(STORE_PHOTOS);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as Blob) ?? null);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async setBlob(key: string, blob: Blob): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readwrite');
        const store = tx.objectStore(STORE_PHOTOS);
        const req = store.put(blob, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async deleteBlob(key: string): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readwrite');
        const store = tx.objectStore(STORE_PHOTOS);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async getAllBlobs(): Promise<Record<string, Blob>> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readonly');
        const store = tx.objectStore(STORE_PHOTOS);
        const result: Record<string, Blob> = {};
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            result[String(cursor.key)] = cursor.value as Blob;
            cursor.continue();
          } else {
            resolve(result);
          }
        };
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }
}

export class LocalStorageStorageAdapter implements StorageAdapter {
  name = 'localstorage' as const;
  private blobFallback = new Map<string, Blob>();

  async isAvailable(): Promise<boolean> {
    try {
      if (typeof localStorage === 'undefined') return false;
      const testKey = '__test_ls_avail__';
      localStorage.setItem(testKey, '1');
      localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  async getItem(key: string): Promise<string | null> {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  }

  async getBlob(key: string): Promise<Blob | null> {
    return this.blobFallback.get(key) ?? null;
  }

  async setBlob(key: string, blob: Blob): Promise<void> {
    this.blobFallback.set(key, blob);
  }

  async deleteBlob(key: string): Promise<void> {
    this.blobFallback.delete(key);
  }

  async getAllBlobs(): Promise<Record<string, Blob>> {
    const res: Record<string, Blob> = {};
    for (const [k, v] of this.blobFallback.entries()) {
      res[k] = v;
    }
    return res;
  }
}

export class InMemoryStorageAdapter implements StorageAdapter {
  name = 'memory' as const;
  private store = new Map<string, string>();
  private blobs = new Map<string, Blob>();

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async getItem(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.store.delete(key);
  }

  async getBlob(key: string): Promise<Blob | null> {
    return this.blobs.get(key) ?? null;
  }

  async setBlob(key: string, blob: Blob): Promise<void> {
    this.blobs.set(key, blob);
  }

  async deleteBlob(key: string): Promise<void> {
    this.blobs.delete(key);
  }

  async getAllBlobs(): Promise<Record<string, Blob>> {
    const res: Record<string, Blob> = {};
    for (const [k, v] of this.blobs.entries()) {
      res[k] = v;
    }
    return res;
  }
}

let activeAdapter: StorageAdapter | null = null;

export function getStorageAdapter(): StorageAdapter {
  if (!activeAdapter) {
    if (typeof indexedDB !== 'undefined') {
      activeAdapter = new IndexedDBStorageAdapter();
    } else if (typeof localStorage !== 'undefined') {
      activeAdapter = new LocalStorageStorageAdapter();
    } else {
      activeAdapter = new InMemoryStorageAdapter();
    }
  }
  return activeAdapter;
}

export function setStorageAdapter(adapter: StorageAdapter | null): void {
  activeAdapter = adapter;
}

/**
 * Validates that two ledgers have identical customer counts, transaction counts,
 * expense counts, and identical total credit and payment amounts.
 */
export function verifyLedgerIntegrity(original: Ledger, target: Ledger): boolean {
  if (original.customers.length !== target.customers.length) return false;
  if (original.transactions.length !== target.transactions.length) return false;
  if ((original.expenses?.length ?? 0) !== (target.expenses?.length ?? 0)) return false;

  const origCredit = original.transactions
    .filter(t => t.kind === 'credit')
    .reduce((sum, t) => sum + t.amountPaisa, 0);
  const targetCredit = target.transactions
    .filter(t => t.kind === 'credit')
    .reduce((sum, t) => sum + t.amountPaisa, 0);
  if (origCredit !== targetCredit) return false;

  const origPayment = original.transactions
    .filter(t => t.kind === 'payment')
    .reduce((sum, t) => sum + t.amountPaisa, 0);
  const targetPayment = target.transactions
    .filter(t => t.kind === 'payment')
    .reduce((sum, t) => sum + t.amountPaisa, 0);
  if (origPayment !== targetPayment) return false;

  return true;
}

/**
 * Performs a one-time lossless migration from localStorage to IndexedDB.
 * Verifies counts + balance totals match before marking migrated and renaming
 * the old copy to ..._pre_idb.
 */
export async function migrateLocalStorageToIndexedDB(
  idbAdapter: StorageAdapter,
  lsAdapter: StorageAdapter
): Promise<{ migrated: boolean; error?: string; ledger?: Ledger }> {
  try {
    const rawLS = await lsAdapter.getItem(STORAGE_KEY);
    if (!rawLS) {
      // Nothing to migrate in localStorage
      return { migrated: false };
    }

    const originalLedger = decodeLedger(rawLS);

    // Write to IndexedDB
    await idbAdapter.setItem(STORAGE_KEY, rawLS);

    // Read back and verify
    const readBackRaw = await idbAdapter.getItem(STORAGE_KEY);
    if (!readBackRaw) {
      throw new Error('Verification failed: Written data not found in IndexedDB');
    }

    const targetLedger = decodeLedger(readBackRaw);
    const isValid = verifyLedgerIntegrity(originalLedger, targetLedger);
    if (!isValid) {
      // Rollback IDB write
      await idbAdapter.removeItem(STORAGE_KEY);
      throw new Error('Verification failed: Counts or balance totals mismatch between localStorage and IndexedDB');
    }

    // Preserve the old localStorage copy under ..._pre_idb until confirmed
    await lsAdapter.setItem(STORAGE_KEY_PRE_IDB, rawLS);
    await lsAdapter.removeItem(STORAGE_KEY);
    await lsAdapter.setItem(IDB_MIGRATED_KEY, 'true');

    return { migrated: true, ledger: targetLedger };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { migrated: false, error: errorMsg };
  }
}

// --- Phase 2: Sync Outbox & Quarantine helpers (IndexedDB) ---

async function idbPut<T extends { id: string }>(storeName: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName: string, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function enqueueOutbox(item: SyncOutboxItem): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await idbPut(STORE_SYNC_OUTBOX, item);
}

export async function getOutboxItems(): Promise<SyncOutboxItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  return idbGetAll<SyncOutboxItem>(STORE_SYNC_OUTBOX);
}

export async function dequeueOutbox(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await idbDelete(STORE_SYNC_OUTBOX, id);
}

export async function moveToQuarantine(item: SyncOutboxItem, reason: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const qItem: QuarantineItem = {
    id: item.id,
    payload: item.payload,
    reason,
    failedAt: new Date().toISOString(),
  };
  await idbPut(STORE_QUARANTINE, qItem);
  await idbDelete(STORE_SYNC_OUTBOX, item.id);
}

export async function getQuarantineItems(): Promise<QuarantineItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  return idbGetAll<QuarantineItem>(STORE_QUARANTINE);
}
