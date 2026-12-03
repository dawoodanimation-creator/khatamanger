import { describe, it, expect } from 'vitest';
import { emptyLedger } from '../models/ledger';
import {
  recordPurchase,
  recordSupplierPayment,
  completeSale,
  returnSale,
  saveProduct,
  applyStockEntryBatch,
} from '../state/mutations';
import {
  convertLedgerToJournal,
  computeTrialBalance,
  computeProfitAndLoss,
  computeBalanceSheet,
} from '../services/localLedger';
import { encodeLedger, decodeLedger } from './backup';
import { demoRecords } from './demo';
import { isBalanced } from '../models/journal';
import { todayISO } from './dates';

describe('Step 9: Accounting auto-posting & schemaVersion 6', () => {
  it('posts balanced journal entries for sales, purchases, supplier payments, stock adjustments, and returns', () => {
    let ledger = emptyLedger();
    ledger = saveProduct(ledger, {
      id: 'prod_acc_1',
      name: 'Rice 1kg',
      costPricePaisa: 20000,
      salePricePaisa: 25000,
      stockQty: 0,
      lowStockLevel: 2,
      unit: 'kg',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    });
    ledger = recordPurchase(ledger, {
      id: 'pur_acc_1',
      shopId: 'shop_default',
      date: '2026-12-03',
      supplierName: 'Al-Noor',
      lines: [{ id: 'pl_1', productId: 'prod_acc_1', name: 'Rice 1kg', qty: 10, unitCostPaisa: 20000 }],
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
    ledger = applyStockEntryBatch(ledger, {
      shopId: 'shop_default',
      entryType: 'out',
      reason: 'damaged',
      date: '2026-12-03',
      lines: [{ productId: 'prod_acc_1', qty: 1 }],
    });
    ledger = completeSale(ledger, {
      id: 'sale_acc_1',
      shopId: 'shop_default',
      date: '2026-12-03',
      lines: [{ id: 'sl_1', productId: 'prod_acc_1', name: 'Rice 1kg', qty: 2, unitPricePaisa: 25000, unitCostPaisa: 20000, discountPaisa: 0 }],
      discountPaisa: 0,
      paidPaisa: 50000,
      paymentMethod: 'cash',
    });
    ledger = returnSale(ledger, {
      saleId: 'sale_acc_1',
      restock: true,
      refundMethod: 'cash',
      reason: 'Damaged bag',
    });

    const { accounts, journalEntries, journalLines } = convertLedgerToJournal(ledger);
    expect(journalEntries.some(e => e.sourceType === 'purchase')).toBe(true);
    expect(journalEntries.some(e => e.sourceType === 'supplier_payment')).toBe(true);
    expect(journalEntries.some(e => e.sourceType === 'stock_adjustment')).toBe(true);
    expect(journalEntries.some(e => e.sourceType === 'sale')).toBe(true);
    expect(journalEntries.some(e => e.sourceType === 'sale_return')).toBe(true);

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

  it('computes non-zero balanced Trial Balance, P&L, and Balance Sheet from demo data', () => {
    const demo = { ...emptyLedger(), ...demoRecords(k => k) };
    const { accounts, journalEntries, journalLines } = convertLedgerToJournal(demo);
    const today = todayISO();
    const fromDate = `${today.slice(0, 7)}-01`;

    const tb = computeTrialBalance(accounts, journalEntries, journalLines, fromDate, today);
    const totalDr = tb.reduce((s, r) => s + r.totalDebitPaisa, 0);
    const totalCr = tb.reduce((s, r) => s + r.totalCreditPaisa, 0);
    expect(totalDr).toBeGreaterThan(0);
    expect(totalDr).toBe(totalCr);

    const pnl = computeProfitAndLoss(accounts, journalEntries, journalLines, fromDate, today);
    expect(pnl.totalIncomePaisa).toBeGreaterThan(0);
    expect(pnl.totalExpensePaisa).toBeGreaterThan(0);

    const bs = computeBalanceSheet(accounts, journalEntries, journalLines, today);
    expect(bs.assetRows.length).toBeGreaterThan(0);
  });

  it('encodes and decodes schemaVersion 6 backups', () => {
    const ledger = emptyLedger();
    const raw = encodeLedger(ledger);
    expect(JSON.parse(raw).schemaVersion).toBe(6);
    const decoded = decodeLedger(raw);
    expect(decoded.purchases).toEqual([]);
  });
});
