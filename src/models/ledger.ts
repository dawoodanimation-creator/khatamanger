import type { Customer } from './customer';
import type { LedgerTransaction } from './transaction';
import type { CategoryBudget, Expense, ExpenseCategory } from './expense';
import type { Product } from './product';
import type { StockMovement } from './stockMovement';
import type { Sale } from './sale';
import type { Purchase, SupplierPayment } from './purchase';
import type { Account, JournalEntry, JournalLine } from './journal';

export type Language = 'en' | 'ur';
export type UseMode = 'khata' | 'expenses' | 'both';

export interface ProfileSettings {
  shopName?: string;
  ownerName?: string;
  phone?: string;
  paymentNumber?: string;
  paymentQrDataUrl?: string;
}

export interface CustomerCategoryConfig {
  id: string;
  nameEn: string;
  nameUr: string;
  hidden?: boolean;
}

export interface Shop {
  id: string;
  name: string;
  profile?: ProfileSettings;
  createdAt: string;
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly';

export interface RecurringExpenseRule {
  id: string;
  title?: string;
  amountPaisa: number;
  categoryId: string;
  kind: 'expense' | 'income';
  frequency: RecurringFrequency;
  startDate: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  paymentMethod?: string;
  note?: string;
  paused?: boolean;
  createdAt: string;
}

export type BillRepeat = 'monthly' | 'once';

export interface BillReminder {
  id: string;
  title: string;
  amountPaisa?: number;
  dueDayOrDate: string; // e.g. "15" (day of month) or "2026-12-05" (ISO date)
  repeat: BillRepeat;
  categoryId: string;
  paymentMethod?: string;
  lastPaidDate?: string; // YYYY-MM-DD
  createdAt: string;
}

/** Sales tax (GST) applied to new bills. Off by default; older bills keep the tax they were made with. */
export interface TaxSettings {
  enabled: boolean;
  /** percent, e.g. 18 */
  ratePct: number;
  /** exclusive: tax is added on top of the price; inclusive: the price already contains it */
  mode: 'exclusive' | 'inclusive';
  /** printed on the invoice, e.g. NTN/STRN */
  registrationNo?: string;
}

export interface AppSettings {
  language: Language;
  tax?: TaxSettings;
  darkMode: boolean;
  hideBalances?: boolean;
  pin?: string;
  profile?: ProfileSettings;
  onboarded?: boolean;
  useMode?: UseMode;
  shopTypes?: string[];
  customShopTypes?: string[];
}

import type { Stocktake } from './stocktake';
import type { PurchaseReturn } from './purchaseReturn';

export interface Ledger {
  customers: Customer[];
  transactions: LedgerTransaction[];
  settings: AppSettings;
  expenses?: Expense[];
  expenseCategories?: ExpenseCategory[];
  customerCategories?: CustomerCategoryConfig[];
  budgets?: CategoryBudget[];
  shops?: Shop[];
  activeShopId?: string;
  recurringRules?: RecurringExpenseRule[];
  bills?: BillReminder[];
  products?: Product[];
  stockMovements?: StockMovement[];
  sales?: Sale[];
  purchases?: Purchase[];
  supplierPayments?: SupplierPayment[];
  stocktakes?: Stocktake[];
  purchaseReturns?: PurchaseReturn[];
  accounts?: Account[];
  journalEntries?: JournalEntry[];
  journalLines?: JournalLine[];
  isDemo?: boolean;
  demoLoadedAt?: string;
}

export interface LedgerBackup extends Ledger {
  schemaVersion: 5 | 6;
  exportedAt: string;
  photos?: Record<string, string>;
}

export const maxAmountPaisa = 999999999999;
export const maxBackupBytes = 20 * 1024 * 1024;
export const DEFAULT_SHOP_ID = 'shop_default';

export const emptyLedger = (): Ledger => ({
  customers: [],
  transactions: [],
  settings: { language: 'en', darkMode: false },
  expenses: [],
  expenseCategories: [],
  budgets: [],
  shops: [
    {
      id: DEFAULT_SHOP_ID,
      name: 'My Shop',
      createdAt: new Date().toISOString(),
    },
  ],
  activeShopId: DEFAULT_SHOP_ID,
  recurringRules: [],
  bills: [],
  products: [],
  stockMovements: [],
  sales: [],
  purchases: [],
  supplierPayments: [],
});
