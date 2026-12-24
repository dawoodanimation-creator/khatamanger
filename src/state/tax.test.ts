import { describe, expect, it } from 'vitest';
import { emptyLedger, type TaxSettings } from '../models/ledger';
import { completeSale, returnSale, returnSaleItems, saveCustomer, saveProduct, voidSale } from './mutations';
import { computeSaleGrossProfit, computeTax, saleNetTaxPaisa } from '../models/sale';
import { convertLedgerToJournal } from '../services/localLedger';
import { decodeLedger, encodeLedger } from '../utils/backup';
import { computeDayClose } from '../utils/dayClose';
import { balanceFor } from '../utils/balance';
import type { Product } from '../models/product';

const TODAY = new Date().toISOString().slice(0, 10);
const prod = (): Product =>
  ({ id: 'p1', shopId: 'shop_default', name: 'Rice', unit: 'kg', costPricePaisa: 8000, salePricePaisa: 10000, stockQty: 0, lowStockLevel: 2 }) as Product;

function shop(tax?: TaxSettings) {
  let l = emptyLedger();
  l = saveCustomer(l, { id: 'c1', name: 'Ali', phone: '03001234567', note: '' });
  l = saveProduct(l, prod(), 10);
  return tax ? { ...l, settings: { ...l.settings, tax } } : l;
}
const EX: TaxSettings = { enabled: true, ratePct: 18, mode: 'exclusive' };
const IN: TaxSettings = { enabled: true, ratePct: 18, mode: 'inclusive' };
const line = { productId: 'p1', name: 'Rice', qty: 3, unitPricePaisa: 10000 }; // 30000

function balanced(l: ReturnType<typeof shop>) {
  const { journalEntries, journalLines } = convertLedgerToJournal(l);
  for (const e of journalEntries) {
    const ls = journalLines.filter(x => x.entryId === e.id);
    expect(ls.reduce((a, x) => a + x.debitPaisa, 0)).toBe(ls.reduce((a, x) => a + x.creditPaisa, 0));
  }
  return { journalEntries, journalLines };
}
const acct = (l: ReturnType<typeof shop>, code: string) => {
  const { journalLines } = convertLedgerToJournal(l);
  const accounts = convertLedgerToJournal(l).accounts;
  const id = accounts.find(a => a.code === code)!.id;
  const rows = journalLines.filter(x => x.accountId === id);
  return { dr: rows.reduce((a, x) => a + x.debitPaisa, 0), cr: rows.reduce((a, x) => a + x.creditPaisa, 0) };
};

describe('computeTax', () => {
  it('adds on top (exclusive) or carves out (inclusive)', () => {
    expect(computeTax(10000, 18, 'exclusive')).toEqual({ totalPaisa: 11800, taxPaisa: 1800 });
    expect(computeTax(11800, 18, 'inclusive')).toEqual({ totalPaisa: 11800, taxPaisa: 1800 });
    expect(computeTax(10000, 0, 'exclusive')).toEqual({ totalPaisa: 10000, taxPaisa: 0 });
  });
});

