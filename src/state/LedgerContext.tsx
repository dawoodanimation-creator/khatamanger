import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DEFAULT_SHOP_ID,
  emptyLedger,
  type AppSettings,
  type BillReminder,
  type CustomerCategoryConfig,
  type Ledger,
  type RecurringExpenseRule,
  type Shop,
} from '../models/ledger';
import type { Customer } from '../models/customer';
import type { LedgerTransaction } from '../models/transaction';
import type { CategoryBudget, Expense, ExpenseCategory } from '../models/expense';
import {
  CommitConflict,
  LockUnavailable,
  decodeStored,
  serializedWrite,
  STORAGE_KEY,
  V3_LOAD_CONFIRMED_KEY,
  writeLedger,
  getStorageAdapter,
  LocalStorageStorageAdapter,
  migrateLocalStorageToIndexedDB,
  IDB_MIGRATED_KEY,
  IDB_LOAD_CONFIRMED_KEY,
  STORAGE_KEY_PRE_IDB,
} from './storage';
import { encodeLedger } from '../utils/backup';
import { migrateLedgerToV5 } from '../utils/migrationV5';
import type { TranslationKey } from '../i18n';
import { balanceFor } from '../utils/balance';
import { likelyDuplicates } from '../utils/customerIdentity';
import { generateMissedRecurringExpenses } from '../utils/recurringExpenses';
import { summarizeBills } from '../utils/bills';
import type { Product } from '../models/product';
import type { StockMovement } from '../models/stockMovement';
import * as mutations from './mutations';

export interface LedgerState {
  writeError: () => TranslationKey;
  ledger: Ledger;
  isHydrated: boolean;
  revision: string | null;
  loadError: boolean;
  storageError: TranslationKey | null;
  storageType: 'indexeddb' | 'localstorage' | 'memory';
  storageFallbackWarning: boolean;
  storageUsageBytes: number | null;
  isPersistentStorage: boolean;
  updateSettings: (settings: Partial<AppSettings>) => Promise<boolean>;
  saveCustomer: (customer: Customer, expected?: Customer, duplicateIds?: string[]) => Promise<boolean>;
  deleteCustomer: (id: string, expected: Ledger) => Promise<boolean>;
  addTransaction: (transaction: LedgerTransaction, expected: Customer) => Promise<boolean>;
  deleteTransaction: (id: string, customerId: string) => Promise<boolean>;
  saveExpense: (expense: Expense) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  saveExpenseCategories: (categories: ExpenseCategory[]) => Promise<boolean>;
  saveCustomerCategories: (categories: CustomerCategoryConfig[]) => Promise<boolean>;
  saveBudgets: (budgets: CategoryBudget[]) => Promise<boolean>;
  saveShop: (shop: Shop) => Promise<boolean>;
  deleteShop: (shopId: string) => Promise<boolean>;
  switchActiveShop: (shopId: string) => Promise<boolean>;
  saveRecurringRule: (rule: RecurringExpenseRule) => Promise<boolean>;
  deleteRecurringRule: (ruleId: string, deletePastExpenses: boolean) => Promise<boolean>;
  saveBill: (bill: BillReminder) => Promise<boolean>;
  deleteBill: (billId: string) => Promise<boolean>;
  markBillPaid: (billId: string, paymentMethod?: string) => Promise<boolean>;
  saveProduct: (product: Product, initialStock?: number) => Promise<boolean>;
  deleteProduct: (productId: string) => Promise<boolean>;
  adjustStock: (adjustment: Omit<StockMovement, 'id' | 'createdAt'>) => Promise<boolean>;
  importProducts: (
    imported: {
      product: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'stockQty'>;
      initialStock: number;
      existingId?: string;
    }[]
  ) => Promise<boolean>;
  saveProductPhoto: (photoId: string, blob: Blob) => Promise<void>;
  getProductPhoto: (photoId: string) => Promise<Blob | null>;
  deleteProductPhoto: (photoId: string) => Promise<void>;
  getAllProductPhotos: () => Promise<Record<string, Blob>>;
  clearAllProductPhotos: () => Promise<void>;
  completeSale: (input: mutations.CompleteSaleInput) => Promise<boolean>;
  voidSale: (saleId: string, voidReason?: string) => Promise<boolean>;
  returnSale: (input: mutations.ReturnSaleInput) => Promise<boolean>;
  applyStockBatch: (input: mutations.StockEntryBatchInput) => Promise<boolean>;
  reverseStockBatch: (refId: string) => Promise<boolean>;
  returnSaleItems: (input: mutations.ReturnSaleItemsInput) => Promise<boolean>;
  completeStocktake: (input: mutations.CompleteStocktakeInput) => Promise<boolean>;
  recordPurchaseReturn: (input: mutations.RecordPurchaseReturnInput) => Promise<boolean>;
  recordPurchase: (input: mutations.RecordPurchaseInput) => Promise<boolean>;
  recordSupplierPayment: (input: mutations.RecordSupplierPaymentInput) => Promise<boolean>;
  restore: (ledger: Ledger, expected: string | null) => Promise<boolean>;
  replaceRecords: (ledger: Pick<Ledger, 'customers' | 'transactions'> & Partial<Ledger>, expected: string | null) => Promise<boolean>;
  keepDemoData: () => Promise<boolean>;
  clearDemoData: () => Promise<boolean>;
}

