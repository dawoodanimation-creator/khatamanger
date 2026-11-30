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
export function encodeLedger(ledger: Ledger): string {
  const backup: LedgerBackup = { schemaVersion: 3, exportedAt: new Date().toISOString(), ...ledger };
  return JSON.stringify(backup, null, 2);
}
export function decodeLedger(source: string): Ledger {
  if (new TextEncoder().encode(source).length > maxBackupBytes) throw new Error('Backup too large');
  const j = object(JSON.parse(source));
  if ((j.schemaVersion !== 1 && j.schemaVersion !== 2 && j.schemaVersion !== 3) || !Array.isArray(j.customers) || !Array.isArray(j.transactions)) {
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
      return {
        id: text(it, 'id', 100),
        name: text(it, 'name', 100),
        qty: it.qty ? text(it, 'qty', 50, true) : undefined,
        pricePaisa: typeof it.pricePaisa === 'number' && Number.isInteger(it.pricePaisa) && it.pricePaisa >= 0 && it.pricePaisa <= maxAmountPaisa ? it.pricePaisa : undefined,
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
  if ((j.schemaVersion === 2 || j.schemaVersion === 3) && j.expenses !== undefined) {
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
  if ((j.schemaVersion === 2 || j.schemaVersion === 3) && j.expenseCategories !== undefined) {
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
  if ((j.schemaVersion === 2 || j.schemaVersion === 3) && j.budgets !== undefined) {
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
  if ((j.schemaVersion === 2 || j.schemaVersion === 3) && j.customerCategories !== undefined) {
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
  };
}
