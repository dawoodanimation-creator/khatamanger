// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { TransactionForm } from '../screens/TransactionForm';
import { emptyLedger, type Ledger } from '../models/ledger';
import { computeSaleGrossProfit, computeSaleLineTotal } from '../models/sale';
import { completeSale, voidSale, saveProduct, adjustStock } from '../state/mutations';
import { LedgerProvider } from '../state/LedgerContext';
import { ActiveSectionProvider } from '../state/ActiveSectionContext';
import { STORAGE_KEY } from '../state/storage';
import { ModeSegmentedSwitch } from '../components/ModeSegmentedSwitch';
import { BottomNav } from '../components/BottomNav';
import { DesktopSidebar } from '../components/DesktopSidebar';
import { Home } from '../screens/Home';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { demoRecords } from './demo';
import { translate } from '../i18n';
import { migrateLedgerToV5 } from './migrationV5';
import { decodeLedger, encodeLedger } from './backup';
import { balanceFor } from './balance';

const storageMap = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => { storageMap.set(k, String(v)); },
  removeItem: (k: string) => { storageMap.delete(k); },
  clear: () => { storageMap.clear(); },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() { return storageMap.size; },
};

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: mockStorage });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', { configurable: true, writable: true, value: mockStorage });
  }
});

beforeEach(() => storageMap.clear());
afterEach(() => cleanup());

describe('Phase I (Parts A-C) - Sales, Stock In/Out, Gross Profit & Schema v5', () => {
  test('computeSaleLineTotal handles decimal qty and discount in exact integer paisa', () => {
    // 1.25 kg * Rs 333.33 (33333 paisa) = 41666.25 -> rounds to 41666, minus Rs 10 (1000 paisa) = 40666
    expect(computeSaleLineTotal(1.25, 33333, 1000)).toBe(40666);
    // Discount larger than gross clamps to 0
    expect(computeSaleLineTotal(1, 500, 1000)).toBe(0);
  });

  test('completeSale creates sale, deducts stock, snapshots cost for profit, and handles partial payment to khata', () => {
    let ledger: Ledger = {
      ...emptyLedger(),
      customers: [{ id: 'c1', name: 'Tariq', phone: '03001234567', note: '', shopId: 'shop_default' }],
    };

    ledger = saveProduct(
      ledger,
      {
        id: 'p1',
        shopId: 'shop_default',
        name: 'Cooking Oil 1L',
        unit: 'litre',
        costPricePaisa: 40000, // Rs 400
        salePricePaisa: 48000, // Rs 480
        stockQty: 0,
        lowStockLevel: 2,
        createdAt: '',
        updatedAt: '',
      },
      10
    );

    // Partial payment sale: 2 litres @ Rs 480 = Rs 960, discount Rs 60 -> total Rs 900; paid Rs 500 -> Rs 400 to khata
    ledger = completeSale(ledger, {
      id: 'sale_1',
      shopId: 'shop_default',
      date: '2026-12-02',
      lines: [
        {
          productId: 'p1',
          name: 'Cooking Oil 1L',
          unit: 'litre',
          qty: 2,
          unitPricePaisa: 48000,
          discountPaisa: 1000, // Rs 10 line discount -> line total Rs 950
        },
      ],
      discountPaisa: 5000, // Rs 50 overall discount -> total Rs 900 (90000 paisa)
      paidPaisa: 50000,
      paymentMethod: 'partial',
      customerId: 'c1',
    });

    expect(ledger.sales).toHaveLength(1);
    const sale = ledger.sales![0];
    expect(sale.totalPaisa).toBe(90000);
    expect(sale.paidPaisa).toBe(50000);
    expect(sale.khataPaisa).toBe(40000);
    expect(ledger.products?.[0].stockQty).toBe(8);
    expect(balanceFor(ledger, 'c1')).toBe(40000);

    // Change product cost later -> snapshot cost on sale keeps historical profit intact!
    ledger = saveProduct(ledger, { ...ledger.products![0], costPricePaisa: 45000 });
    expect(computeSaleGrossProfit(ledger.sales![0])).toBe(90000 - 2 * 40000); // Rs 100 profit

    // Void sale -> reverses stock back to 10, removes khata tx (balance 0), sets voidedAt
    ledger = voidSale(ledger, 'sale_1', 'Customer cancelled');
    expect(ledger.sales![0].voidedAt).toBeTruthy();
    expect(ledger.sales![0].voidReason).toBe('Customer cancelled');
    expect(ledger.products?.[0].stockQty).toBe(10);
    expect(balanceFor(ledger, 'c1')).toBe(0);
    expect(computeSaleGrossProfit(ledger.sales![0])).toBe(0);
  });

  test('stock-out and stock-in reasons record movements and round-trip through v5 backup', () => {
    let ledger = saveProduct(
      emptyLedger(),
      {
        id: 'p1',
        shopId: 'shop_default',
        name: 'Milk Pack',
        unit: 'pcs',
        costPricePaisa: 20000,
        salePricePaisa: 25000,
        stockQty: 0,
        lowStockLevel: 5,
        createdAt: '',
        updatedAt: '',
      },
      20
    );

    ledger = adjustStock(ledger, { productId: 'p1', shopId: 'shop_default', qty: -2, reason: 'damaged', date: '2026-12-02' });
    ledger = adjustStock(ledger, { productId: 'p1', shopId: 'shop_default', qty: -1, reason: 'expired', date: '2026-12-02' });
    ledger = adjustStock(ledger, { productId: 'p1', shopId: 'shop_default', qty: -1, reason: 'own_use', date: '2026-12-02' });
    ledger = adjustStock(ledger, { productId: 'p1', shopId: 'shop_default', qty: 3, reason: 'found', date: '2026-12-02' });

    expect(ledger.products?.[0].stockQty).toBe(19);

    const json = encodeLedger(ledger);
    expect(JSON.parse(json).schemaVersion).toBe(6);
    const decoded = decodeLedger(json);
    const migrated = migrateLedgerToV5(decoded);
    expect(migrated.products?.[0].stockQty).toBe(19);
    expect(migrated.stockMovements).toHaveLength(5);
  });
});

