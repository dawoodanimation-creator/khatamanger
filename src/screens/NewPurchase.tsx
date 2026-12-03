import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Plus, Search, Trash2, Truck } from 'lucide-react';
import { Header } from '../components/Header';
import { Card, CardContent } from '../components/ui/card';
import { Button, buttonVariants } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { formatMoney } from '../utils/numberFormat';
import { todayISO } from '../utils/dates';
import type { PurchasePaymentMethod } from '../models/purchase';
import type { Product } from '../models/product';

interface PurchaseDraftLine {
  id: string;
  productId?: string;
  name: string;
  unit?: string;
  qty: number;
  unitCostRs: string;
}

export function NewPurchase() {
  const { t } = useI18n();
  const { ledger, recordPurchase } = useLedger();
  const { prefs } = useUiPrefs();
  const activeShop = getActiveShop(ledger);

  const shopProducts = useMemo(
    () =>
      (ledger.products ?? []).filter(
        p => p.shopId === activeShop.id || (!p.shopId && activeShop.id === 'shop_default')
      ),
    [ledger.products, activeShop.id]
  );

  const existingSuppliers = useMemo(() => {
    const names = new Set<string>();
    for (const p of ledger.purchases ?? []) {
      if (p.shopId === activeShop.id && p.supplierName) names.add(p.supplierName);
    }
    return Array.from(names).slice(0, 8);
  }, [ledger.purchases, activeShop.id]);

  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<PurchaseDraftLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PurchasePaymentMethod>('cash');
  const [paidNowRs, setPaidNowRs] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedId, setSavedId] = useState<string | null>(null);

  const matchingProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return shopProducts.slice(0, 12);
    return shopProducts
      .filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          (p.sku && p.sku.toLowerCase().includes(q))
      )
      .slice(0, 20);
  }, [shopProducts, search]);

  function addProduct(p: Product) {
    setLines(prev => {
      const idx = prev.findIndex(l => l.productId === p.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: Number((l.qty + 1).toFixed(3)) } : l));
      }
      return [
        ...prev,
        {
          id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          productId: p.id,
          name: p.name,
          unit: p.unit,
          qty: 1,
          unitCostRs: p.costPricePaisa > 0 ? String(p.costPricePaisa / 100) : '',
        },
      ];
    });
  }

  const totalPaisa = lines.reduce((sum, l) => {
    const costPaisa = Math.max(0, Math.round((parseFloat(l.unitCostRs) || 0) * 100));
    return sum + Math.round(Math.max(0, l.qty) * costPaisa);
  }, 0);

  const paidPaisa =
    paymentMethod === 'credit'
      ? 0
      : paymentMethod === 'partial'
      ? Math.max(0, Math.min(totalPaisa, Math.round((parseFloat(paidNowRs) || 0) * 100)))
      : totalPaisa;
  const payablePaisa = Math.max(0, totalPaisa - paidPaisa);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierName.trim()) {
      setError(`${t('supplierLabel')} *`);
      return;
    }
    if (lines.length === 0) {
      setError(t('cartEmptyError'));
      return;
    }
    setBusy(true);
    setError('');
    const id = `pur_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const ok = await recordPurchase({
        id,
        shopId: activeShop.id,
        date: todayISO(),
        supplierName: supplierName.trim(),
        supplierPhone: supplierPhone.trim() || undefined,
        billNumber: billNumber.trim() || undefined,
        lines: lines.map(l => ({
          id: l.id,
          productId: l.productId,
          name: l.name,
          unit: l.unit,
          qty: Math.max(0, l.qty),
          unitCostPaisa: Math.max(0, Math.round((parseFloat(l.unitCostRs) || 0) * 100)),
        })),
        paidPaisa,
        paymentMethod,
        note: note.trim() || undefined,
      });
      if (ok) {
        setSavedId(id);
      } else {
        setError(t('error'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error'));
    } finally {
      setBusy(false);
    }
  }

  if (savedId) {
    return (
      <>
        <Header title={t('newPurchase')} backTo="/" />
        <main className="tw-mx-auto tw-max-w-2xl tw-p-4 tw-grid tw-gap-4">
          <Card>
            <CardContent className="tw-p-6 tw-text-center tw-grid tw-gap-3">
              <CheckCircle2 size={44} className="tw-mx-auto tw-text-primary" aria-hidden="true" />
              <h2 className="tw-text-lg tw-font-semibold">{t('purchaseSaved')}</h2>
              <p className="tw-text-sm tw-text-muted-foreground" dir="ltr">
                {supplierName} · {formatMoney(totalPaisa, 'Rs', prefs.numberFormat)}
              </p>
              <div className="tw-flex tw-flex-wrap tw-justify-center tw-gap-2 tw-mt-2">
                <Link to="/suppliers" className={buttonVariants({ variant: 'default' })}>
                  {t('suppliersTitle')}
                </Link>
                <Link to="/stock/movements" className={buttonVariants({ variant: 'outline' })}>
                  {t('stockMovementsTitle')}
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSavedId(null);
                    setLines([]);
                    setBillNumber('');
                    setPaidNowRs('');
                    setNote('');
                  }}
                >
                  {t('newPurchase')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </>
    );
  }

  return (
    <>
      <Header title={t('newPurchase')} backTo="/" />
      <main className="tw-mx-auto tw-max-w-3xl tw-p-4 tw-pb-24 tw-grid tw-gap-4">
        {error && (
          <div
            role="alert"
            className="tw-rounded-lg tw-border tw-border-amber-300 tw-bg-amber-50 dark:tw-bg-amber-950/30 tw-px-3 tw-py-2 tw-text-sm"
          >
            {error}
          </div>
        )}

        <form onSubmit={e => void handleSubmit(e)} className="tw-grid tw-gap-4">
          <Card>
            <CardContent className="tw-p-4 tw-grid tw-gap-3">
              <div className="tw-grid sm:tw-grid-cols-3 tw-gap-3">
                <div className="tw-grid tw-gap-1">
                  <label htmlFor="pur-supplier" className="tw-text-xs tw-font-medium">
                    {t('supplierLabel')} *
                  </label>
                  <Input
                    id="pur-supplier"
                    value={supplierName}
                    onChange={e => setSupplierName(e.target.value)}
                    placeholder="e.g. Al-Noor Traders"
                    required
                  />
                </div>
                <div className="tw-grid tw-gap-1">
                  <label htmlFor="pur-phone" className="tw-text-xs tw-font-medium">
                    {t('supplierPhoneLabel')}
                  </label>
                  <Input
                    id="pur-phone"
                    value={supplierPhone}
                    onChange={e => setSupplierPhone(e.target.value)}
                    placeholder="03XX-XXXXXXX"
                    dir="ltr"
                  />
                </div>
                <div className="tw-grid tw-gap-1">
                  <label htmlFor="pur-bill" className="tw-text-xs tw-font-medium">
                    {t('billNumberLabel')}
                  </label>
                  <Input
                    id="pur-bill"
                    value={billNumber}
                    onChange={e => setBillNumber(e.target.value)}
                    placeholder="BILL-104"
                    dir="ltr"
                  />
                </div>
              </div>

              {existingSuppliers.length > 0 && (
                <div className="tw-flex tw-flex-wrap tw-gap-1.5">
                  {existingSuppliers.map(name => (
                    <Button
                      key={name}
                      type="button"
                      size="sm"
                      variant={supplierName === name ? 'default' : 'outline'}
                      onClick={() => setSupplierName(name)}
                    >
                      <Truck size={13} aria-hidden="true" />
                      <span>{name}</span>
                    </Button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="tw-p-4 tw-grid tw-gap-3">
              <div className="tw-flex tw-items-center tw-gap-2">
                <div className="tw-relative tw-flex-1">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="tw-absolute tw-start-3 tw-top-1/2 tw--translate-y-1/2 tw-text-muted-foreground"
                  />
                  <Input
                    type="search"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder={t('searchOrScan')}
                    aria-label={t('searchOrScan')}
                    className="tw-ps-9"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setLines(prev => [
                      ...prev,
                      {
                        id: `pl_${Date.now()}`,
                        name: t('customItem'),
                        qty: 1,
                        unitCostRs: '',
                      },
                    ])
                  }
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>{t('customItem')}</span>
                </Button>
              </div>

              {matchingProducts.length > 0 && (
                <div className="tw-flex tw-flex-wrap tw-gap-1.5">
                  {matchingProducts.map(p => (
                    <Button
                      key={p.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addProduct(p)}
                    >
                      <Plus size={13} aria-hidden="true" />
                      <span>{p.name}</span>
                    </Button>
                  ))}
                </div>
              )}

              {lines.length > 0 && (
                <div className="tw-grid tw-gap-2 tw-mt-2">
                  {lines.map(l => (
                    <div
                      key={l.id}
                      className="tw-grid tw-grid-cols-12 tw-gap-2 tw-items-center tw-rounded-lg tw-border tw-border-border tw-p-2"
                    >
                      <div className="tw-col-span-12 sm:tw-col-span-5">
                        {l.productId ? (
                          <span className="tw-text-sm tw-font-medium">{l.name}</span>
                        ) : (
                          <Input
                            value={l.name}
                            onChange={e =>
                              setLines(prev =>
                                prev.map(x => (x.id === l.id ? { ...x, name: e.target.value } : x))
                              )
                            }
                            aria-label={t('itemName')}
                          />
                        )}
                      </div>
                      <div className="tw-col-span-5 sm:tw-col-span-3">
                        <Input
                          type="number"
                          min="0.1"
                          step="any"
                          dir="ltr"
                          value={String(l.qty)}
                          onChange={e =>
                            setLines(prev =>
                              prev.map(x =>
                                x.id === l.id ? { ...x, qty: parseFloat(e.target.value) || 0 } : x
                              )
                            )
                          }
                          aria-label={t('qty')}
                        />
                      </div>
                      <div className="tw-col-span-5 sm:tw-col-span-3">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          dir="ltr"
                          value={l.unitCostRs}
                          onChange={e =>
                            setLines(prev =>
                              prev.map(x =>
                                x.id === l.id ? { ...x, unitCostRs: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Rs"
                          aria-label={t('costPrice')}
                        />
                      </div>
                      <div className="tw-col-span-2 sm:tw-col-span-1 tw-flex tw-justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('removeItem')}
                          onClick={() => setLines(prev => prev.filter(x => x.id !== l.id))}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="tw-p-4 tw-grid tw-gap-3">
              <div className="tw-flex tw-flex-wrap tw-gap-2">
                {(
                  [
                    ['cash', t('methodCash')],
                    ['bank', t('methodBank')],
                    ['jazzcash', t('methodJazzCash')],
                    ['easypaisa', t('methodEasypaisa')],
                    ['credit', t('payLaterCredit')],
                    ['partial', t('partialPayment')],
                  ] as const
                ).map(([method, label]) => (
                  <Button
                    key={method}
                    type="button"
                    size="sm"
                    variant={paymentMethod === method ? 'default' : 'outline'}
                    onClick={() => setPaymentMethod(method)}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              {paymentMethod === 'partial' && (
                <div className="tw-grid sm:tw-grid-cols-2 tw-gap-3 tw-items-end">
                  <div className="tw-grid tw-gap-1">
                    <label htmlFor="pur-paid-now" className="tw-text-xs tw-font-medium">
                      {t('paidNowRs')}
                    </label>
                    <Input
                      id="pur-paid-now"
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      value={paidNowRs}
                      onChange={e => setPaidNowRs(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                  <div className="tw-text-sm">
                    <span className="tw-text-muted-foreground">{t('payableRemainder')}: </span>
                    <strong dir="ltr">{formatMoney(payablePaisa, 'Rs', prefs.numberFormat)}</strong>
                  </div>
                </div>
              )}

              <div className="tw-grid tw-gap-1">
                <label htmlFor="pur-note" className="tw-text-xs tw-font-medium">
                  {t('note')}
                </label>
                <Input
                  id="pur-note"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder={t('optionalNote')}
                />
              </div>

              <div className="tw-flex tw-items-center tw-justify-between tw-pt-2 tw-border-t tw-border-border">
                <div>
                  <span className="tw-text-xs tw-text-muted-foreground tw-block">{t('totalLabel')}</span>
                  <strong className="tw-text-lg" dir="ltr">
                    {formatMoney(totalPaisa, 'Rs', prefs.numberFormat)}
                  </strong>
                  {payablePaisa > 0 && (
                    <Badge variant="outline" className="tw-ms-2" dir="ltr">
                      {t('payableRemainder')}: {formatMoney(payablePaisa, 'Rs', prefs.numberFormat)}
                    </Badge>
                  )}
                </div>
                <Button type="submit" disabled={busy || lines.length === 0}>
                  {busy ? t('saving') : t('save')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </main>
    </>
  );
}
