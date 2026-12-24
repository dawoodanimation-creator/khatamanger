import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Search,
  ScanBarcode,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Printer,
  MessageCircle,
  AlertTriangle,
  ShoppingCart,
  UserPlus,
  Pause,
  Play,
  Banknote,
} from 'lucide-react';
import { Header } from '../components/Header';
import { InlineBarcodeScanner } from '../components/InlineBarcodeScanner';
import { BottomSheet } from '../components/BottomSheet';
import { Modal } from '../components/Modal';
import { Button, buttonVariants } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';
import { FilterChip } from '../components/ui/filter-chip';
import { Input } from '../components/ui/input';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop, getShopCustomers } from '../utils/shops';
import { todayISO } from '../utils/dates';
import { comparablePhone } from '../utils/phone';
import { getAvatarPalette, getInitials } from '../utils/avatar';
import { formatStockQty } from '../utils/stock';
import { useMediaQuery } from '../utils/useMediaQuery';
import { useBarcodeScannerHardware } from '../utils/useBarcodeScannerHardware';
import { computeSaleLineTotal, computeTax, type SalePaymentMethod } from '../models/sale';
import { enqueueRows, saleRows } from '../services/sheetSync';
import { findOversold, getBlockOversell } from '../utils/oversell';
import type { Product } from '../models/product';

interface CartLine {
  id: string;
  productId?: string;
  name: string;
  unit?: string;
  qty: number;
  unitPricePaisa: number;
  unitCostPaisa: number;
  discountPaisa: number;
}

interface HeldBill {
  id: string;
  label: string;
  createdAt: string;
  cart: CartLine[];
  customerId: string;
  paymentMethod: SalePaymentMethod;
  overallDiscountRs: string;
  note: string;
}

function loadHeldBills(shopId: string): HeldBill[] {
  try {
    const raw = localStorage.getItem(`khata_held_bills_${shopId}`);
    return raw ? (JSON.parse(raw) as HeldBill[]) : [];
  } catch {
    return [];
  }
}

function saveHeldBills(shopId: string, bills: HeldBill[]) {
  try {
    localStorage.setItem(`khata_held_bills_${shopId}`, JSON.stringify(bills));
  } catch {
    // Ignore storage quota errors
  }
}

