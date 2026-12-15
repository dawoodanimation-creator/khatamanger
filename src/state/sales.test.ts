import { describe, expect, it } from 'vitest';
import { emptyLedger } from '../models/ledger';
import { completeSale, returnSale, saveCustomer, saveProduct, voidSale } from './mutations';
import { balanceFor } from '../utils/balance';
import type { Product } from '../models/product';

const prod = (over: Partial<Product> = {}): Product =>
  ({ id: 'p1', shopId: 'shop_default', name: 'Rice', unit: 'kg', costPricePaisa: 8000, salePricePaisa: 10000, stockQty: 0, lowStockLevel: 2, ...over }) as Product;

function base() {
  let l = emptyLedger();
  l = saveCustomer(l, { id: 'c1', name: 'Ali', phone: '03001234567', note: '' });
  l = saveProduct(l, prod(), 10);
  return l;
}
const line = { productId: 'p1', name: 'Rice', qty: 3, unitPricePaisa: 10000 };
const stock = (l: ReturnType<typeof base>) => l.products?.find(p => p.id === 'p1')?.stockQty;

describe('POS sale integrity', () => {
  it('same sale id twice bills and deducts stock once', () => {
    const l1 = completeSale(base(), { id: 's1', lines: [line], paymentMethod: 'cash' });
    const l2 = completeSale(l1, { id: 's1', lines: [line], paymentMethod: 'cash' });
    expect(l2.sales).toHaveLength(1);
    expect(stock(l2)).toBe(7);
  });

  it('a returned sale cannot be voided (no double restock)', () => {
    let l = completeSale(base(), { id: 's1', lines: [line], paymentMethod: 'cash' });
    l = returnSale(l, { saleId: 's1', restock: true, refundMethod: 'cash' });
    expect(stock(l)).toBe(10);
    expect(() => voidSale(l, 's1')).toThrow(/returned/i);
  });

  it('returning a khata sale cancels the customer debt even when refunded in cash', () => {
    let l = completeSale(base(), { id: 's1', lines: [line], paymentMethod: 'khata', customerId: 'c1' });
    expect(balanceFor(l, 'c1')).toBe(30000);
    l = returnSale(l, { saleId: 's1', restock: true, refundMethod: 'cash' });
    expect(balanceFor(l, 'c1')).toBe(0);
  });

  it('partial sale return: debt cancelled, paid part becomes store credit only when chosen', () => {
    const mk = () =>
      completeSale(base(), { id: 's1', lines: [line], paymentMethod: 'partial', paidPaisa: 10000, customerId: 'c1' });
    expect(balanceFor(mk(), 'c1')).toBe(20000);
    expect(balanceFor(returnSale(mk(), { saleId: 's1', restock: false, refundMethod: 'cash' }), 'c1')).toBe(0);
    expect(balanceFor(returnSale(mk(), { saleId: 's1', restock: false, refundMethod: 'khata' }), 'c1')).toBe(-10000);
  });
});

import { computeDayClose } from '../utils/dayClose';
import { convertLedgerToJournal } from '../services/localLedger';

// voids/returns are stamped with the real clock, so the test must use today's date
const TODAY = new Date().toISOString().slice(0, 10);

describe('day close and journal', () => {
  it('counts live bills only and splits received money', () => {
    let l = completeSale(base(), { id: 'a', date: TODAY, lines: [line], paymentMethod: 'jazzcash' });
    l = completeSale(l, { id: 'b', date: TODAY, lines: [line], paymentMethod: 'khata', customerId: 'c1' });
    l = completeSale(l, { id: 'c', date: TODAY, lines: [line], paymentMethod: 'cash' });
    l = voidSale(l, 'c');
    l = completeSale(l, { id: 'd', date: TODAY, lines: [line], paymentMethod: 'cash' });
    l = returnSale(l, { saleId: 'd', restock: true, refundMethod: 'cash' });
    const d = computeDayClose(l, 'shop_default', TODAY);
    expect(d.bills).toBe(2);
    expect(d.salesPaisa).toBe(60000);
    expect(d.receivedByMethod).toEqual({ jazzcash: 30000 });
    expect(d.khataPaisa).toBe(30000);
    expect(d.voidsCount).toBe(1);
  });

  it('every journal entry stays balanced after khata returns', () => {
    let l = completeSale(base(), { id: 's1', lines: [line], paymentMethod: 'partial', paidPaisa: 10000, customerId: 'c1' });
    l = returnSale(l, { saleId: 's1', restock: true, refundMethod: 'cash' });
    const { journalEntries, journalLines } = convertLedgerToJournal(l);
    for (const e of journalEntries) {
      const ls = journalLines.filter(x => x.entryId === e.id);
      expect(ls.reduce((a, x) => a + x.debitPaisa, 0)).toBe(ls.reduce((a, x) => a + x.creditPaisa, 0));
    }
    expect(journalEntries.some(e => e.sourceType === 'sale_return')).toBe(true);
    expect(journalEntries.some(e => e.id.startsWith('je_tx_tx_cn_'))).toBe(false);
  });
});
