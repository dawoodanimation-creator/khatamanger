import type { Product } from '../models/product';

export const EXPIRY_SOON_DAYS = 30;

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 'expired' | 'soon' (within 30 days) | null. Only products that still have stock on hand matter. */
export function expiryStatus(p: Pick<Product, 'expiryDate' | 'stockQty'>, today: string, soonDays = EXPIRY_SOON_DAYS): 'expired' | 'soon' | null {
  if (!p.expiryDate || (p.stockQty ?? 0) <= 0) return null;
  if (p.expiryDate < today) return 'expired';
  if (p.expiryDate <= addDays(today, soonDays)) return 'soon';
  return null;
}
