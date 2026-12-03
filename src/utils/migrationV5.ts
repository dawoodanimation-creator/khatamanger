import { DEFAULT_SHOP_ID, type Ledger } from '../models/ledger';
import { migrateLedgerToV4 } from './migrationV4';
import { backfillSaleInvoiceNumbers } from './invoiceNumber';
import type { Sale } from '../models/sale';

/**
 * Losslessly migrates any ledger (v1, v2, v3, v4) into a schemaVersion 5 ledger.
 * Initializes `sales` array if missing while keeping all existing customers,
 * transactions, products, movements, expenses, recurring rules, and bills intact.
 */
export function migrateLedgerToV5(ledger: Ledger): Ledger {
  const v4Ledger = migrateLedgerToV4(ledger);
  const primaryShopId = v4Ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const activeShopId = v4Ledger.activeShopId || primaryShopId;

  const rawSales: Sale[] = Array.isArray(v4Ledger.sales) ? v4Ledger.sales : [];
  const sales: Sale[] = backfillSaleInvoiceNumbers(
    rawSales.map(s => ({
      ...s,
      shopId: s.shopId || activeShopId,
      updatedAt: s.updatedAt || s.createdAt || new Date().toISOString(),
    }))
  );

  return {
    ...v4Ledger,
    sales,
  };
}
