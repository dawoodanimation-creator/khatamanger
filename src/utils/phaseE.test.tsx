// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { emptyLedger, type Ledger } from '../models/ledger';
import { migrateLedgerToV4 } from './migrationV4';
import { calculateStock, getStockStatus, formatStockQty } from './stock';
import {
  addTransaction,
  adjustStock,
  deleteCustomer,
  deleteTransaction,
  importProducts,
  saveProduct,
} from '../state/mutations';
import { decodeLedger, encodeLedger } from './backup';
import { exportProductsToCsv, parseProductsCsv } from './productCsv';
import { useBarcodeScannerHardware } from './useBarcodeScannerHardware';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Phase E - Inventory, Stock Movements, Barcodes, and CSV', () => {
  test('v3 -> v4 migration initializes arrays and synthesizes opening movements when needed', () => {
    const base = emptyLedger();
    const v3WithRawProduct: Ledger = {
      ...base,
      products: [
        {
          id: 'p1',
          shopId: 'shop_default',
          name: 'Sugar 1kg',
          unit: 'kg',
          costPricePaisa: 12000,
          salePricePaisa: 15000,
          stockQty: 25,
          lowStockLevel: 5,
          createdAt: '2026-11-01T10:00:00.000Z',
          updatedAt: '2026-11-01T10:00:00.000Z',
        },
      ],
    };

    const migrated = migrateLedgerToV4(v3WithRawProduct);
    expect(migrated.products).toHaveLength(1);
    expect(migrated.products?.[0].stockQty).toBe(25);
    expect(migrated.stockMovements).toHaveLength(1);
    expect(migrated.stockMovements?.[0].reason).toBe('opening');
    expect(migrated.stockMovements?.[0].qty).toBe(25);
  });

  test('stock movements are source of truth: save, adjust, sell via khata, and reverse on delete', () => {
    let ledger: Ledger = {
      ...emptyLedger(),
      customers: [{ id: 'c1', name: 'Bilal', phone: '03001234567', note: '', shopId: 'shop_default' }],
    };

    ledger = saveProduct(
      ledger,
      {
        id: 'p1',
        shopId: 'shop_default',
        name: 'Tapal Danedar 900g',
        barcode: '8961014200011',
        unit: 'packet',
        costPricePaisa: 140000,
        salePricePaisa: 165000,
        stockQty: 0,
        lowStockLevel: 5,
        createdAt: '',
        updatedAt: '',
      },
      10
    );

    expect(ledger.products?.[0].stockQty).toBe(10);
    expect(ledger.stockMovements).toHaveLength(1);

    // Adjust +5 via purchase
    ledger = adjustStock(ledger, {
      productId: 'p1',
      shopId: 'shop_default',
      qty: 5,
      reason: 'purchase',
      date: '2026-12-01',
    });
    expect(ledger.products?.[0].stockQty).toBe(15);
    expect(calculateStock('p1', ledger.stockMovements)).toBe(15);

    // Sell 12 units on credit + 1 manual non-product item (should NOT create product movement)
    ledger = addTransaction(ledger, {
      id: 'tx1',
      customerId: 'c1',
      shopId: 'shop_default',
      kind: 'credit',
      amountPaisa: 1980000,
      date: '2026-12-01',
      createdAt: '2026-12-01T10:00:00.000Z',
      note: 'Tea sale',
      items: [
        { id: 'item1', productId: 'p1', name: 'Tapal Danedar 900g', qty: 12, pricePaisa: 165000 },
        { id: 'manual1', name: 'Delivery fee', qty: '1', pricePaisa: 0 },
      ],
    });

    expect(ledger.products?.[0].stockQty).toBe(3);
    expect(getStockStatus(ledger.products![0])).toBe('low');
    expect(ledger.stockMovements?.filter(m => m.refId === 'tx1')).toHaveLength(1);

    // Delete transaction -> stock returns to 15
    ledger = deleteTransaction(ledger, 'tx1');
    expect(ledger.products?.[0].stockQty).toBe(15);
    expect(ledger.stockMovements?.filter(m => m.refId === 'tx1')).toHaveLength(0);

    // Sell again and delete customer -> stock returns to 15
    ledger = addTransaction(ledger, {
      id: 'tx2',
      customerId: 'c1',
      shopId: 'shop_default',
      kind: 'credit',
      amountPaisa: 1650000,
      date: '2026-12-01',
      createdAt: '2026-12-01T11:00:00.000Z',
      note: '',
      items: [{ id: 'item2', productId: 'p1', name: 'Tapal Danedar 900g', qty: 15, pricePaisa: 165000 }],
    });
    expect(ledger.products?.[0].stockQty).toBe(0);
    expect(getStockStatus(ledger.products![0])).toBe('out');
    expect(formatStockQty(2.5, 'kg')).toBe('2.5 kg');

    ledger = deleteCustomer(ledger, 'c1');
    expect(ledger.products?.[0].stockQty).toBe(15);
  });

  test('barcode uniqueness is enforced per shop and allowed across separate shops', () => {
    let ledger: Ledger = {
      ...emptyLedger(),
      shops: [
        { id: 'shop_a', name: 'Shop A', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'shop_b', name: 'Shop B', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      activeShopId: 'shop_a',
    };

    ledger = saveProduct(ledger, {
      id: 'pa1',
      shopId: 'shop_a',
      name: 'Milk Pack',
      barcode: '1234567890',
      unit: 'litre',
      costPricePaisa: 25000,
      salePricePaisa: 29000,
      stockQty: 0,
      lowStockLevel: 5,
      createdAt: '',
      updatedAt: '',
    });

    // Duplicate barcode in same shop throws
    expect(() =>
      saveProduct(ledger, {
        id: 'pa2',
        shopId: 'shop_a',
        name: 'Duplicate Milk',
        barcode: '1234567890',
        unit: 'litre',
        costPricePaisa: 25000,
        salePricePaisa: 29000,
        stockQty: 0,
        lowStockLevel: 5,
        createdAt: '',
        updatedAt: '',
      })
    ).toThrow(/Barcode already exists/);

    // Same barcode in shop_b succeeds and round-trips through v4 backup
    ledger = saveProduct(ledger, {
      id: 'pb1',
      shopId: 'shop_b',
      name: 'Milk Pack Shop B',
      barcode: '1234567890',
      unit: 'litre',
      costPricePaisa: 25000,
      salePricePaisa: 29000,
      stockQty: 0,
      lowStockLevel: 5,
      createdAt: '',
      updatedAt: '',
    });

    const decoded = decodeLedger(encodeLedger(ledger));
    expect(decoded.products).toHaveLength(2);
  });

  test('product CSV export and import parse new vs update rows and skip invalid rows', () => {
    let ledger = emptyLedger();
    ledger = saveProduct(
      ledger,
      {
        id: 'p_exist',
        shopId: 'shop_default',
        name: 'Rice Basmati',
        barcode: '999000111',
        unit: 'kg',
        costPricePaisa: 28000,
        salePricePaisa: 34000,
        stockQty: 0,
        lowStockLevel: 10,
        createdAt: '',
        updatedAt: '',
      },
      20
    );

    const exportedCsv = exportProductsToCsv(ledger.products ?? []);
    expect(exportedCsv).toContain('Rice Basmati,999000111');
    expect(exportedCsv).toContain('340.00');

    const importCsv = [
      'name,barcode,sku,category,unit,cost_price,sale_price,initial_stock,low_stock_level',
      'Rice Basmati Super,999000111,R-01,Grocery,kg,300,360,50,8',
      ',111222,,Invalid,pcs,10,20,5,2',
      '"Cooking Oil, 5L",888777666,OIL-5,Grocery,litre,2400,2650,12,3',
    ].join('\n');

    const preview = parseProductsCsv(importCsv, ledger.products ?? [], 'shop_default');
    expect(preview.updateCount).toBe(1);
    expect(preview.newCount).toBe(1);
    expect(preview.errors).toEqual([{ row: 3, reason: 'Product name is required' }]);

    ledger = importProducts(ledger, preview.parsedProducts);
    expect(ledger.products).toHaveLength(2);
    const updatedRice = ledger.products?.find(p => p.id === 'p_exist');
    expect(updatedRice?.name).toBe('Rice Basmati Super');
    expect(updatedRice?.salePricePaisa).toBe(36000);
    expect(updatedRice?.stockQty).toBe(20); // Existing product stock preserved from movements
    const newOil = ledger.products?.find(p => p.barcode === '888777666');
    expect(newOil?.name).toBe('Cooking Oil, 5L');
    expect(newOil?.stockQty).toBe(12);
  });

  test('hardware barcode scanner burst hook fires on rapid burst + Enter and ignores input typing', () => {
    vi.useFakeTimers();
    const onScan = vi.fn();

    function TestHarness() {
      useBarcodeScannerHardware(onScan, true);
      return <input aria-label="test-input" />;
    }

    const { getByLabelText } = render(<TestHarness />);

    // Rapid burst on window
    const code = '89610142';
    for (const ch of code) {
      vi.advanceTimersByTime(15);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
    }
    vi.advanceTimersByTime(15);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith('89610142');

    // Typing inside an input should be ignored
    const input = getByLabelText('test-input');
    for (const ch of '12345') {
      vi.advanceTimersByTime(10);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
    }
    vi.advanceTimersByTime(10);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onScan).toHaveBeenCalledTimes(1);
  });
});
