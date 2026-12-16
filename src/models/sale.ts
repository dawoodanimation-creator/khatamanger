export type SalePaymentMethod = 'cash' | 'jazzcash' | 'easypaisa' | 'bank' | 'khata' | 'partial';

export interface SaleLine {
  id: string;
  productId?: string;
  name: string;
  unit?: string;
  qty: number;
  unitPricePaisa: number;
  unitCostPaisa: number; // snapshot cost price at sale time
  discountPaisa: number;
  lineTotalPaisa: number;
}

/** One return of some items from a sale. The sale itself stays valid; only these items come back. */
export interface SaleReturnRecord {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  creditNoteNumber: string;
  reason?: string;
  restock: boolean;
  refundMethod: 'cash' | 'khata';
  amountPaisa: number;
  /** part of the amount that cancelled money still owed on khata */
  khataCancelledPaisa: number;
  lines: Array<{
    lineId: string;
    productId?: string;
    name: string;
    qty: number;
    unitCostPaisa: number;
    amountPaisa: number;
  }>;
}

export interface Sale {
  id: string;
  shopId: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  lines: SaleLine[];
  subtotalPaisa: number;
  discountPaisa: number;
  totalPaisa: number;
  paidPaisa: number;
  khataPaisa: number;
  paymentMethod: SalePaymentMethod;
  customerId?: string;
  transactionId?: string;
  note?: string;
  voidedAt?: string;
  voidReason?: string;
  invoiceNumber?: string;
  taxPaisa?: number;
  returnedAt?: string;
  returnReason?: string;
  returnRestock?: boolean;
  returnRefundMethod?: 'cash' | 'khata';
  returnCreditNoteNumber?: string;
  returnAmountPaisa?: number;
  /** partial returns (some items); a full return uses returnedAt instead */
  returns?: SaleReturnRecord[];
}

/**
 * Computes exact integer paisa line total: max(0, round(qty * unitPricePaisa) - discountPaisa).
 */
export function computeSaleLineTotal(
  qty: number,
  unitPricePaisa: number,
  discountPaisa = 0
): number {
  const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
  const gross = Math.round(safeQty * Math.max(0, unitPricePaisa));
  return Math.max(0, gross - Math.max(0, Math.round(discountPaisa)));
}

/**
 * Computes gross profit for a non-voided sale using snapshot unitCostPaisa.
 */
export function computeSaleGrossProfit(sale: Sale): number {
  if (sale.voidedAt) return 0;
  const totalCost = sale.lines.reduce(
    (sum, line) => sum + Math.round(line.qty * (line.unitCostPaisa || 0)),
    0
  );
  const returned = saleReturnedPaisa(sale);
  const returnedCost = (sale.returns ?? []).reduce(
    (sum, r) => sum + r.lines.reduce((s, l) => s + Math.round(l.qty * (l.unitCostPaisa || 0)), 0),
    0
  );
  return sale.totalPaisa - returned - (totalCost - returnedCost);
}

/** Money handed back / cancelled by item returns so far. */
export function saleReturnedPaisa(sale: Pick<Sale, 'returns'>): number {
  return (sale.returns ?? []).reduce((s, r) => s + r.amountPaisa, 0);
}

/** What the sale is really worth after item returns (full returns are excluded by callers via returnedAt). */
export function saleNetTotalPaisa(sale: Pick<Sale, 'totalPaisa' | 'returns'>): number {
  return Math.max(0, sale.totalPaisa - saleReturnedPaisa(sale));
}

/** Quantity of a sale line that can still be returned. */
export function returnableQty(sale: Pick<Sale, 'returns' | 'lines'>, lineId: string): number {
  const line = sale.lines.find(l => l.id === lineId);
  if (!line) return 0;
  const done = (sale.returns ?? []).reduce((s, r) => s + r.lines.filter(l => l.lineId === lineId).reduce((a, l) => a + l.qty, 0), 0);
  return Math.max(0, Math.round((line.qty - done) * 1000) / 1000);
}
