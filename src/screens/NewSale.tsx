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
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop, getShopCustomers } from '../utils/shops';
import { todayISO } from '../utils/dates';
import { comparablePhone } from '../utils/phone';
import { getAvatarPalette, getInitials } from '../utils/avatar';
import { formatStockQty } from '../utils/stock';
import { useBarcodeScannerHardware } from '../utils/useBarcodeScannerHardware';
import { computeSaleLineTotal, type SalePaymentMethod } from '../models/sale';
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
  const { t } = useI18n();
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

  const matchingProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return shopProducts.slice(0, 24);
    const out: Product[] = [];
    for (let i = 0; i < shopProducts.length; i++) {
      const p = shopProducts[i];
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
  }, [shopProducts, search]);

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
  const totalPaisa = Math.max(0, subtotalPaisa - overallDiscountPaisa);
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
        <div className="page-content v3-page-content" style={{ maxWidth: '540px', margin: '0 auto', textAlign: 'center', paddingTop: '32px' }}>
          <div
            style={{
              width: '68px',
              height: '68px',
              borderRadius: '50%',
              background: 'var(--color-payable-soft)',
              color: 'var(--color-payable)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '14px',
            }}
          >
            <CheckCircle2 size={36} aria-hidden="true" />
          </div>
          <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '6px' }}>{t('saleCompleted')}</h2>
          {savedSale && (
            <p style={{ fontSize: '28px', fontWeight: 800, color: 'var(--color-primary)', marginBottom: '20px' }} dir="ltr">
              {formatMoney(savedSale.totalPaisa, 'Rs', prefs.numberFormat)}
            </p>
          )}

          <div style={{ display: 'grid', gap: '10px' }}>
            <Link to={`/sales/${completedSaleId}/receipt`} className={buttonVariants({ variant: 'default' })}>
              <Printer size={18} aria-hidden="true" />
              <span>{t('shareReceipt')}</span>
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              <MessageCircle size={18} aria-hidden="true" />
              <span>{t('whatsapp')}</span>
            </a>
            <Button type="button" variant="outline" onClick={resetForNextSale}>
              <Plus size={18} aria-hidden="true" />
              <span>{t('newSale')}</span>
            </Button>
          </div>
        </div>
      </>
    );
  }

  const cartItemCount = cart.reduce((sum, l) => sum + (Number.isInteger(l.qty) ? l.qty : 1), 0);

  return (
    <>
      <Header title={t('newSale')} backTo="/" />
      <div className="page-content v3-page-content" style={{ maxWidth: '960px', margin: '0 auto', paddingBottom: '128px' }}>
        {error && (
          <div className="v3-amber-chip" role="alert" style={{ marginBottom: '12px' }}>
            <span className="v3-amber-text">{error}</span>
          </div>
        )}

        {/* Top Search + Prominent Scan + Custom Item */}
        <div className="flex items-center gap-2" style={{ marginBottom: '12px' }}>
          <div className="search-field flex items-center gap-2" style={{ marginTop: 0, flex: 1 }}>
            <Search size={18} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('searchOrScan')}
              aria-label={t('searchOrScan')}
              data-entry-focus
            />
          </div>
          <Button
            type="button"
            variant={isInlineScanOpen ? 'default' : 'outline'}
            onClick={() => setIsInlineScanOpen(v => !v)}
            aria-pressed={isInlineScanOpen}
            aria-label={t('scanMode')}
            className="tw-shrink-0"
          >
            <ScanBarcode size={19} aria-hidden="true" />
            <span>{t('scanMode')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="tw-shrink-0"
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
            <Plus size={16} aria-hidden="true" />
            <span>{t('customItem')}</span>
          </Button>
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
          <div className="v3-card text-center" style={{ padding: '24px' }}>
            <p className="text-muted text-sm">{t('noMatches')}</p>
          </div>
        ) : (
          <div className="pos-product-grid" aria-label={t('selectProduct')}>
            {matchingProducts.map(p => {
              const inCart = cart.find(l => l.productId === p.id);
              const photoUrl = p.photoId ? photoUrls[p.photoId] : null;
              const pal = getAvatarPalette(p.name, ledger.settings.darkMode);

              return (
                <div
                  key={p.id}
                  className={`pos-product-tile v3-card ${inCart ? 'is-in-cart' : ''}`}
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
                      <span className="amount-nowrap font-bold" style={{ color: 'var(--color-primary)', fontSize: '14px' }} dir="ltr">
                        {formatMoney(p.salePricePaisa, 'Rs', prefs.numberFormat)}
                      </span>
                      <span className="text-xs text-muted amount-nowrap" dir="ltr">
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
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Bottom Cart Bar */}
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

      {/* Cart & Checkout BottomSheet */}
      {isCartSheetOpen && (
        <BottomSheet
          title={`${t('cartItems')} (${cart.length}) · ${checkoutStep}/2`}
          onDismiss={() => {
            setIsCartSheetOpen(false);
            setCheckoutStep(1);
          }}
          actions={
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
          }
        >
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
                      <input
                        className="form-control-input"
                        style={{ minHeight: '44px', flex: 1 }}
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
                      <input
                        type="number"
                        step="any"
                        min="0"
                        dir="ltr"
                        className="form-control-input"
                        style={{ minHeight: '44px', padding: '4px 8px' }}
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
                      <input
                        type="number"
                        step="any"
                        min="0"
                        dir="ltr"
                        className="form-control-input"
                        style={{ minHeight: '44px', padding: '4px 8px' }}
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
                <input
                  id="sale-overall-discount"
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  className="form-control-input"
                  value={overallDiscountRs}
                  onChange={e => setOverallDiscountRs(e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="form-field">
                <label htmlFor="sale-note">{t('note')}</label>
                <input
                  id="sale-note"
                  type="text"
                  className="form-control-input"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder={t('optionalNote')}
                  dir="auto"
                />
              </div>
            </div>

            <div>
              <span style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
                {t('paymentMethodLabel')}
              </span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['cash', t('methodCash')],
                    ['jazzcash', t('methodJazzCash')],
                    ['easypaisa', t('methodEasypaisa')],
                    ['bank', t('methodBank')],
                    ['khata', t('addToCustomerKhata')],
                    ['partial', t('partialPayment')],
                  ] as const
                ).map(([method, label]) => (
                  <button
                    key={method}
                    type="button"
                    className={`filter-chip ${paymentMethod === method ? 'filter-chip-active' : ''}`}
                    style={{ minHeight: '44px', height: '44px' }}
                    onClick={() => setPaymentMethod(method)}
                  >
                    {label}
                  </button>
                ))}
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
                  <input
                    id="sale-tendered-rs"
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    className="form-control-input"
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
                      className="form-control-input"
                      value={customerId}
                      onChange={e => setCustomerId(e.target.value)}
                      style={{ background: 'var(--color-surface)', color: 'var(--color-text)', padding: '0 10px' }}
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
                      <input
                        id="sale-paid-now"
                        type="number"
                        min="0"
                        step="any"
                        dir="ltr"
                        className="form-control-input"
                        value={paidNowRs}
                        onChange={e => setPaidNowRs(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div className="v3-card" style={{ padding: '10px 12px', background: 'var(--color-owed-soft)' }}>
                      <span style={{ fontSize: '12px', color: 'var(--color-muted)', display: 'block' }}>
                        {t('toKhataRemainder')}
                      </span>
                      <strong className="amount-nowrap" style={{ color: 'var(--color-owed)' }} dir="ltr">
                        {formatMoney(khataRemainderPaisa, 'Rs', prefs.numberFormat)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            )}
              </>
            )}
          </div>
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
              <input
                id="qc-name"
                className="form-control-input"
                value={quickCustName}
                onChange={e => setQuickCustName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-field">
              <label htmlFor="qc-phone">{t('phone')}</label>
              <input
                id="qc-phone"
                className="form-control-input"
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
