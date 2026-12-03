import { describe, it, expect } from 'vitest';
import { emptyLedger } from '../models/ledger';
import { recordPurchase, recordSupplierPayment, completeSale } from '../state/mutations';
import { convertLedgerToJournal, computeTrialBalance } from '../services/localLedger';
import { encodeLedger, decodeLedger } from './backup';
import { isBalanced } from '../models/journal';

describe('Step 9: Accounting auto-posting & schemaVersion 6', () => {
  it('posts balanced journal entries for sales, purchases, and supplier payments', () => {
    let ledger = emptyLedger();
    ledger = recordPurchase(ledger, {
      id: 'pur_acc_1',
      shopId: 'shop_default',
      date: '2026-12-03',
      supplierName: 'Al-Noor',
      lines: [{ id: 'pl_1', name: 'Rice', qty: 10, unitCostPaisa: 20000 }],
      paidPaisa: 100000,
      paymentMethod: 'partial',
    });
    ledger = recordSupplierPayment(ledger, {
      id: 'sp_acc_1',
      shopId: 'shop_default',
      supplierName: 'Al-Noor',
      amountPaisa: 100000,
      date: '2026-12-03',
    });
    ledger = completeSale(ledger, {
      id: 'sale_acc_1',
      shopId: 'shop_default',
      date: '2026-12-03',
      lines: [{ id: 'sl_1', name: 'Rice', qty: 2, unitPricePaisa: 25000, unitCostPaisa: 20000, discountPaisa: 0 }],
      discountPaisa: 0,
      paidPaisa: 50000,
      paymentMethod: 'cash',
    });

    const { accounts, journalEntries, journalLines } = convertLedgerToJournal(ledger);
    expect(journalEntries.some(e => e.sourceType === 'purchase')).toBe(true);
    expect(journalEntries.some(e => e.sourceType === 'supplier_payment')).toBe(true);
    expect(journalEntries.some(e => e.sourceType === 'sale')).toBe(true);

    for (const entry of journalEntries) {
      const entryLines = journalLines.filter(l => l.entryId === entry.id);
      expect(isBalanced(entryLines)).toBe(true);
    }

    const tb = computeTrialBalance(accounts, journalEntries, journalLines, '2026-12-01', '2026-12-31');
    const totalDr = tb.reduce((s, r) => s + r.totalDebitPaisa, 0);
    const totalCr = tb.reduce((s, r) => s + r.totalCreditPaisa, 0);
    expect(totalDr).toBe(totalCr);
    expect(totalDr).toBeGreaterThan(0);
  });

  it('encodes and decodes schemaVersion 6 backups', () => {
    const ledger = emptyLedger();
    const raw = encodeLedger(ledger);
    expect(JSON.parse(raw).schemaVersion).toBe(6);
    const decoded = decodeLedger(raw);
    expect(decoded.purchases).toEqual([]);
  });
});
