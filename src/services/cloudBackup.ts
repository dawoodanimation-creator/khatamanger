import type { Ledger } from '../models/ledger';
import { decodeLedger, encodeLedger } from '../utils/backup';
import { isCloudConfigured, supabase } from './supabase';

/** Largest snapshot we upload (bytes of JSON). Bigger ledgers must use file backup. */
export const MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024;

export const LAST_CLOUD_BACKUP_KEY = 'khata.cloud_backup.last';
export const CLOUD_BACKUP_EVENT = 'khata:cloud-backup';

export type CloudBackupState =
  | { ok: true; at: string }
  | { ok: false; at: string; reason: string };

export class CloudBackupError extends Error {
  constructor(public code: 'not_configured' | 'not_signed_in' | 'demo' | 'too_large' | 'network' | 'server' | 'empty' | 'blank' | 'needs_choice', message?: string) {
    super(message ?? code);
  }
}

/** A ledger with no business records must never overwrite a real cloud backup. */
export function isBlankLedger(l: Ledger): boolean {
  return (
    !(l.customers?.length || l.transactions?.length || l.products?.length || l.sales?.length || l.expenses?.length)
  );
}

/**
 * JSON snapshot of the whole ledger, built through the same encoder as the file backup so the
 * restore path (decodeLedger) validates it. Bill photos (large data URLs) are left out to keep
 * the upload small; they stay on the device. Product photos live in a separate store, also local.
 */
export function buildSnapshot(ledger: Ledger): { data: Record<string, unknown>; bytes: number } {
  if (ledger.isDemo) throw new CloudBackupError('demo', 'Demo data is not backed up');
  if (isBlankLedger(ledger)) throw new CloudBackupError('blank', 'Nothing to back up yet');
  const parsed = JSON.parse(encodeLedger(ledger)) as Record<string, unknown>;
  if (Array.isArray(parsed.purchases)) {
    parsed.purchases = (parsed.purchases as Array<Record<string, unknown>>).map(p => {
      if (!('billPhotoDataUrl' in p)) return p;
      const rest = { ...p };
      delete rest.billPhotoDataUrl;
      return rest;
    });
  }
  const bytes = new TextEncoder().encode(JSON.stringify(parsed)).length;
  if (bytes > MAX_SNAPSHOT_BYTES) throw new CloudBackupError('too_large');
  return { data: parsed, bytes };
}

async function currentUserId(): Promise<string> {
  if (!isCloudConfigured() || !supabase) throw new CloudBackupError('not_configured');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new CloudBackupError('not_signed_in');
  return data.user.id;
}

export function readLastState(): CloudBackupState | null {
  try {
    const raw = localStorage.getItem(LAST_CLOUD_BACKUP_KEY);
    return raw ? (JSON.parse(raw) as CloudBackupState) : null;
  } catch {
    return null;
  }
}

function remember(state: CloudBackupState) {
  try {
    localStorage.setItem(LAST_CLOUD_BACKUP_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(CLOUD_BACKUP_EVENT, { detail: state }));
  } catch {
    // storage unavailable: status just isn't remembered
  }
}

export async function getRemoteUpdatedAt(): Promise<string | null> {
  const ownerId = await currentUserId();
  const { data, error } = await supabase!
    .from('ledger_snapshots')
    .select('updated_at')
    .eq('owner_id', ownerId)
    .maybeSingle();
  if (error) throw new CloudBackupError('server', error.message);
  return (data?.updated_at as string | undefined) ?? null;
}

/**
 * Background upload. Refuses to replace an existing cloud backup from a device that has never
 * backed up or restored (e.g. a new phone with empty/other data): the owner must choose in Settings.
 */
export async function autoBackupToCloud(ledger: Ledger): Promise<CloudBackupState> {
  if (readLastState()?.ok !== true) {
    const remote = await getRemoteUpdatedAt();
    if (remote) {
      const state: CloudBackupState = { ok: false, at: new Date().toISOString(), reason: 'needs_choice' };
      remember(state);
      throw new CloudBackupError('needs_choice');
    }
  }
  return backupToCloud(ledger);
}

export async function backupToCloud(ledger: Ledger): Promise<CloudBackupState> {
  try {
    const { data } = buildSnapshot(ledger);
    const ownerId = await currentUserId();
    const { error } = await supabase!.from('ledger_snapshots').upsert(
      { owner_id: ownerId, data, schema_version: 6, updated_at: new Date().toISOString() },
      { onConflict: 'owner_id' }
    );
    if (error) throw new CloudBackupError('server', error.message);
    const state: CloudBackupState = { ok: true, at: new Date().toISOString() };
    remember(state);
    return state;
  } catch (e) {
    const err = e instanceof CloudBackupError ? e : new CloudBackupError('network', String((e as Error)?.message ?? e));
    // demo / not signed in are not failures worth showing as "backup failed"
    if (!['demo', 'blank', 'not_signed_in', 'not_configured', 'needs_choice'].includes(err.code)) {
      remember({ ok: false, at: new Date().toISOString(), reason: err.code });
    }
    throw err;
  }
}

export async function fetchCloudSnapshot(): Promise<{ ledger: Ledger; updatedAt: string }> {
  const ownerId = await currentUserId();
  const { data, error } = await supabase!
    .from('ledger_snapshots')
    .select('data, updated_at')
    .eq('owner_id', ownerId)
    .maybeSingle();
  if (error) throw new CloudBackupError('server', error.message);
  if (!data) throw new CloudBackupError('empty');
  // decodeLedger validates everything; a corrupt snapshot throws and never reaches the ledger
  const ledger = decodeLedger(JSON.stringify(data.data));
  return { ledger, updatedAt: data.updated_at as string };
}

/** Call after a successful restore from the cloud: this device is now in step with the cloud. */
export function markRestoredFromCloud() {
  remember({ ok: true, at: new Date().toISOString() });
}
