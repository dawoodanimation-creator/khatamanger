// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { emptyLedger, type Ledger } from '../models/ledger';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { ActiveSectionProvider } from '../state/ActiveSectionContext';
import { STORAGE_KEY } from '../state/storage';
import { DemoBanner } from '../components/DemoBanner';
import { translate } from '../i18n';
import { demoRecords, emptyResetPatch, countRecordsAfterDemo, hasRealRecords } from './demo';
import { decodeLedger, encodeLedger } from './backup';
import { migrateLedgerToV5 } from './migrationV5';
import { PRESET_CUSTOMER_CATEGORIES, getUdhaarCategoryOptions, translateCustomerCategory } from './khataCategories';

const storageMap = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => { storageMap.set(k, String(v)); },
  removeItem: (k: string) => { storageMap.delete(k); },
  clear: () => { storageMap.clear(); },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() { return storageMap.size; },
};

const sessionMap = new Map<string, string>();
const mockSession = {
  getItem: (k: string) => sessionMap.get(k) ?? null,
  setItem: (k: string, v: string) => { sessionMap.set(k, String(v)); },
  removeItem: (k: string) => { sessionMap.delete(k); },
  clear: () => { sessionMap.clear(); },
  key: (i: number) => Array.from(sessionMap.keys())[i] ?? null,
  get length() { return sessionMap.size; },
};

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: mockStorage });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, writable: true, value: mockSession });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', { configurable: true, writable: true, value: mockStorage });
    Object.defineProperty(window, 'sessionStorage', { configurable: true, writable: true, value: mockSession });
  }
  if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  }
});

beforeEach(() => {
  storageMap.clear();
  sessionMap.clear();
});
afterEach(() => cleanup());

