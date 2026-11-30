import { DEFAULT_SHOP_ID, type Ledger, type Shop } from '../models/ledger';

/**
 * Losslessly migrates a v1 or v2 ledger into a schemaVersion 3 ledger.
 * All pre-existing customers and transactions are attributed to the primary shop,
 * using the configured profile.shopName or defaulting to 'My Shop'.
 */
export function migrateLedgerToV3(ledger: Ledger): Ledger {
  const settings = ledger.settings ?? { language: 'en', darkMode: false };
  const firstShopName = settings.profile?.shopName?.trim() || 'My Shop';

  let shops: Shop[] = ledger.shops && ledger.shops.length > 0 ? [...ledger.shops] : [];
  if (shops.length === 0) {
    shops = [
      {
        id: DEFAULT_SHOP_ID,
        name: firstShopName,
        ...(settings.profile ? { profile: { ...settings.profile } } : {}),
        createdAt: new Date().toISOString(),
      },
    ];
  }

  const primaryShopId = shops[0].id;
  const activeShopId =
    ledger.activeShopId && shops.some(s => s.id === ledger.activeShopId)
      ? ledger.activeShopId
      : primaryShopId;

  const customerShopMap = new Map<string, string>();
  const customers = (ledger.customers ?? []).map(c => {
    const shopId = c.shopId || primaryShopId;
    customerShopMap.set(c.id, shopId);
    return {
      ...c,
      shopId,
    };
  });

  const transactions = (ledger.transactions ?? []).map(t => ({
    ...t,
    shopId: t.shopId || customerShopMap.get(t.customerId) || primaryShopId,
  }));

  return {
    ...ledger,
    customers,
    transactions,
    shops,
    activeShopId,
    recurringRules: ledger.recurringRules ?? [],
    bills: ledger.bills ?? [],
  };
}
