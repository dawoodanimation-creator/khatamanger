import { describe, expect, test } from 'vitest';
import { emptyLedger, type Ledger } from '../models/ledger';
import { computeSaleGrossProfit, computeSaleLineTotal } from '../models/sale';
import { completeSale, voidSale, saveProduct, adjustStock } from '../state/mutations';
import { migrateLedgerToV5 } from './migrationV5';
import { decodeLedger, encodeLedger } from './backup';
import { balanceFor } from './balance';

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
    expect(JSON.parse(json).schemaVersion).toBe(5);
    const decoded = decodeLedger(json);
    const migrated = migrateLedgerToV5(decoded);
    expect(migrated.products?.[0].stockQty).toBe(19);
    expect(migrated.stockMovements).toHaveLength(5);
  });
});
