import { DEFAULT_SHOP_ID, type Ledger, type ProfileSettings, type Shop } from '../models/ledger';
import type { Customer } from '../models/customer';
import type { LedgerTransaction } from '../models/transaction';

/**
 * Resolves the currently active shop in the ledger.
 */
export function getActiveShop(ledger: Ledger): Shop {
  const shops = ledger.shops && ledger.shops.length > 0
    ? ledger.shops
    : [
        {
          id: DEFAULT_SHOP_ID,
          name: ledger.settings.profile?.shopName || 'My Shop',
          ...(ledger.settings.profile ? { profile: { ...ledger.settings.profile } } : {}),
          createdAt: new Date().toISOString(),
        },
      ];
  const active = shops.find(s => s.id === ledger.activeShopId);
  return active || shops[0];
}

/**
 * Returns customers filtered to the active shop.
 * Customers without an explicit shopId belong to the primary (first) shop.
 */
export function getShopCustomers(ledger: Ledger, shopId?: string): Customer[] {
  const targetId = shopId || getActiveShop(ledger).id;
  const primaryId = ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  return (ledger.customers ?? []).filter(c => {
    const assigned = c.shopId || primaryId;
    return assigned === targetId;
  });
}

/**
 * Returns transactions filtered to the active shop.
 */
export function getShopTransactions(ledger: Ledger, shopId?: string): LedgerTransaction[] {
  const targetId = shopId || getActiveShop(ledger).id;
  const primaryId = ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const customerMap = new Map((ledger.customers ?? []).map(c => [c.id, c.shopId || primaryId]));
  return (ledger.transactions ?? []).filter(t => {
    const assigned = t.shopId || customerMap.get(t.customerId) || primaryId;
    return assigned === targetId;
  });
}

/**
 * Adds a new shop and returns the updated ledger and new shop.
 */
export function createShop(
  ledger: Ledger,
  name: string,
  profile?: ProfileSettings
): { nextLedger: Ledger; newShop: Shop } {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Shop name is required');
  const shops = ledger.shops && ledger.shops.length > 0 ? [...ledger.shops] : [getActiveShop(ledger)];
  const newShop: Shop = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `shop_${Date.now()}`,
    name: trimmed,
    ...(profile ? { profile } : {}),
    createdAt: new Date().toISOString(),
  };
  const nextLedger: Ledger = {
    ...ledger,
    shops: [...shops, newShop],
    activeShopId: newShop.id,
  };
  return { nextLedger, newShop };
}

/**
 * Renames an existing shop.
 */
export function renameShop(ledger: Ledger, shopId: string, newName: string): Ledger {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('Shop name is required');
  const shops = (ledger.shops ?? []).map(s => {
    if (s.id !== shopId) return s;
    const nextProfile = s.profile ? { ...s.profile, shopName: trimmed } : undefined;
    return {
      ...s,
      name: trimmed,
      ...(nextProfile ? { profile: nextProfile } : {}),
    };
  });
  const updatedSettings =
    ledger.activeShopId === shopId && ledger.settings.profile
      ? {
          ...ledger.settings,
          profile: {
            ...ledger.settings.profile,
            shopName: trimmed,
          },
        }
      : ledger.settings;

  return {
    ...ledger,
    shops,
    settings: updatedSettings,
  };
}

/**
 * Updates the profile (phone, payment number, QR, etc.) of a shop.
 */
export function updateShopProfile(
  ledger: Ledger,
  shopId: string,
  profile: ProfileSettings
): Ledger {
  const shops = (ledger.shops ?? []).map(s => {
    if (s.id !== shopId) return s;
    return {
      ...s,
      profile: {
        ...(s.profile ?? {}),
        ...profile,
      },
    };
  });
  const updatedSettings =
    ledger.activeShopId === shopId
      ? {
          ...ledger.settings,
          profile: {
            ...(ledger.settings.profile ?? {}),
            ...profile,
          },
        }
      : ledger.settings;

  return {
    ...ledger,
    shops,
    settings: updatedSettings,
  };
}

/**
 * Deletes a shop and all associated customers and transactions.
 * Prevents deletion if it's the only remaining shop.
 */
export function deleteShop(ledger: Ledger, shopId: string): Ledger {
  const shops = ledger.shops ?? [];
  if (shops.length <= 1) {
    throw new Error('Cannot delete the only shop');
  }
  const remainingShops = shops.filter(s => s.id !== shopId);
  if (remainingShops.length === 0) {
    throw new Error('At least one shop must remain');
  }

  const primaryRemainingId = remainingShops[0].id;
  const nextActiveShopId =
    ledger.activeShopId === shopId ? primaryRemainingId : ledger.activeShopId;

  // Filter out customers and transactions belonging to deleted shop
  const remainingCustomers = (ledger.customers ?? []).filter(c => {
    const cShop = c.shopId || (shops[0]?.id === shopId ? shopId : primaryRemainingId);
    return cShop !== shopId;
  });
  const remainingCustIds = new Set(remainingCustomers.map(c => c.id));
  const remainingTransactions = (ledger.transactions ?? []).filter(t => {
    if (!remainingCustIds.has(t.customerId)) return false;
    const tShop = t.shopId || shopId;
    return tShop !== shopId;
  });

  return {
    ...ledger,
    shops: remainingShops,
    activeShopId: nextActiveShopId,
    customers: remainingCustomers,
    transactions: remainingTransactions,
  };
}

/**
 * Switches the active shop ID.
 */
export function switchActiveShop(ledger: Ledger, shopId: string): Ledger {
  const shops = ledger.shops ?? [];
  if (!shops.some(s => s.id === shopId)) {
    throw new Error('Shop not found');
  }
  const targetShop = shops.find(s => s.id === shopId);
  const updatedSettings = targetShop?.profile
    ? {
        ...ledger.settings,
        profile: {
          ...targetShop.profile,
        },
      }
    : ledger.settings;

  return {
    ...ledger,
    activeShopId: shopId,
    settings: updatedSettings,
  };
}
