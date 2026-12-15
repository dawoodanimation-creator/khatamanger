import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ChevronDown, ClipboardCheck, History, PackagePlus, ReceiptText, RotateCcw, X } from 'lucide-react';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { localDate } from '../utils/dates';
import { formatMoney } from '../utils/numberFormat';
import { enqueueVoid } from '../services/sheetSync';
import type { StockMovement, StockMovementReason } from '../models/stockMovement';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  buttonVariants,
  Card,
  EmptyState,
  FilterChip,
  Input,
  PageContainer,
} from '@/components/ui';

type Filter = 'all' | 'in' | 'out' | 'adjust' | 'sale';
type Range = 'all' | 'today' | '7' | '30';

const REASON_LABEL: Record<StockMovementReason, { en: string; ur: string }> = {
  purchase: { en: 'Purchase', ur: 'خریداری' },
  return: { en: 'Customer return', ur: 'کسٹمر واپسی' },
  opening: { en: 'Opening stock', ur: 'ابتدائی اسٹاک' },
  found: { en: 'Found', ur: 'مل گیا' },
  sale: { en: 'Sale', ur: 'فروخت' },
  damaged: { en: 'Damaged', ur: 'خراب' },
  expired: { en: 'Expired', ur: 'ایکسپائر' },
  own_use: { en: 'Own use', ur: 'ذاتی استعمال' },
  returned_to_supplier: { en: 'Return to supplier', ur: 'سپلائر کو واپس' },
  lost: { en: 'Lost', ur: 'گمشدہ' },
  sample: { en: 'Sample', ur: 'نمونہ' },
  other: { en: 'Other', ur: 'دیگر' },
  adjustment: { en: 'Adjustment', ur: 'ایڈجسٹمنٹ' },
};

interface Batch {
  key: string;
  refId?: string;
  reason: StockMovementReason;
  date: string;
  createdAt: string;
  note?: string;
  lines: StockMovement[];
  isReversal: boolean;
}

