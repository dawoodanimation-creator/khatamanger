import { decodeLedger, encodeLedger } from '../utils/backup';
import { emptyLedger, type Ledger } from '../models/ledger';
import { ensureExactBalances } from './mutations';
import { migrateLedgerToV3 } from '../utils/migrationV3';

export const STORAGE_KEY = 'khata-preview.ledger.v1';
export const MIGRATION_BACKUP_KEY_V2 = 'khata-preview.ledger.backup.v2_pre_v3';
export const V3_LOAD_CONFIRMED_KEY = 'khata-preview.ledger.v3_confirmed';

export * from './storageAdapter';

let cachedRaw: string | null | undefined;
let cachedLedger: Ledger | undefined;

export function decodeStored(raw: string | null): Ledger {
  if (cachedLedger && raw === cachedRaw) return cachedLedger;
  if (raw !== null && typeof localStorage !== 'undefined') {
    try {
      if (
        raw.includes('"schemaVersion": 1') ||
        raw.includes('"schemaVersion": 2') ||
        raw.includes('"schemaVersion":1') ||
        raw.includes('"schemaVersion":2')
      ) {
        if (localStorage.getItem(MIGRATION_BACKUP_KEY_V2) === null) {
          localStorage.setItem(MIGRATION_BACKUP_KEY_V2, raw);
        }
      }
    } catch {
      // Ignore quota or access errors in sandbox
    }
  }
  const decoded = raw === null ? emptyLedger() : decodeLedger(raw);
  const migrated = migrateLedgerToV3(decoded);
  const ledger = ensureExactBalances(migrated);
  cachedRaw = raw; cachedLedger = ledger;
  return ledger;
}

export function readLedger(storage: Pick<Storage, 'getItem'>): Ledger {
  return decodeStored(storage.getItem(STORAGE_KEY));
}

export function writeLedger(storage: Pick<Storage, 'setItem'>, ledger: Ledger): void {
  const raw = encodeLedger(ledger);
  storage.setItem(STORAGE_KEY, raw);
  cachedRaw = raw; cachedLedger = ledger;
}

export class CommitConflict extends Error {}
export class LockUnavailable extends Error {}

let writeQueue: Promise<unknown> = Promise.resolve();

/** All cooperating tabs use the same origin-wide lock; environments without Web Locks fallback to sequential execution. */
export async function serializedWrite<T>(write: () => T | Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(`${STORAGE_KEY}.write`, { mode: 'exclusive' }, write);
  }
  const prev = writeQueue;
  let resolveCurrent: () => void;
  writeQueue = new Promise<void>(resolve => { resolveCurrent = resolve; });
  try {
    await prev;
    return await write();
  } finally {
    resolveCurrent!();
  }
}
