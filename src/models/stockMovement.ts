export type StockMovementReason = 'purchase' | 'sale' | 'adjustment' | 'opening' | 'return';

export interface StockMovement {
  id: string;
  productId: string;
  shopId?: string;
  qty: number; // positive (in) or negative (out)
  reason: StockMovementReason;
  refId?: string; // e.g. transactionId, expenseId
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}