export function StockMovements() {
  const { t, language } = useI18n();
  const isUr = language === 'ur';
  const { ledger, reverseStockBatch } = useLedger();
  const { prefs } = useUiPrefs();
  const [searchParams, setSearchParams] = useSearchParams();
  const productFilter = searchParams.get('product') || '';
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [range, setRange] = useState<Range>('30');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<Batch | null>(null);
  const [photoOpen, setPhotoOpen] = useState<string | null>(null);

  const activeShop = getActiveShop(ledger);
  const productMap = useMemo(
    () => new Map((ledger.products ?? []).map(p => [p.id, p])),
    [ledger.products]
  );
  const purchaseMap = useMemo(
    () => new Map((ledger.purchases ?? []).map(p => [p.id, p])),
    [ledger.purchases]
  );

  const reversedRefs = useMemo(() => {
    const set = new Set<string>();
    for (const m of ledger.stockMovements ?? []) {
      if (m.refId?.startsWith('rev_')) set.add(m.refId.slice(4));
    }
    return set;
  }, [ledger.stockMovements]);

  const batches = useMemo(() => {
    const map = new Map<string, Batch>();
    for (const m of ledger.stockMovements ?? []) {
      if (m.shopId && m.shopId !== activeShop.id) continue;
      if (m.deletedAt) continue;
      const key = m.refId ?? m.id;
      let b = map.get(key);
      if (!b) {
        b = {
          key,
          refId: m.refId,
          reason: m.reason,
          date: m.date,
          createdAt: m.createdAt,
          note: m.note,
          lines: [],
          isReversal: Boolean(m.refId?.startsWith('rev_')),
        };
        map.set(key, b);
      }
      b.lines.push(m);
    }
    return [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [ledger.stockMovements, activeShop.id]);

  const inRange = useMemo(() => {
    if (range === 'all') return batches;
    const days = range === 'today' ? 0 : Number(range);
    const d = new Date();
    d.setDate(d.getDate() - days);
    const cutoff = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return batches.filter(b => b.date >= cutoff);
  }, [batches, range]);

  const summary = useMemo(() => {
    let inCount = 0;
    let inValue = 0;
    let outCount = 0;
    let adjCount = 0;
    for (const b of inRange) {
      if (b.isReversal || b.reason === 'sale') continue;
      const net = b.lines.reduce((x, l) => x + l.qty, 0);
      if (b.reason === 'adjustment') adjCount += 1;
      else if (net > 0) {
        inCount += 1;
        inValue += purchaseMap.get(b.key)?.totalPaisa ?? 0;
      } else if (net < 0) outCount += 1;
    }
    return { inCount, inValue, outCount, adjCount };
  }, [inRange, purchaseMap]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inRange.filter(b => {
      if (productFilter && !b.lines.some(l => l.productId === productFilter)) return false;
      const net = b.lines.reduce((s, l) => s + l.qty, 0);
      if (filter === 'sale' && b.reason !== 'sale') return false;
      if (filter === 'adjust' && b.reason !== 'adjustment') return false;
      if (filter === 'in' && !(net > 0 && b.reason !== 'adjustment' && b.reason !== 'sale')) return false;
      if (filter === 'out' && !(net < 0 && b.reason !== 'adjustment' && b.reason !== 'sale')) return false;
      if (!q) return true;
      const label = REASON_LABEL[b.reason]?.en.toLowerCase() ?? b.reason;
      const purchase = purchaseMap.get(b.key);
      return (
        label.includes(q) ||
        (b.note ?? '').toLowerCase().includes(q) ||
        (purchase?.supplierName ?? '').toLowerCase().includes(q) ||
        b.lines.some(l => (productMap.get(l.productId)?.name ?? '').toLowerCase().includes(q))
      );
    });
  }, [inRange, filter, query, productFilter, productMap, purchaseMap]);

  function toggle(key: string) {
    setOpen(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: t('all') },
    { id: 'in', label: t('stockInLabel') },
    { id: 'out', label: t('stockOutLabel') },
    { id: 'adjust', label: t('adjustmentLabel') },
    { id: 'sale', label: isUr ? 'فروخت' : 'Sales' },
  ];

  return (
    <>
      <Header title={t('stockMovementsTitle')} backTo="/items" />
      <PageContainer className="tw-max-w-3xl tw-space-y-3">
        <div className="tw-flex tw-items-center tw-gap-2">
          <Input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={
              isUr ? 'آئٹم، سپلائر یا وجہ تلاش کریں' : 'Search product, supplier or reason'
            }
            aria-label={isUr ? 'تلاش' : 'Search movements'}
          />
          <Link
            to="/stock/entry?type=in"
            className={`${buttonVariants({ variant: 'default' })} tw-shrink-0`}
            aria-label={isUr ? 'نیا اندراج' : 'New entry'}
          >
            <PackagePlus className="tw-h-[18px] tw-w-[18px]" aria-hidden="true" />
            <span className="tw-hidden sm:tw-inline">{isUr ? 'نیا اندراج' : 'New entry'}</span>
          </Link>
          <Link
            to="/stock/count"
            className={`${buttonVariants({ variant: 'outline' })} tw-shrink-0`}
            aria-label={isUr ? 'اسٹاک کی گنتی' : 'Stocktake'}
          >
            <ClipboardCheck className="tw-h-[18px] tw-w-[18px]" aria-hidden="true" />
            <span className="tw-hidden sm:tw-inline">{isUr ? 'گنتی' : 'Stocktake'}</span>
          </Link>
        </div>
        <div className="tw-grid tw-grid-cols-3 tw-gap-2" aria-label={isUr ? 'خلاصہ' : 'Summary'}>
          <Card className="tw-p-3">
            <div className="tw-text-xs tw-text-muted-foreground">{isUr ? 'اسٹاک اِن' : 'Stock in'}</div>
            <div className="tw-text-lg tw-font-bold tw-tabular-nums" dir="ltr">{summary.inCount}</div>
            {summary.inValue > 0 && (
              <div className="tw-text-[11px] tw-text-muted-foreground tw-tabular-nums" dir="ltr">
                {formatMoney(summary.inValue, 'Rs', prefs.numberFormat)}
              </div>
            )}
          </Card>
          <Card className="tw-p-3">
            <div className="tw-text-xs tw-text-muted-foreground">{isUr ? 'اسٹاک آؤٹ' : 'Stock out'}</div>
            <div className="tw-text-lg tw-font-bold tw-tabular-nums" dir="ltr">{summary.outCount}</div>
          </Card>
          <Card className="tw-p-3">
            <div className="tw-text-xs tw-text-muted-foreground">{isUr ? 'ایڈجسٹمنٹ' : 'Adjustments'}</div>
            <div className="tw-text-lg tw-font-bold tw-tabular-nums" dir="ltr">{summary.adjCount}</div>
          </Card>
        </div>
        <div className="tw-flex tw-gap-2 tw-overflow-x-auto tw-pb-1" role="group" aria-label={isUr ? 'مدت' : 'Date range'}>
          {([
            ['today', isUr ? 'آج' : 'Today'],
            ['7', isUr ? '7 دن' : '7 days'],
            ['30', isUr ? '30 دن' : '30 days'],
            ['all', isUr ? 'سب' : 'All time'],
          ] as Array<[Range, string]>).map(([id, label]) => (
            <FilterChip key={id} active={range === id} onClick={() => setRange(id)} className="tw-shrink-0">
              {label}
            </FilterChip>
          ))}
        </div>
        <div className="tw-flex tw-gap-2 tw-overflow-x-auto tw-pb-1">
          {filters.map(f => (
            <FilterChip
              key={f.id}
              active={filter === f.id}
              onClick={() => setFilter(f.id)}
              className="tw-shrink-0"
            >
              {f.label}
            </FilterChip>
          ))}
        </div>
        {productFilter && (
          <div className="tw-flex">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="tw-inline-flex tw-min-h-[44px] tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-border tw-bg-card tw-px-4 tw-text-sm tw-font-medium"
            >
              {productMap.get(productFilter)?.name ?? productFilter}
              <X className="tw-h-4 tw-w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {visible.length === 0 ? (
          <EmptyState
            icon={<History className="tw-h-10 tw-w-10" aria-hidden="true" />}
            title={isUr ? 'کوئی حرکت نہیں ملی' : 'No stock movements'}
          />
        ) : (
          <div className="tw-space-y-2">
            {visible.map(b => {
              const purchase = purchaseMap.get(b.key);
              const isReversed = Boolean(b.refId && reversedRefs.has(b.refId));
              const canReverse =
                Boolean(b.refId) && !b.isReversal && !isReversed && b.reason !== 'sale';
              const net = b.lines.reduce((s, l) => s + l.qty, 0);
              const isOpen = open.has(b.key);
              const label = REASON_LABEL[b.reason] ?? { en: b.reason, ur: b.reason };
              const title = b.isReversal
                ? isUr ? 'واپس کی گئی انٹری' : 'Reversal'
                : isUr ? label.ur : label.en;
              const subtitle = [
                localDate(b.date, language),
                purchase?.supplierName,
                purchase?.billNumber ? `#${purchase.billNumber}` : '',
                !purchase ? b.note : '',
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Card key={b.key} className={isReversed ? 'tw-opacity-70' : undefined}>
                  <button
                    type="button"
                    onClick={() => toggle(b.key)}
                    aria-expanded={isOpen}
                    className="tw-flex tw-min-h-[56px] tw-w-full tw-cursor-pointer tw-items-center tw-gap-3 tw-border-0 tw-bg-transparent tw-px-4 tw-py-3 tw-text-start"
                  >
                    <div className="tw-min-w-0 tw-flex-1">
                      <div className={`tw-text-sm tw-font-semibold ${isReversed ? 'tw-line-through' : ''}`}>
                        {title}
                        <span className="tw-ms-2 tw-text-xs tw-font-normal tw-text-muted-foreground">
                          {b.lines.length} {isUr ? 'آئٹمز' : b.lines.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <div className="tw-truncate tw-text-xs tw-text-muted-foreground">{subtitle}</div>
                    </div>
                    {isReversed && <Badge variant="muted">{t('reversedLabel')}</Badge>}
                    <Badge variant={net >= 0 ? 'secondary' : 'destructive'}>
                      <span dir="ltr">
                        {net >= 0 ? '+' : ''}
                        {Number(net.toFixed(3))}
                      </span>
                    </Badge>
                    <ChevronDown
                      className={`tw-h-4 tw-w-4 tw-shrink-0 tw-text-muted-foreground tw-transition-transform ${isOpen ? 'tw-rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="tw-space-y-3 tw-border-t tw-border-border tw-px-4 tw-py-3">
                      <ul className="tw-m-0 tw-list-none tw-space-y-1.5 tw-p-0">
                        {b.lines.map(l => (
                          <li key={l.id} className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-text-sm">
                            <Link
                              to={`/items/${l.productId}`}
                              className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-foreground tw-no-underline hover:tw-underline"
                            >
                              {productMap.get(l.productId)?.name ?? l.productId}
                            </Link>
                            <span className="tw-tabular-nums" dir="ltr">
                              {l.qty >= 0 ? '+' : ''}
                              {Number(l.qty.toFixed(3))} {productMap.get(l.productId)?.unit ?? ''}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {purchase && (
                        <div className="tw-space-y-1 tw-rounded-xl tw-bg-muted tw-p-3 tw-text-sm">
                          <div className="tw-flex tw-justify-between">
                            <span className="tw-text-muted-foreground">{isUr ? 'کل' : 'Total'}</span>
                            <span className="tw-font-semibold tw-tabular-nums" dir="ltr">
                              {formatMoney(purchase.totalPaisa, 'Rs', prefs.numberFormat)}
                            </span>
                          </div>
                          <div className="tw-flex tw-justify-between">
                            <span className="tw-text-muted-foreground">{isUr ? 'ادا شدہ' : 'Paid'}</span>
                            <span className="tw-tabular-nums" dir="ltr">
                              {formatMoney(purchase.paidPaisa, 'Rs', prefs.numberFormat)}
                            </span>
                          </div>
                          {purchase.payablePaisa > 0 && (
                            <div className="tw-flex tw-justify-between">
                              <span className="tw-text-muted-foreground">{isUr ? 'باقی' : 'Payable'}</span>
                              <span className="tw-font-semibold tw-tabular-nums" dir="ltr">
                                {formatMoney(purchase.payablePaisa, 'Rs', prefs.numberFormat)}
                              </span>
                            </div>
                          )}
                          {purchase.note && <div className="tw-text-xs tw-text-muted-foreground">{purchase.note}</div>}
                        </div>
                      )}

                      {!purchase && b.note && (
                        <p className="tw-m-0 tw-text-xs tw-text-muted-foreground">{b.note}</p>
                      )}

                      {purchase?.billPhotoDataUrl && (
                        <div>
                          <button
                            type="button"
                            onClick={() => setPhotoOpen(photoOpen === b.key ? null : b.key)}
                            className="tw-inline-flex tw-min-h-[44px] tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-border tw-bg-card tw-px-3 tw-text-sm tw-font-medium"
                          >
                            <ReceiptText className="tw-h-4 tw-w-4" aria-hidden="true" />
                            {photoOpen === b.key
                              ? isUr ? 'بل چھپائیں' : 'Hide bill'
                              : isUr ? 'بل کی تصویر' : 'View bill photo'}
                          </button>
                          {photoOpen === b.key && (
                            <img
                              src={purchase.billPhotoDataUrl}
                              alt={isUr ? 'بل کی تصویر' : 'Bill photo'}
                              className="tw-mt-2 tw-max-h-[70vh] tw-w-full tw-rounded-xl tw-border tw-border-border tw-object-contain"
                            />
                          )}
                        </div>
                      )}

                      <div className="tw-flex tw-flex-wrap tw-gap-2">
                        {purchase && !isReversed && (
                          <Link to="/suppliers" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                            {isUr ? 'سپلائرز' : 'Suppliers'}
                          </Link>
                        )}
                        {canReverse && (
                          <Button variant="outline" size="sm" onClick={() => setConfirm(b)}>
                            <RotateCcw className="tw-h-4 tw-w-4" aria-hidden="true" />
                            {t('undoEntryLabel')}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </PageContainer>

      <AlertDialog open={Boolean(confirm)} onOpenChange={o => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{isUr ? 'انٹری واپس کریں؟' : 'Reverse this entry?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm && purchaseMap.get(confirm.key)
                ? isUr
                  ? 'اسٹاک واپس ہو جائے گا اور اس خریداری کا سپلائر بقایا بھی ختم ہو جائے گا۔'
                  : 'Stock will be taken back and this purchase (including its supplier payable) will be voided.'
                : isUr
                  ? 'اس انٹری کا اسٹاک الٹ دیا جائے گا۔'
                  : 'The stock changes from this entry will be reversed.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{isUr ? 'منسوخ' : 'Cancel'}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm?.refId) {
                  const id = confirm.refId;
                  void reverseStockBatch(id).then(ok => {
                    if (ok) enqueueVoid(id);
                  });
                }
                setConfirm(null);
              }}
            >
              {t('undoEntryLabel')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
