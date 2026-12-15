export type StockInReason = 'purchase' | 'return' | 'opening' | 'found';
export type StockOutReason =
  | 'sale'
  | 'damaged'
  | 'expired'
  | 'own_use'
  | 'returned_to_supplier'
  | 'lost'
  | 'sample'
  | 'other'
  | 'adjustment';

export type StockMovementReason = StockInReason | StockOutReason;

export const STOCK_IN_REASONS: StockInReason[] = ['purchase', 'return', 'opening', 'found'];
export const STOCK_OUT_REASONS: StockOutReason[] = [
  'damaged',
  'expired',
  'own_use',
  'returned_to_supplier',
  'lost',
  'other',
  'adjustment',
];

export interface StockMovement {
  id: string;
  productId: string;
  shopId?: string;
  qty: number; // positive (in) or negative (out)
  reason: StockMovementReason;
  refId?: string; // e.g. transactionId, saleId
  note?: string;
  unitCostPaisa?: number;
  /** Stock In only: product cost / sale price before and after this entry, so undo can restore them */
  costBeforePaisa?: number;
  costAfterPaisa?: number;
  priceBeforePaisa?: number;
  priceAfterPaisa?: number;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}