export function NewSale() {
  const { t, language } = useI18n();
  const { ledger, completeSale, saveCustomer, getProductPhoto } = useLedger();
  const { prefs } = useUiPrefs();

  const activeShop = getActiveShop(ledger);
  const shopCustomers = useMemo(
    () => getShopCustomers(ledger, activeShop.id),
    [ledger, activeShop.id]
  );
  const shopProducts = useMemo(
    () =>
      (ledger.products ?? []).filter(
        p => p.shopId === activeShop.id || (!p.shopId && activeShop.id === 'shop_default')
      ),
    [ledger.products, activeShop.id]
  );

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [overallDiscountRs, setOverallDiscountRs] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SalePaymentMethod>('cash');
  const [customerId, setCustomerId] = useState('');
  const [paidNowRs, setPaidNowRs] = useState('');
  const [note, setNote] = useState('');
  const [isInlineScanOpen, setIsInlineScanOpen] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [lastScannedLabel, setLastScannedLabel] = useState<string | null>(null);
  const [heldBills, setHeldBills] = useState<HeldBill[]>(() => loadHeldBills(activeShop.id));
  const [showHeldBills, setShowHeldBills] = useState(false);
  const [tenderedRs, setTenderedRs] = useState('');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [isCartSheetOpen, setIsCartSheetOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [completedSaleId, setCompletedSaleId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const created: string[] = [];
    async function load() {
      const next: Record<string, string> = {};
      for (const p of shopProducts.slice(0, 60)) {
        if (p.photoId) {
          const blob = await getProductPhoto(p.photoId);
          if (blob && active) {
            const url = URL.createObjectURL(blob);
            created.push(url);
            next[p.photoId] = url;
          }
        }
      }
      if (active) setPhotoUrls(next);
    }
    void load();
    return () => {
      active = false;
      for (const u of created) URL.revokeObjectURL(u);
    };
  }, [shopProducts, getProductPhoto]);

  // Quick customer modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');

  const productCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of shopProducts) {
      const cat = p.category?.trim();
      if (cat) set.add(cat);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [shopProducts]);

  const matchingProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filteredByCat =
      selectedCategory === 'all'
        ? shopProducts
        : shopProducts.filter(p => (p.category?.trim() || '') === selectedCategory);
    if (!q) return filteredByCat.slice(0, 24);
    const out: Product[] = [];
    for (let i = 0; i < filteredByCat.length; i++) {
      const p = filteredByCat[i];
      if (
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q))
      ) {
        out.push(p);
        if (out.length >= 40) break;
      }
    }
    return out;
  }, [shopProducts, search, selectedCategory]);

  function addProductToCart(p: Product) {
    setCart(prev => {
      const existingIdx = prev.findIndex(l => l.productId === p.id);
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, qty: Number((l.qty + 1).toFixed(3)) } : l
        );
      }
      return [
        ...prev,
        {
          id: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          productId: p.id,
          name: p.name,
          unit: p.unit,
          qty: 1,
          unitPricePaisa: p.salePricePaisa,
          unitCostPaisa: p.costPricePaisa,
          discountPaisa: 0,
        },
      ];
    });
  }

  function handleBarcodeScan(code: string) {
    const clean = code.trim();
    if (!clean) return;
    const match = shopProducts.find(p => p.barcode?.trim() === clean);
    if (match) {
      addProductToCart(match);
      setNotFoundCode(null);
      setLastScannedLabel(match.name);
      setError('');
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(10);
      }
    } else {
      setNotFoundCode(clean);
      if (!isInlineScanOpen) {
        setError(`${t('productNotFound')}: ${clean}`);
      }
    }
  }

  function handleHoldBill() {
    if (cart.length === 0) return;
    const label = `${cart.length} ${t('items')} · ${formatMoney(totalPaisa, 'Rs', prefs.numberFormat)}`;
    const next: HeldBill[] = [
      {
        id: `hold_${Date.now()}`,
        label,
        createdAt: new Date().toISOString(),
        cart,
        customerId,
        paymentMethod,
        overallDiscountRs,
        note,
      },
      ...heldBills,
    ];
    setHeldBills(next);
    saveHeldBills(activeShop.id, next);
    resetForNextSale();
  }

  function handleResumeBill(billId: string) {
    const target = heldBills.find(b => b.id === billId);
    if (!target) return;
    setCart(target.cart);
    setCustomerId(target.customerId);
    setPaymentMethod(target.paymentMethod);
    setOverallDiscountRs(target.overallDiscountRs);
    setNote(target.note);
    const next = heldBills.filter(b => b.id !== billId);
    setHeldBills(next);
    saveHeldBills(activeShop.id, next);
    setShowHeldBills(false);
  }

  function handleDiscardHeldBill(billId: string) {
    const next = heldBills.filter(b => b.id !== billId);
    setHeldBills(next);
    saveHeldBills(activeShop.id, next);
  }

  useBarcodeScannerHardware(handleBarcodeScan, !completedSaleId);

  const subtotalPaisa = cart.reduce(
    (sum, l) => sum + computeSaleLineTotal(l.qty, l.unitPricePaisa, l.discountPaisa),
    0
  );
  const overallDiscountPaisa = Math.max(
    0,
    Math.round((parseFloat(overallDiscountRs) || 0) * 100)
  );
  const netPaisa = Math.max(0, subtotalPaisa - overallDiscountPaisa);
  const taxCfg = ledger.settings.tax;
  const taxActive = !!taxCfg?.enabled && taxCfg.ratePct > 0;
  const { totalPaisa, taxPaisa: billTaxPaisa } = taxActive
    ? computeTax(netPaisa, taxCfg.ratePct, taxCfg.mode)
    : { totalPaisa: netPaisa, taxPaisa: 0 };
  const paidNowPaisa =
    paymentMethod === 'partial'
      ? Math.max(0, Math.min(totalPaisa, Math.round((parseFloat(paidNowRs) || 0) * 100)))
      : paymentMethod === 'khata'
      ? 0
      : totalPaisa;
  const khataRemainderPaisa =
    paymentMethod === 'khata'
      ? totalPaisa
      : paymentMethod === 'partial'
      ? Math.max(0, totalPaisa - paidNowPaisa)
      : 0;

  async function handleCreateQuickCustomer() {
    if (!quickCustName.trim() || !quickCustPhone.trim()) return;
    const newCustId = `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ok = await saveCustomer(
      {
        id: newCustId,
        shopId: activeShop.id,
        name: quickCustName.trim(),
        phone: quickCustPhone.trim(),
        note: '',
      },
      undefined,
      []
    );
    if (ok) {
      setCustomerId(newCustId);
      setQuickCustOpen(false);
      setQuickCustName('');
      setQuickCustPhone('');
    }
  }

  async function handleCompleteSale() {
    if (cart.length === 0) {
      setError(t('cartEmptyError'));
      return;
    }
    if ((paymentMethod === 'khata' || paymentMethod === 'partial') && !customerId) {
      setError(t('selectCustomerRequired'));
      return;
    }

    if (getBlockOversell()) {
      const stock = new Map((ledger.products ?? []).map(p => [p.id, p.stockQty]));
      const over = findOversold(cart, id => stock.get(id));
      if (over) {
        setError(
          language === 'ur'
            ? `${over.name} کا اسٹاک کم ہے (موجود: ${over.have})۔ تعداد کم کریں یا پہلے اسٹاک شامل کریں۔`
            : `Not enough stock of ${over.name} (have ${over.have}). Lower the quantity or add stock first.`
        );
        return;
      }
    }

    setBusy(true);
    setError('');
    const saleId = `sale_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      const ok = await completeSale({
        id: saleId,
        shopId: activeShop.id,
        date: todayISO(),
        lines: cart,
        discountPaisa: overallDiscountPaisa,
        paidPaisa: paidNowPaisa,
        paymentMethod,
        customerId: customerId || undefined,
        note: note.trim() || undefined,
      });
      if (ok) {
        const prodById = new Map((ledger.products ?? []).map(pr => [pr.id, pr]));
        enqueueRows(
          saleRows({
            saleId,
            shop: activeShop.name || '',
            paymentMethod,
            note: note.trim(),
            lines: cart.map(l => ({
              name: l.name,
              barcode: l.productId ? prodById.get(l.productId)?.barcode : undefined,
              unit: l.unit,
              qty: l.qty,
              unitPricePaisa: l.unitPricePaisa,
              unitCostPaisa: l.unitCostPaisa,
              discountPaisa: l.discountPaisa,
            })),
          })
        );
        setIsCartSheetOpen(false);
        setCompletedSaleId(saleId);
      } else {
        setError(t('error'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error'));
    } finally {
      setBusy(false);
    }
  }

  function resetForNextSale() {
    setCompletedSaleId(null);
    setCart([]);
    setOverallDiscountRs('');
    setPaidNowRs('');
    setTenderedRs('');
    setNote('');
    setPaymentMethod('cash');
    setCustomerId('');
    setNotFoundCode(null);
    setLastScannedLabel(null);
    setError('');
  }

  if (completedSaleId) {
    const savedSale = (ledger.sales ?? []).find(s => s.id === completedSaleId);
    const linkedCustomer = savedSale?.customerId
      ? shopCustomers.find(c => c.id === savedSale.customerId)
      : undefined;
    const whatsappPhone = linkedCustomer
      ? comparablePhone(linkedCustomer.whatsappPhone || linkedCustomer.phone)
      : '';
    const shopDisplayName =
      activeShop.profile?.shopName?.trim() || activeShop.name?.trim() || 'My Shop';
    const receiptText = savedSale
      ? `${shopDisplayName}\n${t('saleReceipt')} (${savedSale.date})\n` +
        savedSale.lines
          .map(l => `• ${l.name} x${l.qty} = ${formatMoney(l.lineTotalPaisa, 'Rs', prefs.numberFormat)}`)
          .join('\n') +
        `\n${t('totalLabel')}: ${formatMoney(savedSale.totalPaisa, 'Rs', prefs.numberFormat)}`
      : '';
    const waHref = whatsappPhone
      ? `https://wa.me/${whatsappPhone.replace('+', '')}?text=${encodeURIComponent(receiptText)}`
      : `https://wa.me/?text=${encodeURIComponent(receiptText)}`;

    return (
      <>
        <Header title={t('saleCompleted')} backTo="/sales" />
        <div className="page-content v3-page-content tw-max-w-[520px] tw-mx-auto tw-text-center tw-pt-8">
          <div
            className="tw-animate-check-pop tw-inline-flex tw-items-center tw-justify-center tw-w-20 tw-h-20 tw-rounded-full tw-bg-emerald-500/15 tw-text-emerald-600 dark:tw-text-emerald-400 tw-mb-4 tw-shadow-soft"
          >
            <CheckCircle2 size={44} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="tw-text-2xl tw-font-extrabold tw-tracking-tight tw-mb-1">{t('saleCompleted')}</h2>
          {savedSale?.invoiceNumber && (
            <div className="tw-mb-2">
              <Badge variant="secondary" dir="ltr" className="tw-tabular-nums">
                {savedSale.invoiceNumber}
              </Badge>
            </div>
          )}
          {savedSale && (
            <p className="tw-text-3xl tw-font-extrabold tw-text-primary tw-tabular-nums tw-mb-6" dir="ltr">
              {formatMoney(savedSale.totalPaisa, 'Rs', prefs.numberFormat)}
            </p>
          )}

          <div className="tw-grid tw-gap-2.5">
            <Link to={`/sales/${completedSaleId}/receipt`} className={buttonVariants({ variant: 'default', size: 'lg' })}>
              <Printer size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('shareReceipt')}</span>
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'lg' })}
            >
              <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('whatsapp')}</span>
            </a>
            <Button type="button" variant="outline" size="lg" onClick={resetForNextSale}>
              <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('newSale')}</span>
            </Button>
          </div>
        </div>
      </>
    );
  }

  const cartItemCount = cart.reduce((sum, l) => sum + (Number.isInteger(l.qty) ? l.qty : 1), 0);

  const cartActionsEl = (
            <div className="flex items-center justify-between gap-3" style={{ width: '100%' }}>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--color-muted)', display: 'block' }}>{t('totalLabel')}</span>
                <strong className="amount-nowrap" style={{ fontSize: '20px', color: 'var(--color-primary)' }} dir="ltr">
                  {formatMoney(totalPaisa, 'Rs', prefs.numberFormat)}
                </strong>
              </div>
              <div className="tw-flex tw-items-center tw-gap-2">
                {checkoutStep === 2 && (
                  <Button type="button" variant="outline" onClick={() => setCheckoutStep(1)}>
                    {t('back')}
                  </Button>
                )}
                {checkoutStep === 1 ? (
                  <Button
                    type="button"
                    size="lg"
                    disabled={cart.length === 0}
                    onClick={() => setCheckoutStep(2)}
                  >
                    {t('continueToPayment')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="lg"
                    disabled={busy || cart.length === 0}
                    onClick={() => void handleCompleteSale()}
                  >
                    <span>{busy ? t('saving') : t('completeSale')}</span>
                  </Button>
                )}
              </div>
            </div>
  );

  const cartBodyEl = (
          <div style={{ display: 'grid', gap: '14px' }}>
            {error && (
              <div className="v3-amber-chip" role="alert">
                <span className="v3-amber-text">{error}</span>
              </div>
            )}

            {checkoutStep === 1 && cart.map(line => {
              const prod = line.productId ? shopProducts.find(p => p.id === line.productId) : undefined;
              const overStock = prod && line.qty > prod.stockQty;
              const lineTotal = computeSaleLineTotal(line.qty, line.unitPricePaisa, line.discountPaisa);

              return (
                <div
                  key={line.id}
                  style={{
                    padding: '10px',
                    borderRadius: '12px',
                    border: '1px solid var(--color-border-subtle)',
                    background: 'var(--color-background)',
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    {line.productId ? (
                      <strong style={{ fontSize: '14px' }}>{line.name}</strong>
                    ) : (
                      <Input
                        className="tw-flex-1"
                        value={line.name}
                        onChange={e =>
                          setCart(prev => prev.map(l => (l.id === line.id ? { ...l, name: e.target.value } : l)))
                        }
                        aria-label={t('itemName')}
                      />
                    )}
                    <strong className="amount-nowrap" style={{ fontSize: '14px' }} dir="ltr">
                      {formatMoney(lineTotal, 'Rs', prefs.numberFormat)}
                    </strong>
                    <button
                      type="button"
                      className="icon-button"
                      style={{ width: '44px', height: '44px', color: 'var(--color-owed)' }}
                      aria-label={t('removeItem')}
                      onClick={() => setCart(prev => prev.filter(l => l.id !== line.id))}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: '8px', alignItems: 'center' }}>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="icon-button"
                        style={{ width: '44px', height: '44px' }}
                        aria-label="Decrease quantity"
                        onClick={() =>
                          setCart(prev =>
                            prev.map(l =>
                              l.id === line.id ? { ...l, qty: Math.max(0.1, Number((l.qty - 1).toFixed(3))) } : l
                            )
                          )
                        }
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        aria-label={t('qty')}
                        value={line.qty}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setCart(prev =>
                            prev.map(l => (l.id === line.id ? { ...l, qty: isNaN(val) ? 0 : val } : l))
                          );
                        }}
                        dir="ltr"
                        style={{ width: '52px', height: '44px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)' }}
                      />
                      <button
                        type="button"
                        className="icon-button"
                        style={{ width: '44px', height: '44px' }}
                        aria-label="Increase quantity"
                        onClick={() =>
                          setCart(prev =>
                            prev.map(l => (l.id === line.id ? { ...l, qty: Number((l.qty + 1).toFixed(3)) } : l))
                          )
                        }
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <div className="form-field">
                      <label style={{ fontSize: '11px' }}>{t('unitPrice')}</label>
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        dir="ltr"
                        className="tw-px-2 tw-py-1"
                        value={(line.unitPricePaisa / 100).toString()}
                        onChange={e => {
                          const paisa = Math.max(0, Math.round((parseFloat(e.target.value) || 0) * 100));
                          setCart(prev =>
                            prev.map(l => (l.id === line.id ? { ...l, unitPricePaisa: paisa } : l))
                          );
                        }}
                      />
                    </div>

                    <div className="form-field">
                      <label style={{ fontSize: '11px' }}>{t('lineDiscount')}</label>
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        dir="ltr"
                        className="tw-px-2 tw-py-1"
                        value={line.discountPaisa ? (line.discountPaisa / 100).toString() : ''}
                        placeholder="0"
                        onChange={e => {
                          const paisa = Math.max(0, Math.round((parseFloat(e.target.value) || 0) * 100));
                          setCart(prev =>
                            prev.map(l => (l.id === line.id ? { ...l, discountPaisa: paisa } : l))
                          );
                        }}
                      />
                    </div>
                  </div>

                  {overStock && (
                    <div className="v3-amber-chip" style={{ padding: '4px 8px', fontSize: '12px' }}>
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span className="v3-amber-text">
                        {t('stockWarningMsg', { stock: String(prod.stockQty), selling: String(line.qty) })}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            {checkoutStep === 2 && (
              <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-field">
                <label htmlFor="sale-overall-discount">{t('overallDiscount')}</label>
                <Input
                  id="sale-overall-discount"
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  value={overallDiscountRs}
                  onChange={e => setOverallDiscountRs(e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="form-field">
                <label htmlFor="sale-note">{t('note')}</label>
                <Input
                  id="sale-note"
                  type="text"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder={t('optionalNote')}
                  dir="auto"
                />
              </div>
            </div>

            {billTaxPaisa > 0 && (
              <div className="tw-flex tw-items-center tw-justify-between tw-rounded-lg tw-bg-muted/50 tw-px-3 tw-py-2 tw-text-sm">
                <span>
                  {language === 'ur' ? 'سیلز ٹیکس' : 'Sales tax'} {taxCfg?.ratePct}%
                  {taxCfg?.mode === 'inclusive' ? (language === 'ur' ? ' (قیمت میں شامل)' : ' (included in price)') : ''}
                </span>
                <span className="tw-font-semibold tw-tabular-nums" dir="ltr">
                  {formatMoney(billTaxPaisa, 'Rs', prefs.numberFormat)}
                </span>
              </div>
            )}

            <div>
              <span className="tw-text-xs tw-font-semibold tw-text-muted-foreground tw-block tw-mb-2">
                {t('paymentMethodLabel')}
              </span>
              <div
                role="radiogroup"
                aria-label={t('paymentMethodLabel')}
                className="tw-grid tw-grid-cols-2 sm:tw-grid-cols-3 tw-gap-1.5 tw-rounded-xl tw-bg-muted/50 tw-p-1.5"
              >
                {(
                  [
                    ['cash', t('methodCash')],
                    ['jazzcash', t('methodJazzCash')],
                    ['easypaisa', t('methodEasypaisa')],
                    ['bank', t('methodBank')],
                    ['khata', language === 'ur' ? 'ادھار کھاتہ' : 'Khata'],
                    ['partial', t('partialPayment')],
                  ] as const
                ).map(([method, label]) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPaymentMethod(method)}
                      className={`tw-min-h-[44px] tw-rounded-lg tw-px-2.5 tw-text-xs tw-font-semibold tw-transition-all ${
                        active
                          ? 'tw-bg-primary tw-text-primary-foreground tw-shadow-xs'
                          : 'tw-bg-transparent tw-text-foreground hover:tw-bg-background/70'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === 'cash' && (
              <div className="tw-rounded-xl tw-border tw-border-border tw-bg-muted/20 tw-p-3 tw-grid tw-gap-2">
                <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
                  <span className="tw-text-xs tw-font-semibold tw-flex tw-items-center tw-gap-1">
                    <Banknote size={14} aria-hidden="true" />
                    {t('quickCash')}
                  </span>
                  {(() => {
                    const tenderedPaisa = Math.round((parseFloat(tenderedRs) || 0) * 100);
                    const changePaisa = Math.max(0, tenderedPaisa - totalPaisa);
                    return tenderedPaisa > 0 ? (
                      <Badge variant={tenderedPaisa >= totalPaisa ? 'default' : 'destructive'} dir="ltr">
                        {t('changeDue')}: {formatMoney(changePaisa, 'Rs', prefs.numberFormat)}
                      </Badge>
                    ) : null;
                  })()}
                </div>
                <div className="tw-flex tw-flex-wrap tw-gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTenderedRs(String(Math.round(totalPaisa / 100)))}
                  >
                    {t('exactAmount')}
                  </Button>
                  {[500, 1000, 5000].map(amt => (
                    <Button
                      key={amt}
                      type="button"
                      variant="outline"
                      size="sm"
                      dir="ltr"
                      onClick={() => setTenderedRs(String(amt))}
                    >
                      Rs {amt.toLocaleString('en-US')}
                    </Button>
                  ))}
                </div>
                <div className="form-field">
                  <label htmlFor="sale-tendered-rs">{t('tenderedRs')}</label>
                  <Input
                    id="sale-tendered-rs"
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    value={tenderedRs}
                    onChange={e => setTenderedRs(e.target.value)}
                    placeholder={String(Math.round(totalPaisa / 100))}
                  />
                </div>
              </div>
            )}

            {(paymentMethod === 'khata' || paymentMethod === 'partial') && (
              <div style={{ display: 'grid', gap: '10px' }}>
                <div className="flex items-end gap-2">
                  <div className="form-field" style={{ flex: 1 }}>
                    <label htmlFor="sale-customer">{t('customerLabel')} *</label>
                    <select
                      id="sale-customer"
                      className="tw-flex tw-min-h-[44px] tw-w-full tw-rounded-md tw-border tw-border-input tw-bg-background tw-px-2.5 tw-text-sm tw-text-foreground"
                      value={customerId}
                      onChange={e => setCustomerId(e.target.value)}
                    >
                      <option value="">{t('selectCustomerPrompt')}</option>
                      {shopCustomers.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setQuickCustOpen(true)}
                    aria-label={t('addCustomer')}
                  >
                    <UserPlus size={18} aria-hidden="true" />
                  </Button>
                </div>

                {paymentMethod === 'partial' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', alignItems: 'center' }}>
                    <div className="form-field">
                      <label htmlFor="sale-paid-now">{t('paidNowRs')}</label>
                      <Input
                        id="sale-paid-now"
                        type="number"
                        min="0"
                        step="any"
                        dir="ltr"
                        value={paidNowRs}
                        onChange={e => setPaidNowRs(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <Card className="tw-px-3 tw-py-2.5" style={{ background: 'var(--color-owed-soft)' }}>
                      <span style={{ fontSize: '12px', color: 'var(--color-muted)', display: 'block' }}>
                        {t('toKhataRemainder')}
                      </span>
                      <strong className="amount-nowrap" style={{ color: 'var(--color-owed)' }} dir="ltr">
                        {formatMoney(khataRemainderPaisa, 'Rs', prefs.numberFormat)}
                      </strong>
                    </Card>
                  </div>
                )}
              </div>
            )}
              </>
            )}
          </div>
  );

  return (
    <>
      <Header title={t('newSale')} backTo="/" />
      <div
        className="page-content v3-page-content"
        style={
          isDesktop
            ? { maxWidth: '1440px', margin: '0 auto', paddingBottom: '24px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 420px', gap: '20px', alignItems: 'start' }
            : { maxWidth: '960px', margin: '0 auto', paddingBottom: '128px' }
        }
      >
        <div className="pos-main" style={{ minWidth: 0 }}>
        {error && (
          <div className="v3-amber-chip" role="alert" style={{ marginBottom: '12px' }}>
            <span className="v3-amber-text">{error}</span>
          </div>
        )}

        {/* Full-Width Search with Barcode Button Inside + Category Chips Under */}
        <div className="tw-grid tw-gap-2.5 tw-mb-3">
          <div className="tw-relative tw-flex tw-items-center tw-w-full tw-rounded-xl tw-border tw-border-border tw-bg-card tw-shadow-xs focus-within:tw-ring-2 focus-within:tw-ring-ring">
            <Search
              size={18}
              strokeWidth={1.75}
              className="tw-ms-3 tw-text-muted-foreground tw-shrink-0"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('searchOrScan')}
              aria-label={t('searchOrScan')}
              data-entry-focus
              className="tw-w-full tw-min-h-[46px] tw-border-0 tw-bg-transparent tw-px-2.5 tw-py-2 tw-text-sm tw-text-foreground placeholder:tw-text-muted-foreground focus:tw-outline-none"
            />
            <Button
              type="button"
              variant={isInlineScanOpen ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setIsInlineScanOpen(v => !v)}
              aria-pressed={isInlineScanOpen}
              aria-label={t('scanMode')}
              className="tw-me-1.5 tw-min-h-[38px] tw-shrink-0 tw-rounded-lg"
            >
              <ScanBarcode size={18} strokeWidth={1.75} aria-hidden="true" />
              <span className="tw-hidden sm:tw-inline">{t('scanMode')}</span>
            </Button>
          </div>

          <div className="tw-flex tw-items-center tw-gap-2 tw-overflow-x-auto tw-pb-0.5">
            <FilterChip
              active={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className="tw-shrink-0"
            >
              {t('all')}
            </FilterChip>
            {productCategories.map(cat => (
              <FilterChip
                key={cat}
                active={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className="tw-shrink-0"
              >
                {cat}
              </FilterChip>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="tw-shrink-0 tw-ms-auto tw-min-h-[38px]"
              onClick={() => {
                setCart(prev => [
                  ...prev,
                  {
                    id: `cl_${Date.now()}`,
                    name: t('customItem'),
                    qty: 1,
                    unitPricePaisa: 0,
                    unitCostPaisa: 0,
                    discountPaisa: 0,
                  },
                ]);
                setIsCartSheetOpen(true);
              }}
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('customItem')}</span>
            </Button>
          </div>
        </div>

        {(cart.length > 0 || heldBills.length > 0) && (
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-3">
            {cart.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={handleHoldBill}>
                <Pause size={14} aria-hidden="true" />
                <span>{t('holdBill')}</span>
              </Button>
            )}
            {heldBills.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowHeldBills(v => !v)}
              >
                <Play size={14} aria-hidden="true" />
                <span>
                  {t('heldBills')} ({heldBills.length})
                </span>
              </Button>
            )}
          </div>
        )}

        {showHeldBills && heldBills.length > 0 && (
          <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-p-3 tw-mb-3 tw-grid tw-gap-2">
            {heldBills.map(bill => (
              <div
                key={bill.id}
                className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-border tw-border-border/60 tw-px-3 tw-py-2"
              >
                <div className="tw-min-w-0">
                  <div className="tw-text-sm tw-font-medium tw-truncate">{bill.label}</div>
                  {bill.note && <div className="tw-text-xs tw-text-muted-foreground tw-truncate">{bill.note}</div>}
                </div>
                <div className="tw-flex tw-items-center tw-gap-1.5 tw-shrink-0">
                  <Button type="button" size="sm" onClick={() => handleResumeBill(bill.id)}>
                    {t('resumeBill')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDiscardHeldBill(bill.id)}
                  >
                    {t('discardBill')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <InlineBarcodeScanner
          isOpen={isInlineScanOpen}
          onClose={() => setIsInlineScanOpen(false)}
          onScan={handleBarcodeScan}
          notFoundCode={notFoundCode}
          onSearchNotFound={code => setSearch(code)}
          onDismissNotFound={() => setNotFoundCode(null)}
          lastAddedLabel={lastScannedLabel}
        />

        {/* 2-Column Scrollable POS Product Grid */}
        {matchingProducts.length === 0 ? (
          <Card className="tw-p-6 tw-text-center">
            <p className="text-muted text-sm">{t('noMatches')}</p>
          </Card>
        ) : (
          <div className="pos-product-grid" aria-label={t('selectProduct')}>
            {matchingProducts.map(p => {
              const inCart = cart.find(l => l.productId === p.id);
              const photoUrl = p.photoId ? photoUrls[p.photoId] : null;
              const pal = getAvatarPalette(p.name, ledger.settings.darkMode);

              return (
                <Card
                  key={p.id}
                  className={`pos-product-tile ${inCart ? 'is-in-cart' : ''}`}
                >
                  <button
                    type="button"
                    className="pos-product-tile-tap"
                    onClick={() => addProductToCart(p)}
                  >
                    <div className="pos-tile-top">
                      <div
                        className="pos-tile-thumb"
                        style={{
                          backgroundColor: photoUrl ? 'var(--color-primary-soft)' : pal.bg,
                          color: photoUrl ? 'var(--color-primary)' : pal.fg,
                        }}
                      >
                        {photoUrl ? (
                          <img src={photoUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <span>{getInitials(p.name)}</span>
                        )}
                      </div>
                      {inCart && (
                        <span className="pos-tile-qty-badge" dir="ltr">
                          ×{inCart.qty}
                        </span>
                      )}
                    </div>
                    <strong className="pos-tile-name" dir="auto">{p.name}</strong>
                    <div className="pos-tile-meta">
                      <span className="amount-nowrap tw-font-bold tw-tabular-nums tw-text-sm tw-text-primary" dir="ltr">
                        {formatMoney(p.salePricePaisa, 'Rs', prefs.numberFormat)}
                      </span>
                      <span
                        className={`tw-inline-flex tw-items-center tw-rounded-full tw-px-2 tw-py-0.5 tw-text-[11px] tw-font-semibold tw-tabular-nums ${
                          p.stockQty <= 0
                            ? 'tw-bg-destructive/15 tw-text-destructive'
                            : p.stockQty <= p.lowStockLevel
                            ? 'tw-bg-warning-soft tw-text-warning'
                            : 'tw-bg-success-soft tw-text-success'
                        }`}
                        dir="ltr"
                      >
                        {formatStockQty(p.stockQty, p.unit)}
                      </span>
                    </div>
                  </button>

                  {inCart && (
                    <div className="pos-tile-stepper">
                      <button
                        type="button"
                        className="icon-button"
                        style={{ width: '44px', height: '44px' }}
                        aria-label="Decrease quantity"
                        onClick={() => {
                          if (inCart.qty <= 1) {
                            setCart(prev => prev.filter(l => l.id !== inCart.id));
                          } else {
                            setCart(prev =>
                              prev.map(l =>
                                l.id === inCart.id ? { ...l, qty: Math.max(0.1, Number((l.qty - 1).toFixed(3))) } : l
                              )
                            );
                          }
                        }}
                      >
                        <Minus size={14} aria-hidden="true" />
                      </button>
                      <span className="font-bold text-sm amount-nowrap" dir="ltr">{inCart.qty}</span>
                      <button
                        type="button"
                        className="icon-button"
                        style={{ width: '44px', height: '44px' }}
                        aria-label="Increase quantity"
                        onClick={() => addProductToCart(p)}
                      >
                        <Plus size={14} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
        </div>
        {isDesktop && (
          <aside
            aria-label={t('cartItems')}
            className="tw-sticky tw-top-4 tw-flex tw-max-h-[calc(100vh-2rem)] tw-flex-col tw-overflow-hidden tw-rounded-2xl tw-border tw-border-border tw-bg-card tw-shadow-md"
          >
            <div className="tw-flex tw-items-center tw-justify-between tw-border-b tw-border-border tw-px-4 tw-py-3">
              <h2 className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-text-base tw-font-bold">
                <ShoppingCart size={18} aria-hidden="true" />
                {t('cartItems')} ({cart.length}) · {checkoutStep}/2
              </h2>
            </div>
            <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-p-4">
              {cart.length === 0 ? (
                <div className="tw-py-10 tw-text-center tw-text-sm tw-text-muted-foreground">
                  <ShoppingCart size={28} className="tw-mx-auto tw-mb-2 tw-opacity-50" aria-hidden="true" />
                  {t('cartEmptyHint')}
                </div>
              ) : (
                cartBodyEl
              )}
            </div>
            <div className="tw-border-t tw-border-border tw-bg-muted/30 tw-p-3">{cartActionsEl}</div>
          </aside>
        )}
      </div>

      {/* Sticky Bottom Cart Bar */}
      {!isDesktop && (
      <div className="pos-cart-bar-wrap">
        <button
          type="button"
          className={`pos-cart-bar ${cart.length > 0 ? 'is-ready' : ''}`}
          disabled={cart.length === 0}
          onClick={() => setIsCartSheetOpen(true)}
        >
          <span className="flex items-center gap-2 min-w-0">
            <ShoppingCart size={18} aria-hidden="true" />
            <span className="truncate">
              {cart.length === 0
                ? t('cartEmptyHint')
                : `${cartItemCount === 1 ? t('itemSingular') : t('itemPlural', { count: String(cartItemCount) })} · ${formatMoney(totalPaisa, 'Rs', prefs.numberFormat)}`}
            </span>
          </span>
          {cart.length > 0 && (
            <span className="pos-cart-bar-cta">{t('reviewCart')}</span>
          )}
        </button>
      </div>
      )}

      {/* Cart & Checkout BottomSheet (mobile) */}
      {!isDesktop && isCartSheetOpen && (
        <BottomSheet
          title={`${t('cartItems')} (${cart.length}) · ${checkoutStep}/2`}
          onDismiss={() => {
            setIsCartSheetOpen(false);
            setCheckoutStep(1);
          }}
          actions={cartActionsEl}
        >
          {cartBodyEl}
        </BottomSheet>
      )}

      {quickCustOpen && (
        <Modal
          title={t('addCustomer')}
          onDismiss={() => setQuickCustOpen(false)}
          actions={
            <Button type="button" onClick={() => void handleCreateQuickCustomer()}>
              {t('save')}
            </Button>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-field">
              <label htmlFor="qc-name">{t('name')}</label>
              <Input
                id="qc-name"
                value={quickCustName}
                onChange={e => setQuickCustName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-field">
              <label htmlFor="qc-phone">{t('phone')}</label>
              <Input
                id="qc-phone"
                value={quickCustPhone}
                onChange={e => setQuickCustPhone(e.target.value)}
                dir="ltr"
                placeholder="03XX-XXXXXXX"
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
