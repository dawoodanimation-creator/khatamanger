import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CheckCircle2, PackagePlus, RotateCcw, Trash2 } from 'lucide-react';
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
  Combobox,
  DatePicker,
  FilterChip,
  FormField,
  Input,
  PageContainer,
  SegmentedControl,
  Stepper,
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
  const [selectedProdId, setSelectedProdId] = useState('');
  const [savedSummary, setSavedSummary] = useState<{
    batchId: string;
    count: number;
    totalPaisa: number;
    savedAtMs: number;
    reversed: boolean;
  } | null>(null);
  const [error, setError] = useState('');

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
    setSelectedProdId('');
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

  return (
    <>
      <Header title={t('stockEntryTitle')} backTo="/items" />
      <PageContainer className="tw-space-y-4">
        <SegmentedControl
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

        <Card>
          <CardContent className="tw-grid tw-gap-3 tw-pt-4 sm:tw-grid-cols-2">
            <FormField label={isUr ? 'تاریخ' : 'Date'} htmlFor="se-date">
              <DatePicker id="se-date" value={date} onChange={e => setDate(e.target.value)} />
            </FormField>
            <FormField label={isUr ? 'بل / حوالہ نمبر' : 'Bill / Reference #'} htmlFor="se-ref">
              <Input
                id="se-ref"
                value={reference}
                onChange={e => setReference(e.target.value)}
                placeholder="BILL-101"
              />
            </FormField>
            {entryType === 'in' && (
              <>
                <FormField label={t('supplierLabel')} htmlFor="se-supplier">
                  <Input
                    id="se-supplier"
                    value={supplier}
                    onChange={e => setSupplier(e.target.value)}
                    placeholder={isUr ? 'سپلائر کا نام' : 'Supplier name'}
                  />
                </FormField>
                <FormField label={t('paidNowLabel')}>
                  <div className="tw-flex tw-gap-2">
                    <FilterChip active={payMode === 'paid'} onClick={() => setPayMode('paid')}>
                      {t('paidNowLabel')}
                    </FilterChip>
                    <FilterChip active={payMode === 'later'} onClick={() => setPayMode('later')}>
                      {t('payLaterLabel')}
                    </FilterChip>
                  </div>
                </FormField>
              </>
            )}
            {(entryType === 'out' || entryType === 'adjust') && (
              <FormField label={t('reasonLabel')} className="sm:tw-col-span-2">
                <div className="tw-flex tw-flex-wrap tw-gap-2">
                  {OUT_REASONS.map(r => (
                    <FilterChip
                      key={r.value}
                      active={reason === r.value}
                      onClick={() => setReason(r.value)}
                    >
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
            <FormField label={t('billPhotoLabel')} htmlFor="se-photo">
              <Input
                id="se-photo"
                type="file"
                accept="image/*"
                onChange={e => setBillPhotoName(e.target.files?.[0]?.name || '')}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="tw-space-y-3 tw-pt-4">
            <FormField label={isUr ? 'آئٹم شامل کریں' : 'Add Product'}>
              <Combobox
                ariaLabel="Add Product"
                value={selectedProdId}
                onChange={addProduct}
                placeholder={isUr ? 'آئٹم منتخب کریں...' : 'Select product...'}
                searchPlaceholder={isUr ? 'تلاش کریں...' : 'Search products...'}
                options={products.map(p => ({
                  value: p.id,
                  label: `${p.name} (${p.stockQty ?? 0} ${p.unit})`,
                }))}
              />
            </FormField>

            {lines.length === 0 ? (
              <div className="tw-py-4 tw-text-center tw-text-sm tw-text-muted-foreground">
                <PackagePlus className="tw-mx-auto tw-mb-1 tw-h-6 tw-w-6 tw-opacity-60" aria-hidden="true" />
                {isUr ? 'اوپر سے آئٹم منتخب کریں' : 'Select products above to add lines'}
              </div>
            ) : (
              <div className="tw-space-y-2">
                {lines.map(line => {
                  const prod = productMap.get(line.productId);
                  if (!prod) return null;
                  return (
                    <div
                      key={line.productId}
                      className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-rounded-xl tw-border tw-border-border tw-p-3"
                    >
                      <div className="tw-min-w-0 tw-flex-1">
                        <div className="tw-truncate tw-text-sm tw-font-semibold">{prod.name}</div>
                        <div className="tw-text-xs tw-text-muted-foreground">
                          {isUr ? 'موجودہ اسٹاک:' : 'Current:'} {prod.stockQty ?? 0} {prod.unit}
                        </div>
                      </div>
                      <Stepper
                        value={line.qty}
                        onChange={next =>
                          setLines(prev =>
                            prev.map(l => (l.productId === line.productId ? { ...l, qty: next } : l))
                          )
                        }
                      />
                      {entryType === 'in' && (
                        <div className="tw-w-28">
                          <AmountInput
                            aria-label={`Cost for ${prod.name}`}
                            value={line.unitCostRupees}
                            onChange={e =>
                              setLines(prev =>
                                prev.map(l =>
                                  l.productId === line.productId
                                    ? { ...l, unitCostRupees: e.target.value }
                                    : l
                                )
                              )
                            }
                          />
                        </div>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${prod.name}`}
                        onClick={() =>
                          setLines(prev => prev.filter(l => l.productId !== line.productId))
                        }
                      >
                        <Trash2 className="tw-h-4 tw-w-4 tw-text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {entryType === 'out' && (
              <label className="tw-flex tw-items-center tw-gap-2 tw-text-xs tw-text-muted-foreground">
                <Checkbox
                  checked={allowNegative}
                  onCheckedChange={v => setAllowNegative(Boolean(v))}
                />
                <span>{isUr ? 'منفی اسٹاک کی اجازت دیں' : 'Allow negative stock override'}</span>
              </label>
            )}
          </CardContent>
        </Card>

        {error && (
          <p className="tw-text-sm tw-font-medium tw-text-destructive" role="alert">
            {error}
          </p>
        )}

        <ActionBar className="tw-justify-between">
          <div className="tw-text-xs tw-text-muted-foreground">
            {lines.length} {isUr ? 'لائنیں' : 'lines'} · {totalQty} {isUr ? 'مقدار' : 'qty'}
          </div>
          <Button onClick={() => void handleSave()} disabled={lines.length === 0}>
            {entryType === 'in'
              ? `${t('stockInLabel')} (${totalQty}) · ${formatMoney(totalCostPaisa, 'Rs', prefs.numberFormat)}`
              : entryType === 'out'
                ? `${t('stockOutLabel')} (${totalQty})`
                : t('adjustmentLabel')}
          </Button>
        </ActionBar>
      </PageContainer>
    </>
  );
}
