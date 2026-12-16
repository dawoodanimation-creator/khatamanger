const KEY = 'khata.block_oversell.v1';

/** When on, the POS refuses to sell more of a product than the stock on hand. Off by default (shops often sell before they enter stock). */
export function getBlockOversell(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
export function setBlockOversell(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // setting stays off if storage is unavailable
  }
}

/** First cart line that asks for more than is in stock, or null. Lines without a product (free-typed items) are ignored. */
export function findOversold<L extends { productId?: string; name: string; qty: number }>(
  cart: L[],
  stockOf: (productId: string) => number | undefined
): { name: string; have: number } | null {
  const need = new Map<string, { name: string; qty: number }>();
  for (const l of cart) {
    if (!l.productId) continue;
    const cur = need.get(l.productId);
    need.set(l.productId, { name: l.name, qty: (cur?.qty ?? 0) + l.qty });
  }
  for (const [id, n] of need) {
    const have = stockOf(id);
    if (have !== undefined && n.qty > Math.max(0, have)) return { name: n.name, have: Math.max(0, have) };
  }
  return null;
}
