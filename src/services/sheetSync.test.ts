// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enqueueRows,
  enqueueVoid,
  flushSheetQueue,
  readQueue,
  saleRows,
  saveSheetConfig,
  stockRows,
} from './sheetSync';

const URL_OK = 'https://script.google.com/macros/s/AKfycbxTEST123/exec';

function on() {
  saveSheetConfig({ enabled: true, url: URL_OK, token: 'secret-token' });
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('row builders', () => {
  it('builds stable ids and rupee amounts for stock-in', () => {
    const rows = stockRows({
      batchId: 'se_1', entryType: 'in', reason: 'purchase', date: '2026-12-11', supplier: 'Ali', shop: 'Shop',
      lines: [{ name: 'Rice', barcode: '123', unit: 'kg', qty: 3, unitCostPaisa: 15050, salePricePaisa: 18000 }],
    });
    expect(rows[0]).toMatchObject({ entry_id: 'se_1_0', type: 'in', cost: 150.5, sale_price: 180, line_total: 451.5, supplier: 'Ali' });
  });
  it('sale rows use line total minus discount', () => {
    const rows = saleRows({
      saleId: 'sale_9', shop: 'S', paymentMethod: 'cash',
      lines: [{ name: 'Tea', qty: 2, unitPricePaisa: 5000, discountPaisa: 500 }],
    });
    expect(rows[0]).toMatchObject({ entry_id: 'sale_9_0', kind: 'sale', line_total: 95 });
  });
});

describe('queue', () => {
  it('does nothing while the sheet is not set up', () => {
    enqueueRows(saleRows({ saleId: 's', shop: '', paymentMethod: 'cash', lines: [{ name: 'x', qty: 1, unitPricePaisa: 100 }] }));
    expect(readQueue()).toHaveLength(0);
  });

  it('keeps ops on network failure and removes them after the server confirms', async () => {
    on();
    enqueueRows(stockRows({ batchId: 'b', entryType: 'in', reason: 'r', date: 'd', shop: '', lines: [{ name: 'A', qty: 1 }] }));
    enqueueVoid('b');
    expect(readQueue()).toHaveLength(2);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const bad = await flushSheetQueue();
    expect(bad.error).toBeTruthy();
    expect(readQueue()).toHaveLength(2);

    const fetchOk = vi.fn(async (_u: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(body.token).toBe('secret-token');
      expect((init.headers as Record<string, string>)['Content-Type']).toMatch(/^text\/plain/);
      return new Response(JSON.stringify({ ok: true, results: body.ops.map((o: { id: string }) => ({ id: o.id, ok: true })) }));
    });
    vi.stubGlobal('fetch', fetchOk);
    const good = await flushSheetQueue();
    expect(good.sent).toBe(2);
    expect(readQueue()).toHaveLength(0);
  });

  it('wrong token keeps rows and reports it', async () => {
    on();
    enqueueRows(stockRows({ batchId: 'b', entryType: 'in', reason: 'r', date: 'd', shop: '', lines: [{ name: 'A', qty: 1 }] }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'unauthorized' }))));
    const r = await flushSheetQueue();
    expect(r.error).toMatch(/token/i);
    expect(readQueue()).toHaveLength(1);
  });
});
