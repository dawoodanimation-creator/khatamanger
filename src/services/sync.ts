import {
  dequeueOutbox,
  getOutboxItems,
  getQuarantineItems,
  moveToQuarantine,
} from '../state/storageAdapter';
import { isCloudConfigured, postJournalEntryRpc, pullJournalEntries } from './supabase';

export type SyncErrorAction = 'already_synced' | 'quarantine' | 'retry' | 'reauth';

export function classifySyncError(error: {
  code?: string;
  status?: number;
  message?: string;
}): SyncErrorAction {
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();

  if (code === '23505') return 'already_synced';
  if (code === '23503' || code === '22P02' || code === 'P0001') return 'quarantine';
  if (code === '42501') return 'reauth';
  if (error.status === 401 || msg.includes('jwt expired')) return 'retry';
  if (
    code.startsWith('08') ||
    (error.status && error.status >= 500) ||
    msg.includes('network') ||
    msg.includes('fetch')
  ) {
    return 'retry';
  }
  return 'quarantine';
}

export interface SyncStatus {
  pendingCount: number;
  quarantineCount: number;
  online: boolean;
  cloudConfigured: boolean;
}

export const SyncEngine = {
  async getSyncStatus(): Promise<SyncStatus> {
    const [outbox, quarantine] = await Promise.all([
      getOutboxItems().catch(() => []),
      getQuarantineItems().catch(() => []),
    ]);
    return {
      pendingCount: outbox.length,
      quarantineCount: quarantine.length,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      cloudConfigured: isCloudConfigured(),
    };
  },

  async pushOutbox(): Promise<{ synced: number; quarantined: number; stopped: boolean }> {
    if (!isCloudConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { synced: 0, quarantined: 0, stopped: true };
    }

    const items = await getOutboxItems();
    let synced = 0;
    let quarantined = 0;

    for (const item of items) {
      const entry = (item.payload.entry ?? {}) as Record<string, unknown>;
      const lines = (item.payload.lines ?? []) as Array<Record<string, unknown>>;
      const { error } = await postJournalEntryRpc(entry, lines);

      if (!error) {
        await dequeueOutbox(item.id);
        synced++;
        continue;
      }

      const action = classifySyncError(error as { code?: string; status?: number; message?: string });
      if (action === 'already_synced') {
        await dequeueOutbox(item.id);
        synced++;
      } else if (action === 'quarantine') {
        await moveToQuarantine(item, error.message ?? 'Sync validation failed');
        quarantined++;
      } else {
        // 'retry' or 'reauth': stop batch and retry later
        return { synced, quarantined, stopped: true };
      }
    }

    return { synced, quarantined, stopped: false };
  },

  async pullDelta(shopId: string, sinceIso = '1970-01-01T00:00:00.000Z') {
    if (!isCloudConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { data: [], error: null };
    }
    return pullJournalEntries(shopId, sinceIso);
  },
};
