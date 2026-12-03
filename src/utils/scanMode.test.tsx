// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { NewSale } from '../screens/NewSale';
import { STORAGE_KEY } from '../state/storage';
import { emptyLedger } from '../models/ledger';
import { saveProduct } from '../state/mutations';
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

describe('Step 6: Fast barcode scan mode, hold/resume bills, quick cash', () => {
  beforeEach(() => {
    storageMap.clear();
    let ledger = emptyLedger();
    ledger = saveProduct(ledger, {
      id: 'prod_scan_1',
      name: 'Tapal Danedar 900g',
      barcode: '8961001001001',
      costPricePaisa: 120000,
      salePricePaisa: 145000,
      stockQty: 10,
      lowStockLevel: 2,
      unit: 'pcs',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    });
    mockStorage.setItem(STORAGE_KEY, encodeLedger(ledger));
  });

  it('supports continuous scan mode, qty increment, not-found inline banner, hold/resume, and quick cash', async () => {
    render(
      <MemoryRouter initialEntries={['/sales/new']}>
        <UiPrefsProvider>
          <LedgerProvider>
            <NewSale />
          </LedgerProvider>
        </UiPrefsProvider>
      </MemoryRouter>
    );

    const scanToggle = await screen.findByRole('button', { name: /scan mode/i });
    fireEvent.click(scanToggle);

    const barcodeInput = await screen.findByPlaceholderText(/type \/ scan barcode/i);

    // Scan valid barcode twice -> qty increments to 2
    fireEvent.change(barcodeInput, { target: { value: '8961001001001' } });
    fireEvent.submit(barcodeInput.closest('form')!);
    expect(await screen.findByText(/×1/)).toBeTruthy();

    fireEvent.change(barcodeInput, { target: { value: '8961001001001' } });
    fireEvent.submit(barcodeInput.closest('form')!);
    expect(await screen.findByText(/×2/)).toBeTruthy();

    // Scan an unknown barcode -> inline Not found banner with Add product link
    fireEvent.change(barcodeInput, { target: { value: '9999999999999' } });
    fireEvent.submit(barcodeInput.closest('form')!);

    expect(await screen.findByText(/9999999999999/)).toBeTruthy();
    const addProductLink = screen.getByRole('link', { name: /add product/i });
    expect(addProductLink.getAttribute('href')).toBe('/items/new?barcode=9999999999999');

    // Open cart sheet -> Step 1 Cart -> Continue to Payment -> verify Quick cash buttons
    const reviewBtn = await screen.findByRole('button', { name: /review/i });
    fireEvent.click(reviewBtn);

    const continueBtn = await screen.findByRole('button', { name: /continue to payment/i });
    fireEvent.click(continueBtn);

    const exactBtn = await screen.findByRole('button', { name: /^exact$/i });
    expect(exactBtn).toBeTruthy();
    const rs5000Btn = screen.getByRole('button', { name: /rs 5,000/i });
    fireEvent.click(rs5000Btn);
    expect(await screen.findByText(/change due/i)).toBeTruthy();

    // Close cart sheet and hold bill
    const closeBtns = screen.getAllByRole('button', { name: /close/i });
    fireEvent.click(closeBtns[closeBtns.length - 1]);

    const holdBtn = await screen.findByRole('button', { name: /hold bill/i });
    fireEvent.click(holdBtn);

    const heldBtn = await screen.findByRole('button', { name: /held bills \(1\)/i });
    fireEvent.click(heldBtn);
    const resumeBtn = await screen.findByRole('button', { name: /^resume$/i });
    fireEvent.click(resumeBtn);
    expect(await screen.findByRole('button', { name: /hold bill/i })).toBeTruthy();
  });
});
