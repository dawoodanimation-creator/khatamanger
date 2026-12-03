import { describe, expect, it } from 'vitest';
import { emptyLedger } from '../models/ledger';
import { completeSale } from '../state/mutations';
import { migrateLedgerToV5 } from './migrationV5';
import { getDisplayInvoiceNumber, nextInvoiceNumber } from './invoiceNumber';

describe('invoiceNumber', () => {
  it('generates sequential per-shop INV-YYYY-0001 numbers for 3 and 20 rapid sales without duplicates', () => {
    let ledger = emptyLedger();
    for (let i = 1; i <= 20; i++) {
      ledger = completeSale(ledger, {
        lines: [{ name: `Item ${i}`, qty: 1, unitPricePaisa: 10000 }],
        paymentMethod: 'cash',
        date: '2026-12-03',
      });
    }

    const nums = (ledger.sales ?? []).map(s => s.invoiceNumber);
    expect(nums.slice(0, 3)).toEqual(['INV-2026-0001', 'INV-2026-0002', 'INV-2026-0003']);
    expect(nums.length).toBe(20);
    expect(new Set(nums).size).toBe(20);
    expect(nums[19]).toBe('INV-2026-0020');
    expect(nextInvoiceNumber(ledger.sales ?? [], 'shop_default', '2027-01-01')).toBe('INV-2027-0001');
  });

  it('backfills unnumbered legacy sales in createdAt order without changing stored numbers', () => {
    const legacy = {
      ...emptyLedger(),
      sales: [
        {
          id: 's1',
          shopId: 'shop_default',
          date: '2026-11-10',
          createdAt: '2026-11-10T10:00:00.000Z',
          updatedAt: '2026-11-10T10:00:00.000Z',
          lines: [],
          subtotalPaisa: 10000,
          discountPaisa: 0,
          totalPaisa: 10000,
          paidPaisa: 10000,
          khataPaisa: 0,
          paymentMethod: 'cash' as const,
        },
        {
          id: 's2',
          shopId: 'shop_default',
          invoiceNumber: 'INV-2026-0005',
          date: '2026-11-11',
          createdAt: '2026-11-11T10:00:00.000Z',
          updatedAt: '2026-11-11T10:00:00.000Z',
          lines: [],
          subtotalPaisa: 10000,
          discountPaisa: 0,
          totalPaisa: 10000,
          paidPaisa: 10000,
          khataPaisa: 0,
          paymentMethod: 'cash' as const,
        },
      ],
    };

    const migrated = migrateLedgerToV5(legacy);
    expect(migrated.sales?.[0].invoiceNumber).toBe('INV-2026-0006');
    expect(migrated.sales?.[1].invoiceNumber).toBe('INV-2026-0005');
    expect(getDisplayInvoiceNumber(migrated.sales![0], migrated.sales!)).toBe('INV-2026-0006');
  });
});
