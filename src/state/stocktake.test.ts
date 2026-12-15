import { describe, expect, it } from 'vitest';
import { emptyLedger } from '../models/ledger';
import { applyStockEntryBatch, completeStocktake, reverseStockBatch, saveProduct } from './mutations';
import { stocktakeTotals } from '../models/stocktake';
import { decodeLedger, encodeLedger } from '../utils/backup';
import type { Product } from '../models/product';

const prod = (id: string, cost: number): Product =>
  ({ id, shopId: 'shop_default', name: id, unit: 'pcs', costPricePaisa: cost, salePricePaisa: cost * 2, stockQty: 0, lowStockLevel: 1 }) as Product;
function base() {
  let l = emptyLedger();
  l = saveProduct(l, prod('a', 1000), 10);
  l = saveProduct(l, prod('b', 500), 4);
  l = saveProduct(l, prod('c', 200), 7);
  return l;
}
const qty = (l: ReturnType<typeof base>, id: string) => l.products?.find(p => p.id === id)?.stockQty;

describe('stocktake', () => {
  it('corrects only counted products and records the difference', () => {
    const l = completeStocktake(base(), { id: 'st1', lines: [{ productId: 'a', countedQty: 8 }, { productId: 'b', countedQty: 6 }] });
    expect(qty(l, 'a')).toBe(8);
    expect(qty(l, 'b')).toBe(6);
    expect(qty(l, 'c')).toBe(7); // not counted, untouched
    const t = stocktakeTotals(l.stocktakes![0]);
    expect(t).toMatchObject({ counted: 2, varianceLines: 2, shortagePaisa: 2000, surplusPaisa: 1000, netPaisa: -1000 });
  });

  it('is idempotent and rejects bad quantities', () => {
    const once = completeStocktake(base(), { id: 'st1', lines: [{ productId: 'a', countedQty: 8 }] });
    expect(completeStocktake(once, { id: 'st1', lines: [{ productId: 'a', countedQty: 1 }] }).stocktakes).toHaveLength(1);
    expect(() => completeStocktake(base(), { lines: [{ productId: 'a', countedQty: -1 }] })).toThrow();
    expect(() => completeStocktake(base(), { lines: [] })).toThrow();
  });

  it('undo restores stock and marks the count undone', () => {
    let l = completeStocktake(base(), { id: 'st1', lines: [{ productId: 'a', countedQty: 3 }] });
    l = reverseStockBatch(l, 'st1');
    expect(qty(l, 'a')).toBe(10);
    expect(l.stocktakes![0].reversedAt).toBeTruthy();
  });

  it('survives backup and restore', () => {
    const l = completeStocktake(base(), { id: 'st1', note: 'Shelf 2', lines: [{ productId: 'a', countedQty: 8 }] });
    const back = decodeLedger(encodeLedger(l));
    expect(back.stocktakes).toHaveLength(1);
    expect(back.stocktakes![0]).toMatchObject({ id: 'st1', note: 'Shelf 2' });
    expect(back.stocktakes![0].lines[0]).toMatchObject({ systemQty: 10, countedQty: 8, unitCostPaisa: 1000 });
  });
});

describe('stock-in undo restores cost and price', () => {
  it('puts back the previous cost and sale price', () => {
    let l = base();
    l = applyStockEntryBatch(l, { batchId: 'in1', entryType: 'in', reason: 'purchase', lines: [{ productId: 'a', qty: 10, unitCostPaisa: 2000, salePricePaisa: 5000 }] });
    expect(l.products!.find(p => p.id === 'a')!.costPricePaisa).toBe(1500);
    l = reverseStockBatch(l, 'in1');
    const a = l.products!.find(p => p.id === 'a')!;
    expect(a.costPricePaisa).toBe(1000);
    expect(a.salePricePaisa).toBe(2000);
    expect(a.stockQty).toBe(10);
  });

  it('does not overwrite a cost the owner changed afterwards', () => {
    let l = base();
    l = applyStockEntryBatch(l, { batchId: 'in1', entryType: 'in', reason: 'purchase', lines: [{ productId: 'a', qty: 10, unitCostPaisa: 2000 }] });
    l = saveProduct(l, { ...l.products!.find(p => p.id === 'a')!, costPricePaisa: 1700 });
    l = reverseStockBatch(l, 'in1');
    expect(l.products!.find(p => p.id === 'a')!.costPricePaisa).toBe(1700);
  });
});