describe('sales tax on bills', () => {
  it('no tax setting: bills are unchanged', () => {
    const l = completeSale(shop(), { id: 's1', lines: [line], paymentMethod: 'cash' });
    expect(l.sales![0].totalPaisa).toBe(30000);
    expect(l.sales![0].taxPaisa).toBeUndefined();
  });

  it('exclusive tax is added to the total and kept out of revenue and profit', () => {
    const l = completeSale(shop(EX), { id: 's1', lines: [line], paymentMethod: 'cash' });
    const s = l.sales![0];
    expect(s.totalPaisa).toBe(35400);
    expect(s.taxPaisa).toBe(5400);
    expect(computeSaleGrossProfit(s)).toBe(30000 - 24000);
    balanced(l);
    expect(acct(l, '4000').cr).toBe(30000);
    expect(acct(l, '2100').cr).toBe(5400);
  });

  it('inclusive tax leaves the total alone and carves the tax out of it', () => {
    const l = completeSale(shop(IN), { id: 's1', lines: [line], paymentMethod: 'cash' });
    const s = l.sales![0];
    expect(s.totalPaisa).toBe(30000);
    expect(s.taxPaisa).toBe(4576); // 30000 * 18 / 118
    expect(acct(l, '4000').cr).toBe(30000 - 4576);
    balanced(l);
  });

  it('tax is taken after the bill discount, and khata owes the tax too', () => {
    const l = completeSale(shop(EX), { id: 's1', lines: [line], discountPaisa: 3000, paymentMethod: 'khata', customerId: 'c1' });
    expect(l.sales![0].totalPaisa).toBe(27000 + 4860);
    expect(balanceFor(l, 'c1')).toBe(27000 + 4860);
    balanced(l);
  });

  it('changing the setting later does not touch old bills', () => {
    let l = completeSale(shop(EX), { id: 's1', lines: [line], paymentMethod: 'cash' });
    l = { ...l, settings: { ...l.settings, tax: { ...EX, ratePct: 5 } } };
    expect(l.sales![0].taxPaisa).toBe(5400);
    expect(l.sales![0].taxRatePct).toBe(18);
    l = completeSale(l, { id: 's2', lines: [line], paymentMethod: 'cash' });
    expect(l.sales![1].taxPaisa).toBe(1500);
  });
});

describe('tax with returns, voids, backup and day close', () => {
  it('item returns give tax back proportionally and sum exactly on the last return', () => {
    let l = completeSale(shop(EX), { id: 's1', lines: [line], paymentMethod: 'cash' }); // total 35400, tax 5400
    const id = l.sales![0].lines[0].id;
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: id, qty: 1 }] });
    expect(l.sales![0].returns![0].amountPaisa).toBe(11800);
    expect(l.sales![0].returns![0].taxPaisa).toBe(1800);
    expect(saleNetTaxPaisa(l.sales![0])).toBe(3600);
    expect(computeSaleGrossProfit(l.sales![0])).toBe(20000 - 16000);
    l = returnSaleItems(l, { saleId: 's1', restock: true, refundMethod: 'cash', lines: [{ lineId: id, qty: 2 }] });
    expect(l.sales![0].returnedAt).toBeTruthy();
    expect(saleNetTaxPaisa(l.sales![0])).toBe(0);
    balanced(l);
    // everything came back: revenue and tax account net to zero
    const rev = acct(l, '4000');
    const tx = acct(l, '2100');
    expect(rev.cr - rev.dr).toBe(0);
    expect(tx.cr - tx.dr).toBe(0);
  });

  it('whole-sale return reverses the tax account too', () => {
    let l = completeSale(shop(IN), { id: 's1', lines: [line], paymentMethod: 'cash' });
    l = returnSale(l, { saleId: 's1', restock: true, refundMethod: 'cash' });
    balanced(l);
    const tx = acct(l, '2100');
    expect(tx.cr - tx.dr).toBe(0);
  });

  it('voided bill posts nothing to the tax account', () => {
    let l = completeSale(shop(EX), { id: 's1', lines: [line], paymentMethod: 'cash' });
    l = voidSale(l, 's1');
    expect(acct(l, '2100').cr).toBe(0);
  });

  it('survives backup and restore; old backups without tax still load', () => {
    const l = completeSale(shop(EX), { id: 's1', lines: [line], paymentMethod: 'cash' });
    const back = decodeLedger(encodeLedger(l));
    expect(back.settings.tax).toMatchObject({ enabled: true, ratePct: 18, mode: 'exclusive' });
    expect(back.sales![0]).toMatchObject({ taxPaisa: 5400, taxRatePct: 18, taxMode: 'exclusive' });
    const plain = decodeLedger(encodeLedger(shop()));
    expect(plain.settings.tax).toBeUndefined();
  });

  it('day close reports the tax inside today sales', () => {
    const l = completeSale(shop(EX), { id: 's1', date: TODAY, lines: [line], paymentMethod: 'cash' });
    const d = computeDayClose(l, 'shop_default', TODAY);
    expect(d.taxPaisa).toBe(5400);
    expect(d.salesPaisa).toBe(35400);
    expect(d.profitPaisa).toBe(6000);
  });
});