describe('Phase J - Bug 1 (isDemo banner, Clear Demo, Full Reset) & Bug 2 (Categories)', () => {
  test('F4/F6: emptyResetPatch clears all collections after demo load while preserving settings', () => {
    const demo = demoRecords(k => translate('en', k));
    const seeded: Ledger = {
      ...emptyLedger(),
      ...demo,
      settings: { language: 'ur', darkMode: true, pin: '1234', onboarded: true, useMode: 'both' },
    };
    expect(seeded.isDemo).toBe(true);
    expect(seeded.customers.length).toBeGreaterThan(0);
    expect(seeded.expenses?.length).toBeGreaterThan(0);
    expect(seeded.bills?.length).toBeGreaterThan(0);
    expect(seeded.recurringRules?.length).toBeGreaterThan(0);
    expect(seeded.budgets?.length).toBeGreaterThan(0);

    const reset: Ledger = { ...seeded, ...emptyResetPatch(seeded) };
    expect(reset.isDemo).toBe(false);
    expect(reset.customers).toEqual([]);
    expect(reset.transactions).toEqual([]);
    expect(reset.products).toEqual([]);
    expect(reset.stockMovements).toEqual([]);
    expect(reset.sales).toEqual([]);
    expect(reset.expenses).toEqual([]);
    expect(reset.bills).toEqual([]);
    expect(reset.recurringRules).toEqual([]);
    expect(reset.budgets).toEqual([]);
    expect(reset.shops).toHaveLength(1);
    expect(reset.settings).toEqual(seeded.settings);
  });

  test('F5: countRecordsAfterDemo detects real records added after demoLoadedAt', () => {
    const demo = demoRecords(k => translate('en', k));
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const futureIso = new Date(Date.now() + 60_000).toISOString();
    const ledger: Ledger = {
      ...emptyLedger(),
      ...demo,
      demoLoadedAt: pastIso,
      customers: [...demo.customers, { id: 'real-c1', name: 'Real Customer', phone: '03009998887', note: '', shopId: 'shop_default' }],
      expenses: [...(demo.expenses ?? []), { id: 'real-e1', kind: 'expense', amountPaisa: 50000, categoryId: 'rashan', date: '2026-12-02', createdAt: futureIso, note: 'Tea' }],
    };
    expect(countRecordsAfterDemo(ledger)).toBe(2);
    expect(hasRealRecords(ledger)).toBe(false); // isDemo is true
  });

  test('F2/F3: DemoBanner Keep removes isDemo permanently; Dismiss hides for session only', async () => {
    const demo = demoRecords(k => translate('en', k));
    localStorage.setItem(
      STORAGE_KEY,
      encodeLedger({
        ...emptyLedger(),
        ...demo,
        settings: { language: 'en', darkMode: false, onboarded: true, useMode: 'both' },
      })
    );

    const r1 = render(
      <MemoryRouter initialEntries={['/']}>
        <LedgerProvider>
          <UiPrefsProvider>
            <ActiveSectionProvider>
              <DemoBanner />
            </ActiveSectionProvider>
          </UiPrefsProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Demo data is loaded')).toBeTruthy();

    // Dismiss (X) hides for current session
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Demo data is loaded')).toBeNull();
    r1.unmount();

    // Fresh session (sessionStorage cleared) -> banner returns while isDemo is true
    sessionStorage.clear();
    render(
      <MemoryRouter initialEntries={['/']}>
        <LedgerProvider>
          <UiPrefsProvider>
            <ActiveSectionProvider>
              <DemoBanner />
            </ActiveSectionProvider>
          </UiPrefsProvider>
        </LedgerProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Demo data is loaded')).toBeTruthy();

    // Keep & start using -> sets isDemo=false permanently
    fireEvent.click(screen.getByRole('button', { name: 'Keep & start using' }));
    await waitFor(() => {
      expect(screen.queryByText('Demo data is loaded')).toBeNull();
    });
    const saved = decodeLedger(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.isDemo).toBeFalsy();
    expect(saved.customers.length).toBe(50);
  });

  test('F12/F13: isDemo round-trips in v5 backup and old v2/v4 ledgers without isDemo open with no banner', () => {
    const demo = demoRecords(k => translate('en', k));
    const json = encodeLedger({ ...emptyLedger(), ...demo });
    const decoded = decodeLedger(json);
    expect(decoded.isDemo).toBe(true);
    expect(decoded.demoLoadedAt).toBeTruthy();

    // Legacy v2 backup without isDemo
    const legacy = migrateLedgerToV5(
      decodeLedger(
        JSON.stringify({
          schemaVersion: 2,
          exportedAt: '2026-01-01T00:00:00Z',
          customers: [{ id: 'old-1', name: 'Old Customer', phone: '03001234567', note: '' }],
          transactions: [],
          settings: { language: 'en', darkMode: false, onboarded: true },
        })
      )
    );
    expect(legacy.isDemo).toBeUndefined();
    expect(legacy.customers).toHaveLength(1);
  });

  test('Bug 2: Khata presets include all 7 categories + translate canonical & lowercase values in EN/UR', () => {
    expect(PRESET_CUSTOMER_CATEGORIES.map(c => c.value)).toEqual([
      'Regular', 'Wholesale', 'VIP', 'Family', 'Friend/Neighbour', 'Staff', 'Supplier',
    ]);
    expect(translateCustomerCategory('regular', k => translate('ur', k))).toBe('باقاعدہ');
    expect(translateCustomerCategory('VIP', k => translate('ur', k))).toBe('وی آئی پی');
    expect(translateCustomerCategory('Wholesale', k => translate('en', k))).toBe('Wholesale');

    const used = new Map([['Rashan', 2], ['Hardware', 1]]);
    const udhaarUr = getUdhaarCategoryOptions({
      usedValues: used,
      language: 'ur',
      t: k => translate('ur', k),
    });
    expect(udhaarUr.length).toBeGreaterThanOrEqual(6);
    expect(udhaarUr.find(o => o.value === 'Rashan')?.count).toBe(2);
    expect(udhaarUr.find(o => o.value === 'Rashan')?.label).toBe('راشن');
  });
});