describe('Phase I (Part D) - Khata vs Expenses Mode Switch & Separated Nav', () => {
  test('renders segmented mode switch when useMode is both and switches BottomNav & DesktopSidebar items (EN)', () => {
    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'both' },
      })
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <LedgerProvider>
          <ActiveSectionProvider>
            <ModeSegmentedSwitch />
            <BottomNav />
            <DesktopSidebar />
          </ActiveSectionProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    // Khata mode active initially
    const [khataBtn] = screen.getAllByRole('button', { name: 'Khata' });
    const [expensesBtn] = screen.getAllByRole('button', { name: 'Expenses' });
    expect(khataBtn.getAttribute('aria-pressed')).toBe('true');
    expect(expensesBtn.getAttribute('aria-pressed')).toBe('false');

    expect(screen.getAllByRole('link', { name: 'Items' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'Sales' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('link', { name: 'Budgets & Bills' })).toBeNull();

    // Switch to Expenses mode
    fireEvent.click(expensesBtn);
    expect(expensesBtn.getAttribute('aria-pressed')).toBe('true');
    expect(khataBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getAllByRole('link', { name: 'Budgets & Bills' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'Expense Reports' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('link', { name: 'Items' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sales' })).toBeNull();
  });

  test('auto-switches to expenses on deep-link /expenses and works in Urdu', () => {
    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'ur', darkMode: false, onboarded: true, useMode: 'both' },
      })
    );

    render(
      <MemoryRouter initialEntries={['/expenses']}>
        <LedgerProvider>
          <ActiveSectionProvider>
            <ModeSegmentedSwitch />
            <BottomNav />
          </ActiveSectionProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    // Urdu labels: کھاتہ and اخراجات; deep link /expenses selects اخراجات
    const urExpensesBtn = screen.getByRole('button', { name: 'اخراجات' });
    expect(urExpensesBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('link', { name: 'بجٹ اور بل' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'اخراجات کی رپورٹس' })).toBeTruthy();
  });

  test('hides ModeSegmentedSwitch when useMode is khata or expenses only', () => {
    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'khata' },
      })
    );

    const r1 = render(
      <MemoryRouter initialEntries={['/']}>
        <LedgerProvider>
          <ActiveSectionProvider>
            <ModeSegmentedSwitch />
          </ActiveSectionProvider>
        </LedgerProvider>
      </MemoryRouter>
    );
    expect(screen.queryByRole('group', { name: 'Workspace mode' })).toBeNull();
    r1.unmount();

    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'expenses' },
      })
    );

    render(
      <MemoryRouter initialEntries={['/expenses']}>
        <LedgerProvider>
          <ActiveSectionProvider>
            <ModeSegmentedSwitch />
          </ActiveSectionProvider>
        </LedgerProvider>
      </MemoryRouter>
    );
    expect(screen.queryByRole('group', { name: 'Workspace mode' })).toBeNull();
  });
});

