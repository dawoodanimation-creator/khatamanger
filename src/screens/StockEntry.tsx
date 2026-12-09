import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Camera, CheckCircle2, PackagePlus, Plus, RotateCcw, ScanBarcode, Search, Trash2 } from 'lucide-react';
import { InlineBarcodeScanner } from '../components/InlineBarcodeScanner';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { formatMoney } from '../utils/numberFormat';
import { todayISO } from '../utils/dates';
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

interface DraftLine {
  productId: string;
  qty: number;
  unitCostRupees: string;
}

const DRAFT_KEY = 'khata.stock_entry_draft.v1';

const OUT_REASONS: Array<{ value: StockMovementReason; labelEn: string; labelUr: string }> = [
  { value: 'damaged', labelEn: 'Damaged', labelUr: 'خراب' },
  { value: 'expired', labelEn: 'Expired', labelUr: 'ایکسپائر' },
  { value: 'own_use', labelEn: 'Own use', labelUr: 'ذاتی استعمال' },
  { value: 'lost', labelEn: 'Lost', labelUr: 'گمشدہ' },
  { value: 'sample', labelEn: 'Sample', labelUr: 'نمونہ' },
];

export function StockEntry() {
  const { t, language } = useI18n();
  const { ledger, applyStockBatch, reverseStockBatch } = useLedger();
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
  const [payMode, setPayMode] = useState<'paid' | 'later'>('paid');
  const [billPhotoName, setBillPhotoName] = useState('');
  const [reason, setReason] = useState<StockMovementReason>(
    initialType === 'out' ? 'damaged' : initialType === 'adjust' ? 'adjustment' : 'purchase'
  );
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (initialProduct) {
      const p = products.find(x => x.id === initialProduct);
      if (p) {
        return [{ productId: p.id, qty: 1, unitCostRupees: String((p.costPricePaisa || 0) / 100) }];
      }
    }
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) return JSON.parse(saved) as DraftLine[];
    } catch {}
    return [];
  });
  const [allowNegative, setAllowNegative] = useState(false);
  const [savedSummary, setSavedSummary] = useState<{
    batchId: string;
    count: number;
    totalPaisa: number;
    savedAtMs: number;
    reversed: boolean;
  } | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [billPhotoUrl, setBillPhotoUrl] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(lines));
    } catch {}
  }, [lines]);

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
      return [
        ...prev,
        {
          productId: prod.id,
          qty: entryType === 'adjust' ? (prod.stockQty ?? 0) : 1,
          unitCostRupees: String((prod.costPricePaisa || 0) / 100),
        },
      ];
    });
  }

  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalCostPaisa = lines.reduce(
    (s, l) => s + Math.round(l.qty * (parseFloat(l.unitCostRupees) || 0) * 100),
    0
  );

  const hasNegativeViolation =
    entryType === 'out' &&
    !allowNegative &&
    lines.some(l => {
      const p = productMap.get(l.productId);
      return (p?.stockQty ?? 0) - l.qty < 0;
    });

  async function handleSave() {
    setError('');
    if (lines.length === 0) {
      setError(isUr ? 'کم از کم ایک آئٹم شامل کریں' : 'Add at least one item');
      return;
    }
    if (hasNegativeViolation) {
      setError(isUr ? 'اسٹاک منفی ہو رہا ہے — نیچے اجازت دیں' : 'Stock would go negative — check override below');
      return;
    }
    const batchId = `se_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const fullNote = [
      supplier.trim() ? `${t('supplierLabel')}: ${supplier.trim()}` : '',
      entryType === 'in' ? (payMode === 'paid' ? t('paidNowLabel') : t('payLaterLabel')) : '',
      billPhotoName ? `Bill: ${billPhotoName}` : '',
      note.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    const ok = await applyStockBatch({
      batchId,
      shopId: activeShop.id,
      entryType,
      reason:
        entryType === 'in' ? 'purchase' : entryType === 'adjust' ? 'adjustment' : reason,
      date,
      reference: reference.trim() || undefined,
      note: fullNote || undefined,
      lines: lines.map(l => ({
        productId: l.productId,
        qty: l.qty,
        unitCostPaisa:
          entryType === 'in' ? Math.round((parseFloat(l.unitCostRupees) || 0) * 100) : undefined,
      })),
    });
    if (ok) {
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      setSavedSummary({
        batchId,
        count: lines.length,
        totalPaisa: totalCostPaisa,
        savedAtMs: Date.now(),
        reversed: false,
      });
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
                {entryType === 'in'
                  ? ` · ${formatMoney(savedSummary.totalPaisa, 'Rs', prefs.numberFormat)}`
                  : ''}
              </p>
              <div className="tw-flex tw-flex-wrap tw-justify-center tw-gap-2">
                {canUndo && (
                  <Button
                    variant="destructive"
                    onClick={async () => {
                      const ok = await reverseStockBatch(savedSummary.batchId);
                      if (ok) setSavedSummary({ ...savedSummary, reversed: true });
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
          onChange={v => {
            setEntryType(v);
            setReason(v === 'out' ? 'damaged' : v === 'adjust' ? 'adjustment' : 'purchase');
          }}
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
                  to="/items/new"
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
                    <li className="tw-p-3 tw-text-sm tw-text-muted-foreground">
                      {isUr ? 'کوئی آئٹم نہیں ملا' : 'No product found'}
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
                      </div>
                    );
                  })}
                </div>
              )}

              {entryType === 'out' && (
                <label className="tw-flex tw-items-center tw-gap-2 tw-text-xs tw-text-muted-foreground">
                  <Checkbox checked={allowNegative} onCheckedChange={v => setAllowNegative(Boolean(v))} />
                  <span>{isUr ? 'منفی اسٹاک کی اجازت دیں' : 'Allow negative stock override'}</span>
                </label>
              )}
            </CardContent>
          </Card>

          {/* RIGHT: details + summary */}
          <aside className="lg:tw-sticky lg:tw-top-4 tw-space-y-4">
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
                    <FormField label={isUr ? 'ادائیگی' : 'Payment'}>
                      <SegmentedControl
                        ariaLabel="Payment"
                        value={payMode}
                        onChange={v => setPayMode(v)}
                        options={[
                          { value: 'paid', label: t('paidNowLabel') },
                          { value: 'later', label: t('payLaterLabel') },
                        ]}
                      />
                    </FormField>
                  </>
                )}
                {(entryType === 'out' || entryType === 'adjust') && (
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
                <FormField label={isUr ? 'نوٹ' : 'Note'} htmlFor="se-note">
                  <Input
                    id="se-note"
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder={isUr ? 'اختیاری تفصیل' : 'Optional note'}
                  />
                </FormField>
                <div>
                  <input
                    ref={photoInput}
                    id="se-photo"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="tw-sr-only"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      setBillPhotoName(f?.name || '');
                      setBillPhotoUrl(prev => {
                        if (prev) URL.revokeObjectURL(prev);
                        return f ? URL.createObjectURL(f) : '';
                      });
                    }}
                  />
                  <div className="tw-flex tw-items-center tw-gap-3">
                    <Button type="button" variant="outline" onClick={() => photoInput.current?.click()}>
                      <Camera className="tw-h-[18px] tw-w-[18px]" aria-hidden="true" />
                      <span>{t('billPhotoLabel')}</span>
                    </Button>
                    {billPhotoUrl && (
                      <img
                        src={billPhotoUrl}
                        alt={billPhotoName}
                        className="tw-h-11 tw-w-11 tw-rounded-lg tw-border tw-border-border tw-object-cover"
                      />
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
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
                {entryType === 'in' && supplier.trim() && (
                  <div className="tw-text-xs tw-text-muted-foreground">
                    {payMode === 'later'
                      ? isUr ? 'یہ رقم سپلائر کو ادا کرنا باقی رہے گی' : 'This amount will stay payable to the supplier'
                      : isUr ? 'ابھی ادا شدہ' : 'Marked as paid now'}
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
                  disabled={lines.length === 0}
                >
                  {saveLabel}
                </Button>
              </CardContent>
            </Card>
          </aside>
        </div>

        <ActionBar className="tw-justify-between lg:tw-hidden">
          <div className="tw-text-xs tw-text-muted-foreground">
            {typeLabel} · {lines.length} {isUr ? 'لائنیں' : 'lines'}
          </div>
          <Button onClick={() => void handleSave()} disabled={lines.length === 0}>
            {saveLabel}
          </Button>
        </ActionBar>
      </PageContainer>
    </>
  );
}
