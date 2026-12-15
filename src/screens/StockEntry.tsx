import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Camera, CheckCircle2, ListChecks, PackagePlus, Plus, RotateCcw, ScanBarcode, Search, Trash2, X } from 'lucide-react';
import { InlineBarcodeScanner } from '../components/InlineBarcodeScanner';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { formatMoney } from '../utils/numberFormat';
import { todayISO } from '../utils/dates';
import { resizeBillPhoto } from '../utils/billPhoto';
import type { PurchasePaymentMethod } from '../models/purchase';
import type { Product } from '../models/product';
import { supplierPayable } from '../utils/supplierPayable';
import { enqueueRows, enqueueVoid, stockRows } from '../services/sheetSync';
import type { StockMovementReason } from '../models/stockMovement';
import {
  ActionBar,
  AmountInput,
  Button,
  buttonVariants,
  Card,
  CardContent,
  Checkbox,
  DatePicker,
  FilterChip,
  FormField,
  Input,
  PageContainer,
  SegmentedControl,
} from '@/components/ui';

type EntryType = 'in' | 'out' | 'adjust';

type PayMode = 'paid' | 'partial' | 'later';
type PayMethod = 'cash' | 'bank' | 'jazzcash' | 'easypaisa';

interface DraftLine {
  productId: string;
  qty: number;
  unitCostRupees: string;
  salePriceRupees?: string;
  expiry?: string;
}

const IN_REASONS: Array<{ value: StockMovementReason; labelEn: string; labelUr: string }> = [
  { value: 'purchase', labelEn: 'Purchase', labelUr: 'خریداری' },
  { value: 'opening', labelEn: 'Opening stock', labelUr: 'ابتدائی اسٹاک' },
  { value: 'return', labelEn: 'Customer return', labelUr: 'کسٹمر واپسی' },
  { value: 'found', labelEn: 'Found', labelUr: 'مل گیا' },
];

const PAY_METHODS: Array<{ value: PayMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'jazzcash', label: 'JazzCash' },
  { value: 'easypaisa', label: 'Easypaisa' },
];

const draftKey = (type: EntryType) => `khata.stock_entry_draft.v2.${type}`;

function makeLine(prod: Product, type: EntryType): DraftLine {
  return {
    productId: prod.id,
    qty: type === 'adjust' ? (prod.stockQty ?? 0) : 1,
    unitCostRupees: String((prod.costPricePaisa || 0) / 100),
    salePriceRupees: String((prod.salePricePaisa || 0) / 100),
  };
}

const OUT_REASONS: Array<{ value: StockMovementReason; labelEn: string; labelUr: string }> = [
  { value: 'damaged', labelEn: 'Damaged', labelUr: 'خراب' },
  { value: 'expired', labelEn: 'Expired', labelUr: 'ایکسپائر' },
  { value: 'own_use', labelEn: 'Own use', labelUr: 'ذاتی استعمال' },
  { value: 'lost', labelEn: 'Lost', labelUr: 'گمشدہ' },
  { value: 'sample', labelEn: 'Sample', labelUr: 'نمونہ' },
  { value: 'returned_to_supplier', labelEn: 'Return to supplier', labelUr: 'سپلائر کو واپس' },
  { value: 'other', labelEn: 'Other', labelUr: 'دیگر' },
];

