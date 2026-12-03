// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { InvoiceDetail } from '../screens/InvoiceDetail';
import { STORAGE_KEY } from '../state/storage';
import { emptyLedger } from '../models/ledger';
import { applyStockEntryBatch, completeSale, returnSale, saveCustomer, saveProduct } from '../state/mutations';
import { balanceFor } from '../utils/balance';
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

describe('Step 7: Sale Return, Restock, Khata Reduction & Credit Note', () => {
  beforeEach(() => {
    storageMap.clear();
  });

  it('returnSale restocks inventory, reduces customer khata balance, and issues Credit Note', () => {
    let ledger = emptyLedger();
    ledger = saveCustomer(ledger, { id: 'c_ret_1', name: 'Bilal', phone: '03001234567', note: '' });
    ledger = saveProduct(ledger, {
      id: 'p_ret_1',
      name: 'Sugar 1kg',
      costPricePaisa: 12000,
      salePricePaisa: 15000,
      stockQty: 0,
      lowStockLevel: 2,
      unit: 'kg',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    });
    ledger = applyStockEntryBatch(ledger, {
      shopId: 'shop_default',
      entryType: 'in',
      reason: 'purchase',
      lines: [{ productId: 'p_ret_1', qty: 10, unitCostPaisa: 12000 }],
    });
    ledger = completeSale(ledger, {
      id: 'sale_ret_1',
      shopId: 'shop_default',
      date: '2026-12-03',
      customerId: 'c_ret_1',
      lines: [{ id: 'sl_1', productId: 'p_ret_1', name: 'Sugar 1kg', qty: 4, unitPricePaisa: 15000, unitCostPaisa: 12000, discountPaisa: 0 }],
      discountPaisa: 0,
      paidPaisa: 0,
      paymentMethod: 'khata',
    });

    expect(ledger.products![0].stockQty).toBe(6);
    expect(balanceFor(ledger, 'c_ret_1')).toBe(60000);

    ledger = returnSale(ledger, {
      saleId: 'sale_ret_1',
      restock: true,
      refundMethod: 'khata',
      reason: 'Damaged pack',
    });

    expect(ledger.products![0].stockQty).toBe(10);
    expect(balanceFor(ledger, 'c_ret_1')).toBe(0);
    expect(ledger.sales![0].returnCreditNoteNumber).toBe('CN-INV-2026-0001');
    expect(ledger.sales![0].returnedAt).toBeTruthy();
  });

  it('InvoiceDetail renders Return button, opens Return dialog, and shows Credit Note after confirm', async () => {
    let ledger = emptyLedger();
    ledger = completeSale(ledger, {
      id: 'sale_ui_ret',
      shopId: 'shop_default',
      date: '2026-12-03',
      lines: [{ id: 'sl_2', name: 'Tea Pack', qty: 1, unitPricePaisa: 50000, unitCostPaisa: 40000, discountPaisa: 0 }],
      discountPaisa: 0,
      paidPaisa: 50000,
      paymentMethod: 'cash',
    });
    mockStorage.setItem(STORAGE_KEY, encodeLedger(ledger));

    render(
      <MemoryRouter initialEntries={['/invoices/sale_ui_ret']}>
        <UiPrefsProvider>
          <LedgerProvider>
            <Routes>
              <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
            </Routes>
          </LedgerProvider>
        </UiPrefsProvider>
      </MemoryRouter>
    );

    const returnBtn = await screen.findByRole('button', { name: /^return$/i });
    fireEvent.click(returnBtn);

    fireEvent.change(await screen.findByLabelText(/reason for return/i), {
      target: { value: 'Customer changed mind' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirm return/i }));

    expect(await screen.findByText(/CN-INV-2026-0001/)).toBeTruthy();
    expect(screen.getByText(/returned/i)).toBeTruthy();
  });
});
