import { describe, expect, it } from 'vitest';
import { emptyLedger } from '../models/ledger';
import { applyStockEntryBatch, recordPurchase, recordPurchaseReturn, reverseStockBatch, saveProduct } from './mutations';
import { supplierPayable } from '../utils/supplierPayable';
import { convertLedgerToJournal } from '../services/localLedger';
import { decodeLedger, encodeLedger } from '../utils/backup';
import type { Product } from '../models/product';

const prod = (): Product =>
  ({ id: 'a', shopId: 'shop_default', name: 'Soap', unit: 'pcs', costPricePaisa: 1000, salePricePaisa: 1500, stockQty: 0, lowStockLevel: 1 }) as Product;
function withPurchase(paid: number, method: 'credit' | 'partial' = 'partial') {
  let l = saveProduct(emptyLedger(), prod(), 0);
  l = recordPurchase(l, {
    id: 'pur1', shopId: 'shop_default', date: '2026-12-01', supplierName: 'Ali Traders', paymentMethod: method, paidPaisa: paid,
    lines: [{ id: 'l1', productId: 'a', name: 'Soap', qty: 10, unitCostPaisa: 1000, expiryDate: '2027-03-01' }],
  });
  return l; // total 10000
}
const stock = (l: ReturnType<typeof withPurchase>) => l.products!.find(p => p.id === 'a')!.stockQty;
const owe = (l: ReturnType<typeof withPurchase>) => supplierPayable(l, 'shop_default', 'ali traders');

describe('supplier return', () => {
  it('credit: stock goes out and what we owe drops', () => {
    let l = withPurchase(4000); // owe 6000
    expect(owe(l)).toBe(6000);
    l = recordPurchaseReturn(l, { id: 'pret1', supplierName: 'Ali Traders', settlement: 'credit', lines: [{ productId: 'a', qty: 4, unitCostPaisa: 1000 }] });
    expect(stock(l)).toBe(6);
    expect(owe(l)).toBe(2000);
    expect(l.purchaseReturns![0]).toMatchObject({ totalPaisa: 4000, appliedToPayablePaisa: 4000, cashRefundPaisa: 0 });
  });

  it('credit larger than debt: the rest is a cash refund', () => {
    let l = withPurchase(9000); // owe 1000
    l = recordPurchaseReturn(l, { id: 'pret1', supplierName: 'Ali Traders', settlement: 'credit', lines: [{ productId: 'a', qty: 3, unitCostPaisa: 1000 }] });
    expect(l.purchaseReturns![0]).toMatchObject({ appliedToPayablePaisa: 1000, cashRefundPaisa: 2000 });
    expect(owe(l)).toBe(0);
  });

  it('cash refund leaves the debt alone', () => {
    let l = withPurchase(4000);
    l = recordPurchaseReturn(l, { id: 'pret1', supplierName: 'Ali Traders', settlement: 'cash', lines: [{ productId: 'a', qty: 2, unitCostPaisa: 1000 }] });
    expect(owe(l)).toBe(6000);
    expect(l.purchaseReturns![0].cashRefundPaisa).toBe(2000);
  });

  it('cannot send back more than is in stock; idempotent; undo restores', () => {
    const l0 = withPurchase(0, 'credit');
    expect(() => recordPurchaseReturn(l0, { supplierName: 'Ali Traders', settlement: 'credit', lines: [{ productId: 'a', qty: 11, unitCostPaisa: 1000 }] })).toThrow(/enough stock/);
    let l = recordPurchaseReturn(l0, { id: 'pret1', supplierName: 'Ali Traders', settlement: 'credit', lines: [{ productId: 'a', qty: 5, unitCostPaisa: 1000 }] });
    expect(recordPurchaseReturn(l, { id: 'pret1', supplierName: 'Ali Traders', settlement: 'credit', lines: [{ productId: 'a', qty: 5, unitCostPaisa: 1000 }] }).purchaseReturns).toHaveLength(1);
    expect(owe(l)).toBe(5000);
    l = reverseStockBatch(l, 'pret1');
    expect(stock(l)).toBe(10);
    expect(owe(l)).toBe(10000);
    expect(l.purchaseReturns![0].reversedAt).toBeTruthy();
  });

  it('journal stays balanced, books the return once, and backup keeps it', () => {
    let l = withPurchase(4000);
    l = recordPurchaseReturn(l, { id: 'pret1', supplierName: 'Ali Traders', settlement: 'credit', lines: [{ productId: 'a', qty: 4, unitCostPaisa: 1000 }] });
    const { journalEntries, journalLines } = convertLedgerToJournal(l);
    for (const e of journalEntries) {
      const ls = journalLines.filter(x => x.entryId === e.id);
      expect(ls.reduce((a, x) => a + x.debitPaisa, 0)).toBe(ls.reduce((a, x) => a + x.creditPaisa, 0));
    }
    expect(journalEntries.filter(e => e.sourceType === 'purchase_return')).toHaveLength(1);
    expect(journalEntries.some(e => e.id.startsWith('je_sm_sm_pret1'))).toBe(false);
    const back = decodeLedger(encodeLedger(l));
    expect(back.purchaseReturns![0]).toMatchObject({ id: 'pret1', totalPaisa: 4000 });
  });
});

describe('expiry date', () => {
  it('keeps the nearest expiry and survives backup', () => {
    let l = withPurchase(10000);
    expect(l.products![0].expiryDate).toBe('2027-03-01');
    l = applyStockEntryBatch(l, { entryType: 'in', reason: 'purchase', lines: [{ productId: 'a', qty: 5, unitCostPaisa: 1000, expiryDate: '2027-09-01' }] });
    expect(l.products![0].expiryDate).toBe('2027-03-01'); // later lot does not hide the earlier one
    l = applyStockEntryBatch(l, { entryType: 'in', reason: 'purchase', lines: [{ productId: 'a', qty: 5, unitCostPaisa: 1000, expiryDate: '2027-01-15' }] });
    expect(l.products![0].expiryDate).toBe('2027-01-15');
    expect(decodeLedger(encodeLedger(l)).products![0].expiryDate).toBe('2027-01-15');
  });

  it('purchase undo restores cost too', () => {
    let l = saveProduct(emptyLedger(), prod(), 10);
    l = recordPurchase(l, { id: 'p9', shopId: 'shop_default', date: '2026-12-01', supplierName: 'X', paymentMethod: 'cash', paidPaisa: 0, lines: [{ id: 'l', productId: 'a', name: 'Soap', qty: 10, unitCostPaisa: 2000 }] });
    expect(l.products![0].costPricePaisa).toBe(1500);
    l = reverseStockBatch(l, 'p9');
    expect(l.products![0].costPricePaisa).toBe(1000);
  });
});
