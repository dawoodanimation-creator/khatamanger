// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { StockEntry } from '../screens/StockEntry';
import { StockMovements } from '../screens/StockMovements';
import { STORAGE_KEY } from '../state/storage';
import { emptyLedger } from '../models/ledger';
import {
  applyStockEntryBatch,
  recordPurchase,
  reverseStockBatch,
  saveProduct,
} from '../state/mutations';
import { decodeLedger, encodeLedger } from './backup';

const storageMap = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => {
    storageMap.set(k, String(v));
  },
  removeItem: (k: string) => {
    storageMap.delete(k);
  },
  clear: () => {
    storageMap.clear();
  },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() {
    return storageMap.size;
  },
};

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });
});
afterEach(() => cleanup());
beforeEach(() => storageMap.clear());

function seeded() {
  return saveProduct(
    emptyLedger(),
    {
      id: 'p_1',
      name: 'Sugar 1kg',
      costPricePaisa: 12000,
      salePricePaisa: 15000,
      stockQty: 0,
      lowStockLevel: 2,
      unit: 'kg',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    },
    5
  );
}

describe('Stock entry data layer', () => {
  it('stock in updates weighted cost and (only when given) the sale price', () => {
    const l = applyStockEntryBatch(seeded(), {
      entryType: 'in',
      reason: 'opening',
      lines: [{ productId: 'p_1', qty: 5, unitCostPaisa: 14000, salePricePaisa: 18000 }],
    });
    const p = l.products![0];
    expect(p.stockQty).toBe(10);
    expect(p.costPricePaisa).toBe(13000);
    expect(p.salePricePaisa).toBe(18000);
    expect(l.stockMovements!.at(-1)!.reason).toBe('opening');
  });

  it('keeps the sale price when none is supplied', () => {
    const l = applyStockEntryBatch(seeded(), {
      entryType: 'in',
      reason: 'found',
      lines: [{ productId: 'p_1', qty: 1 }],
    });
    expect(l.products![0].salePricePaisa).toBe(15000);
  });

  it('recordPurchase stores the bill photo and applies the new sale price', () => {
    const l = recordPurchase(seeded(), {
      id: 'pur_x',
      shopId: 'shop_default',
      date: '2026-12-10',
      supplierName: 'Al-Noor',
      lines: [{ id: 'l1', productId: 'p_1', name: 'Sugar 1kg', qty: 10, unitCostPaisa: 13000, salePricePaisa: 16000 }],
      paidPaisa: 50000,
      paymentMethod: 'partial',
      billPhotoDataUrl: 'data:image/jpeg;base64,AAAA',
    });
    expect(l.purchases![0].billPhotoDataUrl).toBe('data:image/jpeg;base64,AAAA');
    expect(l.purchases![0].payablePaisa).toBe(80000);
    expect(l.products![0].salePricePaisa).toBe(16000);
  });

  it('undoing a purchase reverses stock AND voids the purchase payable', () => {
    let l = recordPurchase(seeded(), {
      id: 'pur_y',
      shopId: 'shop_default',
      date: '2026-12-10',
      supplierName: 'Al-Noor',
      lines: [{ id: 'l1', productId: 'p_1', name: 'Sugar 1kg', qty: 10, unitCostPaisa: 13000 }],
      paidPaisa: 0,
      paymentMethod: 'credit',
    });
    expect(l.products![0].stockQty).toBe(15);
    l = reverseStockBatch(l, 'pur_y');
    expect(l.products![0].stockQty).toBe(5);
    expect(l.purchases![0].deletedAt).toBeTruthy();
  });

  it('adjustment skips lines whose count matches the system', () => {
    const l = applyStockEntryBatch(seeded(), {
      entryType: 'adjust',
      reason: 'adjustment',
      lines: [{ productId: 'p_1', qty: 5 }],
    });
    expect((l.stockMovements ?? []).filter(m => m.reason === 'adjustment')).toHaveLength(0);
  });
});

describe('Stock entry screen', () => {
  function mount(path: string) {
    mockStorage.setItem(STORAGE_KEY, encodeLedger(seeded()));
    return render(
      <MemoryRouter initialEntries={[path]}>
        <UiPrefsProvider>
          <LedgerProvider>
            <Routes>
              <Route path="/stock/entry" element={<StockEntry />} />
              <Route path="/stock/movements" element={<StockMovements />} />
            </Routes>
          </LedgerProvider>
        </UiPrefsProvider>
      </MemoryRouter>
    );
  }

  it('credit purchase from a supplier saves a purchase with payable', async () => {
    mount('/stock/entry?product=p_1&type=in');
    fireEvent.change(await screen.findByLabelText(/^Supplier$/), { target: { value: 'Madina' } });
    fireEvent.click(screen.getByRole('radio', { name: /pay later/i }));
    fireEvent.change(screen.getByLabelText('Quantity for Sugar 1kg'), { target: { value: '4' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Stock In \(4\)/ })[0]);
    expect(await screen.findByText('Stock updated!')).toBeTruthy();
    await waitFor(() => {
      const saved = decodeLedger(mockStorage.getItem(STORAGE_KEY)!);
      expect(saved.purchases?.[0]?.supplierName).toBe('Madina');
      expect(saved.purchases?.[0]?.payablePaisa).toBe(48000);
    });
  });

  it('refuses credit purchase without a supplier name', async () => {
    mount('/stock/entry?product=p_1&type=in');
    fireEvent.click(await screen.findByRole('radio', { name: /pay later/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Stock In \(1\)/ })[0]);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Stock updated!')).toBeNull();
  });

  it('count all items in adjustment mode lists products', async () => {
    mount('/stock/entry?type=adjust');
    fireEvent.click(await screen.findByRole('button', { name: /Count all items/i }));
    expect(await screen.findByLabelText('Quantity for Sugar 1kg')).toBeTruthy();
  });
});
