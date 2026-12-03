import type { Sale } from '../models/sale';

/**
 * Computes the next sequential per-shop invoice number: INV-YYYY-0001.
 * Scans existing sales for the same shopId and year so there are no duplicates.
 */
export function nextInvoiceNumber(
  sales: Sale[],
  shopId: string,
  dateIso: string
): string {
  const year = (dateIso || new Date().toISOString()).slice(0, 4);
  const prefix = `INV-${year}-`;
  let maxSeq = 0;

  for (const s of sales) {
    if (s.shopId !== shopId) continue;
    const num = s.invoiceNumber;
    if (num && num.startsWith(prefix)) {
      const parsed = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  const next = String(maxSeq + 1).padStart(4, '0');
  return `${prefix}${next}`;
}

/**
 * Permanently backfills missing invoiceNumber values in createdAt order per shopId & year
 * without modifying any already-stored invoiceNumber.
 */
export function backfillSaleInvoiceNumbers(sales: Sale[]): Sale[] {
  if (!sales.some(s => !s.invoiceNumber)) return sales;

  const sortedUnnumbered = sales
    .filter(s => !s.invoiceNumber)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const assigned = new Map<string, string>();
  const working = [...sales];

  for (const target of sortedUnnumbered) {
    const num = nextInvoiceNumber(working, target.shopId, target.date);
    assigned.set(target.id, num);
    const idx = working.findIndex(s => s.id === target.id);
    if (idx >= 0) working[idx] = { ...working[idx], invoiceNumber: num };
  }

  return sales.map(s => (s.invoiceNumber ? s : { ...s, invoiceNumber: assigned.get(s.id) }));
}

/**
 * Returns the stored invoiceNumber (or a deterministic fallback only if unmigrated).
 */
export function getDisplayInvoiceNumber(sale: Sale, shopSales: Sale[]): string {
  if (sale.invoiceNumber) return sale.invoiceNumber;
  const year = (sale.date || '2026').slice(0, 4);
  const sameYear = shopSales
    .filter(s => s.shopId === sale.shopId && (s.date || '').startsWith(year))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const idx = Math.max(0, sameYear.findIndex(s => s.id === sale.id));
  return `INV-${year}-${String(idx + 1).padStart(4, '0')}`;
}
