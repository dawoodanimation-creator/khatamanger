import {
  DEFAULT_SHOP_ID,
  maxAmountPaisa,
  maxBackupBytes,
  type AppSettings,
  type BillReminder,
  type CustomerCategoryConfig,
  type Ledger,
  type LedgerBackup,
  type ProfileSettings,
  type RecurringExpenseRule,
  type Shop,
} from '../models/ledger';
import type { Product, ProductUnit } from '../models/product';
import type { StockMovement, StockMovementReason } from '../models/stockMovement';
import type { Sale, SaleLine, SalePaymentMethod } from '../models/sale';
import type { Purchase, SupplierPayment } from '../models/purchase';
import type { Stocktake } from '../models/stocktake';
import type { PurchaseReturn } from '../models/purchaseReturn';
import { validPhone } from './phone';
import { validBackupDate } from './dates';
import type { Customer } from '../models/customer';
import type { LedgerTransaction } from '../models/transaction';
import type {
  CategoryBudget,
  Expense,
  ExpenseCategory,
  ExpenseCategoryIcon,
} from '../models/expense';
import { CATEGORY_ICON_CHOICES } from './expenseCategories';
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected object');
  return value as Record<string, unknown>;
}
function text(j: Record<string, unknown>, key: string, max: number, empty = false): string {
  const value = j[key];
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim())) throw new Error(`Invalid ${key}`);
  return value.trim();
}
function date(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid date');
  if (!validBackupDate(value)) throw new Error('Invalid date');
  return value;
}
export function encodeLedger(ledger: Ledger, photos?: Record<string, string>): string {
  const backup: LedgerBackup = {
    schemaVersion: 6,
    exportedAt: new Date().toISOString(),
    ...ledger,
    ...(photos && Object.keys(photos).length > 0 ? { photos } : {}),
  };
  return JSON.stringify(backup, null, 2);
}
export function decodeLedger(source: string): Ledger {
  if (new TextEncoder().encode(source).length > maxBackupBytes) throw new Error('Backup too large');
  const j = object(JSON.parse(source));
  if (
    (j.schemaVersion !== 1 &&
      j.schemaVersion !== 2 &&
      j.schemaVersion !== 3 &&
      j.schemaVersion !== 4 &&
      j.schemaVersion !== 5 &&
      j.schemaVersion !== 6) ||
    !Array.isArray(j.customers) ||
    !Array.isArray(j.transactions)
  ) {
    throw new Error('Unsupported backup');
  }
  const customers: Customer[] = j.customers.map(raw => {
    const c = object(raw);
    const phone = text(c, 'phone', 30);
    if (!validPhone(phone)) throw new Error('Invalid phone');
    const category = typeof c.category === 'string' && c.category.trim() ? text(c, 'category', 60) : undefined;
    const address = typeof c.address === 'string' && c.address.trim() ? text(c, 'address', 200) : undefined;
    let whatsappPhone: string | undefined;
    if (typeof c.whatsappPhone === 'string' && c.whatsappPhone.trim()) {
      whatsappPhone = text(c, 'whatsappPhone', 30);
      if (!validPhone(whatsappPhone)) throw new Error('Invalid whatsappPhone');
    }
    let creditLimitPaisa: number | undefined;
    if (c.creditLimitPaisa !== undefined) {
      if (typeof c.creditLimitPaisa !== 'number' || !Number.isInteger(c.creditLimitPaisa) || c.creditLimitPaisa <= 0 || c.creditLimitPaisa > maxAmountPaisa) {
        throw new Error('Invalid creditLimitPaisa');
      }
      creditLimitPaisa = c.creditLimitPaisa;
    }
    let defaultDueDays: number | undefined;
    if (c.defaultDueDays !== undefined) {
      if (typeof c.defaultDueDays !== 'number' || !Number.isInteger(c.defaultDueDays) || c.defaultDueDays < 1 || c.defaultDueDays > 3650) {
        throw new Error('Invalid defaultDueDays');
      }
      defaultDueDays = c.defaultDueDays;
    }
    const lastRemindedAt = typeof c.lastRemindedAt === 'string' && c.lastRemindedAt.trim() ? date(c.lastRemindedAt) : undefined;
    const shopId = typeof c.shopId === 'string' && c.shopId.trim() ? text(c, 'shopId', 100) : undefined;
    return {
      id: text(c, 'id', 100),
      name: text(c, 'name', 100),
      phone,
      note: text(c, 'note', 500, true),
      ...(category ? { category } : {}),
      ...(address ? { address } : {}),
      ...(whatsappPhone ? { whatsappPhone } : {}),
      ...(creditLimitPaisa !== undefined ? { creditLimitPaisa } : {}),
      ...(defaultDueDays !== undefined ? { defaultDueDays } : {}),
      ...(lastRemindedAt ? { lastRemindedAt } : {}),
      ...(shopId ? { shopId } : {}),
    };
  });
  const transactions: LedgerTransaction[] = j.transactions.map(raw => {
    const t = object(raw);
    if (typeof t.amountPaisa !== 'number' || !Number.isInteger(t.amountPaisa) || t.amountPaisa <= 0 || t.amountPaisa > maxAmountPaisa) throw new Error('Invalid transaction amount');
    if (t.kind !== 'credit' && t.kind !== 'payment') throw new Error('Invalid transaction kind');
    const items = Array.isArray(t.items) ? t.items.map(rawItem => {
      const it = object(rawItem);
      const prodId = typeof it.productId === 'string' && it.productId.trim() ? text(it, 'productId', 100) : undefined;
      const unit = typeof it.unit === 'string' && it.unit.trim() ? text(it, 'unit', 30) : undefined;
      return {
        id: text(it, 'id', 100),
        name: text(it, 'name', 100),
        qty: it.qty !== undefined ? (typeof it.qty === 'number' ? it.qty : text(it, 'qty', 50, true)) : undefined,
        pricePaisa: typeof it.pricePaisa === 'number' && Number.isInteger(it.pricePaisa) && it.pricePaisa >= 0 && it.pricePaisa <= maxAmountPaisa ? it.pricePaisa : undefined,
        ...(prodId ? { productId: prodId } : {}),
        ...(unit ? { unit } : {}),
      };
    }) : undefined;
    const dueDate = t.dueDate && typeof t.dueDate === 'string' ? date(t.dueDate) : undefined;
    const category = typeof t.category === 'string' && t.category.trim() ? text(t, 'category', 60) : undefined;
    const paymentMethod = typeof t.paymentMethod === 'string' && t.paymentMethod.trim() ? text(t, 'paymentMethod', 40) : undefined;
    const shopId = typeof t.shopId === 'string' && t.shopId.trim() ? text(t, 'shopId', 100) : undefined;
    return {
      id: text(t, 'id', 100), customerId: text(t, 'customerId', 100), kind: t.kind,
      amountPaisa: t.amountPaisa, date: date(t.date), createdAt: date(t.createdAt), note: text(t, 'note', 500, true),
      ...(items && items.length ? { items } : {}),
      ...(dueDate ? { dueDate } : {}),
      ...(category ? { category } : {}),
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(shopId ? { shopId } : {}),
    };
  });
  const ids = new Set(customers.map(c => c.id));
  if (ids.size !== customers.length || new Set(transactions.map(t => t.id)).size !== transactions.length || transactions.some(t => !ids.has(t.customerId))) throw new Error('Duplicate IDs or orphan transaction');
  const settings = object(j.settings);
  if ((settings.language !== 'en' && settings.language !== 'ur') || typeof settings.darkMode !== 'boolean') throw new Error('Invalid settings');
  const appSettings: AppSettings = {
    language: settings.language,
    darkMode: settings.darkMode,
  };
  if (typeof settings.hideBalances === 'boolean' && settings.hideBalances) appSettings.hideBalances = true;
  if (settings.tax && typeof settings.tax === 'object' && !Array.isArray(settings.tax)) {
    const t = object(settings.tax);
    const rate = typeof t.ratePct === 'number' && Number.isFinite(t.ratePct) ? Math.min(100, Math.max(0, t.ratePct)) : 0;
    appSettings.tax = {
      enabled: t.enabled === true && rate > 0,
      ratePct: rate,
      mode: t.mode === 'inclusive' ? 'inclusive' : 'exclusive',
      ...(typeof t.registrationNo === 'string' && t.registrationNo.trim() ? { registrationNo: t.registrationNo.trim().slice(0, 40) } : {}),
    };
  }
  if (typeof settings.pin === 'string' && /^\d{4}$/.test(settings.pin)) appSettings.pin = settings.pin;
  if (typeof settings.onboarded === 'boolean') appSettings.onboarded = settings.onboarded;
  if (settings.useMode === 'khata' || settings.useMode === 'expenses' || settings.useMode === 'both') {
    appSettings.useMode = settings.useMode;
  }
  if (Array.isArray(settings.shopTypes)) {
    appSettings.shopTypes = settings.shopTypes.filter(
      (s): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= 60
    );
  }
  if (Array.isArray(settings.customShopTypes)) {
    appSettings.customShopTypes = settings.customShopTypes.filter(
      (s): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= 60
    );
  }
  if (settings.profile && typeof settings.profile === 'object' && !Array.isArray(settings.profile)) {
    const p = object(settings.profile);
    const profile: ProfileSettings = {};
    if (typeof p.shopName === 'string' && p.shopName.trim()) profile.shopName = text(p, 'shopName', 100);
    if (typeof p.ownerName === 'string' && p.ownerName.trim()) profile.ownerName = text(p, 'ownerName', 100);
    if (typeof p.phone === 'string' && p.phone.trim()) {
      const ph = text(p, 'phone', 30);
      if (validPhone(ph)) profile.phone = ph;
    }
    if (typeof p.paymentNumber === 'string' && p.paymentNumber.trim()) {
      const pay = text(p, 'paymentNumber', 30);
      if (validPhone(pay)) profile.paymentNumber = pay;
    }
    if (
      typeof p.paymentQrDataUrl === 'string' &&
      p.paymentQrDataUrl.length <= 280000 &&
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.paymentQrDataUrl)
    ) {
      profile.paymentQrDataUrl = p.paymentQrDataUrl;
    }
    if (Object.keys(profile).length > 0) appSettings.profile = profile;
  }

  const expenses: Expense[] = [];
  if ((j.schemaVersion === 2 || j.schemaVersion === 3 || j.schemaVersion === 4 || j.schemaVersion === 5 || j.schemaVersion === 6) && j.expenses !== undefined) {
    if (!Array.isArray(j.expenses)) throw new Error('Invalid expenses');
    const seenExpIds = new Set<string>();
    for (const rawExp of j.expenses) {
      const e = object(rawExp);
      const id = text(e, 'id', 100);
      if (seenExpIds.has(id)) throw new Error('Duplicate expense ID');
      seenExpIds.add(id);
      if (e.kind !== 'expense' && e.kind !== 'income') throw new Error('Invalid expense kind');
      if (typeof e.amountPaisa !== 'number' || !Number.isInteger(e.amountPaisa) || e.amountPaisa <= 0 || e.amountPaisa > maxAmountPaisa) {
        throw new Error('Invalid expense amount');
      }
      const paymentMethod = typeof e.paymentMethod === 'string' && e.paymentMethod.trim()
        ? text(e, 'paymentMethod', 40)
        : undefined;
      const ruleId = typeof e.ruleId === 'string' && e.ruleId.trim() ? text(e, 'ruleId', 100) : undefined;
      const billId = typeof e.billId === 'string' && e.billId.trim() ? text(e, 'billId', 100) : undefined;
      expenses.push({
        id,
        kind: e.kind,
        amountPaisa: e.amountPaisa,
        categoryId: text(e, 'categoryId', 60),
        date: date(e.date),
        createdAt: date(e.createdAt),
        note: text(e, 'note', 500, true),
        ...(paymentMethod ? { paymentMethod } : {}),
        ...(ruleId ? { ruleId } : {}),
        ...(billId ? { billId } : {}),
      });
    }
  }

  const iconSet = new Set<string>(CATEGORY_ICON_CHOICES);
  const expenseCategories: ExpenseCategory[] = [];
  if ((j.schemaVersion === 2 || j.schemaVersion === 3 || j.schemaVersion === 4 || j.schemaVersion === 5 || j.schemaVersion === 6) && j.expenseCategories !== undefined) {
    if (!Array.isArray(j.expenseCategories)) throw new Error('Invalid expenseCategories');
    for (const rawCat of j.expenseCategories) {
      const c = object(rawCat);
      const iconVal = typeof c.icon === 'string' && iconSet.has(c.icon)
        ? (c.icon as ExpenseCategoryIcon)
        : 'circle-dot';
      if (c.kind !== 'expense' && c.kind !== 'income') throw new Error('Invalid category kind');
      expenseCategories.push({
        id: text(c, 'id', 60),
        nameEn: text(c, 'nameEn', 80),
        nameUr: text(c, 'nameUr', 80, true),
        kind: c.kind,
        icon: iconVal,
        color: typeof c.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : '#475569',
        hidden: typeof c.hidden === 'boolean' ? c.hidden : false,
        order: typeof c.order === 'number' && Number.isFinite(c.order) ? c.order : 0,
        isDefault: typeof c.isDefault === 'boolean' ? c.isDefault : false,
      });
    }
  }

  const budgets: CategoryBudget[] = [];
  if ((j.schemaVersion === 2 || j.schemaVersion === 3 || j.schemaVersion === 4 || j.schemaVersion === 5 || j.schemaVersion === 6) && j.budgets !== undefined) {
    if (!Array.isArray(j.budgets)) throw new Error('Invalid budgets');
    for (const rawB of j.budgets) {
      const b = object(rawB);
      if (typeof b.limitPaisa !== 'number' || !Number.isInteger(b.limitPaisa) || b.limitPaisa <= 0 || b.limitPaisa > maxAmountPaisa) {
        throw new Error('Invalid budget limit');
      }
      budgets.push({ categoryId: text(b, 'categoryId', 60), limitPaisa: b.limitPaisa });
    }
  }

  const customerCategories: CustomerCategoryConfig[] = [];
  if ((j.schemaVersion === 2 || j.schemaVersion === 3 || j.schemaVersion === 4 || j.schemaVersion === 5 || j.schemaVersion === 6) && j.customerCategories !== undefined) {
    if (!Array.isArray(j.customerCategories)) throw new Error('Invalid customerCategories');
    for (const rawCc of j.customerCategories) {
      const cc = object(rawCc);
      customerCategories.push({
        id: text(cc, 'id', 60),
        nameEn: text(cc, 'nameEn', 60),
        nameUr: text(cc, 'nameUr', 60, true),
        hidden: typeof cc.hidden === 'boolean' ? cc.hidden : false,
      });
    }
  }

  const shops: Shop[] = [];
  if (Array.isArray(j.shops)) {
    for (const rawShop of j.shops) {
      const s = object(rawShop);
      const shopProfile: ProfileSettings = {};
      if (s.profile && typeof s.profile === 'object' && !Array.isArray(s.profile)) {
        const p = object(s.profile);
        if (typeof p.shopName === 'string' && p.shopName.trim()) shopProfile.shopName = text(p, 'shopName', 100);
        if (typeof p.ownerName === 'string' && p.ownerName.trim()) shopProfile.ownerName = text(p, 'ownerName', 100);
        if (typeof p.phone === 'string' && p.phone.trim()) {
          const ph = text(p, 'phone', 30);
          if (validPhone(ph)) shopProfile.phone = ph;
        }
        if (typeof p.paymentNumber === 'string' && p.paymentNumber.trim()) {
          const pay = text(p, 'paymentNumber', 30);
          if (validPhone(pay)) shopProfile.paymentNumber = pay;
        }
        if (
          typeof p.paymentQrDataUrl === 'string' &&
          p.paymentQrDataUrl.length <= 280000 &&
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.paymentQrDataUrl)
        ) {
          shopProfile.paymentQrDataUrl = p.paymentQrDataUrl;
        }
      }
      shops.push({
        id: text(s, 'id', 100),
        name: text(s, 'name', 100),
        createdAt: date(s.createdAt),
        ...(Object.keys(shopProfile).length > 0 ? { profile: shopProfile } : {}),
      });
    }
  }
  if (shops.length === 0) {
    shops.push({
      id: DEFAULT_SHOP_ID,
      name: appSettings.profile?.shopName || 'My Shop',
      ...(appSettings.profile ? { profile: { ...appSettings.profile } } : {}),
      createdAt: new Date().toISOString(),
    });
  }

  let activeShopId =
    typeof j.activeShopId === 'string' && j.activeShopId.trim()
      ? text(j, 'activeShopId', 100)
      : undefined;
  if (!activeShopId || !shops.some(s => s.id === activeShopId)) {
    activeShopId = shops[0].id;
  }

  const recurringRules: RecurringExpenseRule[] = [];
  if (Array.isArray(j.recurringRules)) {
    for (const rawR of j.recurringRules) {
      const r = object(rawR);
      if (r.kind !== 'expense' && r.kind !== 'income') throw new Error('Invalid recurring rule kind');
      if (r.frequency !== 'daily' && r.frequency !== 'weekly' && r.frequency !== 'monthly') {
        throw new Error('Invalid recurring rule frequency');
      }
      if (typeof r.amountPaisa !== 'number' || !Number.isInteger(r.amountPaisa) || r.amountPaisa <= 0 || r.amountPaisa > maxAmountPaisa) {
        throw new Error('Invalid recurring rule amount');
      }
      const title = typeof r.title === 'string' && r.title.trim() ? text(r, 'title', 100) : undefined;
      const endDate = typeof r.endDate === 'string' && r.endDate.trim() ? date(r.endDate) : undefined;
      const paymentMethod = typeof r.paymentMethod === 'string' && r.paymentMethod.trim() ? text(r, 'paymentMethod', 40) : undefined;
      const note = typeof r.note === 'string' ? text(r, 'note', 500, true) : undefined;
      recurringRules.push({
        id: text(r, 'id', 100),
        amountPaisa: r.amountPaisa,
        categoryId: text(r, 'categoryId', 60),
        kind: r.kind,
        frequency: r.frequency,
        startDate: date(r.startDate),
        createdAt: date(r.createdAt),
        ...(title ? { title } : {}),
        ...(endDate ? { endDate } : {}),
        ...(paymentMethod ? { paymentMethod } : {}),
        ...(note !== undefined ? { note } : {}),
        ...(typeof r.paused === 'boolean' ? { paused: r.paused } : {}),
      });
    }
  }

  const bills: BillReminder[] = [];
  if (Array.isArray(j.bills)) {
    for (const rawB of j.bills) {
      const b = object(rawB);
      if (b.repeat !== 'monthly' && b.repeat !== 'once') throw new Error('Invalid bill repeat');
      let amountPaisa: number | undefined;
      if (b.amountPaisa !== undefined) {
        if (typeof b.amountPaisa !== 'number' || !Number.isInteger(b.amountPaisa) || b.amountPaisa <= 0 || b.amountPaisa > maxAmountPaisa) {
          throw new Error('Invalid bill amount');
        }
        amountPaisa = b.amountPaisa;
      }
      const paymentMethod = typeof b.paymentMethod === 'string' && b.paymentMethod.trim() ? text(b, 'paymentMethod', 40) : undefined;
      const lastPaidDate = typeof b.lastPaidDate === 'string' && b.lastPaidDate.trim() ? date(b.lastPaidDate) : undefined;
      bills.push({
        id: text(b, 'id', 100),
        title: text(b, 'title', 100),
        dueDayOrDate: text(b, 'dueDayOrDate', 40),
        repeat: b.repeat,
        categoryId: text(b, 'categoryId', 60),
        createdAt: date(b.createdAt),
        ...(amountPaisa !== undefined ? { amountPaisa } : {}),
        ...(paymentMethod ? { paymentMethod } : {}),
        ...(lastPaidDate ? { lastPaidDate } : {}),
      });
    }
  }

  const products: Product[] = [];
  if (Array.isArray(j.products)) {
    const seenProductIds = new Set<string>();
    const seenBarcodesByShop = new Map<string, Set<string>>();

    for (const rawP of j.products) {
      const p = object(rawP);
      const id = text(p, 'id', 100);
      if (seenProductIds.has(id)) throw new Error('Duplicate product ID');
      seenProductIds.add(id);

      const shopId = typeof p.shopId === 'string' && p.shopId.trim() ? text(p, 'shopId', 100) : activeShopId || DEFAULT_SHOP_ID;
      const barcode = typeof p.barcode === 'string' && p.barcode.trim() ? text(p, 'barcode', 100) : undefined;

      if (barcode) {
        let shopBarcodes = seenBarcodesByShop.get(shopId);
        if (!shopBarcodes) {
          shopBarcodes = new Set<string>();
          seenBarcodesByShop.set(shopId, shopBarcodes);
        }
        if (shopBarcodes.has(barcode)) {
          throw new Error(`Duplicate barcode in shop: ${barcode}`);
        }
        shopBarcodes.add(barcode);
      }

      const rawUnit = typeof p.unit === 'string' ? p.unit : 'pcs';
      const validUnit = ['pcs', 'kg', 'g', 'litre', 'dozen', 'packet'].includes(rawUnit) ? rawUnit : 'pcs';

      const costPricePaisa = typeof p.costPricePaisa === 'number' && Number.isInteger(p.costPricePaisa) && p.costPricePaisa >= 0 && p.costPricePaisa <= maxAmountPaisa
        ? p.costPricePaisa
        : 0;
      const salePricePaisa = typeof p.salePricePaisa === 'number' && Number.isInteger(p.salePricePaisa) && p.salePricePaisa >= 0 && p.salePricePaisa <= maxAmountPaisa
        ? p.salePricePaisa
        : 0;

      const lowStockLevel = typeof p.lowStockLevel === 'number' && p.lowStockLevel >= 0 ? p.lowStockLevel : 5;
      const stockQty = typeof p.stockQty === 'number' ? p.stockQty : 0;
      const sku = typeof p.sku === 'string' && p.sku.trim() ? text(p, 'sku', 100) : undefined;
      const category = typeof p.category === 'string' && p.category.trim() ? text(p, 'category', 100) : undefined;
      const photoId = typeof p.photoId === 'string' && p.photoId.trim() ? text(p, 'photoId', 100) : undefined;
      const note = typeof p.note === 'string' ? text(p, 'note', 500, true) : undefined;

      products.push({
        id,
        shopId,
        name: text(p, 'name', 100),
        unit: validUnit as ProductUnit,
        costPricePaisa,
        salePricePaisa,
        lowStockLevel,
        stockQty,
        createdAt: typeof p.createdAt === 'string' ? date(p.createdAt) : new Date().toISOString(),
        updatedAt: typeof p.updatedAt === 'string' ? date(p.updatedAt) : new Date().toISOString(),
        ...(typeof p.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.expiryDate) && validBackupDate(p.expiryDate) ? { expiryDate: p.expiryDate } : {}),
        ...(barcode ? { barcode } : {}),
        ...(sku ? { sku } : {}),
        ...(category ? { category } : {}),
        ...(photoId ? { photoId } : {}),
        ...(note !== undefined ? { note } : {}),
      });
    }
  }

  const stockMovements: StockMovement[] = [];
  if (Array.isArray(j.stockMovements)) {
    const seenMovementIds = new Set<string>();
    for (const rawM of j.stockMovements) {
      const m = object(rawM);
      const id = text(m, 'id', 100);
      if (seenMovementIds.has(id)) throw new Error('Duplicate movement ID');
      seenMovementIds.add(id);

      const reason = text(m, 'reason', 30);
      if (
        ![
          'purchase',
          'sale',
          'adjustment',
          'opening',
          'return',
          'damaged',
          'expired',
          'own_use',
          'returned_to_supplier',
          'lost',
          'other',
          'found',
        ].includes(reason)
      ) {
        throw new Error('Invalid movement reason');
      }

      const shopId = typeof m.shopId === 'string' && m.shopId.trim() ? text(m, 'shopId', 100) : activeShopId || DEFAULT_SHOP_ID;
      const refId = typeof m.refId === 'string' && m.refId.trim() ? text(m, 'refId', 100) : undefined;
      const note = typeof m.note === 'string' ? text(m, 'note', 500, true) : undefined;
      const qty = typeof m.qty === 'number' ? m.qty : parseFloat(String(m.qty)) || 0;

      stockMovements.push({
        id,
        productId: text(m, 'productId', 100),
        shopId,
        qty,
        reason: reason as StockMovementReason,
        date: date(m.date),
        createdAt: typeof m.createdAt === 'string' ? date(m.createdAt) : new Date().toISOString(),
        ...(refId ? { refId } : {}),
        ...(note !== undefined ? { note } : {}),
        ...Object.fromEntries(
          (['unitCostPaisa', 'costBeforePaisa', 'costAfterPaisa', 'priceBeforePaisa', 'priceAfterPaisa'] as const)
            .filter(k => typeof m[k] === 'number' && Number.isFinite(m[k] as number) && (m[k] as number) >= 0)
            .map(k => [k, m[k]])
        ),
      });
    }
  }

  const stocktakes: Stocktake[] = [];
  if (Array.isArray(j.stocktakes)) {
    for (const raw of j.stocktakes.slice(0, 2000)) {
      const s = object(raw);
      const lines = (Array.isArray(s.lines) ? s.lines : []).slice(0, 5000).map(rl => {
        const l = object(rl);
        const num = (k: string) => (typeof l[k] === 'number' && Number.isFinite(l[k] as number) ? (l[k] as number) : 0);
        return {
          productId: text(l, 'productId', 100),
          name: text(l, 'name', 200, true),
          ...(typeof l.unit === 'string' ? { unit: l.unit.slice(0, 20) } : {}),
          systemQty: num('systemQty'),
          countedQty: Math.max(0, num('countedQty')),
          unitCostPaisa: Math.max(0, num('unitCostPaisa')),
        };
      });
      stocktakes.push({
        id: text(s, 'id', 100),
        shopId: typeof s.shopId === 'string' && s.shopId.trim() ? text(s, 'shopId', 100) : activeShopId || DEFAULT_SHOP_ID,
        date: date(s.date),
        createdAt: typeof s.createdAt === 'string' ? date(s.createdAt) : new Date().toISOString(),
        ...(typeof s.note === 'string' && s.note.trim() ? { note: text(s, 'note', 500) } : {}),
        lines,
        ...(typeof s.reversedAt === 'string' && s.reversedAt.trim() ? { reversedAt: date(s.reversedAt) } : {}),
      });
    }
  }

  const purchaseReturns: PurchaseReturn[] = [];
  if (Array.isArray(j.purchaseReturns)) {
    for (const raw of j.purchaseReturns.slice(0, 5000)) {
      const r = object(raw);
      const n = (o: Record<string, unknown>, k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k] as number) && (o[k] as number) >= 0 ? (o[k] as number) : 0);
      purchaseReturns.push({
        id: text(r, 'id', 100),
        shopId: typeof r.shopId === 'string' && r.shopId.trim() ? text(r, 'shopId', 100) : activeShopId || DEFAULT_SHOP_ID,
        date: date(r.date),
        createdAt: typeof r.createdAt === 'string' ? date(r.createdAt) : new Date().toISOString(),
        supplierName: text(r, 'supplierName', 120),
        lines: (Array.isArray(r.lines) ? r.lines : []).slice(0, 500).map(rl => {
          const l = object(rl);
          return {
            productId: text(l, 'productId', 100),
            name: text(l, 'name', 200, true),
            ...(typeof l.unit === 'string' ? { unit: l.unit.slice(0, 20) } : {}),
            qty: n(l, 'qty'),
            unitCostPaisa: n(l, 'unitCostPaisa'),
            lineTotalPaisa: n(l, 'lineTotalPaisa'),
          };
        }),
        totalPaisa: n(r, 'totalPaisa'),
        appliedToPayablePaisa: n(r, 'appliedToPayablePaisa'),
        cashRefundPaisa: n(r, 'cashRefundPaisa'),
        ...(typeof r.note === 'string' && r.note.trim() ? { note: text(r, 'note', 500) } : {}),
        ...(typeof r.reversedAt === 'string' && r.reversedAt.trim() ? { reversedAt: date(r.reversedAt) } : {}),
      });
    }
  }

  const sales: Sale[] = [];
  if (Array.isArray(j.sales)) {
    const seenSaleIds = new Set<string>();
    for (const rawS of j.sales) {
      const s = object(rawS);
      const id = text(s, 'id', 100);
      if (seenSaleIds.has(id)) throw new Error('Duplicate sale ID');
      seenSaleIds.add(id);

      const shopId = typeof s.shopId === 'string' && s.shopId.trim() ? text(s, 'shopId', 100) : activeShopId || DEFAULT_SHOP_ID;
      const paymentMethod = text(s, 'paymentMethod', 20);
      if (!['cash', 'jazzcash', 'easypaisa', 'bank', 'khata', 'partial'].includes(paymentMethod)) {
        throw new Error('Invalid sale paymentMethod');
      }
      if (!Array.isArray(s.lines)) throw new Error('Invalid sale lines');
      const lines: SaleLine[] = s.lines.map(rawLine => {
        const l = object(rawLine);
        return {
          id: text(l, 'id', 100),
          ...(typeof l.productId === 'string' && l.productId.trim() ? { productId: text(l, 'productId', 100) } : {}),
          name: text(l, 'name', 100),
          ...(typeof l.unit === 'string' && l.unit.trim() ? { unit: text(l, 'unit', 30) } : {}),
          qty: typeof l.qty === 'number' ? l.qty : parseFloat(String(l.qty)) || 0,
          unitPricePaisa: typeof l.unitPricePaisa === 'number' ? l.unitPricePaisa : 0,
          unitCostPaisa: typeof l.unitCostPaisa === 'number' ? l.unitCostPaisa : 0,
          discountPaisa: typeof l.discountPaisa === 'number' ? l.discountPaisa : 0,
          lineTotalPaisa: typeof l.lineTotalPaisa === 'number' ? l.lineTotalPaisa : 0,
        };
      });

      const createdAt = typeof s.createdAt === 'string' ? date(s.createdAt) : new Date().toISOString();
      const updatedAt = typeof s.updatedAt === 'string' ? date(s.updatedAt) : createdAt;

      sales.push({
        id,
        shopId,
        date: date(s.date),
        createdAt,
        updatedAt,
        ...(typeof s.deletedAt === 'string' && s.deletedAt.trim() ? { deletedAt: date(s.deletedAt) } : {}),
        lines,
        subtotalPaisa: typeof s.subtotalPaisa === 'number' ? s.subtotalPaisa : 0,
        discountPaisa: typeof s.discountPaisa === 'number' ? s.discountPaisa : 0,
        totalPaisa: typeof s.totalPaisa === 'number' ? s.totalPaisa : 0,
        paidPaisa: typeof s.paidPaisa === 'number' ? s.paidPaisa : 0,
        khataPaisa: typeof s.khataPaisa === 'number' ? s.khataPaisa : 0,
        paymentMethod: paymentMethod as SalePaymentMethod,
        ...(typeof s.customerId === 'string' && s.customerId.trim() ? { customerId: text(s, 'customerId', 100) } : {}),
        ...(typeof s.transactionId === 'string' && s.transactionId.trim() ? { transactionId: text(s, 'transactionId', 100) } : {}),
        ...(typeof s.note === 'string' ? { note: text(s, 'note', 500, true) } : {}),
        ...(typeof s.voidedAt === 'string' && s.voidedAt.trim() ? { voidedAt: date(s.voidedAt) } : {}),
        ...(typeof s.voidReason === 'string' && s.voidReason.trim() ? { voidReason: text(s, 'voidReason', 200) } : {}),
        ...(typeof s.invoiceNumber === 'string' && s.invoiceNumber.trim() ? { invoiceNumber: text(s, 'invoiceNumber', 60) } : {}),
        ...(typeof s.taxPaisa === 'number' && Number.isFinite(s.taxPaisa) && s.taxPaisa >= 0 ? { taxPaisa: s.taxPaisa } : {}),
        ...(typeof s.taxRatePct === 'number' && Number.isFinite(s.taxRatePct) && s.taxRatePct >= 0 && s.taxRatePct <= 100 ? { taxRatePct: s.taxRatePct } : {}),
        ...(s.taxMode === 'inclusive' || s.taxMode === 'exclusive' ? { taxMode: s.taxMode } : {}),
        ...(typeof s.returnedAt === 'string' && s.returnedAt.trim() ? { returnedAt: date(s.returnedAt) } : {}),
        ...(typeof s.returnReason === 'string' && s.returnReason.trim() ? { returnReason: text(s, 'returnReason', 200) } : {}),
        ...(typeof s.returnRestock === 'boolean' ? { returnRestock: s.returnRestock } : {}),
        ...(s.returnRefundMethod === 'cash' || s.returnRefundMethod === 'khata' ? { returnRefundMethod: s.returnRefundMethod } : {}),
        ...(typeof s.returnCreditNoteNumber === 'string' && s.returnCreditNoteNumber.trim() ? { returnCreditNoteNumber: text(s, 'returnCreditNoteNumber', 60) } : {}),
        ...(typeof s.returnAmountPaisa === 'number' && Number.isFinite(s.returnAmountPaisa) && s.returnAmountPaisa >= 0 ? { returnAmountPaisa: s.returnAmountPaisa } : {}),
        ...(Array.isArray(s.returns) && s.returns.length > 0
          ? {
              returns: s.returns.slice(0, 200).map(rr => {
                const r = object(rr);
                const n = (o: Record<string, unknown>, k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k] as number) && (o[k] as number) >= 0 ? (o[k] as number) : 0);
                return {
                  id: text(r, 'id', 100),
                  date: date(r.date),
                  createdAt: typeof r.createdAt === 'string' ? date(r.createdAt) : createdAt,
                  creditNoteNumber: text(r, 'creditNoteNumber', 60),
                  ...(typeof r.reason === 'string' && r.reason.trim() ? { reason: text(r, 'reason', 200) } : {}),
                  restock: r.restock === true,
                  refundMethod: r.refundMethod === 'khata' ? ('khata' as const) : ('cash' as const),
                  amountPaisa: n(r, 'amountPaisa'),
                  ...(n(r, 'taxPaisa') > 0 ? { taxPaisa: n(r, 'taxPaisa') } : {}),
                  khataCancelledPaisa: n(r, 'khataCancelledPaisa'),
                  lines: (Array.isArray(r.lines) ? r.lines : []).slice(0, 500).map(rl => {
                    const l = object(rl);
                    return {
                      lineId: text(l, 'lineId', 100),
                      ...(typeof l.productId === 'string' && l.productId.trim() ? { productId: text(l, 'productId', 100) } : {}),
                      name: text(l, 'name', 200, true),
                      qty: n(l, 'qty'),
                      unitCostPaisa: n(l, 'unitCostPaisa'),
                      amountPaisa: n(l, 'amountPaisa'),
                    };
                  }),
                };
              }),
            }
          : {}),
      });
    }
  }

  const purchases: Purchase[] = Array.isArray(j.purchases) ? (j.purchases as Purchase[]) : [];
  const supplierPayments: SupplierPayment[] = Array.isArray(j.supplierPayments)
    ? (j.supplierPayments as SupplierPayment[])
    : [];

  return {
    customers,
    transactions,
    settings: appSettings,
    expenses,
    expenseCategories,
    ...(customerCategories.length > 0 ? { customerCategories } : {}),
    budgets,
    shops,
    activeShopId,
    recurringRules,
    bills,
    products,
    stockMovements,
    sales,
    purchases,
    supplierPayments,
    ...(stocktakes.length > 0 ? { stocktakes } : {}),
    ...(purchaseReturns.length > 0 ? { purchaseReturns } : {}),
    ...(j.isDemo === true ? { isDemo: true } : {}),
    ...(typeof j.demoLoadedAt === 'string' && j.demoLoadedAt
      ? { demoLoadedAt: j.demoLoadedAt }
      : {}),
  };
}

export function decodeLedgerWithPhotos(source: string): {
  ledger: Ledger;
  photos?: Record<string, string>;
} {
  const ledger = decodeLedger(source);
  try {
    const raw = JSON.parse(source);
    if (raw && typeof raw === 'object' && raw.photos && typeof raw.photos === 'object') {
      return { ledger, photos: raw.photos as Record<string, string> };
    }
  } catch {}
  return { ledger };
}
