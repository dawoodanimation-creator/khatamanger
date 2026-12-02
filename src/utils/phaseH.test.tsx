// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { encodeCode128B, code128ToSvgBars } from './code128';
import { computeChartAxisScale } from '../components/SalesExpensesChart';
import {
  computeEan13CheckDigit,
  generateUniqueShopBarcode,
  paginateLabels,
} from './barcodeLabels';
import {
  computeVirtualWindow,
  filterAndSortRows,
  nextActiveRowIndex,
} from './tableUtils';
import { emptyLedger } from '../models/ledger';
import { encodeLedger } from './backup';
import { STORAGE_KEY } from '../state/storage';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { ItemsDesktopTable } from '../components/ItemsDesktopTable';
import type { Product } from '../models/product';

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
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: mockStorage,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      writable: true,
      value: mockStorage,
    });
  }
});

beforeEach(() => storageMap.clear());
afterEach(() => cleanup());

describe('Phase H - Desktop tables, Code128 encoder, and barcode labels', () => {
  test('Code128 Set B encoder matches ISO/IEC 15417 vectors and checksums', () => {
    // Vector 1: "A" -> StartB(104), 'A'(33) => (104 + 1*33) % 103 = 137 % 103 = 34, Stop(106)
    const encA = encodeCode128B('A');
    expect(encA.codes).toEqual([104, 33, 34, 106]);
    expect(encA.checksum).toBe(34);
    expect(encA.totalModules).toBe(11 * 3 + 13); // 46 modules

    // Vector 2: "AIM" -> StartB(104), A(33), I(41), M(45)
    // Sum = 104 + 1*33 + 2*41 + 3*45 = 104 + 33 + 82 + 135 = 354; 354 % 103 = 45
    const encAIM = encodeCode128B('AIM');
    expect(encAIM.codes).toEqual([104, 33, 41, 45, 45, 106]);
    expect(encAIM.checksum).toBe(45);
    expect(encAIM.totalModules).toBe(11 * 5 + 13); // 68 modules

    const svg = code128ToSvgBars(encAIM, 10);
    expect(svg.viewBoxWidth).toBe(68 + 20);
    expect(svg.bars.length).toBeGreaterThan(10);
    expect(svg.bars[0].x).toBe(10);
  });

  test('label layout maths computes exact sheets and items per sheet for all presets', () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);

    const a4_3x8 = paginateLabels(items, 'a4_3x8');
    expect(a4_3x8.perSheet).toBe(24);
    expect(a4_3x8.totalSheets).toBe(2);
    expect(a4_3x8.sheets[0].items).toHaveLength(24);
    expect(a4_3x8.sheets[1].items).toHaveLength(1);

    const a4_2x5 = paginateLabels(items, 'a4_2x5');
    expect(a4_2x5.perSheet).toBe(10);
    expect(a4_2x5.totalSheets).toBe(3);
    expect(a4_2x5.sheets[2].items).toHaveLength(5);

    const thermal = paginateLabels([1, 2, 3], 'thermal_50x30');
    expect(thermal.perSheet).toBe(1);
    expect(thermal.totalSheets).toBe(3);
  });

  test('unique internal barcode generation creates valid non-colliding EAN-13 codes per shop', () => {
    const existing: Product[] = [
      {
        id: 'p1',
        shopId: 'shop_default',
        name: 'Item 1',
        barcode: '2001234567892',
        unit: 'pcs',
        costPricePaisa: 1000,
        salePricePaisa: 1500,
        stockQty: 5,
        lowStockLevel: 2,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const generated = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const code = generateUniqueShopBarcode(existing, 'shop_default', generated);
      expect(code).toMatch(/^200\d{10}$/);
      expect(code[12]).toBe(computeEan13CheckDigit(code.slice(0, 12)));
      expect(code).not.toBe('2001234567892');
      expect(generated.has(code)).toBe(false);
      generated.add(code);
    }
  });

  test('sorting, filtering, and windowing 5,000 rows completes rapidly', () => {
    const products: Product[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `p_${i}`,
      shopId: 'shop_default',
      name: `Product ${String(5000 - i).padStart(4, '0')}`,
      barcode: `896000${String(i).padStart(6, '0')}`,
      category: i % 2 === 0 ? 'Grocery' : 'Beverages',
      unit: 'pcs',
      costPricePaisa: 1000 + i,
      salePricePaisa: 1500 + i,
      stockQty: i % 50,
      lowStockLevel: 5,
      createdAt: '',
      updatedAt: '',
    }));

    const t0 = performance.now();
    const filtered = filterAndSortRows(
      products,
      'grocery',
      (p, q) =>
        p.name.toLowerCase().includes(q) || (p.category?.toLowerCase().includes(q) ?? false),
      (a, b) => a.name.localeCompare(b.name),
      'asc'
    );
    const win = computeVirtualWindow(filtered.length, 26000, 520, 52, 8);
    const elapsedMs = performance.now() - t0;

    expect(filtered).toHaveLength(2500);
    expect(win.endIndex - win.startIndex).toBeLessThanOrEqual(27);
    expect(elapsedMs).toBeLessThan(250);
  });

  test('keyboard navigation helpers and ItemsDesktopTable handle /, ArrowDown, and Enter', () => {
    expect(nextActiveRowIndex(-1, 5, 'ArrowDown')).toBe(0);
    expect(nextActiveRowIndex(0, 5, 'ArrowDown')).toBe(1);
    expect(nextActiveRowIndex(4, 5, 'ArrowDown')).toBe(4);
    expect(nextActiveRowIndex(0, 5, 'ArrowUp')).toBe(0);
    expect(nextActiveRowIndex(3, 5, 'Home')).toBe(0);
    expect(nextActiveRowIndex(0, 5, 'End')).toBe(4);
    expect(nextActiveRowIndex(0, 0, 'ArrowDown')).toBe(-1);

    const ledger = {
      ...emptyLedger(),
      products: [
        {
          id: 'p_alpha',
          shopId: 'shop_default',
          name: 'Alpha Sugar',
          barcode: '111111',
          unit: 'kg' as const,
          costPricePaisa: 10000,
          salePricePaisa: 12000,
          stockQty: 10,
          lowStockLevel: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'p_beta',
          shopId: 'shop_default',
          name: 'Beta Tea',
          barcode: '222222',
          unit: 'packet' as const,
          costPricePaisa: 20000,
          salePricePaisa: 25000,
          stockQty: 8,
          lowStockLevel: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    localStorage.setItem(STORAGE_KEY, encodeLedger(ledger));

    render(
      <MemoryRouter initialEntries={['/items']}>
        <LedgerProvider>
          <UiPrefsProvider>
            <Routes>
              <Route path="/items" element={<ItemsDesktopTable />} />
              <Route path="/items/:productId" element={<div>Detail Opened</div>} />
            </Routes>
          </UiPrefsProvider>
        </LedgerProvider>
      </MemoryRouter>
    );

    const tableContainer = screen.getByLabelText('Products & Stock');
    const searchInput = screen.getByPlaceholderText(/Search items/i);

    fireEvent.keyDown(tableContainer, { key: '/' });
    expect(document.activeElement).toBe(searchInput);

    // Move focus out of search with ArrowDown into table rows, then Enter opens Alpha Sugar
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(tableContainer, { key: 'Enter' });
    expect(screen.getByText('Detail Opened')).toBeTruthy();
  });

  test('SalesExpensesChart caps y-axis at 95th percentile on large outlier', () => {
    const normal = Array.from({ length: 10 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      label: `Nov ${i + 1}`,
      salesPaisa: 10000 + i * 500,
      expensesPaisa: 5000,
    }));
    expect(computeChartAxisScale(normal).isCapped).toBe(false);

    const withOutlier = [
      ...normal,
      { date: '2026-11-20', label: 'Nov 20', salesPaisa: 500000, expensesPaisa: 5000 },
    ];
    const res = computeChartAxisScale(withOutlier);
    expect(res.isCapped).toBe(true);
    expect(res.axisMaxPaisa).toBeLessThan(500000);
  });
});
