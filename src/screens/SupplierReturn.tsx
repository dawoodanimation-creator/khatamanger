import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Trash2, Undo2 } from 'lucide-react';
import { Header } from '../components/Header';
import { Button, Card, Input, PageContainer } from '@/components/ui';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { todayISO } from '../utils/dates';
import { formatMoney } from '../utils/numberFormat';
import { supplierPayable } from '../utils/supplierPayable';
import { enqueueRows, enqueueVoid, stockRows } from '../services/sheetSync';

interface Line {
  productId: string;
  qty: string;
  cost: string; // rupees
}

/** Send goods back to a supplier: stock goes out, and it cuts what we owe or comes back as cash. */
export function SupplierReturn() {
  const { language } = useI18n();
  const tr = (en: string, ur: string) => (language === 'ur' ? ur : en);
  const { ledger, recordPurchaseReturn, reverseStockBatch } = useLedger();
  const { prefs } = useUiPrefs();
  const shop = getActiveShop(ledger);
  const [params] = useSearchParams();
  const money = (p: number) => formatMoney(p, 'Rs', prefs.numberFormat);

  const [supplier, setSupplier] = useState(params.get('supplier') ?? '');
  const [settlement, setSettlement] = useState<'credit' | 'cash'>('credit');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [undoId, setUndoId] = useState<string | null>(null);

  const products = useMemo(() => (ledger.products ?? []).filter(p => (p.shopId || shop.id) === shop.id), [ledger.products, shop.id]);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const supplierNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of ledger.purchases ?? []) if (!p.deletedAt && p.shopId === shop.id) m.set(p.supplierName.trim().toLowerCase(), p.supplierName.trim());
    return Array.from(m.values()).sort();
  }, [ledger.purchases, shop.id]);

  const owed = supplier.trim() ? supplierPayable(ledger, shop.id, supplier) : 0;
  const results = query.trim()
    ? products.filter(p => (p.stockQty ?? 0) > 0 && (p.name.toLowerCase().includes(query.trim().toLowerCase()) || (p.barcode ?? '') === query.trim())).slice(0, 6)
    : [];
  const parsed = lines.map(l => ({ ...l, p: byId.get(l.productId), q: Number(l.qty), c: Math.round((Number(l.cost) || 0) * 100) }));
  const total = parsed.reduce((s, l) => s + (l.q > 0 ? Math.round(l.q * l.c) : 0), 0);
  const applied = settlement === 'credit' ? Math.min(total, owed) : 0;
  const tooMany = parsed.find(l => l.p && l.q > (l.p.stockQty ?? 0));
  const valid = supplier.trim() && parsed.length > 0 && parsed.every(l => l.q > 0) && !tooMany;

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      const id = `pret_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ok = await recordPurchaseReturn({
        id,
        shopId: shop.id,
        date: todayISO(),
        supplierName: supplier,
        settlement,
        note,
        lines: parsed.map(l => ({ productId: l.productId, qty: l.q, unitCostPaisa: l.c })),
      });
      if (ok) {
        enqueueRows(
          stockRows({
            batchId: id,
            entryType: 'out',
            reason: 'returned_to_supplier',
            date: todayISO(),
            supplier: supplier.trim(),
            note: note.trim(),
            shop: shop.name || '',
            lines: parsed.map(l => ({ name: l.p?.name ?? '', barcode: l.p?.barcode, unit: l.p?.unit, qty: l.q, unitCostPaisa: l.c })),
          })
        );
        setLines([]);
        setNote('');
        setMsg(tr('Return saved. Stock reduced.', 'واپسی محفوظ۔ اسٹاک کم ہو گیا۔'));
      } else setMsg(tr('Could not save.', 'محفوظ نہیں ہوا۔'));
    } finally {
      setBusy(false);
    }
  }

  const history = (ledger.purchaseReturns ?? []).filter(r => r.shopId === shop.id).slice(0, 10);

  return (
    <PageContainer className="tw-grid tw-gap-3 tw-pb-56">
      <Header title={tr('Return to supplier', 'سپلائر کو مال واپس')} backTo="/suppliers" />

      <label className="tw-grid tw-gap-1 tw-text-xs tw-font-medium">
        {tr('Supplier', 'سپلائر')}
        <Input list="supplier-names" value={supplier} onChange={e => setSupplier(e.target.value)} placeholder={tr('Supplier name', 'سپلائر کا نام')} />
        <datalist id="supplier-names">{supplierNames.map(n => <option key={n} value={n} />)}</datalist>
      </label>
      {supplier.trim() && (
        <p className="tw-m-0 tw-text-xs tw-text-muted-foreground">
          {tr('You owe this supplier', 'اس سپلائر کا آپ پر بقایا')}: <strong dir="ltr">{money(owed)}</strong>
        </p>
      )}

      <div className="tw-grid tw-gap-1">
        <Input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={tr('Search product to send back', 'واپس بھیجنے والی چیز تلاش کریں')} aria-label={tr('Search products', 'مصنوعات تلاش کریں')} />
        {results.map(p => (
          <button
            key={p.id}
            type="button"
            className="tw-flex tw-min-h-[44px] tw-items-center tw-justify-between tw-rounded-lg tw-border tw-border-border tw-bg-card tw-px-3 tw-text-start tw-text-sm"
            onClick={() => {
              if (!lines.some(l => l.productId === p.id)) setLines(prev => [...prev, { productId: p.id, qty: '1', cost: String((p.costPricePaisa || 0) / 100) }]);
              setQuery('');
            }}
          >
            <span className="tw-truncate">{p.name}</span>
            <span className="tw-text-xs tw-text-muted-foreground" dir="ltr">{p.stockQty} {p.unit}</span>
          </button>
        ))}
      </div>

      {parsed.map(l => (
        <Card key={l.productId} className="tw-grid tw-gap-2 tw-p-3">
          <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
            <div className="tw-min-w-0">
              <div className="tw-truncate tw-text-sm tw-font-semibold">{l.p?.name}</div>
              <div className="tw-text-xs tw-text-muted-foreground" dir="ltr">{tr('In stock', 'اسٹاک میں')}: {l.p?.stockQty} {l.p?.unit}</div>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={`${tr('Remove', 'ہٹائیں')} ${l.p?.name}`} onClick={() => setLines(prev => prev.filter(x => x.productId !== l.productId))}>
              <Trash2 className="tw-h-4 tw-w-4 tw-text-destructive" aria-hidden="true" />
            </Button>
          </div>
          <div className="tw-grid tw-grid-cols-2 tw-gap-2">
            <label className="tw-grid tw-gap-1 tw-text-xs">
              {tr('Quantity', 'تعداد')}
              <Input type="number" inputMode="decimal" min={0} step="any" value={l.qty} onChange={e => setLines(prev => prev.map(x => (x.productId === l.productId ? { ...x, qty: e.target.value } : x)))} aria-label={`${tr('Quantity', 'تعداد')} ${l.p?.name}`} />
            </label>
            <label className="tw-grid tw-gap-1 tw-text-xs">
              {tr('Cost each (Rs)', 'قیمت فی عدد (روپے)')}
              <Input type="number" inputMode="decimal" min={0} step="any" value={l.cost} onChange={e => setLines(prev => prev.map(x => (x.productId === l.productId ? { ...x, cost: e.target.value } : x)))} aria-label={`${tr('Cost', 'قیمت')} ${l.p?.name}`} />
            </label>
          </div>
          {l.p && l.q > (l.p.stockQty ?? 0) && <p className="tw-m-0 tw-text-xs tw-text-destructive" role="alert">{tr('More than you have in stock.', 'اسٹاک سے زیادہ ہے۔')}</p>}
        </Card>
      ))}

      {history.length > 0 && (
        <section className="tw-grid tw-gap-2" aria-label={tr('Past returns', 'پچھلی واپسیاں')}>
          <h2 className="tw-m-0 tw-text-sm tw-font-bold">{tr('Past returns', 'پچھلی واپسیاں')}</h2>
          {history.map(r => (
            <Card key={r.id} className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-p-3 tw-text-sm">
              <div>
                <div className="tw-font-semibold">{r.supplierName} · {r.date}</div>
                <div className="tw-text-xs tw-text-muted-foreground">
                  {r.reversedAt ? tr('Undone', 'واپس کیا گیا') : `${money(r.totalPaisa)} · ${r.cashRefundPaisa > 0 ? `${tr('cash back', 'نقد واپس')} ${money(r.cashRefundPaisa)}` : tr('cut from balance', 'بقایا سے کم')}`}
                </div>
              </div>
              {!r.reversedAt && (
                <Button type="button" variant="outline" size="sm" onClick={() => setUndoId(r.id)}>
                  <Undo2 size={14} aria-hidden="true" />
                  {tr('Undo', 'واپس')}
                </Button>
              )}
            </Card>
          ))}
        </section>
      )}

      <div className="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-20 tw-grid tw-gap-2 tw-border-t tw-border-border tw-bg-background tw-p-3">
        {msg && <p className="tw-m-0 tw-text-xs tw-font-medium" role="status">{msg} <Link to="/stock/movements" className="tw-underline">{tr('View movements', 'حرکات دیکھیں')}</Link></p>}
        <div className="tw-flex tw-gap-2" role="radiogroup" aria-label={tr('How is it settled', 'حساب کیسے ہو')}>
          {([['credit', tr('Cut from what I owe', 'میرے بقایا سے کم')], ['cash', tr('Supplier paid cash back', 'سپلائر نے نقد واپس دیا')]] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={settlement === v}
              onClick={() => setSettlement(v)}
              className={`tw-min-h-[44px] tw-flex-1 tw-rounded-lg tw-border tw-px-2 tw-text-xs tw-font-semibold ${settlement === v ? 'tw-border-primary tw-bg-primary tw-text-primary-foreground' : 'tw-border-border tw-bg-card'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="tw-flex tw-items-center tw-justify-between tw-text-xs">
          <span>{tr('Total', 'کل')}: <strong dir="ltr">{money(total)}</strong></span>
          <span dir="ltr">{settlement === 'credit' ? `${tr('Balance cut', 'بقایا کم')} ${money(applied)}${total > applied ? ` · ${tr('cash back', 'نقد واپس')} ${money(total - applied)}` : ''}` : `${tr('Cash back', 'نقد واپس')} ${money(total)}`}</span>
        </div>
        <Input value={note} onChange={e => setNote(e.target.value)} placeholder={tr('Note (optional)', 'نوٹ (اختیاری)')} aria-label={tr('Note', 'نوٹ')} maxLength={200} />
        <Button type="button" disabled={busy || !valid} onClick={() => void save()}>
          {tr('Save return', 'واپسی محفوظ کریں')}
        </Button>
      </div>

      <AlertDialog open={undoId !== null} onOpenChange={o => !o && setUndoId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr('Undo this return?', 'یہ واپسی کینسل کریں؟')}</AlertDialogTitle>
            <AlertDialogDescription>{tr('Stock comes back and what you owe the supplier goes back up.', 'اسٹاک واپس آ جائے گا اور سپلائر کا بقایا پہلے جیسا ہو جائے گا۔')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr('Keep', 'رہنے دیں')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const id = undoId; setUndoId(null); if (id) void reverseStockBatch(id).then(ok => ok && enqueueVoid(id)); }}>{tr('Undo return', 'واپسی کینسل')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}
