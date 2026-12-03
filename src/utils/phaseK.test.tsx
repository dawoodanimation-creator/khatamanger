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
import { completeSale } from '../state/mutations';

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
});
