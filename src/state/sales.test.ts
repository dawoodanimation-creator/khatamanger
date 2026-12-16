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
import { decodeLedger, encodeLedger } from '../utils/backup';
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

import { returnSaleItems } from './mutations';
import { computeSaleGrossProfit, saleNetTotalPaisa } from '../models/sale';

describe('partial (item) returns', () => {
  const two = [
    { productId: 'p1', name: 'Rice', qty: 4, unitPricePaisa: 10000 },
    { productId: 'p1', name: 'Rice 2', qty: 2, unitPricePaisa: 5000 },
  ];
  const mk = (method: 'cash' | 'partial' | 'khata' = 'cash', paid?: number) =>
    completeSale(base(), { id: 's1', lines: two, paymentMethod: method, ...(paid !== undefined ? { paidPaisa: paid } : {}), ...(method !== 'cash' ? { customerId: 'c1' } : {}) });
  const sale = (l: ReturnType<typeof base>) => l.sales![0];

  it('returns part of a line: stock, net total and profit follow', () => {
    let l = mk();
    expect(stock(l)).toBe(4);
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: sale(l).lines[0].id, qty: 1 }] });
    expect(stock(l)).toBe(5);
    expect(saleNetTotalPaisa(sale(l))).toBe(50000 - 10000);
    expect(sale(l).returnedAt).toBeUndefined();
    expect(computeSaleGrossProfit(sale(l))).toBe(40000 - Math.round(5 * 8000));
  });

  it('cannot return more than was sold, across several returns', () => {
    let l = mk();
    const id = sale(l).lines[0].id;
    l = returnSaleItems(l, { saleId: 's1', restock: false, refundMethod: 'cash', lines: [{ lineId: id, qty: 3 }] });
    expect(() => returnSaleItems(l, { saleId: 's1', restock: false, refundMethod: 'cash', lines: [{ lineId: id, qty: 2 }] })).toThrow(/Only 1/);
    expect(() => returnSaleItems(l, { saleId: 's1', restock: false, refundMethod: 'cash', lines: [] })).toThrow();
  });

  it('khata debt is cancelled first; returning everything makes it a fully returned sale', () => {
    let l = mk('partial', 20000); // total 50000, owes 30000
    const [a, b] = sale(l).lines.map(x => x.id);
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: a, qty: 2 }] }); // 20000
    expect(balanceFor(l, 'c1')).toBe(10000);
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: a, qty: 2 }, { lineId: b, qty: 2 }] }); // 30000
    expect(balanceFor(l, 'c1')).toBe(0);
    expect(sale(l).returnedAt).toBeTruthy();
    expect(stock(l)).toBe(10);
    expect(sale(l).returns!.reduce((s, r) => s + r.amountPaisa, 0)).toBe(50000);
    expect(() => voidSale(l, 's1')).toThrow();
  });

  it('bill discount is shared proportionally and the journal stays balanced', () => {
    let l = completeSale(base(), { id: 's1', lines: [line], discountPaisa: 3000, paymentMethod: 'cash' }); // 30000-3000
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: sale(l).lines[0].id, qty: 1 }] });
    expect(sale(l).returns![0].amountPaisa).toBe(9000);
    const { journalEntries, journalLines } = convertLedgerToJournal(l);
    for (const e of journalEntries) {
      const ls = journalLines.filter(x => x.entryId === e.id);
      expect(ls.reduce((a, x) => a + x.debitPaisa, 0)).toBe(ls.reduce((a, x) => a + x.creditPaisa, 0));
    }
    expect(journalEntries.filter(e => e.sourceType === 'sale_return')).toHaveLength(1);
  });

  it('survives backup and restore, including whole-sale returns', () => {
    let l = mk();
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: sale(l).lines[0].id, qty: 1 }] });
    let back = decodeLedger(encodeLedger(l));
    expect(back.sales![0].returns).toHaveLength(1);
    let full = completeSale(base(), { id: 's2', lines: [line], paymentMethod: 'cash' });
    full = returnSale(full, { saleId: 's2', restock: true, refundMethod: 'cash' });
    back = decodeLedger(encodeLedger(full));
    expect(back.sales![0].returnedAt).toBeTruthy();
    expect(back.sales![0].returnAmountPaisa).toBe(30000);
  });
});
