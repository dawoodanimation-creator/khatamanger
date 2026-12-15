export interface PurchaseReturnLine {
  productId: string;
  name: string;
  unit?: string;
  qty: number;
  unitCostPaisa: number;
  lineTotalPaisa: number;
}

/** Goods sent back to a supplier. The stock goes out and the supplier either owes us less or refunds cash. */
export interface PurchaseReturn {
  id: string;
  shopId: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  supplierName: string;
  lines: PurchaseReturnLine[];
  totalPaisa: number;
  /** part of the total that reduced what we owe this supplier */
  appliedToPayablePaisa: number;
  /** part of the total the supplier paid back in cash */
  cashRefundPaisa: number;
  note?: string;
  reversedAt?: string;
}
