/**
 * Google Sheet register. Every stock entry and every sale line becomes one row in the owner's own
 * Google Sheet through a small Apps Script web app (docs/google-sheet/Code.gs).
 *
 * - Optional and off by default; the URL and token live only on this device (localStorage).
 * - Offline-safe: rows wait in a queue and are sent when online. Each row has a stable entry_id and
 *   the script ignores ids it already has, so a retry can never create a duplicate row.
 * - It is a register/report copy, not the backup (that is the cloud snapshot / file backup).
 */

export const SHEET_CONFIG_KEY = 'khata.sheet_sync.v1';
export const SHEET_QUEUE_KEY = 'khata.sheet_sync.queue.v1';
export const SHEET_STATUS_KEY = 'khata.sheet_sync.status.v1';
export const SHEET_EVENT = 'khata:sheet-sync';
const MAX_QUEUE = 2000;
const BATCH = 25;

export interface SheetConfig {
  enabled: boolean;
  url: string;
  token: string;
}

export interface SheetRow {
  entry_id: string;
  timestamp: string;
  kind: 'stock' | 'sale';
  type: string; // in | out | adjust | sale
  barcode: string;
  product: string;
  qty: number;
  unit: string;
  cost: number; // rupees
  sale_price: number; // rupees
  line_total: number; // rupees
  supplier: string;
  reason: string;
  note: string;
  shop: string;
  device: string;
}

export type SheetOp =
  | { id: string; op: 'append'; rows: SheetRow[] }
  | { id: string; op: 'void'; prefix: string };

export interface SheetStatus {
  at: string;
  ok: boolean;
  error?: string;
}

const rupees = (paisa: number | undefined) => Math.round(((paisa ?? 0) / 100) * 100) / 100;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full/unavailable: the queue simply cannot grow
  }
}
function notify() {
  try {
    window.dispatchEvent(new Event(SHEET_EVENT));
  } catch {
    // no window (tests)
  }
}

export function getSheetConfig(): SheetConfig {
  return { enabled: false, url: '', token: '', ...read<Partial<SheetConfig>>(SHEET_CONFIG_KEY, {}) };
}
export function saveSheetConfig(cfg: SheetConfig) {
  write(SHEET_CONFIG_KEY, { ...cfg, url: cfg.url.trim(), token: cfg.token.trim() });
  notify();
}
export function isSheetReady(cfg = getSheetConfig()): boolean {
  return cfg.enabled && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(cfg.url) && cfg.token.length >= 8;
}
export function readQueue(): SheetOp[] {
  return read<SheetOp[]>(SHEET_QUEUE_KEY, []);
}
export function readSheetStatus(): SheetStatus | null {
  return read<SheetStatus | null>(SHEET_STATUS_KEY, null);
}
function setStatus(s: SheetStatus) {
  write(SHEET_STATUS_KEY, s);
  notify();
}

function deviceName(): string {
  const key = 'khata.device_name';
  try {
    let v = localStorage.getItem(key);
    if (!v) {
      v = `dev_${Math.random().toString(36).slice(2, 6)}`;
      localStorage.setItem(key, v);
    }
    return v;
  } catch {
    return 'device';
  }
}

export interface StockRowsInput {
  batchId: string;
  entryType: 'in' | 'out' | 'adjust';
  reason: string;
  date: string;
  supplier?: string;
  note?: string;
  shop: string;
  lines: Array<{
    name: string;
    barcode?: string;
    unit?: string;
    qty: number;
    unitCostPaisa?: number;
    salePricePaisa?: number;
  }>;
}

export function stockRows(i: StockRowsInput, now = new Date()): SheetRow[] {
  const device = deviceName();
  return i.lines.map((l, idx) => ({
    entry_id: `${i.batchId}_${idx}`,
    timestamp: now.toISOString(),
    kind: 'stock',
    type: i.entryType,
    barcode: l.barcode ?? '',
    product: l.name,
    qty: l.qty,
    unit: l.unit ?? '',
    cost: rupees(l.unitCostPaisa),
    sale_price: rupees(l.salePricePaisa),
    line_total: i.entryType === 'in' ? rupees(Math.round((l.unitCostPaisa ?? 0) * l.qty)) : 0,
    supplier: i.supplier ?? '',
    reason: i.entryType === 'adjust' ? `${i.reason} (counted quantity)` : i.reason,
    note: i.note ?? '',
    shop: i.shop,
    device,
  }));
}