describe('Phase I (Part E) - Khata Home Filters BottomSheet & Status Chips', () => {
  test('renders status scroll chips and opens Filters BottomSheet for category, balance range & sort', () => {
    // HTMLDialogElement.showModal mock for jsdom
    if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function () {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close = function () {
        this.removeAttribute('open');
      };
    }

    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'both' },
        customers: [
          { id: 'c1', name: 'Bilal Khan', phone: '03001112233', note: '', shopId: 'shop_default', category: 'regular' },
          { id: 'c2', name: 'Sajid Ali', phone: '03004445566', note: '', shopId: 'shop_default', category: 'wholesale' },
        ],
        transactions: [
          { id: 't1', customerId: 'c1', shopId: 'shop_default', kind: 'credit', amountPaisa: 600000, date: '2026-12-01', note: '', createdAt: '2026-12-01T10:00:00Z' },
          { id: 't2', customerId: 'c2', shopId: 'shop_default', kind: 'credit', amountPaisa: 50000, date: '2026-12-01', note: '', createdAt: '2026-12-01T11:00:00Z' },
        ],
      })
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <LedgerProvider>
          <UiPrefsProvider>
            <ActiveSectionProvider>
              <Home />
            </ActiveSectionProvider>
          </UiPrefsProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Bilal Khan')).toBeTruthy();
    expect(screen.getByText('Sajid Ali')).toBeTruthy();

    // Open Filters BottomSheet
    const filtersBtn = screen.getByRole('button', { name: 'Filters' });
    fireEvent.click(filtersBtn);

    // Filter by > Rs 5,000
    fireEvent.click(screen.getByRole('button', { name: '> Rs 5,000' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // Only Bilal Khan (Rs 6,000) should remain visible (non-matches have hidden attr)
    expect(screen.getByText('Bilal Khan').closest('[hidden]')).toBeNull();
    expect(screen.getByText('Sajid Ali').closest('[hidden]')).toBeTruthy();

    // Active filter chip should be shown and removable
    const activeChip = screen.getByRole('button', { name: '> Rs 5,000' });
    fireEvent.click(activeChip);
    expect(screen.getByText('Sajid Ali').closest('[hidden]')).toBeNull();
  });
});

