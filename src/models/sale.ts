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
  return sale.totalPaisa - totalCost;
}