const LedgerContext = createContext<LedgerState | null>(null);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function snapshot() {
  let raw: string | null = null;
  try {
    raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return { ledger: decodeStored(raw), raw, loadError: false };
  } catch {
    return { ledger: emptyLedger(), raw, loadError: true };
  }
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(snapshot);
  const [isHydrated, setIsHydrated] = useState(
    () => snapshot().raw !== null || getStorageAdapter().name !== 'indexeddb'
  );
  const errorRef = useRef<TranslationKey>('saveNotCompleted');
  const [storageError, setStorageError] = useState<TranslationKey | null>(null);

  const [storageType, setStorageType] = useState<'indexeddb' | 'localstorage' | 'memory'>('indexeddb');
  const [storageFallbackWarning, setStorageFallbackWarning] = useState(false);
  const [storageUsageBytes, setStorageUsageBytes] = useState<number | null>(null);
  const [isPersistentStorage, setIsPersistentStorage] = useState(false);

  useEffect(() => {
    const refresh = () => setState(snapshot());
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);

    const adapter = getStorageAdapter();

    async function initStorage() {
      try {
        const available = await adapter.isAvailable();
        if (!available) {
          setStorageFallbackWarning(true);
          setStorageType('localstorage');
          return;
        }
        setStorageType(adapter.name);

        if (typeof localStorage !== 'undefined') {
          const rawLS = localStorage.getItem(STORAGE_KEY);
          const alreadyMigrated = localStorage.getItem(IDB_MIGRATED_KEY) === 'true';
          if (rawLS && !alreadyMigrated && adapter.name === 'indexeddb') {
            const res = await migrateLocalStorageToIndexedDB(adapter, new LocalStorageStorageAdapter());
            if (res.migrated && res.ledger) {
              setState({ ledger: res.ledger, raw: await adapter.getItem(STORAGE_KEY), loadError: false });
            } else if (res.error) {
              setStorageFallbackWarning(true);
            }
          } else if (alreadyMigrated && adapter.name === 'indexeddb') {
            if (localStorage.getItem(IDB_LOAD_CONFIRMED_KEY) === 'true') {
              try {
                localStorage.removeItem(STORAGE_KEY_PRE_IDB);
              } catch {}
            }
            localStorage.setItem(IDB_LOAD_CONFIRMED_KEY, 'true');
          }
        }

        const idbRaw = await adapter.getItem(STORAGE_KEY);
        if (idbRaw) {
          try {
            const loaded = decodeStored(idbRaw);
            setState({ ledger: loaded, raw: idbRaw, loadError: false });
          } catch {}
        }

        if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
          try {
            const persisted = await navigator.storage.persist();
            setIsPersistentStorage(persisted);
          } catch {}
        }

        if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
          try {
            const estimate = await navigator.storage.estimate();
            setStorageUsageBytes(estimate.usage ?? null);
          } catch {}
        }
      } catch (err) {
        console.warn('Storage initialization fallback:', err);
        setStorageFallbackWarning(true);
      }
    }

    initStorage()
      .catch(() => {
        setStorageFallbackWarning(true);
      })
      .finally(() => {
        setIsHydrated(true);
      });

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(V3_LOAD_CONFIRMED_KEY, 'true');
      }
    } catch {}

    // Generate missed recurring expenses idempotently via serializedWrite
    serializedWrite(async () => {
      const raw = (await adapter.getItem(STORAGE_KEY)) ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null);
      if (!raw) return;
      const latest = decodeStored(raw);
      let needsWrite = false;
      let next = latest;

      if (
        raw.includes('"schemaVersion": 1') ||
        raw.includes('"schemaVersion": 2') ||
        raw.includes('"schemaVersion":1') ||
        raw.includes('"schemaVersion":2')
      ) {
        needsWrite = true;
      }

      if (latest.recurringRules && latest.recurringRules.length > 0) {
        const newExpenses = generateMissedRecurringExpenses(
          latest.recurringRules,
          latest.expenses ?? []
        );
        if (newExpenses.length > 0) {
          next = {
            ...next,
            expenses: [...(next.expenses ?? []), ...newExpenses],
          };
          needsWrite = true;
        }
      }

      if (needsWrite) {
        const encoded = encodeLedger(next);
        await adapter.setItem(STORAGE_KEY, encoded);
        if (typeof localStorage !== 'undefined') {
          writeLedger(localStorage, next);
        }
        setState({ ledger: next, raw: encoded, loadError: false });
      }

      // Check notification if permission granted
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        const bills = latest.bills ?? [];
        if (bills.length > 0) {
          const summary = summarizeBills(bills);
          if (summary.totalAttentionCount > 0) {
            new Notification('Khata Manager', {
              body: `${summary.totalAttentionCount} bill(s) due or overdue!`,
            });
          }
        }
      }
    }).catch(() => {
      // Ignore background task failure
    });

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  async function commit(
    change: (ledger: Ledger) => Ledger,
    recovery?: { data: Ledger; expected: string | null }
  ): Promise<boolean> {
    const adapter = getStorageAdapter();
    try {
      await serializedWrite(async () => {
        let raw = await adapter.getItem(STORAGE_KEY);
        if (raw === null && typeof localStorage !== 'undefined') {
          raw = localStorage.getItem(STORAGE_KEY);
        }

        let latest: Ledger;
        try {
          latest = decodeStored(raw);
        } catch {
          if (!recovery || raw !== recovery.expected) throw new CommitConflict();
          if (raw !== null && typeof localStorage !== 'undefined') {
            try {
              localStorage.setItem(`${STORAGE_KEY}.corrupt.${crypto.randomUUID()}`, raw);
            } catch {}
          }
          latest = emptyLedger();
        }
        if (recovery && raw !== recovery.expected) throw new CommitConflict();

        const next = mutations.ensureExactBalances(change(latest));
        const encoded = encodeLedger(next);

        await adapter.setItem(STORAGE_KEY, encoded);

        if (adapter.name === 'localstorage' || typeof indexedDB === 'undefined') {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(STORAGE_KEY, encoded);
          }
        }

        const nextState = { ledger: next, raw: encoded, loadError: false };
        setState(nextState);
        setStorageError(null);
      });
      return true;
    } catch (error) {
      errorRef.current =
        error instanceof CommitConflict
          ? 'conflictError'
          : error instanceof LockUnavailable
          ? 'lockUnavailable'
          : error instanceof RangeError
          ? 'balanceRangeError'
          : 'storageError';
      setStorageError(errorRef.current);
      const next = snapshot();
      setState(next);
      return false;
    }
  }

  const ledger = state.ledger;
  const value: LedgerState = {
    writeError: () => errorRef.current,
    ledger,
    isHydrated,
    revision: state.raw,
    loadError: state.loadError,
    storageError,
    storageType,
    storageFallbackWarning,
    storageUsageBytes,
    isPersistentStorage,
    updateSettings: settings =>
      commit(data => {
        const next = { ...data, settings: { ...data.settings, ...settings } };
        if (settings.onboarded && typeof navigator !== 'undefined' && navigator.storage?.persist) {
          navigator.storage.persist().then(persisted => setIsPersistentStorage(persisted)).catch(() => {});
        }
        return next;
      }),
    saveCustomer: (customer, before, duplicateIds = []) => {
      return commit(data => {
        if (!same(before, data.customers.find(c => c.id === customer.id))) throw new CommitConflict();
        if (
          !same(
            likelyDuplicates(data.customers, customer)
              .map(c => c.id)
              .sort(),
            [...duplicateIds].sort()
          )
        )
          throw new CommitConflict();
        return mutations.saveCustomer(data, customer);
      });
    },
    deleteCustomer: (id, expected) =>
      commit(data => {
        if (
          !same(
            expected.customers.find(c => c.id === id),
            data.customers.find(c => c.id === id)
          ) ||
          !same(
            expected.transactions.filter(t => t.customerId === id),
            data.transactions.filter(t => t.customerId === id)
          )
        )
          throw new CommitConflict();
        return mutations.deleteCustomer(data, id);
      }),
    addTransaction: (transaction, expected) =>
      commit(data => {
        if (!same(expected, data.customers.find(c => c.id === transaction.customerId)))
          throw new CommitConflict();
        if (balanceFor(data, transaction.customerId) !== balanceFor(ledger, transaction.customerId))
          throw new CommitConflict();
        return mutations.addTransaction(data, transaction);
      }),
    deleteTransaction: (id: string, customerId: string) =>
      commit(data => {
        if (!data.customers.some(c => c.id === customerId)) throw new CommitConflict();
        if (balanceFor(data, customerId) !== balanceFor(ledger, customerId)) throw new CommitConflict();
        return mutations.deleteTransaction(data, id);
      }),
    saveExpense: expense => commit(data => mutations.saveExpense(data, expense)),
    deleteExpense: id => commit(data => mutations.deleteExpense(data, id)),
    saveExpenseCategories: categories => commit(data => mutations.saveExpenseCategories(data, categories)),
    saveCustomerCategories: categories => commit(data => mutations.saveCustomerCategories(data, categories)),
    saveBudgets: budgets => commit(data => mutations.saveBudgets(data, budgets)),
    saveShop: shop => commit(data => mutations.saveShop(data, shop)),
    deleteShop: shopId => commit(data => mutations.deleteShop(data, shopId)),
    switchActiveShop: shopId => commit(data => mutations.switchActiveShop(data, shopId)),
    saveRecurringRule: rule => commit(data => mutations.saveRecurringRule(data, rule)),
    deleteRecurringRule: (ruleId, deletePast) =>
      commit(data => mutations.deleteRecurringRule(data, ruleId, deletePast)),
    saveBill: bill => commit(data => mutations.saveBill(data, bill)),
    deleteBill: billId => commit(data => mutations.deleteBill(data, billId)),
    markBillPaid: (billId, paymentMethod) =>
      commit(data => mutations.markBillPaid(data, billId, paymentMethod)),
    saveProduct: (product, initialStock) =>
      commit(data => mutations.saveProduct(data, product, initialStock)),
    deleteProduct: productId => commit(data => mutations.deleteProduct(data, productId)),
    adjustStock: adjustment => commit(data => mutations.adjustStock(data, adjustment)),
    importProducts: imported => commit(data => mutations.importProducts(data, imported)),
    saveProductPhoto: async (photoId: string, blob: Blob) => {
      const adapter = getStorageAdapter();
      if (adapter.setBlob) {
        await adapter.setBlob(photoId, blob);
      }
    },
    getProductPhoto: async (photoId: string) => {
      const adapter = getStorageAdapter();
      if (adapter.getBlob) {
        return adapter.getBlob(photoId);
      }
      return null;
    },
    deleteProductPhoto: async (photoId: string) => {
      const adapter = getStorageAdapter();
      if (adapter.deleteBlob) {
        await adapter.deleteBlob(photoId);
      }
    },
    getAllProductPhotos: async () => {
      const adapter = getStorageAdapter();
      if (adapter.getAllBlobs) {
        return adapter.getAllBlobs();
      }
      return {};
    },
    clearAllProductPhotos: async () => {
      const adapter = getStorageAdapter();
      if (adapter.getAllBlobs && adapter.deleteBlob) {
        const all = await adapter.getAllBlobs();
        for (const id of Object.keys(all)) {
          await adapter.deleteBlob(id);
        }
      }
    },
    completeSale: input => commit(data => mutations.completeSale(data, input)),
    voidSale: (saleId, voidReason) => commit(data => mutations.voidSale(data, saleId, voidReason)),
    returnSale: input => commit(data => mutations.returnSale(data, input)),
    applyStockBatch: input => commit(data => mutations.applyStockEntryBatch(data, input)),
    reverseStockBatch: refId => commit(data => mutations.reverseStockBatch(data, refId)),
    returnSaleItems: input => commit(data => mutations.returnSaleItems(data, input)),
    completeStocktake: input => commit(data => mutations.completeStocktake(data, input)),
    recordPurchaseReturn: input => commit(data => mutations.recordPurchaseReturn(data, input)),
    recordPurchase: input => commit(data => mutations.recordPurchase(data, input)),
    recordSupplierPayment: input => commit(data => mutations.recordSupplierPayment(data, input)),
    restore: (data, expected) => commit(() => migrateLedgerToV5(data), { data, expected }),
    replaceRecords: (records, expected) => {
      return commit(data => {
        if (
          typeof localStorage !== 'undefined' &&
          localStorage.getItem(STORAGE_KEY) !== null &&
          localStorage.getItem(STORAGE_KEY) !== expected
        ) {
          throw new CommitConflict();
        }
        return { ...data, ...records };
      });
    },
    keepDemoData: () =>
      commit(data => ({
        ...data,
        isDemo: false,
        demoLoadedAt: undefined,
      })),
    clearDemoData: async () => {
      const ok = await commit(data => ({
        ...data,
        shops: [
          {
            id: DEFAULT_SHOP_ID,
            name: data.settings.profile?.shopName?.trim() || 'My Shop',
            ...(data.settings.profile ? { profile: data.settings.profile } : {}),
            createdAt: data.shops?.[0]?.createdAt || new Date().toISOString(),
          },
        ],
        activeShopId: DEFAULT_SHOP_ID,
        customers: [],
        transactions: [],
        products: [],
        stockMovements: [],
        sales: [],
        expenses: [],
        budgets: [],
        recurringRules: [],
        bills: [],
        isDemo: false,
        demoLoadedAt: undefined,
      }));
      if (ok) {
        const adapter = getStorageAdapter();
        if (adapter.getAllBlobs && adapter.deleteBlob) {
          const all = await adapter.getAllBlobs();
          for (const id of Object.keys(all)) {
            await adapter.deleteBlob(id);
          }
        }
      }
      return ok;
    },
  };

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger() {
  const context = useContext(LedgerContext);
  if (!context) throw new Error('LedgerProvider is required');
  return context;
}