describe('Phase I (Part F) - Rich Pakistani Demo Dataset & Invariants', () => {
  test('demoRecords populates 2 shops, 50 customers, 120 products, sales, expenses, bills and satisfies balance & stock invariants', () => {
    const demo = demoRecords(key => translate('en', key));
    const ledger: Ledger = { ...emptyLedger(), ...demo };

    expect(ledger.shops).toHaveLength(2);
    expect(ledger.customers).toHaveLength(50);
    expect(ledger.products).toHaveLength(120);
    expect(ledger.sales?.length).toBeGreaterThanOrEqual(6);
    expect(ledger.sales?.some(s => !!s.voidedAt)).toBe(true);
    expect(ledger.sales?.some(s => s.paymentMethod === 'partial')).toBe(true);
    expect(ledger.expenses?.length).toBeGreaterThanOrEqual(10);
    expect(ledger.budgets?.length).toBeGreaterThanOrEqual(3);
    expect(ledger.recurringRules).toHaveLength(2);
    expect(ledger.bills).toHaveLength(3);

    // E1: Demo data must include current-month expenses & income plus 1 exceeded + 1 near-limit budget
    const now = new Date();
    const curMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const curMonthExpenses = (ledger.expenses ?? []).filter(
      e => e.kind === 'expense' && e.date.startsWith(curMonthPrefix)
    );
    const curMonthIncome = (ledger.expenses ?? []).filter(
      e => e.kind === 'income' && e.date.startsWith(curMonthPrefix)
    );
    expect(curMonthExpenses.length).toBeGreaterThanOrEqual(4);
    expect(curMonthIncome.length).toBeGreaterThanOrEqual(1);
    const spentByCat = new Map<string, number>();
    for (const e of curMonthExpenses) {
      spentByCat.set(e.categoryId, (spentByCat.get(e.categoryId) ?? 0) + e.amountPaisa);
    }
    const exceeded = (ledger.budgets ?? []).filter(b => (spentByCat.get(b.categoryId) ?? 0) >= b.limitPaisa);
    const near = (ledger.budgets ?? []).filter(b => {
      const s = spentByCat.get(b.categoryId) ?? 0;
      return s >= b.limitPaisa * 0.8 && s < b.limitPaisa;
    });
    expect(exceeded.length).toBeGreaterThanOrEqual(1);
    expect(near.length).toBeGreaterThanOrEqual(1);

    // Every product has valid 13-digit EAN-13 barcode and stockQty === sum(movements)
    const mvSumByProduct = new Map<string, number>();
    for (const mv of ledger.stockMovements ?? []) {
      mvSumByProduct.set(mv.productId, Number(((mvSumByProduct.get(mv.productId) ?? 0) + mv.qty).toFixed(4)));
    }
    for (const p of ledger.products ?? []) {
      expect(p.barcode).toMatch(/^\d{13}$/);
      const digits = p.barcode!.split('').map(Number);
      let sum = 0;
      for (let i = 0; i < 12; i++) sum += digits[i] * (i % 2 === 0 ? 1 : 3);
      expect((10 - (sum % 10)) % 10).toBe(digits[12]);
      expect(p.stockQty).toBe(mvSumByProduct.get(p.id) ?? 0);
    }

    // Every customer's balance equals sum(credit) - sum(payment)
    for (const c of ledger.customers) {
      let expected = 0;
      for (const tx of ledger.transactions) {
        if (tx.customerId !== c.id) continue;
        expected += tx.kind === 'credit' ? tx.amountPaisa : -tx.amountPaisa;
      }
      expect(balanceFor(ledger, c.id)).toBe(expected);
    }
  });
});

describe('Fix Round - TransactionForm Hooks Order & Async Hydration', () => {
  test('renders TransactionForm without hooks error when customer transitions from missing/empty to populated', () => {
    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'both' },
        customers: [],
      })
    );

    render(
      <MemoryRouter initialEntries={['/customer/c_async/credit']}>
        <LedgerProvider>
          <UiPrefsProvider>
            <Routes>
              <Route path="/customer/:customerId/credit" element={<TransactionForm kind="credit" />} />
            </Routes>
          </UiPrefsProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    // Initially missing customer screen
    expect(screen.getByText(/no longer exists/i)).toBeTruthy();

    // Now populate ledger via storage event (simulating async hydration)
    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'both' },
        customers: [{ id: 'c_async', name: 'Async Tariq', phone: '03001112223', note: '', shopId: 'shop_default' }],
      })
    );
    fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY }));

    // Form renders cleanly with zero React hooks #310 error
    expect(screen.getByText('Async Tariq')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Save/i })).toBeTruthy();
  });
});
