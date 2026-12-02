import type { Product, ProductUnit } from '../models/product';
import type { StockMovement, StockMovementReason } from '../models/stockMovement';
import type { TransactionItem } from '../models/transaction';

/**
 * Calculates current stock quantity for a product given its movement history.
 */
export function calculateStock(productId: string, movements: StockMovement[] = []): number {
  return movements
    .filter(m => m.productId === productId)
    .reduce((acc, m) => {
      const q = typeof m.qty === 'number' ? m.qty : parseFloat(String(m.qty)) || 0;
      return acc + q;
    }, 0);
}

/**
 * Synchronizes all products with their calculated stock quantities.
 */
export function syncProductsStock(products: Product[] = [], movements: StockMovement[] = []): Product[] {
  return products.map(p => ({
    ...p,
    stockQty: calculateStock(p.id, movements),
  }));
}

export type StockStatus = 'normal' | 'low' | 'out';

export function getStockStatus(product: Product): StockStatus {
  const qty = product.stockQty ?? 0;
  if (qty <= 0) return 'out';
  if (qty <= (product.lowStockLevel ?? 5)) return 'low';
  return 'normal';
}

export function formatStockQty(qty: number, unit?: ProductUnit | string): string {
  const rounded = Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, '');
  return unit ? `${rounded} ${unit}` : rounded;
}

export function createOpeningMovement(
  productId: string,
  shopId: string,
  qty: number,
  date?: string
): StockMovement {
  return {
    id: `sm_op_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    productId,
    shopId,
    qty,
    reason: 'opening',
    date: date || new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  };
}

export function createStockMovement(
  productId: string,
  shopId: string,
  qty: number,
  reason: StockMovementReason,
  refId?: string,
  note?: string,
  date?: string
): StockMovement {
  return {
    id: `sm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    productId,
    shopId,
    qty,
    reason,
    refId,
    note,
    date: date || new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  };
}

export function createSaleMovements(
  transactionId: string,
  shopId: string,
  items: TransactionItem[],
  date: string
): StockMovement[] {
  const now = new Date().toISOString();
  return items
    .filter(item => Boolean(item.productId))
    .map((item, idx) => {
      const prodId = item.productId as string;
      const rawQty = typeof item.qty === 'number' ? item.qty : parseFloat(String(item.qty)) || 1;
      const qtyOut = -Math.abs(rawQty);
      return {
        id: `sm_sale_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        productId: prodId,
        shopId,
        qty: qtyOut,
        reason: 'sale',
        refId: transactionId,
        date,
        createdAt: now,
      };
    });
}
