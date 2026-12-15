import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ScanLine, Search, ClipboardCheck, Undo2 } from 'lucide-react';
import { Header } from '../components/Header';
import { InlineBarcodeScanner } from '../components/InlineBarcodeScanner';
import { Button, Card, Input, PageContainer } from '@/components/ui';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { todayISO } from '../utils/dates';
import { formatMoney } from '../utils/numberFormat';
import { stocktakeTotals } from '../models/stocktake';

const DRAFT_KEY = 'khata.stocktake.draft.v1';

function loadDraft(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** Physical stock count: enter or scan what is on the shelf, see the difference, save to correct the stock. */
export function Stocktake() {
  const { language } = useI18n();
  const isUr = language === 'ur';
  const tr = (en: string, ur: string) => (isUr ? ur : en);
  const { ledger, completeStocktake, reverseStockBatch } = useLedger();
  const { prefs } = useUiPrefs();
  const shop = getActiveShop(ledger);
  const money = (p: number) => formatMoney(p, 'Rs', prefs.numberFormat);

  const products = useMemo(
    () => (ledger.products ?? []).filter(p => (p.shopId || shop.id) === shop.id),
    [ledger.products, shop.id]
  );
  const [counts, setCounts] = useState<Record<string, string>>(loadDraft);
  const [query, setQuery] = useState('');
  const [onlyCounted, setOnlyCounted] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [undoId, setUndoId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const idRef = useRef(`st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(counts));
    } catch {
      // draft is a convenience only
    }
  }, [counts]);

  const entered = products
    .filter(p => counts[p.id] !== undefined && counts[p.id] !== '' && Number.isFinite(Number(counts[p.id])) && Number(counts[p.id]) >= 0)
    .map(p => ({ p, counted: Number(counts[p.id]) }));
  const preview = stocktakeTotals({
    lines: entered.map(({ p, counted }) => ({
      productId: p.id, name: p.name, systemQty: p.stockQty ?? 0, countedQty: counted, unitCostPaisa: p.costPricePaisa ?? 0,
    })),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter(p => !onlyCounted || counts[p.id] !== undefined && counts[p.id] !== '')
      .filter(p => !q || p.name.toLowerCase().includes(q) || (p.barcode ?? '').toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q))
      .slice(0, 200);
  }, [products, query, onlyCounted, counts]);

  function handleScan(code: string) {
    const match = products.find(p => p.barcode === code);
    if (!match) {
      setNotFound(code);
      return;
    }
    setNotFound(null);
    setLastScanned(match.name);
    // each scan = one more unit on the shelf
    setCounts(prev => ({ ...prev, [match.id]: String((Number(prev[match.id]) || 0) + 1) }));
  }

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      const ok = await completeStocktake({
        id: idRef.current,
        shopId: shop.id,
        date: todayISO(),
        note,
        lines: entered.map(({ p, counted }) => ({ productId: p.id, countedQty: counted })),
      });
      if (ok) {
        setCounts({});
        setNote('');
        try {
          localStorage.removeItem(DRAFT_KEY);
        } catch {
          // ignore
        }
        idRef.current = `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        setMsg(tr('Count saved. Stock has been corrected.', 'گنتی محفوظ۔ اسٹاک درست کر دیا گیا۔'));
      } else {
        setMsg(tr('Could not save. Try again.', 'محفوظ نہیں ہوا۔ دوبارہ کوشش کریں۔'));
      }
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  const history = (ledger.stocktakes ?? []).filter(s => s.shopId === shop.id).slice(0, 10);

  return (
    <PageContainer className="tw-grid tw-gap-3 tw-pb-56">
      <Header title={tr('Stocktake', 'اسٹاک کی گنتی')} backTo="/stock/movements" />
      <p className="tw-m-0 tw-px-1 tw-text-sm tw-text-muted-foreground">
        {tr(
          'Count what is on the shelf. Type the quantity or scan each item (one scan = +1). Only counted items are changed.',
          'شیلف پر جو مال ہے گنیں۔ تعداد لکھیں یا ہر چیز اسکین کریں (ایک اسکین = +1)۔ صرف گنی ہوئی چیزیں بدلیں گی۔'
        )}
      </p>

      <div className="tw-flex tw-gap-2">
        <div className="tw-relative tw-flex-1">
          <Search size={16} aria-hidden="true" className="tw-absolute tw-start-3 tw-top-1/2 tw--translate-y-1/2 tw-text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={tr('Search or type barcode', 'تلاش یا بارکوڈ')}
            aria-label={tr('Search products', 'مصنوعات تلاش کریں')}
            className="tw-ps-9"
          />
        </div>
        <Button type="button" variant={scanOpen ? 'default' : 'outline'} onClick={() => setScanOpen(v => !v)} aria-label={tr('Scan', 'اسکین')}>
          <ScanLine size={18} aria-hidden="true" />
        </Button>
      </div>

      <InlineBarcodeScanner
        isOpen={scanOpen}
        onClose={() => setScanOpen(false)}
        onScan={handleScan}
        notFoundCode={notFound}
        onSearchNotFound={code => {
          setQuery(code);
          setNotFound(null);
        }}
        onDismissNotFound={() => setNotFound(null)}
        lastAddedLabel={lastScanned}
      />

      <label className="tw-flex tw-min-h-[44px] tw-items-center tw-gap-2 tw-text-sm">
        <input type="checkbox" className="tw-h-6 tw-w-6" checked={onlyCounted} onChange={e => setOnlyCounted(e.target.checked)} />
        {tr('Show counted items only', 'صرف گنی ہوئی چیزیں دکھائیں')} ({entered.length})
      </label>

      <ul className="tw-m-0 tw-grid tw-list-none tw-gap-2 tw-p-0">
        {visible.length === 0 && (
          <li className="tw-p-4 tw-text-center tw-text-sm tw-text-muted-foreground">{tr('No products found.', 'کوئی مصنوعات نہیں ملیں۔')}</li>
        )}
        {visible.map(p => {
          const raw = counts[p.id];
          const has = raw !== undefined && raw !== '';
          const diff = has ? Number(raw) - (p.stockQty ?? 0) : 0;
          return (
            <li key={p.id}>
              <Card className="tw-flex tw-items-center tw-gap-3 tw-p-3">
                <div className="tw-min-w-0 tw-flex-1">
                  <div className="tw-truncate tw-text-sm tw-font-semibold">{p.name}</div>
                  <div className="tw-text-xs tw-text-muted-foreground">
                    {tr('System', 'سسٹم')}: <span dir="ltr">{p.stockQty ?? 0} {p.unit}</span>
                    {has && diff !== 0 && (
                      <strong className={diff < 0 ? 'tw-ms-2 tw-text-destructive' : 'tw-ms-2 tw-text-emerald-700'} dir="ltr">
                        {diff > 0 ? '+' : ''}{Math.round(diff * 1000) / 1000}
                      </strong>
                    )}
                    {has && diff === 0 && <span className="tw-ms-2 tw-text-emerald-700">✓</span>}
                  </div>
                </div>
                <div className="tw-w-24 tw-shrink-0">
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={raw ?? ''}
                    onChange={e => setCounts(prev => ({ ...prev, [p.id]: e.target.value }))}
                    aria-label={`${tr('Counted quantity for', 'گنتی')} ${p.name}`}
                    placeholder={tr('Count', 'گنتی')}
                    className="tw-text-center"
                  />
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      {history.length > 0 && (
        <section className="tw-grid tw-gap-2" aria-label={tr('Past counts', 'پچھلی گنتیاں')}>
          <h2 className="tw-m-0 tw-text-sm tw-font-bold">{tr('Past counts', 'پچھلی گنتیاں')}</h2>
          {history.map(s => {
            const tot = stocktakeTotals(s);
            return (
              <Card key={s.id} className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-p-3 tw-text-sm">
                <div>
                  <div className="tw-font-semibold">{s.date} · {tot.counted} {tr('items', 'اشیاء')}</div>
                  <div className="tw-text-xs tw-text-muted-foreground">
                    {s.reversedAt
                      ? tr('Undone', 'واپس کیا گیا')
                      : `${tr('Short', 'کمی')} ${money(tot.shortagePaisa)} · ${tr('Extra', 'زیادہ')} ${money(tot.surplusPaisa)}`}
                  </div>
                </div>
                {!s.reversedAt && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setUndoId(s.id)}>
                    <Undo2 size={14} aria-hidden="true" />
                    {tr('Undo', 'واپس')}
                  </Button>
                )}
              </Card>
            );
          })}
        </section>
      )}

      <div className="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-20 tw-grid tw-gap-2 tw-border-t tw-border-border tw-bg-background tw-p-3">
        {msg && <p className="tw-m-0 tw-text-xs tw-font-medium" role="status">{msg} <Link to="/stock/movements" className="tw-underline">{tr('View movements', 'حرکات دیکھیں')}</Link></p>}
        <div className="tw-flex tw-items-center tw-justify-between tw-text-xs">
          <span>{entered.length} {tr('counted', 'گنے')} · {preview.varianceLines} {tr('differ', 'میں فرق')}</span>
          <span dir="ltr">
            {tr('Short', 'کمی')} {money(preview.shortagePaisa)} · {tr('Extra', 'زیادہ')} {money(preview.surplusPaisa)}
          </span>
        </div>
        <Input value={note} onChange={e => setNote(e.target.value)} placeholder={tr('Note (optional)', 'نوٹ (اختیاری)')} aria-label={tr('Note', 'نوٹ')} maxLength={200} />
        <Button type="button" disabled={busy || entered.length === 0} onClick={() => setConfirm(true)}>
          <ClipboardCheck size={18} aria-hidden="true" />
          {tr('Save count', 'گنتی محفوظ کریں')}
        </Button>
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr('Save this count?', 'یہ گنتی محفوظ کریں؟')}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr(
                `Stock of ${preview.varianceLines} item(s) will be changed to the counted quantity. You can undo it later.`,
                `${preview.varianceLines} چیزوں کا اسٹاک گنتی کے مطابق ہو جائے گا۔ بعد میں واپس کر سکتے ہیں۔`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr('Cancel', 'منسوخ')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save()}>{tr('Save', 'محفوظ')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={undoId !== null} onOpenChange={o => !o && setUndoId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr('Undo this count?', 'یہ گنتی واپس کریں؟')}</AlertDialogTitle>
            <AlertDialogDescription>{tr('Stock goes back to what it was before this count.', 'اسٹاک اس گنتی سے پہلے والا ہو جائے گا۔')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr('Keep', 'رہنے دیں')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const id = undoId;
                setUndoId(null);
                if (id) void reverseStockBatch(id);
              }}
            >
              {tr('Undo count', 'گنتی واپس')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}
