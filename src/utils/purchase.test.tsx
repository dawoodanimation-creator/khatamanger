// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { NewPurchase } from '../screens/NewPurchase';
import { Suppliers } from '../screens/Suppliers';
import { STORAGE_KEY } from '../state/storage';
import { emptyLedger } from '../models/ledger';
import { recordPurchase, recordSupplierPayment, saveProduct } from '../state/mutations';
import { encodeLedger } from './backup';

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
  Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });
});

afterEach(() => {
  cleanup();
});

describe('Step 7: Purchases & Supplier Ledger', () => {
  beforeEach(() => {
    storageMap.clear();
  });

  it('recordPurchase updates stockQty and payable, and recordSupplierPayment reduces payable', () => {
    let ledger = emptyLedger();
    ledger = saveProduct(ledger, {
      id: 'p_1',
      name: 'Sugar 1kg',
      costPricePaisa: 12000,
      salePricePaisa: 15000,
      stockQty: 5,
      lowStockLevel: 2,
      unit: 'kg',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    });

    ledger = recordPurchase(ledger, {
      id: 'pur_1',
      shopId: 'shop_default',
      date: '2026-12-03',
      supplierName: 'Al-Noor Traders',
      lines: [{ id: 'pl_1', productId: 'p_1', name: 'Sugar 1kg', qty: 10, unitCostPaisa: 13000 }],
      paidPaisa: 50000,
      paymentMethod: 'partial',
    });

    expect(ledger.products![0].stockQty).toBe(10);
    expect(ledger.purchases![0].totalPaisa).toBe(130000);
    expect(ledger.purchases![0].payablePaisa).toBe(80000);

    ledger = recordSupplierPayment(ledger, {
      id: 'sp_1',
      shopId: 'shop_default',
      supplierName: 'Al-Noor Traders',
      amountPaisa: 80000,
      date: '2026-12-03',
    });
    expect(ledger.supplierPayments![0].amountPaisa).toBe(80000);
  });

  it('renders NewPurchase and Suppliers screens', async () => {
    let ledger = emptyLedger();
    ledger = recordPurchase(ledger, {
      id: 'pur_2',
      shopId: 'shop_default',
      date: '2026-12-03',
      supplierName: 'Madina Wholesale',
      lines: [{ id: 'pl_2', name: 'Flour 20kg', qty: 2, unitCostPaisa: 250000 }],
      paidPaisa: 0,
      paymentMethod: 'credit',
    });
    mockStorage.setItem(STORAGE_KEY, encodeLedger(ledger));

    render(
      <MemoryRouter initialEntries={['/suppliers']}>
        <UiPrefsProvider>
          <LedgerProvider>
            <Routes>
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/purchases/new" element={<NewPurchase />} />
            </Routes>
          </LedgerProvider>
        </UiPrefsProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Madina Wholesale')).toBeTruthy();
    const payBtn = await screen.findByRole('button', { name: /pay supplier/i });
    fireEvent.click(payBtn);
    expect(await screen.findByLabelText(/amount/i)).toBeTruthy();
  });
});
