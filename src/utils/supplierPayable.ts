import type { Ledger } from '../models/ledger';

const norm = (s: string) => s.trim().toLowerCase();

/** What we still owe one supplier: unpaid purchase balances - payments - goods returned against the debt. */
export function supplierPayable(ledger: Ledger, shopId: string, supplierName: string): number {
  const key = norm(supplierName);
  let bal = 0;
  for (const pu of ledger.purchases ?? []) {
    if (pu.deletedAt || (pu.shopId && pu.shopId !== shopId) || norm(pu.supplierName) !== key) continue;
    bal += pu.payablePaisa;
  }
  for (const sp of ledger.supplierPayments ?? []) {
    if (sp.shopId !== shopId || norm(sp.supplierName) !== key) continue;
    bal -= sp.amountPaisa;
  }
  for (const r of ledger.purchaseReturns ?? []) {
    if (r.reversedAt || r.shopId !== shopId || norm(r.supplierName) !== key) continue;
    bal -= r.appliedToPayablePaisa;
  }
  return Math.max(0, bal);
}