export interface SaleRowsInput {
  saleId: string;
  shop: string;
  customer?: string;
  paymentMethod: string;
  note?: string;
  lines: Array<{
    name: string;
    barcode?: string;
    unit?: string;
    qty: number;
    unitPricePaisa: number;
    unitCostPaisa?: number;
    discountPaisa?: number;
  }>;
}

export function saleRows(i: SaleRowsInput, now = new Date()): SheetRow[] {
  const device = deviceName();
  return i.lines.map((l, idx) => ({
    entry_id: `${i.saleId}_${idx}`,
    timestamp: now.toISOString(),
    kind: 'sale',
    type: 'sale',
    barcode: l.barcode ?? '',
    product: l.name,
    qty: l.qty,
    unit: l.unit ?? '',
    cost: rupees(l.unitCostPaisa),
    sale_price: rupees(l.unitPricePaisa),
    line_total: rupees(Math.round(l.unitPricePaisa * l.qty) - (l.discountPaisa ?? 0)),
    supplier: '',
    reason: i.paymentMethod,
    note: [i.customer ? `Customer: ${i.customer}` : '', i.note ?? ''].filter(Boolean).join(' · '),
    shop: i.shop,
    device,
  }));
}

function uid() {
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Queue rows for the Sheet. Does nothing unless the owner has set the Sheet up and switched it on. */
export function enqueueRows(rows: SheetRow[]) {
  if (!rows.length || !isSheetReady()) return;
  const q = readQueue();
  q.push({ id: uid(), op: 'append', rows });
  write(SHEET_QUEUE_KEY, q.slice(-MAX_QUEUE));
  notify();
}

/** Undo of a stock batch: the script marks every row of that batch as voided (never deletes). */
export function enqueueVoid(batchId: string) {
  if (!isSheetReady()) return;
  const q = readQueue();
  q.push({ id: uid(), op: 'void', prefix: `${batchId}_` });
  write(SHEET_QUEUE_KEY, q.slice(-MAX_QUEUE));
  notify();
}

interface ServerReply {
  ok: boolean;
  error?: string;
  results?: Array<{ id: string; ok: boolean; error?: string }>;
}

async function post(cfg: SheetConfig, body: unknown): Promise<ServerReply> {
  // text/plain keeps this a "simple" request: no CORS preflight, which Apps Script cannot answer
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: cfg.token, ...(body as object) }),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as ServerReply;
}

function friendly(err: unknown): string {
  const m = String((err as Error)?.message ?? err);
  if (/unauthor/i.test(m)) return 'Wrong token. Copy the token from the Sheet script again.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No internet or the script address is wrong.';
  return m.slice(0, 160);
}

let flushing = false;

/** Send queued rows. Safe to call any time; at most one flush runs at once. */
export async function flushSheetQueue(): Promise<{ sent: number; left: number; error?: string }> {
  const cfg = getSheetConfig();
  if (!isSheetReady(cfg) || flushing) return { sent: 0, left: readQueue().length };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { sent: 0, left: readQueue().length };
  flushing = true;
  let sent = 0;
  try {
    for (;;) {
      const q = readQueue();
      if (!q.length) break;
      const chunk = q.slice(0, BATCH);
      const reply = await post(cfg, { action: 'batch', ops: chunk });
      if (!reply.ok) throw new Error(reply.error || 'Server rejected the request');
      const done = new Set((reply.results ?? []).filter(r => r.ok).map(r => r.id));
      const failed = (reply.results ?? []).find(r => !r.ok);
      // keep anything the server did not confirm; keep queue order for the rest
      const rest = readQueue().filter(op => !done.has(op.id));
      write(SHEET_QUEUE_KEY, rest);
      sent += done.size;
      if (failed || done.size === 0) throw new Error(failed?.error || 'Server did not confirm rows');
    }
    setStatus({ at: new Date().toISOString(), ok: true });
    return { sent, left: 0 };
  } catch (e) {
    const error = friendly(e);
    setStatus({ at: new Date().toISOString(), ok: false, error });
    return { sent, left: readQueue().length, error };
  } finally {
    flushing = false;
    notify();
  }
}

/** "Test connection": asks the script to confirm the token and make sure the tabs exist. */
export async function testSheetConnection(cfg: SheetConfig): Promise<{ ok: boolean; message: string }> {
  try {
    const reply = await post({ ...cfg, enabled: true }, { action: 'ping' });
    if (!reply.ok) return { ok: false, message: friendly(reply.error || 'Server rejected the request') };
    return { ok: true, message: 'Connected. The Sheet is ready.' };
  } catch (e) {
    return { ok: false, message: friendly(e) };
  }
}
