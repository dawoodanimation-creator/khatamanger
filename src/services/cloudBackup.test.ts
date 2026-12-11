import { describe, it, expect } from 'vitest';
import { buildSnapshot, CloudBackupError, isBlankLedger } from './cloudBackup';
import { decodeLedger } from '../utils/backup';
import { emptyLedger as createEmptyLedger } from '../models/ledger';

function withData() {
  const l = createEmptyLedger();
  return {
    ...l,
    products: [
      { id: 'p1', name: 'Pen', unit: 'pcs', costPricePaisa: 1000, salePricePaisa: 2000, stockQty: 3, lowStockLevel: 5, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
    ],
    purchases: [
      { id: 'pur_1', supplierName: 'Ali', date: '2026-01-01', lines: [], totalPaisa: 100, paidPaisa: 100, payablePaisa: 0, paymentMethod: 'cash', createdAt: '2026-01-01', updatedAt: '2026-01-01', billPhotoDataUrl: 'data:image/jpeg;base64,AAAA' },
    ],
  } as unknown as ReturnType<typeof createEmptyLedger>;
}

describe('cloud backup snapshot', () => {
  it('never uploads a blank ledger (would overwrite a real backup)', () => {
    const l = createEmptyLedger();
    expect(isBlankLedger(l)).toBe(true);
    expect(() => buildSnapshot(l)).toThrowError(CloudBackupError);
  });

  it('refuses demo data', () => {
    expect(() => buildSnapshot({ ...withData(), isDemo: true })).toThrowError(/Demo/);
  });

  it('drops bill photos but keeps everything else, and round-trips through decodeLedger', () => {
    const { data } = buildSnapshot(withData());
    const purchases = data.purchases as Array<Record<string, unknown>>;
    expect(purchases[0].billPhotoDataUrl).toBeUndefined();
    expect(purchases[0].id).toBe('pur_1');
    const back = decodeLedger(JSON.stringify(data));
    expect(back.products?.[0].name).toBe('Pen');
    expect(back.purchases?.[0].supplierName).toBe('Ali');
  });
});
