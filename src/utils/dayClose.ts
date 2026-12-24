import type { Ledger } from '../models/ledger';
import { computeSaleGrossProfit, saleNetTaxPaisa, saleNetTotalPaisa } from '../models/sale';

export interface DayClose {
  date: string;
  bills: number;
  salesPaisa: number;
  discountsPaisa: number;
  /** sales tax included in today's sales (owed to the tax office, not your income) */
  taxPaisa: number;
  profitPaisa: number;
  /** money received at the counter for today's bills, by method (khata part excluded) */
  receivedByMethod: Record<string, number>;
  receivedPaisa: number;
  /** sold on khata today (not yet received) */
  khataPaisa: number;
  /** old khata collected today from customers, by method */
  collectionsByMethod: Record<string, number>;
  collectionsPaisa: number;
  /** cash handed back to customers today for returns */
  refundsPaisa: number;
  returnsCount: number;
  returnsPaisa: number;
  voidsCount: number;
  voidsPaisa: number;
  /** total money that should be in hand/accounts today */
  inHandPaisa: number;
}

const bump = (m: Record<string, number>, k: string, v: number) => {
  m[k] = (m[k] ?? 0) + v;
};

/** End-of-day summary for one shop and one YYYY-MM-DD date. Pure; counts only live bills. */
export function computeDayClose(ledger: Ledger, shopId: string, date: string): DayClose {
  const r: DayClose = {
    date, bills: 0, salesPaisa: 0, discountsPaisa: 0, taxPaisa: 0, profitPaisa: 0,
    receivedByMethod: {}, receivedPaisa: 0, khataPaisa: 0,
    collectionsByMethod: {}, collectionsPaisa: 0,
    refundsPaisa: 0, returnsCount: 0, returnsPaisa: 0, voidsCount: 0, voidsPaisa: 0, inHandPaisa: 0,
  };
  const inShop = (id?: string) => (id || 'shop_default') === shopId;
  for (const s of ledger.sales ?? []) {
    if (s.deletedAt || !inShop(s.shopId)) continue;
    if (!s.voidedAt && (s.returns ?? []).length > 0) {
      for (const rec of s.returns ?? []) {
        if (rec.date !== date) continue;
        r.returnsCount++;
        r.returnsPaisa += rec.amountPaisa;
        if (rec.refundMethod === 'cash') r.refundsPaisa += rec.amountPaisa - rec.khataCancelledPaisa;
      }
    } else if (s.returnedAt && s.returnedAt.slice(0, 10) === date && !s.voidedAt) {
      const amt = s.returnAmountPaisa ?? s.totalPaisa;
      r.returnsCount++;
      r.returnsPaisa += amt;
      if (s.returnRefundMethod !== 'khata') r.refundsPaisa += amt - Math.min(amt, s.customerId ? s.khataPaisa : 0);
    }
    if (s.voidedAt && s.voidedAt.slice(0, 10) === date) {
      r.voidsCount++;
      r.voidsPaisa += s.totalPaisa;
    }
    if (s.date.slice(0, 10) !== date || s.voidedAt || s.returnedAt) continue;
    r.bills++;
    r.salesPaisa += saleNetTotalPaisa(s);
    r.discountsPaisa += s.discountPaisa + s.lines.reduce((a, l) => a + l.discountPaisa, 0);
    r.taxPaisa += saleNetTaxPaisa(s);
    r.profitPaisa += computeSaleGrossProfit(s);
    r.khataPaisa += Math.max(0, s.khataPaisa - (s.returns ?? []).reduce((a, x) => a + x.khataCancelledPaisa, 0));
    if (s.paidPaisa > 0) {
      const method = s.paymentMethod === 'partial' || s.paymentMethod === 'khata' ? 'cash' : s.paymentMethod;
      bump(r.receivedByMethod, method, s.paidPaisa);
      r.receivedPaisa += s.paidPaisa;
    }
  }
  const customerIds = new Set(
    ledger.customers.filter(c => inShop((c as { shopId?: string }).shopId)).map(c => c.id)
  );
  for (const tx of ledger.transactions) {
    if (tx.kind !== 'payment' || tx.date.slice(0, 10) !== date) continue;
    if (tx.id.startsWith('tx_cn_') || !customerIds.has(tx.customerId)) continue;
    bump(r.collectionsByMethod, tx.paymentMethod || 'cash', tx.amountPaisa);
    r.collectionsPaisa += tx.amountPaisa;
  }
  r.inHandPaisa = r.receivedPaisa + r.collectionsPaisa - r.refundsPaisa;
  return r;
}
