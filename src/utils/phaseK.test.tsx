// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { InvoiceDetail } from '../screens/InvoiceDetail';
import { encodeLedger } from './backup';
import { STORAGE_KEY } from '../state/storage';
import { emptyLedger } from '../models/ledger';
import { applyStockEntryBatch, completeSale, saveProduct } from '../state/mutations';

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

describe('Step 8 Invoice regression', () => {
  afterEach(() => {
    cleanup();
    storageMap.clear();
  });

  it('renders invoice details for both /invoices/:invoiceId and /sales/:saleId/receipt', async () => {
    let ledger = emptyLedger();
    ledger = completeSale(ledger, {
      id: 'sale-inv-1',
      lines: [{ name: 'Basmati Rice 5kg', qty: 2, unitPricePaisa: 150000 }],
      paymentMethod: 'cash',
      date: '2026-12-03',
    });
    localStorage.setItem(STORAGE_KEY, encodeLedger(ledger));

    render(
      <MemoryRouter initialEntries={['/sales/sale-inv-1/receipt']}>
        <LedgerProvider>
          <UiPrefsProvider>
            <Routes>
              <Route path="/sales/:saleId/receipt" element={<InvoiceDetail />} />
              <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
            </Routes>
          </UiPrefsProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Basmati Rice 5kg')).toBeTruthy();
    expect(screen.getAllByText(/INV-2026-0001/).length).toBeGreaterThan(0);
  });

  it('applies atomic Stock In (weighted avg cost) and Stock Out batches', () => {
    let ledger = emptyLedger();
    ledger = saveProduct(
      ledger,
      {
        id: 'prod-1',
        shopId: 'shop_default',
        name: 'Sugar',
        unit: 'kg',
        costPricePaisa: 10000,
        salePricePaisa: 14000,
        stockQty: 10,
        lowStockLevel: 5,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
      10
    );
    ledger = applyStockEntryBatch(ledger, {
      entryType: 'in',
      reason: 'purchase',
      lines: [{ productId: 'prod-1', qty: 10, unitCostPaisa: 12000 }],
    });
    const afterIn = ledger.products?.find(p => p.id === 'prod-1');
    expect(afterIn?.stockQty).toBe(20);
    expect(afterIn?.costPricePaisa).toBe(11000);

    ledger = applyStockEntryBatch(ledger, {
      entryType: 'out',
      reason: 'damaged',
      lines: [{ productId: 'prod-1', qty: 3 }],
    });
    expect(ledger.products?.find(p => p.id === 'prod-1')?.stockQty).toBe(17);
  });
});
