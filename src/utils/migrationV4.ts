import { DEFAULT_SHOP_ID, type Ledger } from '../models/ledger';
import { migrateLedgerToV3 } from './migrationV3';
import { syncProductsStock, calculateStock } from './stock';
import type { Product } from '../models/product';
import type { StockMovement } from '../models/stockMovement';

/**
 * Losslessly migrates any ledger (v1, v2, v3) into a schemaVersion 4 ledger.
 * Initializes products and stockMovements if missing, associates them with the primary shop,
 * and ensures product.stockQty matches calculated movements.
 */
export function migrateLedgerToV4(ledger: Ledger): Ledger {
  // First ensure v3 structures (shops, activeShopId, customer categories, etc.) are present
  const v3Ledger = migrateLedgerToV3(ledger);
  const primaryShopId = v3Ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const activeShopId = v3Ledger.activeShopId || primaryShopId;

  const rawProducts: Product[] = Array.isArray(v3Ledger.products) ? [...v3Ledger.products] : [];
  let rawMovements: StockMovement[] = Array.isArray(v3Ledger.stockMovements)
    ? [...v3Ledger.stockMovements]
    : [];

  // Normalize products
  const products: Product[] = rawProducts.map(p => {
    const shopId = p.shopId || activeShopId;
    return {
      ...p,
      shopId,
      unit: p.unit || 'pcs',
      costPricePaisa: typeof p.costPricePaisa === 'number' ? p.costPricePaisa : 0,
      salePricePaisa: typeof p.salePricePaisa === 'number' ? p.salePricePaisa : 0,
      lowStockLevel: typeof p.lowStockLevel === 'number' ? p.lowStockLevel : 5,
      stockQty: typeof p.stockQty === 'number' ? p.stockQty : 0,
      createdAt: p.createdAt || new Date().toISOString(),
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  });

  // Normalize movements
  const productShopMap = new Map<string, string>();
  for (const p of products) {
    productShopMap.set(p.id, p.shopId || activeShopId);
  }

  rawMovements = rawMovements.map(m => ({
    ...m,
    shopId: m.shopId || productShopMap.get(m.productId) || activeShopId,
    qty: typeof m.qty === 'number' ? m.qty : parseFloat(String(m.qty)) || 0,
    date: m.date || new Date().toISOString().slice(0, 10),
    createdAt: m.createdAt || new Date().toISOString(),
  }));

  // If a product had stockQty > 0 but no stockMovements, synthesize an opening movement
  for (const p of products) {
    const calculated = calculateStock(p.id, rawMovements);
    if (calculated === 0 && p.stockQty > 0) {
      rawMovements.push({
        id: `sm_init_${p.id}`,
        productId: p.id,
        shopId: p.shopId || activeShopId,
        qty: p.stockQty,
        reason: 'opening',
        date: p.createdAt.slice(0, 10),
        createdAt: p.createdAt,
      });
    }
  }

  const syncedProducts = syncProductsStock(products, rawMovements);

  return {
    ...v3Ledger,
    products: syncedProducts,
    stockMovements: rawMovements,
  };
}
