import { describe, expect, it } from 'vitest';
import { emptyLedger } from '../models/ledger';
import { completeSale } from '../state/mutations';
import { getDisplayInvoiceNumber, nextInvoiceNumber } from './invoiceNumber';

describe('invoiceNumber', () => {
  it('generates sequential per-shop INV-YYYY-0001 numbers without duplicates', () => {
    let ledger = emptyLedger();
    ledger = completeSale(ledger, {
      lines: [{ name: 'Sugar', qty: 1, unitPricePaisa: 15000 }],
      paymentMethod: 'cash',
      date: '2026-12-03',
    });
    ledger = completeSale(ledger, {
      lines: [{ name: 'Tea', qty: 2, unitPricePaisa: 30000 }],
      paymentMethod: 'cash',
      date: '2026-12-03',
    });

    expect(ledger.sales?.[0].invoiceNumber).toBe('INV-2026-0001');
    expect(ledger.sales?.[1].invoiceNumber).toBe('INV-2026-0002');
    expect(nextInvoiceNumber(ledger.sales ?? [], 'shop_default', '2027-01-01')).toBe('INV-2027-0001');
  });

  it('provides deterministic fallback for legacy sales without invoiceNumber', () => {
    const legacySale = {
      id: 'sale-legacy-1',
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
    };
    expect(getDisplayInvoiceNumber(legacySale, [legacySale])).toBe('INV-2026-0001');
  });
});
