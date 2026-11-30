import { describe, expect, test } from 'vitest';
import { emptyLedger, type Ledger } from '../models/ledger';
import { encodeLedger } from '../utils/backup';
import {
  InMemoryStorageAdapter,
  STORAGE_KEY,
  STORAGE_KEY_PRE_IDB,
  IDB_MIGRATED_KEY,
  migrateLocalStorageToIndexedDB,
  verifyLedgerIntegrity,
  type StorageAdapter,
} from './storage';

describe('E0 Storage Upgrade — Storage Adapters & Migration', () => {
  const sampleLedger: Ledger = {
    ...emptyLedger(),
    customers: [
      { id: 'c1', name: 'Zubair', phone: '03001234567', note: 'Customer 1' },
      { id: 'c2', name: 'Tariq', phone: '03007654321', note: 'Customer 2' },
    ],
    transactions: [
      {
        id: 't1',
        customerId: 'c1',
        kind: 'credit',
        amountPaisa: 500000,
        date: '2026-11-01T00:00:00.000',
        createdAt: '2026-11-01T10:00:00.000Z',
        note: 'Credit sale',
      },
      {
        id: 't2',
        customerId: 'c1',
        kind: 'payment',
        amountPaisa: 200000,
        date: '2026-11-05T00:00:00.000',
        createdAt: '2026-11-05T10:00:00.000Z',
        note: 'Payment received',
      },
    ],
    expenses: [
      {
        id: 'e1',
        kind: 'expense',
        amountPaisa: 150000,
        categoryId: 'bills',
        date: '2026-11-02T00:00:00.000',
        createdAt: '2026-11-02T10:00:00.000Z',
        note: 'Office electricity',
      },
    ],
  };

  test('InMemoryStorageAdapter stores, retrieves and deletes strings and Blobs', async () => {
    const adapter = new InMemoryStorageAdapter();
    expect(await adapter.isAvailable()).toBe(true);
    expect(await adapter.getItem('k1')).toBeNull();

    await adapter.setItem('k1', 'val1');
    expect(await adapter.getItem('k1')).toBe('val1');

    await adapter.removeItem('k1');
    expect(await adapter.getItem('k1')).toBeNull();

    // Blobs
    const blob = new Blob(['sample-photo-data'], { type: 'image/webp' });
    await adapter.setBlob('photo1', blob);
    const retrieved = await adapter.getBlob('photo1');
    expect(retrieved).not.toBeNull();
    expect(await retrieved?.text()).toBe('sample-photo-data');

    const all = await adapter.getAllBlobs();
    expect(Object.keys(all)).toEqual(['photo1']);

    await adapter.deleteBlob('photo1');
    expect(await adapter.getBlob('photo1')).toBeNull();
  });

  test('verifyLedgerIntegrity detects matching and mismatched ledgers', () => {
    // Exact copy matches
    expect(verifyLedgerIntegrity(sampleLedger, { ...sampleLedger })).toBe(true);

    // Customer count mismatch
    const diffCustomers = {
      ...sampleLedger,
      customers: sampleLedger.customers.slice(0, 1),
    };
    expect(verifyLedgerIntegrity(sampleLedger, diffCustomers)).toBe(false);

    // Transaction count mismatch
    const diffTransactions = {
      ...sampleLedger,
      transactions: sampleLedger.transactions.slice(0, 1),
    };
    expect(verifyLedgerIntegrity(sampleLedger, diffTransactions)).toBe(false);

    // Amount total mismatch
    const diffAmounts = {
      ...sampleLedger,
      transactions: sampleLedger.transactions.map(t =>
        t.id === 't1' ? { ...t, amountPaisa: 999999 } : t
      ),
    };
    expect(verifyLedgerIntegrity(sampleLedger, diffAmounts)).toBe(false);
  });

  test('migrateLocalStorageToIndexedDB succeeds with integrity check and preserves _pre_idb copy', async () => {
    const sourceAdapter = new InMemoryStorageAdapter();
    const targetAdapter = new InMemoryStorageAdapter();

    const raw = encodeLedger(sampleLedger);
    await sourceAdapter.setItem(STORAGE_KEY, raw);

    const result = await migrateLocalStorageToIndexedDB(targetAdapter, sourceAdapter);
    expect(result.migrated).toBe(true);
    expect(result.ledger).toBeDefined();
    expect(result.ledger?.customers).toHaveLength(2);

    // Verified data in target
    const inTarget = await targetAdapter.getItem(STORAGE_KEY);
    expect(inTarget).toBe(raw);

    // Preserved pre_idb backup in source
    const preBackup = await sourceAdapter.getItem(STORAGE_KEY_PRE_IDB);
    expect(preBackup).toBe(raw);

    // Old key cleared from source and marked migrated
    expect(await sourceAdapter.getItem(STORAGE_KEY)).toBeNull();
    expect(await sourceAdapter.getItem(IDB_MIGRATED_KEY)).toBe('true');
  });

  test('migrateLocalStorageToIndexedDB rolls back safely if target writing or verification fails', async () => {
    const sourceAdapter = new InMemoryStorageAdapter();
    const raw = encodeLedger(sampleLedger);
    await sourceAdapter.setItem(STORAGE_KEY, raw);

    // Create a broken target adapter that writes corrupt data
    const corruptTarget: StorageAdapter = {
      name: 'indexeddb',
      async isAvailable() {
        return true;
      },
      async getItem() {
        // Return structurally valid ledger JSON with mismatched counts
        return encodeLedger({
          ...sampleLedger,
          customers: [...sampleLedger.customers, { id: 'c3', name: 'Extra', phone: '03009999999', note: '' }],
        });
      },
      async setItem() {},
      async removeItem() {},
    };

    const result = await migrateLocalStorageToIndexedDB(corruptTarget, sourceAdapter);
    expect(result.migrated).toBe(false);
    expect(result.error).toContain('Verification failed');

    // Original source must remain intact
    expect(await sourceAdapter.getItem(STORAGE_KEY)).toBe(raw);
    expect(await sourceAdapter.getItem(IDB_MIGRATED_KEY)).toBeNull();
    expect(await sourceAdapter.getItem(STORAGE_KEY_PRE_IDB)).toBeNull();
  });
});