export function StockEntry() {
  const { t, language } = useI18n();
  const { ledger, applyStockBatch, reverseStockBatch, recordPurchase } = useLedger();
  const { prefs } = useUiPrefs();
  const [searchParams] = useSearchParams();
  const isUr = language === 'ur';

  const initialType = (searchParams.get('type') as EntryType) || 'in';
  const initialProduct = searchParams.get('product') || '';

  const activeShop = getActiveShop(ledger);
  const products = useMemo(
    () => (ledger.products ?? []).filter(p => p.shopId === activeShop.id || !p.shopId),
    [ledger.products, activeShop.id]
  );

  const [entryType, setEntryType] = useState<EntryType>(
    ['in', 'out', 'adjust'].includes(initialType) ? initialType : 'in'
  );
  const [date, setDate] = useState(todayISO());
  const [reference, setReference] = useState('');
  const [supplier, setSupplier] = useState('');
  const [payMode, setPayMode] = useState<PayMode>('paid');
  const [payMethod, setPayMethod] = useState<PayMethod>('cash');
  const [paidNowRupees, setPaidNowRupees] = useState('');
  const [billPhotoName, setBillPhotoName] = useState('');
  const [reason, setReason] = useState<StockMovementReason>(
    initialType === 'out' ? 'damaged' : initialType === 'adjust' ? 'adjustment' : 'purchase'
  );
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftLine[]>(() => {
    let draft: DraftLine[] = [];
    try {
      const saved = localStorage.getItem(draftKey(['in', 'out', 'adjust'].includes(initialType) ? (initialType as EntryType) : 'in'));
      if (saved) draft = (JSON.parse(saved) as DraftLine[]).filter(l => products.some(p => p.id === l.productId));
    } catch {}
    if (initialProduct && !draft.some(l => l.productId === initialProduct)) {
      const p = products.find(x => x.id === initialProduct);
      if (p) draft = [...draft, makeLine(p, ['in', 'out', 'adjust'].includes(initialType) ? initialType : 'in')];
    }
    return draft;
  });
  const [allowNegative, setAllowNegative] = useState(false);
  const [savedSummary, setSavedSummary] = useState<{
    batchId: string;
    kind: EntryType;
    count: number;
    totalPaisa: number;
    paidPaisa: number;
    payablePaisa: number;
    supplier: string;
    savedAtMs: number;
    reversed: boolean;
  } | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [billPhotoDataUrl, setBillPhotoDataUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (lines.length === 0) localStorage.removeItem(draftKey(entryType));
      else localStorage.setItem(draftKey(entryType), JSON.stringify(lines));
    } catch {}
  }, [lines, entryType]);

  const productMap = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);

  function addProduct(prodId: string) {
    if (!prodId) return;
    const prod = productMap.get(prodId);
    if (!prod) return;
    setLines(prev => {
      const existing = prev.find(l => l.productId === prodId);
      if (existing) {
        return prev.map(l => (l.productId === prodId ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, makeLine(prod, entryType)];
    });
  }

  function addMany(list: typeof products) {
    setLines(prev => {
      const have = new Set(prev.map(l => l.productId));
      return [...prev, ...list.filter(p => !have.has(p.id)).map(p => makeLine(p, entryType))];
    });
  }

  function changeType(v: EntryType) {
    setEntryType(v);
    setReason(v === 'out' ? 'damaged' : v === 'adjust' ? 'adjustment' : 'purchase');
    setError('');
    // Quantity means different things: "counted" for adjustments, "how many" otherwise.
    setLines(prev =>
      prev.map(l => {
        const prod = productMap.get(l.productId);
        if (!prod) return l;
        return { ...l, qty: v === 'adjust' ? (prod.stockQty ?? 0) : 1 };
      })
    );
  }

  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalCostPaisa = lines.reduce(
    (s, l) => s + Math.round(l.qty * (parseFloat(l.unitCostRupees) || 0) * 100),
    0
  );

  const isPurchase = entryType === 'in' && reason === 'purchase';
  const paidNowPaisa = Math.round((parseFloat(paidNowRupees) || 0) * 100);
  const paidPaisa = !isPurchase
    ? totalCostPaisa
    : payMode === 'later'
      ? 0
      : payMode === 'partial'
        ? Math.max(0, Math.min(totalCostPaisa, paidNowPaisa))
        : totalCostPaisa;
  const payablePaisa = Math.max(0, totalCostPaisa - paidPaisa);

  const supplierPrevBalance = useMemo(
    () => (supplier.trim() ? supplierPayable(ledger, activeShop.id, supplier) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ledger.purchases, ledger.supplierPayments, ledger.purchaseReturns, supplier, activeShop.id]
  );

  // most recent purchase cost per product (rupees), for the "Last cost" hint
  const lastCostByProduct = useMemo(() => {
    const m = new Map<string, number>();
    const done = new Set<string>();
    const list = [...(ledger.purchases ?? [])]
      .filter(pu => !pu.deletedAt && (!pu.shopId || pu.shopId === activeShop.id))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1));
    for (const pu of list) {
      for (const ln of pu.lines) {
        if (!ln.productId || done.has(ln.productId)) continue;
        done.add(ln.productId);
        m.set(ln.productId, ln.unitCostPaisa / 100);
      }
    }
    return m;
  }, [ledger.purchases, activeShop.id]);

  // last purchases from the typed supplier (PhonePOS-style "history for ...")
  const supplierHistory = useMemo(() => {
    const key = supplier.trim().toLowerCase();
    if (!key) return [];
    return (ledger.purchases ?? [])
      .filter(pu => !pu.deletedAt && (!pu.shopId || pu.shopId === activeShop.id) && pu.supplierName.trim().toLowerCase() === key)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 3);
  }, [ledger.purchases, supplier, activeShop.id]);

  const hasNegativeViolation =
    entryType === 'out' &&
    !allowNegative &&
    lines.some(l => {
      const p = productMap.get(l.productId);
      return (p?.stockQty ?? 0) - l.qty < 0;
    });

  async function handleSave() {
    if (saving) return;
    setError('');
    const fail = (en: string, ur: string) => setError(isUr ? ur : en);
    if (lines.length === 0) {
      fail('Add at least one item', 'کم از کم ایک آئٹم شامل کریں');
      return;
    }
    if (entryType !== 'adjust') {
      const bad = lines.find(l => !(l.qty > 0));
      if (bad) {
        const n = productMap.get(bad.productId)?.name ?? '';
        fail(`Enter a quantity for ${n}`, `${n} کی مقدار درج کریں`);
        return;
      }
    }
    if (hasNegativeViolation) {
      fail('Stock would go negative — check override below', 'اسٹاک منفی ہو رہا ہے — نیچے اجازت دیں');
      return;
    }
    if (entryType === 'adjust' && !lines.some(l => l.qty !== (productMap.get(l.productId)?.stockQty ?? 0))) {
      fail('Nothing changed — counted quantities match the system', 'کوئی فرق نہیں — گنتی سسٹم کے برابر ہے');
      return;
    }
    const supplierName = supplier.trim();
    if (isPurchase) {
      const noCost = lines.find(l => !((parseFloat(l.unitCostRupees) || 0) > 0));
      if (noCost) {
        const n = productMap.get(noCost.productId)?.name ?? '';
        fail(`Enter the cost for ${n}`, `${n} کی قیمت خرید درج کریں`);
        return;
      }
      if (!supplierName && payMode !== 'paid') {
        fail('Enter the supplier name to keep a payable', 'ادھار کے لیے سپلائر کا نام درج کریں');
        return;
      }
      if (payMode === 'partial' && !(paidNowPaisa > 0 && paidNowPaisa < totalCostPaisa)) {
        fail('Partial payment must be more than 0 and less than the total', 'جزوی ادائیگی 0 سے زیادہ اور کل سے کم ہونی چاہیے');
        return;
      }
    }

    setSaving(true);
    try {
      const stamp = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let batchId = `se_${stamp}`;
      let ok = false;

      if (isPurchase && supplierName) {
        // A purchase from a supplier: stock + supplier payable are recorded together.
        batchId = `pur_${stamp}`;
        const method: PurchasePaymentMethod =
          payMode === 'later' ? 'credit' : payMode === 'partial' ? 'partial' : payMethod;
        ok = await recordPurchase({
          id: batchId,
          shopId: activeShop.id,
          date,
          supplierName,
          billNumber: reference.trim() || undefined,
          lines: lines.map((l, i) => {
            const prod = productMap.get(l.productId);
            const sale = Math.round((parseFloat(l.salePriceRupees ?? '') || 0) * 100);
            return {
              id: `${batchId}_l${i}`,
              productId: l.productId,
              name: prod?.name ?? '',
              unit: prod?.unit,
              qty: l.qty,
              unitCostPaisa: Math.round((parseFloat(l.unitCostRupees) || 0) * 100),
              salePricePaisa: sale > 0 ? sale : undefined,
              expiryDate: l.expiry || undefined,
            };
          }),
          paidPaisa,
          paymentMethod: method,
          note: note.trim() || undefined,
          billPhotoDataUrl: billPhotoDataUrl || undefined,
        });
      } else {
        const fullNote = [
          entryType === 'in' && isPurchase ? (isUr ? 'بغیر سپلائر' : 'No supplier') : '',
          billPhotoName ? `Bill: ${billPhotoName}` : '',
          note.trim(),
        ]
          .filter(Boolean)
          .join(' · ');
        ok = await applyStockBatch({
          batchId,
          shopId: activeShop.id,
          entryType,
          reason: entryType === 'in' ? reason : entryType === 'adjust' ? 'adjustment' : reason,
          date,
          reference: reference.trim() || undefined,
          note: fullNote || undefined,
          lines: lines.map(l => {
            const sale = Math.round((parseFloat(l.salePriceRupees ?? '') || 0) * 100);
            return {
              productId: l.productId,
              qty: l.qty,
              unitCostPaisa:
                entryType === 'in' ? Math.round((parseFloat(l.unitCostRupees) || 0) * 100) : undefined,
              salePricePaisa: entryType === 'in' && sale > 0 ? sale : undefined,
              expiryDate: entryType === 'in' ? l.expiry || undefined : undefined,
            };
          }),
        });
      }

      if (ok) {
        try {
          localStorage.removeItem(draftKey(entryType));
        } catch {}
        enqueueRows(
          stockRows({
            batchId,
            entryType,
            reason: entryType === 'in' ? (isPurchase && supplierName ? 'purchase' : reason) : reason,
            date,
            supplier: isPurchase ? supplierName : '',
            note: note.trim(),
            shop: activeShop.name || '',
            lines: lines.map(l => {
              const prod = productMap.get(l.productId);
              const sale = Math.round((parseFloat(l.salePriceRupees ?? '') || 0) * 100);
              return {
                name: prod?.name ?? '',
                barcode: prod?.barcode,
                unit: prod?.unit,
                qty: l.qty,
                unitCostPaisa: entryType === 'in' ? Math.round((parseFloat(l.unitCostRupees) || 0) * 100) : undefined,
                salePricePaisa: entryType === 'in' && sale > 0 ? sale : undefined,
              };
            }),
          })
        );
        setSavedSummary({
          batchId,
          kind: entryType,
          count: lines.length,
          totalPaisa: totalCostPaisa,
          paidPaisa,
          payablePaisa: isPurchase && supplierName ? payablePaisa : 0,
          supplier: isPurchase ? supplierName : '',
          savedAtMs: Date.now(),
          reversed: false,
        });
      } else {
        fail('Could not save. Please try again.', 'محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔');
      }
    } finally {
      setSaving(false);
    }
  }

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode ?? '').toLowerCase().includes(q) ||
          (p.sku ?? '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, search]);

  const recentProducts = useMemo(
    () =>
      [...products]
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
        .slice(0, 6),
    [products]
  );

  const supplierNames = useMemo(() => {
    const set = new Set<string>();
    for (const pu of ledger.purchases ?? []) if (pu.supplierName?.trim()) set.add(pu.supplierName.trim());
    return [...set];
  }, [ledger.purchases]);

  if (savedSummary) {
    const canUndo = !savedSummary.reversed && Date.now() - savedSummary.savedAtMs < 10 * 60 * 1000;
    return (
      <>
        <Header title={t('stockEntryTitle')} backTo="/items" />
        <PageContainer className="tw-space-y-4">
          <Card>
            <CardContent className="tw-flex tw-flex-col tw-items-center tw-gap-3 tw-p-6 tw-text-center">
              <CheckCircle2 className="tw-h-12 tw-w-12 tw-text-primary" aria-hidden="true" />
              <h2 className="tw-m-0 tw-text-lg tw-font-bold">
                {savedSummary.reversed
                  ? t('reversedLabel')
                  : isUr ? 'اسٹاک اپ ڈیٹ ہو گیا!' : 'Stock updated!'}
              </h2>
              <p className="tw-m-0 tw-text-sm tw-text-muted-foreground">
                {savedSummary.count} {isUr ? 'آئٹمز' : 'items'}
                {savedSummary.kind === 'in'
                  ? ` · ${formatMoney(savedSummary.totalPaisa, 'Rs', prefs.numberFormat)}`
                  : ''}
              </p>
              {savedSummary.supplier && !savedSummary.reversed && (
                <div className="tw-w-full tw-max-w-sm tw-rounded-xl tw-bg-muted tw-p-3 tw-text-start tw-text-sm">
                  <div className="tw-font-semibold">{savedSummary.supplier}</div>
                  <div className="tw-mt-1 tw-flex tw-justify-between">
                    <span className="tw-text-muted-foreground">{isUr ? 'ادا شدہ' : 'Paid'}</span>
                    <span className="tw-tabular-nums" dir="ltr">
                      {formatMoney(savedSummary.paidPaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  </div>
                  <div className="tw-flex tw-justify-between">
                    <span className="tw-text-muted-foreground">{isUr ? 'باقی واجب الادا' : 'Payable'}</span>
                    <span className="tw-font-bold tw-tabular-nums" dir="ltr">
                      {formatMoney(savedSummary.payablePaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  </div>
                </div>
              )}
              <div className="tw-flex tw-flex-wrap tw-justify-center tw-gap-2">
                {canUndo && (
                  <Button
                    variant="destructive"
                    onClick={async () => {
                      const ok = await reverseStockBatch(savedSummary.batchId);
                      if (ok) {
                        enqueueVoid(savedSummary.batchId);
                        setSavedSummary({ ...savedSummary, reversed: true });
                      }
                    }}
                  >
                    <RotateCcw className="tw-h-4 tw-w-4" aria-hidden="true" />
                    <span>{t('undoEntryLabel')}</span>
                  </Button>
                )}
                <Button
                  onClick={() => {
                    setLines([]);
                    setSavedSummary(null);
                  }}
                >
                  {isUr ? 'مزید شامل کریں' : 'Add another'}
                </Button>
                <Link to="/items" className={buttonVariants({ variant: 'outline' })}>
                  {isUr ? 'آئٹمز دیکھیں' : 'View products'}
                </Link>
                <Link to="/stock/movements" className={buttonVariants({ variant: 'outline' })}>
                  {t('stockMovementsTitle')}
                </Link>
                {savedSummary.supplier && !savedSummary.reversed && (
                  <Link to="/suppliers" className={buttonVariants({ variant: 'outline' })}>
                    {isUr ? 'سپلائرز' : 'Suppliers'}
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        </PageContainer>
      </>
    );
  }

  function handleSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    const exact = products.find(p => p.barcode === q || p.sku === q);
    const pick = exact ?? searchResults[0];
    if (pick) {
      addProduct(pick.id);
      setSearch('');
    }
  }

  function handleScan(code: string) {
    const match = products.find(p => p.barcode === code);
    if (match) {
      addProduct(match.id);
      setNotFoundCode(null);
      setLastAdded(match.name);
    } else {
      setNotFoundCode(code);
    }
  }

  function updateLine(productId: string, patch: Partial<DraftLine>) {
    setLines(prev => prev.map(l => (l.productId === productId ? { ...l, ...patch } : l)));
  }

  const typeLabel =
    entryType === 'in' ? t('stockInLabel') : entryType === 'out' ? t('stockOutLabel') : t('adjustmentLabel');

  const saveLabel =
    entryType === 'in'
      ? `${t('stockInLabel')} (${totalQty}) · ${formatMoney(totalCostPaisa, 'Rs', prefs.numberFormat)}`
      : entryType === 'out'
        ? `${t('stockOutLabel')} (${totalQty})`
        : t('adjustmentLabel');

  return (
    <>
      <Header title={t('stockEntryTitle')} backTo="/items" />
      <PageContainer className="tw-max-w-6xl tw-space-y-4">
        <SegmentedControl
          className="lg:tw-max-w-md"
          ariaLabel="Entry type"
          value={entryType}
          onChange={changeType}
          options={[
            { value: 'in', label: t('stockInLabel') },
            { value: 'out', label: t('stockOutLabel') },
            { value: 'adjust', label: t('adjustmentLabel') },
          ]}
        />

        <div className="lg:tw-grid lg:tw-grid-cols-[minmax(0,1fr)_360px] lg:tw-items-start lg:tw-gap-4 tw-space-y-4 lg:tw-space-y-0">
          {/* LEFT: items */}
          <Card>
            <CardContent className="tw-space-y-3 tw-pt-4">
              <div className="tw-flex tw-items-center tw-gap-2">
                <div className="tw-relative tw-flex tw-min-h-[48px] tw-flex-1 tw-items-center tw-rounded-xl tw-border tw-border-border tw-bg-card focus-within:tw-ring-2 focus-within:tw-ring-ring">
                  <Search className="tw-ms-3 tw-h-[18px] tw-w-[18px] tw-shrink-0 tw-text-muted-foreground" aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    onKeyDown={handleSearchKey}
                    placeholder={isUr ? 'آئٹم تلاش کریں' : 'Search item or barcode'}
                    aria-label={isUr ? 'آئٹم تلاش کریں' : 'Search products'}
                    data-entry-focus
                    className="tw-min-h-[44px] tw-w-full tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-sm focus:tw-outline-none"
                  />
                </div>
                <Button
                  type="button"
                  variant={scanOpen ? 'default' : 'outline'}
                  onClick={() => setScanOpen(v => !v)}
                  aria-pressed={scanOpen}
                  aria-label={t('scanMode')}
                >
                  <ScanBarcode className="tw-h-[18px] tw-w-[18px]" aria-hidden="true" />
                  <span className="tw-hidden sm:tw-inline">{t('scanMode')}</span>
                </Button>
                <Link
                  to={`/items/new?from=stock&type=${entryType}`}
                  className={buttonVariants({ variant: 'outline' })}
                  aria-label={t('newProduct')}
                >
                  <Plus className="tw-h-[18px] tw-w-[18px]" aria-hidden="true" />
                  <span className="tw-hidden sm:tw-inline">{t('newProduct')}</span>
                </Link>
              </div>

              {scanOpen && (
                <InlineBarcodeScanner
                  isOpen={scanOpen}
                  onClose={() => setScanOpen(false)}
                  onScan={handleScan}
                  notFoundCode={notFoundCode}
                  onSearchNotFound={code => {
                    setSearch(code);
                    setNotFoundCode(null);
                  }}
                  onDismissNotFound={() => setNotFoundCode(null)}
                  lastAddedLabel={lastAdded}
                />
              )}

              {search.trim() && (
                <ul className="tw-m-0 tw-list-none tw-overflow-hidden tw-rounded-xl tw-border tw-border-border tw-p-0" role="listbox" aria-label="Search results">
                  {searchResults.length === 0 && (
                    <li className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-p-3 tw-text-sm tw-text-muted-foreground">
                      <span>{isUr ? 'کوئی آئٹم نہیں ملا' : 'No product found'}</span>
                      <Link
                        to={`/items/new?from=stock&type=${entryType}&${
                          /^\d{6,}$/.test(search.trim())
                            ? `barcode=${encodeURIComponent(search.trim())}`
                            : `name=${encodeURIComponent(search.trim())}`
                        }`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        <Plus className="tw-h-4 tw-w-4" aria-hidden="true" />
                        {isUr ? `"${search.trim()}" نیا آئٹم بنائیں` : `Create "${search.trim()}"`}
                      </Link>
                    </li>
                  )}
                  {searchResults.map(p => (
                    <li key={p.id} className="tw-border-b tw-border-border last:tw-border-b-0">
                      <button
                        type="button"
                        role="option"
                        aria-selected="false"
                        onClick={() => {
                          addProduct(p.id);
                          setSearch('');
                        }}
                        className="tw-flex tw-min-h-[48px] tw-w-full tw-cursor-pointer tw-items-center tw-justify-between tw-gap-3 tw-bg-transparent tw-px-3 tw-py-2 tw-text-start hover:tw-bg-muted"
                      >
                        <span className="tw-min-w-0">
                          <span className="tw-block tw-truncate tw-text-sm tw-font-semibold">{p.name}</span>
                          <span className="tw-block tw-text-xs tw-text-muted-foreground">
                            {p.barcode || p.sku || '—'}
                          </span>
                        </span>
                        <span className="tw-shrink-0 tw-text-xs tw-tabular-nums tw-text-muted-foreground" dir="ltr">
                          {p.stockQty ?? 0} {p.unit}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {!search.trim() && recentProducts.length > 0 && (
                <div>
                  <div className="tw-mb-1.5 tw-text-xs tw-font-semibold tw-text-muted-foreground">
                    {isUr ? 'حالیہ آئٹمز' : 'Recent products'}
                  </div>
                  <div className="tw-flex tw-gap-2 tw-overflow-x-auto tw-pb-1">
                    {recentProducts.map(p => (
                      <FilterChip key={p.id} onClick={() => addProduct(p.id)} className="tw-shrink-0 tw-inline-flex tw-items-center tw-gap-1.5">
                        <Plus className="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
                        {p.name}
                      </FilterChip>
                    ))}
                  </div>
                </div>
              )}

              {entryType === 'adjust' && (
                <div className="tw-flex tw-flex-wrap tw-gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => addMany(products)}>
                    <ListChecks className="tw-h-4 tw-w-4" aria-hidden="true" />
                    {isUr ? 'تمام آئٹمز گنیں' : 'Count all items'} ({products.length})
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addMany(products.filter(p => (p.stockQty ?? 0) <= (p.lowStockLevel ?? 0)))}
                  >
                    {isUr ? 'کم اسٹاک آئٹمز' : 'Low stock items'}
                  </Button>
                  {lines.length > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setLines([])}>
                      {isUr ? 'صاف کریں' : 'Clear'}
                    </Button>
                  )}
                </div>
              )}

              {lines.length === 0 ? (
                <div className="tw-rounded-xl tw-border tw-border-dashed tw-border-border tw-py-8 tw-text-center tw-text-sm tw-text-muted-foreground">
                  <PackagePlus className="tw-mx-auto tw-mb-2 tw-block tw-h-7 tw-w-7 tw-opacity-60" aria-hidden="true" />
                  {isUr
                    ? 'آئٹم تلاش کریں، اسکین کریں یا حالیہ آئٹم پر ٹیپ کریں'
                    : 'Search, scan or tap a recent product to add lines'}
                </div>
              ) : (
                <div className="tw-space-y-2">
                  <div
                    className="tw-hidden tw-grid-cols-[minmax(0,1fr)_96px_120px_110px_44px] tw-gap-3 tw-px-1 tw-text-xs tw-font-semibold tw-text-muted-foreground lg:tw-grid"
                    aria-hidden="true"
                  >
                    <span>{isUr ? 'آئٹم' : 'Item'}</span>
                    <span>{entryType === 'adjust' ? (isUr ? 'گنتی' : 'Counted') : isUr ? 'مقدار' : 'Qty'}</span>
                    <span>{entryType === 'in' ? (isUr ? 'قیمت خرید' : 'Unit cost') : ''}</span>
                    <span className="tw-text-end">{isUr ? 'کل' : 'Total'}</span>
                    <span />
                  </div>
                  {lines.map(line => {
                    const prod = productMap.get(line.productId);
                    if (!prod) return null;
                    const cost = parseFloat(line.unitCostRupees) || 0;
                    const lastCost = (prod.costPricePaisa || 0) / 100;
                    const costDelta = lastCost > 0 ? ((cost - lastCost) / lastCost) * 100 : 0;
                    const showDelta = entryType === 'in' && Math.abs(costDelta) >= 10;
                    const diff = line.qty - (prod.stockQty ?? 0);
                    return (
                      <div
                        key={line.productId}
                        className="tw-flex tw-flex-col tw-gap-2 tw-rounded-xl tw-border tw-border-border tw-p-3 lg:tw-grid lg:tw-grid-cols-[minmax(0,1fr)_96px_120px_110px_44px] lg:tw-items-center lg:tw-gap-3"
                      >
                        <div className="tw-flex tw-items-start tw-justify-between tw-gap-2 lg:tw-contents">
                          <div className="tw-min-w-0 lg:tw-order-1">
                            <div className="tw-text-sm tw-font-semibold">{prod.name}</div>
                            <div className="tw-text-xs tw-text-muted-foreground" dir="ltr">
                              {isUr ? 'موجودہ' : 'On hand'}: {prod.stockQty ?? 0} {prod.unit}
                              {entryType === 'adjust' && diff !== 0 && (
                                <span className={diff > 0 ? 'tw-text-success' : 'tw-text-destructive'}>
                                  {' '}
                                  ({diff > 0 ? '+' : ''}
                                  {Number(diff.toFixed(3))})
                                </span>
                              )}
                            </div>
                            {showDelta && (
                              <div className="tw-mt-1 tw-inline-flex tw-rounded-full tw-bg-warning-soft tw-px-2 tw-py-0.5 tw-text-[11px] tw-font-semibold tw-text-warning">
                                {isUr ? 'پچھلی قیمت سے' : 'vs last cost'} {costDelta > 0 ? '+' : ''}
                                {Math.round(costDelta)}%
                              </div>
                            )}
                          </div>
                          <div className="tw-shrink-0 tw-whitespace-nowrap tw-text-end tw-text-sm tw-font-bold tw-tabular-nums lg:tw-order-4" dir="ltr">
                            {entryType === 'in'
                              ? formatMoney(Math.round(line.qty * cost * 100), 'Rs', prefs.numberFormat)
                              : `${line.qty} ${prod.unit}`}
                          </div>
                        </div>
                        <div className="tw-flex tw-items-center tw-gap-2 lg:tw-contents">
                          <div className="tw-w-24 tw-shrink-0 lg:tw-order-2 lg:tw-w-auto">
                            <Input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="any"
                              aria-label={`Quantity for ${prod.name}`}
                              value={line.qty}
                              onChange={e => updateLine(line.productId, { qty: Math.max(0, Number(e.target.value) || 0) })}
                              className="tw-text-center tw-tabular-nums"
                              dir="ltr"
                            />
                          </div>
                          {entryType === 'in' ? (
                            <div className="tw-min-w-0 tw-flex-1 lg:tw-order-3 lg:tw-flex-none">
                              <AmountInput
                                aria-label={`Cost for ${prod.name}`}
                                value={line.unitCostRupees}
                                onChange={e => updateLine(line.productId, { unitCostRupees: e.target.value })}
                              />
                            </div>
                          ) : (
                            <span className="tw-flex-1 lg:tw-order-3 lg:tw-flex-none" />
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="tw-shrink-0 lg:tw-order-5"
                            aria-label={`Remove ${prod.name}`}
                            onClick={() => setLines(prev => prev.filter(l => l.productId !== line.productId))}
                          >
                            <Trash2 className="tw-h-4 tw-w-4 tw-text-destructive" aria-hidden="true" />
                          </Button>
                        </div>
                        {entryType !== 'adjust' && (
                          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-1.5 lg:tw-order-6 lg:[grid-column:1/-1]">
                            {[1, 5, 10, 12].map(n => (
                              <button
                                key={n}
                                type="button"
                                aria-label={`${isUr ? 'شامل کریں' : 'Add'} ${n} ${prod.name}`}
                                onClick={() => updateLine(line.productId, { qty: Number((line.qty + n).toFixed(3)) })}
                                className="tw-min-h-[44px] tw-min-w-[44px] tw-cursor-pointer tw-rounded-lg tw-border tw-border-border tw-bg-card tw-px-3 tw-text-sm tw-font-semibold tw-tabular-nums tw-text-foreground active:tw-scale-95"
                              >
                                +{n}
                              </button>
                            ))}
                            {entryType === 'in' && (
                              <label className="tw-ms-auto tw-flex tw-items-center tw-gap-1.5 tw-text-xs tw-text-muted-foreground">
                                {isUr ? 'میعاد' : 'Expiry'}
                                <input
                                  type="date"
                                  value={line.expiry ?? ''}
                                  onChange={e => updateLine(line.productId, { expiry: e.target.value })}
                                  aria-label={`${isUr ? 'میعاد ختم' : 'Expiry date'}: ${prod.name}`}
                                  dir="ltr"
                                  className="tw-min-h-[44px] tw-rounded-lg tw-border tw-border-border tw-bg-card tw-px-2 tw-text-sm tw-text-foreground"
                                />
                              </label>
                            )}
                            {entryType === 'in' && lastCostByProduct.get(line.productId) != null && (
                              <span className="tw-ms-auto tw-text-xs tw-text-muted-foreground" dir="ltr">
                                {isUr ? 'پچھلی لاگت' : 'Last cost'}{' '}
                                <b className={
                                  cost > 0 && Math.abs(cost - lastCostByProduct.get(line.productId)!) / lastCostByProduct.get(line.productId)! > 0.1
                                    ? 'tw-text-warning'
                                    : 'tw-text-foreground'
                                }>
                                  {formatMoney(Math.round(lastCostByProduct.get(line.productId)! * 100), 'Rs', prefs.numberFormat)}
                                </b>
                              </span>
                            )}
                          </div>
                        )}
                        {entryType === 'in' && (
                          <div className="tw-flex tw-items-center tw-gap-2 tw-text-xs tw-text-muted-foreground lg:tw-order-7 lg:[grid-column:1/-1]">
                            <span className="tw-shrink-0">{isUr ? 'فروخت قیمت' : 'Sale price'}</span>
                            <div className="tw-w-32">
                              <AmountInput
                                aria-label={`Sale price for ${prod.name}`}
                                value={line.salePriceRupees ?? ''}
                                onChange={e => updateLine(line.productId, { salePriceRupees: e.target.value })}
                              />
                            </div>
                            {(() => {
                              const sale = parseFloat(line.salePriceRupees ?? '') || 0;
                              if (!(sale > 0) || !(cost > 0)) return null;
                              const margin = ((sale - cost) / sale) * 100;
                              return (
                                <span
                                  className={margin < 0 ? 'tw-font-semibold tw-text-destructive' : 'tw-tabular-nums'}
                                  dir="ltr"
                                >
                                  {isUr ? 'منافع' : 'Margin'} {Math.round(margin)}%
                                </span>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {entryType === 'out' && (
                <label className="tw-flex tw-min-h-[44px] tw-cursor-pointer tw-items-center tw-gap-2 tw-text-xs tw-text-muted-foreground">
                  <Checkbox checked={allowNegative} onCheckedChange={v => setAllowNegative(Boolean(v))} />
                  <span>{isUr ? 'منفی اسٹاک کی اجازت دیں' : 'Allow negative stock override'}</span>
                </label>
              )}
            </CardContent>
          </Card>

          {/* RIGHT: details + summary */}
          <aside className="tw-space-y-4">
            <Card className="lg:tw-sticky lg:tw-top-4 lg:tw-z-10">
              <CardContent className="tw-space-y-2 tw-pt-4">
                <div className="tw-flex tw-justify-between tw-text-sm">
                  <span className="tw-text-muted-foreground">{isUr ? 'لائنیں' : 'Lines'}</span>
                  <span className="tw-font-semibold tw-tabular-nums">{lines.length}</span>
                </div>
                <div className="tw-flex tw-justify-between tw-text-sm">
                  <span className="tw-text-muted-foreground">{isUr ? 'کل مقدار' : 'Total qty'}</span>
                  <span className="tw-font-semibold tw-tabular-nums" dir="ltr">{Number(totalQty.toFixed(3))}</span>
                </div>
                {entryType === 'in' && (
                  <div className="tw-flex tw-items-baseline tw-justify-between tw-border-t tw-border-border tw-pt-2">
                    <span className="tw-text-sm tw-font-semibold">{isUr ? 'کل لاگت' : 'Total cost'}</span>
                    <span className="tw-text-xl tw-font-bold tw-tabular-nums" dir="ltr">
                      {formatMoney(totalCostPaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  </div>
                )}
                {isPurchase && supplier.trim() && totalCostPaisa > 0 && (
                  <div className="tw-space-y-1 tw-text-sm">
                    <div className="tw-flex tw-justify-between">
                      <span className="tw-text-muted-foreground">{isUr ? 'ادا شدہ' : 'Paid'}</span>
                      <span className="tw-font-semibold tw-tabular-nums" dir="ltr">
                        {formatMoney(paidPaisa, 'Rs', prefs.numberFormat)}
                      </span>
                    </div>
                    <div className="tw-flex tw-justify-between">
                      <span className="tw-text-muted-foreground">{isUr ? 'سپلائر کو دینا' : 'Payable to supplier'}</span>
                      <span className="tw-font-semibold tw-tabular-nums" dir="ltr">
                        {formatMoney(payablePaisa, 'Rs', prefs.numberFormat)}
                      </span>
                    </div>
                    {payablePaisa > 0 && (
                      <div className="tw-flex tw-justify-between tw-border-t tw-border-border tw-pt-1">
                        <span className="tw-text-muted-foreground">{isUr ? 'نیا کل بقایا' : 'New total balance'}</span>
                        <span className="tw-font-bold tw-tabular-nums" dir="ltr">
                          {formatMoney(supplierPrevBalance + payablePaisa, 'Rs', prefs.numberFormat)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {error && (
                  <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-destructive" role="alert">
                    {error}
                  </p>
                )}
                <Button
                  className="tw-hidden tw-w-full lg:tw-inline-flex"
                  size="lg"
                  onClick={() => void handleSave()}
                  disabled={lines.length === 0 || saving}
                >
                  {saveLabel}
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="tw-grid tw-gap-3 tw-pt-4">
                <div className="tw-grid tw-grid-cols-2 tw-gap-3">
                  <FormField label={isUr ? 'تاریخ' : 'Date'} htmlFor="se-date">
                    <DatePicker id="se-date" value={date} onChange={e => setDate(e.target.value)} />
                  </FormField>
                  <FormField label={isUr ? 'بل / حوالہ نمبر' : 'Bill / Reference #'} htmlFor="se-ref">
                    <Input
                      id="se-ref"
                      value={reference}
                      onChange={e => setReference(e.target.value)}
                      placeholder={isUr ? 'مثلاً 101' : 'e.g. 101'}
                    />
                  </FormField>
                </div>
                {entryType === 'in' && (
                  <FormField label={t('reasonLabel')}>
                    <div className="tw-flex tw-flex-wrap tw-gap-2">
                      {IN_REASONS.map(r => (
                        <FilterChip key={r.value} active={reason === r.value} onClick={() => setReason(r.value)}>
                          {isUr ? r.labelUr : r.labelEn}
                        </FilterChip>
                      ))}
                    </div>
                  </FormField>
                )}
                {isPurchase && (
                  <>
                    <FormField label={t('supplierLabel')} htmlFor="se-supplier">
                      <Input
                        id="se-supplier"
                        list="se-supplier-list"
                        value={supplier}
                        onChange={e => setSupplier(e.target.value)}
                        placeholder={isUr ? 'سپلائر کا نام' : 'Supplier name'}
                      />
                      <datalist id="se-supplier-list">
                        {supplierNames.map(n => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                    </FormField>
                    {supplierPrevBalance > 0 && (
                      <div className="tw-rounded-lg tw-bg-warning-soft tw-px-3 tw-py-2 tw-text-xs tw-font-medium tw-text-warning">
                        {isUr ? 'پچھلا بقایا' : 'Previous balance'}:{' '}
                        <span dir="ltr">{formatMoney(supplierPrevBalance, 'Rs', prefs.numberFormat)}</span>
                      </div>
                    )}
                    {supplierHistory.length > 0 && (
                      <div className="tw-rounded-lg tw-border tw-border-border tw-px-3 tw-py-2 tw-text-xs">
                        <div className="tw-mb-1 tw-font-semibold tw-text-muted-foreground">
                          {isUr ? 'اس سپلائر کی پچھلی خریداریاں' : 'Recent from this supplier'}
                        </div>
                        {supplierHistory.map(pu => (
                          <div key={pu.id} className="tw-flex tw-justify-between tw-gap-2 tw-py-0.5">
                            <span className="tw-text-muted-foreground" dir="ltr">{pu.date}</span>
                            <span className="tw-font-semibold tw-tabular-nums" dir="ltr">
                              {formatMoney(pu.totalPaisa, 'Rs', prefs.numberFormat)}
                              {pu.payablePaisa > 0 && (
                                <span className="tw-ms-1 tw-font-normal tw-text-warning">
                                  ({isUr ? 'باقی' : 'due'} {formatMoney(pu.payablePaisa, 'Rs', prefs.numberFormat)})
                                </span>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <FormField label={isUr ? 'ادائیگی' : 'Payment'}>
                      <SegmentedControl
                        ariaLabel="Payment"
                        value={payMode}
                        onChange={v => setPayMode(v)}
                        options={[
                          { value: 'paid', label: t('paidNowLabel') },
                          { value: 'partial', label: isUr ? 'جزوی' : 'Partial' },
                          { value: 'later', label: t('payLaterLabel') },
                        ]}
                      />
                    </FormField>
                    {payMode === 'partial' && (
                      <FormField label={isUr ? 'ابھی ادا کی گئی رقم' : 'Paid now (Rs)'} htmlFor="se-paid">
                        <AmountInput
                          id="se-paid"
                          value={paidNowRupees}
                          onChange={e => setPaidNowRupees(e.target.value)}
                        />
                      </FormField>
                    )}
                    {payMode !== 'later' && (
                      <FormField label={isUr ? 'ادائیگی کا طریقہ' : 'Paid via'}>
                        <div className="tw-flex tw-flex-wrap tw-gap-2">
                          {PAY_METHODS.map(m => (
                            <FilterChip key={m.value} active={payMethod === m.value} onClick={() => setPayMethod(m.value)}>
                              {m.label}
                            </FilterChip>
                          ))}
                        </div>
                      </FormField>
                    )}
                  </>
                )}
                {entryType === 'out' && (
                  <FormField label={t('reasonLabel')}>
                    <div className="tw-flex tw-flex-wrap tw-gap-2">
                      {OUT_REASONS.map(r => (
                        <FilterChip key={r.value} active={reason === r.value} onClick={() => setReason(r.value)}>
                          {isUr ? r.labelUr : r.labelEn}
                        </FilterChip>
                      ))}
                    </div>
                  </FormField>
                )}
                {entryType === 'adjust' && (
                  <p className="tw-m-0 tw-text-xs tw-text-muted-foreground">
                    {isUr
                      ? 'ہر آئٹم کے سامنے اصل گنتی درج کریں۔ صرف فرق والی لائنیں محفوظ ہوں گی۔'
                      : 'Enter the real counted quantity per item. Only lines that differ are saved.'}
                  </p>
                )}
                <FormField label={isUr ? 'نوٹ' : 'Note'} htmlFor="se-note">
                  <Input
                    id="se-note"
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder={isUr ? 'اختیاری تفصیل' : 'Optional note'}
                  />
                </FormField>
                {isPurchase && (
                  <div>
                    <input
                      ref={photoInput}
                      id="se-photo"
                      aria-label={t('billPhotoLabel')}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="tw-sr-only"
                      onChange={async e => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        setBillPhotoName(f.name);
                        try {
                          setBillPhotoDataUrl(await resizeBillPhoto(f));
                        } catch {
                          setBillPhotoDataUrl('');
                          setError(isUr ? 'تصویر پڑھی نہیں جا سکی' : 'Could not read that photo');
                        }
                      }}
                    />
                    <div className="tw-flex tw-items-center tw-gap-3">
                      <Button type="button" variant="outline" onClick={() => photoInput.current?.click()}>
                        <Camera className="tw-h-[18px] tw-w-[18px]" aria-hidden="true" />
                        <span>{t('billPhotoLabel')}</span>
                      </Button>
                      {billPhotoDataUrl && (
                        <div className="tw-relative tw-inline-flex">
                          <img
                            src={billPhotoDataUrl}
                            alt={billPhotoName}
                            className="tw-h-11 tw-w-11 tw-rounded-lg tw-border tw-border-border tw-object-cover"
                          />
                          <button
                            type="button"
                            aria-label={isUr ? 'تصویر ہٹائیں' : 'Remove photo'}
                            onClick={() => {
                              setBillPhotoDataUrl('');
                              setBillPhotoName('');
                            }}
                            className="tw-absolute -tw-right-2 -tw-top-2 tw-flex tw-h-6 tw-w-6 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-border tw-bg-card"
                          >
                            <X className="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

          </aside>
        </div>

        <ActionBar className="tw-justify-between lg:tw-hidden">
          <div className="tw-text-xs tw-text-muted-foreground">
            {typeLabel} · {lines.length} {isUr ? 'لائنیں' : 'lines'}
          </div>
          <Button onClick={() => void handleSave()} disabled={lines.length === 0 || saving}>
            {saveLabel}
          </Button>
        </ActionBar>
      </PageContainer>
    </>
  );
}
