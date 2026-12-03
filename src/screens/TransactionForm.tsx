import { useMemo, useRef, useState, useEffect, type FormEvent } from 'react';
import { useNavigate, useParams, Link } from 'react-router';
import { Button, buttonVariants } from '../components/ui/button';
import {
  CalendarDays,
  Check,
  Plus,
  Trash2,
  Clock,
  X,
  ScanBarcode,
  AlertTriangle,
  Package,
  Search,
} from 'lucide-react';
import { Balance } from '../components/Balance';
import { balanceFor, exactAdd } from '../utils/balance';
import { formatMoney } from '../utils/numberFormat';
import { Header } from '../components/Header';
import { BottomSheet } from '../components/BottomSheet';
import { MissingCustomer } from '../components/MissingCustomer';
import { PageLoading } from '../components/PageLoading';
import type { Customer } from '../models/customer';
import { categoriesForShopTypes, quickItemsForShopTypes } from '../utils/shopPresets';
import type { TransactionItem, TransactionKind } from '../models/transaction';
import type { Product } from '../models/product';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { useBarcodeScannerHardware } from '../utils/useBarcodeScannerHardware';
import { useI18n, type TranslationKey } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { newId } from '../utils/ids';
import { customerPath } from '../utils/routes';
import { parseAmount } from '../utils/money';
import { evaluateAmountExpression } from '../utils/calculator';
import { findRecentDuplicateTransaction } from '../utils/duplicateCheck';
import { todayISO, validEntryDate } from '../utils/dates';
import { getInitials } from '../utils/avatar';

const PAYMENT_METHODS: Array<{ value: string; labelKey: TranslationKey }> = [
  { value: 'Cash', labelKey: 'methodCash' },
  { value: 'Bank', labelKey: 'methodBank' },
  { value: 'JazzCash', labelKey: 'methodJazzCash' },
  { value: 'Easypaisa', labelKey: 'methodEasypaisa' },
  { value: 'Other', labelKey: 'methodOther' },
];

function computeDefaultDueDate(defaultDueDays?: number): string {
  if (!defaultDueDays || defaultDueDays <= 0) return '';
  const d = new Date();
  d.setDate(d.getDate() + defaultDueDays);
  return todayISO(d);
}

export function TransactionForm({ kind }: { kind: TransactionKind }) {
  const { customerId } = useParams();
  const { ledger, isHydrated } = useLedger();
  const customer = ledger.customers.find(c => c.id === customerId);

  if (!isHydrated) {
    return <PageLoading backTo={customerId ? customerPath(customerId) : '/'} />;
  }
  if (!customer) return <MissingCustomer />;

  return <TransactionFormInner kind={kind} customer={customer} />;
}

function TransactionFormInner({ kind, customer }: { kind: TransactionKind; customer: Customer }) {
  const { ledger, addTransaction, writeError } = useLedger();
  const { prefs, addCustomUdhaarCategory, recordQuickItems } = useUiPrefs();
  const { t, language } = useI18n();
  const navigate = useNavigate();

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [showCustomDate, setShowCustomDate] = useState(false);

  const initialDue = kind === 'credit' ? computeDefaultDueDate(customer?.defaultDueDays) : '';
  const [dueDate, setDueDate] = useState(initialDue);
  const [showDueDate, setShowDueDate] = useState(Boolean(initialDue));

  const [category, setCategory] = useState('');
  const [showCustomCat, setShowCustomCat] = useState(false);
  const [showMoreUdhaarCats, setShowMoreUdhaarCats] = useState(false);
  const [customCatInput, setCustomCatInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);

  const [showItems, setShowItems] = useState(false);
  const [items, setItems] = useState<
    Array<{
      id: string;
      productId?: string;
      name: string;
      qty: string;
      price: string;
      unit?: string;
      unitPrice?: number;
    }>
  >([]);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  const [viewportBottom, setViewportBottom] = useState(0);

  const [errors, setErrors] = useState<
    Partial<Record<'amount' | 'date' | 'note', TranslationKey>>
  >({});
  const [error, setError] = useState('');
  const [duplicateConfirm, setDuplicateConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const expectedCustomer = useRef(customer);
  const saving = useRef(false);
  const transactionId = useRef<string | null>(null);
  const itemsSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!showItems) return;
    const timer = setTimeout(() => {
      itemsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => clearTimeout(timer);
  }, [showItems]);

  // Keep Save bar above mobile keyboard using visualViewport
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    function handleResize() {
      const vv = window.visualViewport;
      if (!vv) return;
      const offset = window.innerHeight - (vv.height + vv.offsetTop);
      setViewportBottom(Math.max(0, offset));
    }
    window.visualViewport.addEventListener('resize', handleResize);
    window.visualViewport.addEventListener('scroll', handleResize);
    return () => {
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
    };
  }, []);

  const backTo = customerPath(customer.id);
  const credit = kind === 'credit';
  const currentBalance = balanceFor(ledger, customer.id);
  const initials = getInitials(customer.name);

  // Compute projected balance
  const calcValue = evaluateAmountExpression(amount);
  const previewAmount = calcValue !== null ? Math.round(calcValue * 100) : parseAmount(amount);
  let projected: number | null = null;
  try {
    if (previewAmount !== null) {
      projected = exactAdd(currentBalance, credit ? previewAmount : -previewAmount);
    }
  } catch {
    /* Invalid aggregate */
  }

  // Quick date calculations
  const todayStr = todayISO();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = todayISO(yesterdayDate);

  const commonItems = useMemo(
    () => quickItemsForShopTypes(ledger.settings.shopTypes, language),
    [ledger.settings.shopTypes, language]
  );

  const udhaarCategories = useMemo(() => {
    const presetCats = categoriesForShopTypes(
      ledger.settings.shopTypes,
      ledger.settings.customShopTypes
    ).map(c => ({ value: c.nameEn, label: language === 'ur' ? c.nameUr : c.nameEn }));

    const customList = (prefs.customUdhaarCategories ?? []).map(c => ({ value: c, label: c }));
    const merged = [...presetCats];
    const seen = new Set(merged.map(m => m.value.toLowerCase()));
    for (const c of customList) {
      if (!seen.has(c.value.toLowerCase())) {
        seen.add(c.value.toLowerCase());
        merged.push(c);
      }
    }
    // Sort by usage frequency in existing transactions
    const counts = new Map<string, number>();
    for (const tx of ledger.transactions) {
      if (tx.kind === 'credit' && tx.category) {
        counts.set(tx.category, (counts.get(tx.category) ?? 0) + 1);
      }
    }
    return merged.sort((a, b) => (counts.get(b.value) ?? 0) - (counts.get(a.value) ?? 0));
  }, [ledger.settings.shopTypes, ledger.settings.customShopTypes, prefs.customUdhaarCategories, ledger.transactions, language]);

  const rememberedItems = useMemo(() => {
    const saved = [...(prefs.quickItems ?? [])].sort((a, b) => b.count - a.count);
    const seen = new Set(saved.map(i => i.name.toLowerCase()));
    const extras = commonItems
      .filter(name => !seen.has(name.toLowerCase()))
      .map(name => ({ name, defaultPricePaisa: undefined as number | undefined }));
    return [...saved.map(s => ({ name: s.name, defaultPricePaisa: s.defaultPricePaisa })), ...extras];
  }, [prefs.quickItems, commonItems]);

  function addItem(suggestedName = '', defaultPricePaisa?: number) {
    setShowItems(true);
    setItems(prev => [
      ...prev,
      {
        id: newId(),
        name: suggestedName,
        qty: '1',
        price: defaultPricePaisa ? (defaultPricePaisa / 100).toFixed(2) : '',
        unitPrice: defaultPricePaisa ? defaultPricePaisa / 100 : undefined,
      },
    ]);
  }

  function addProductToItems(product: Product) {
    setShowItems(true);
    setItems(prev => {
      const existingIdx = prev.findIndex(i => i.productId === product.id);
      const unitPrice = product.salePricePaisa / 100;
      if (existingIdx >= 0) {
        const cur = prev[existingIdx];
        const nextQty = (parseFloat(cur.qty) || 1) + 1;
        const nextList = [...prev];
        nextList[existingIdx] = {
          ...cur,
          qty: String(nextQty),
          price: (unitPrice * nextQty).toFixed(2),
        };
        return nextList;
      }
      return [
        ...prev,
        {
          id: newId(),
          productId: product.id,
          name: product.name,
          qty: '1',
          price: unitPrice.toFixed(2),
          unit: product.unit,
          unitPrice,
        },
      ];
    });
  }

  function handleBarcodeScan(barcode: string) {
    const activeShopId = customer?.shopId || ledger.activeShopId || 'shop_default';
    const match = (ledger.products ?? []).find(
      p => p.barcode === barcode && (p.shopId === activeShopId || !p.shopId)
    );
    if (match) {
      addProductToItems(match);
    } else {
      alert(`${t('productNotFound') || 'Product not found'}: ${barcode}`);
    }
  }

  useBarcodeScannerHardware(handleBarcodeScan);

  function handleAddCustomUdhaarCategory() {
    const clean = customCatInput.trim().slice(0, 60);
    if (!clean) return;
    addCustomUdhaarCategory(clean);
    setCategory(clean);
    setCustomCatInput('');
    setShowCustomCat(false);
  }

  function removeItem(id: string) {
    setItems(prev => prev.filter(i => i.id !== id));
  }

  function updateItem(id: string, field: 'name' | 'qty' | 'price', val: string) {
    setItems(prev =>
      prev.map(i => {
        if (i.id !== id) return i;
        if (field === 'qty' && i.unitPrice !== undefined) {
          const numQty = parseFloat(val);
          const newPrice = !isNaN(numQty) && numQty >= 0 ? (numQty * i.unitPrice).toFixed(2) : i.price;
          return { ...i, qty: val, price: newPrice };
        }
        return { ...i, [field]: val };
      })
    );
  }

  const itemsTotalPaisa = useMemo(() => {
    return items.reduce((acc, curr) => {
      const p = parseAmount(curr.price);
      return p ? acc + p : acc;
    }, 0);
  }, [items]);

  // Auto-fill transaction amount when items are present
  useEffect(() => {
    if (items.length > 0 && itemsTotalPaisa > 0) {
      setAmount((itemsTotalPaisa / 100).toFixed(2));
    }
  }, [itemsTotalPaisa, items.length]);

  function handleQuickAmount(addValue: number) {
    const currentVal = parseAmount(amount) ?? 0;
    const nextVal = currentVal + addValue * 100;
    setAmount((nextVal / 100).toFixed(2));
    if (errors.amount) {
      setErrors(prev => ({ ...prev, amount: undefined }));
    }
  }

  async function submit(event?: FormEvent, bypassDuplicate = false) {
    event?.preventDefault();
    if (saving.current) return;

    const evaluated = evaluateAmountExpression(amount);
    const paisa = evaluated !== null ? Math.round(evaluated * 100) : parseAmount(amount);
    const found: typeof errors = {};
    if (paisa === null) found.amount = 'amountInvalid';
    if (!validEntryDate(date)) found.date = 'dateInvalid';
    if (note.length > 500) found.note = 'noteInvalid';

    setErrors(found);
    setError('');

    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      document.getElementById(`transaction-${first}`)?.focus();
      return;
    }

    if (!bypassDuplicate && findRecentDuplicateTransaction(ledger.transactions, customer.id, kind, paisa!)) {
      setDuplicateConfirm(true);
      return;
    }
    setDuplicateConfirm(false);

    saving.current = true;
    setBusy(true);

    try {
      transactionId.current ??= newId();
      const validItems: TransactionItem[] = items
        .filter(i => i.name.trim().length > 0)
        .map(i => ({
          id: i.id,
          productId: i.productId,
          name: i.name.trim(),
          qty: i.qty.trim() || undefined,
          pricePaisa: parseAmount(i.price) ?? undefined,
          unit: i.unit,
        }));

      const saved = await addTransaction(
        {
          id: transactionId.current,
          customerId: customer.id,
          kind,
          amountPaisa: paisa!,
          date: `${date}T00:00:00.000`,
          createdAt: new Date().toISOString(),
          note: note.trim(),
          shopId: customer?.shopId || ledger.activeShopId || 'shop_default',
          ...(validItems.length ? { items: validItems } : {}),
          ...(dueDate ? { dueDate } : {}),
          ...(credit && category ? { category } : {}),
          ...(!credit && paymentMethod ? { paymentMethod } : {}),
        },
        expectedCustomer.current!
      );

      if (saved) {
        if (validItems.length > 0) {
          recordQuickItems(validItems.map(i => ({ name: i.name, pricePaisa: i.pricePaisa })));
        }
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(10);
          } catch {
            // Ignore vibrate errors
          }
        }
        const reducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        if (reducedMotion) {
          navigate(backTo, { replace: true });
        } else {
          setShowSuccess(true);
          window.setTimeout(() => {
            navigate(backTo, { replace: true });
          }, 200);
        }
      } else {
        setError(t(writeError()));
      }
    } catch {
      setError(t('error'));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Header title={t(credit ? 'credit' : 'payment')} backTo={backTo} />

      <form
        noValidate
        onSubmit={submit}
        className="page-content form-content transaction-form-page"
      >
        {/* Single quiet line: avatar, customer name, current balance (no colored banner) */}
        <div className="transaction-customer-quiet-line transaction-help flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="customer-avatar avatar-neutral avatar-sm" aria-hidden="true">
              {initials}
            </div>
            <strong className="customer-line-name truncate" dir="auto">
              {customer.name}
            </strong>
            <span className="sr-only">{customer.phone}</span>
          </div>
          <div className="customer-line-balance">
            <span className="balance-label-quiet">{t('balance')}: </span>
            <Balance paisa={currentBalance} />
          </div>
        </div>

        {/* Big Amount Input Field */}
        <div className="form-field amount-field-block">
          <label htmlFor="transaction-amount" className="amount-label">
            {t('amount')}
          </label>

          <div className="big-amount-input-wrapper">
            <span className="big-amount-prefix" aria-hidden="true">
              {t('currencyLabel')}
            </span>
            <input
              id="transaction-amount"
              data-entry-focus
              className="big-amount-input"
              value={amount}
              onChange={e => {
                setAmount(e.target.value);
                if (errors.amount) setErrors(prev => ({ ...prev, amount: undefined }));
              }}
              type="text"
              inputMode="text"
              placeholder="0.00"
              dir="ltr"
              autoFocus
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? 'amount-error' : undefined}
              disabled={busy}
            />
          </div>

          {calcValue !== null && (
            <button
              type="button"
              className="calc-result-chip"
              onClick={() => {
                setAmount(String(calcValue));
                setDuplicateConfirm(false);
              }}
            >
              <span>= {formatMoney(Math.round(calcValue * 100), t('currencyLabel'), prefs.numberFormat)}</span>
            </button>
          )}
          {calcValue === null && previewAmount !== null && (
            <div className="amount-live-preview">
              <span>=</span>
              <strong>{formatMoney(previewAmount, t('currencyLabel'), prefs.numberFormat)}</strong>
            </div>
          )}

          {duplicateConfirm && (
            <div className="warning-banner" role="alert" style={{ marginTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span>{t('duplicateTxWarning')}</span>
              <div className="tw-flex tw-gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void submit(undefined, true)}
                >
                  {t('addAnyway')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDuplicateConfirm(false)}
                >
                  {t('cancel')}
                </Button>
              </div>
            </div>
          )}

          {errors.amount && (
            <p id="amount-error" className="field-error" role="alert">
              {t(errors.amount)}
            </p>
          )}

          {/* Quick Amount Chips as plain outlined text chips */}
          <div
            className="quick-amount-chips"
            role="group"
            aria-label="Quick amount shortcuts"
          >
            <button
              type="button"
              className="quick-amount-chip"
              onClick={() => handleQuickAmount(100)}
            >
              +100
            </button>
            <button
              type="button"
              className="quick-amount-chip"
              onClick={() => handleQuickAmount(500)}
            >
              +500
            </button>
            <button
              type="button"
              className="quick-amount-chip"
              onClick={() => handleQuickAmount(1000)}
            >
              +1,000
            </button>
            <button
              type="button"
              className="quick-amount-chip"
              onClick={() => handleQuickAmount(5000)}
            >
              +5,000
            </button>
          </div>

          {credit &&
            customer.creditLimitPaisa &&
            customer.creditLimitPaisa > 0 &&
            projected !== null &&
            projected > customer.creditLimitPaisa && (
              <div className="warning-banner" role="status" style={{ marginTop: '10px' }}>
                {t('creditLimitExceeded')}
              </div>
            )}
        </div>

        {/* Udhaar Category Chips or Payment Method Chips */}
        {credit ? (
          <div className="form-field">
            <label>{t('category')}</label>
            <div className="chip-wrap-row" role="group" aria-label={t('category')}>
              {udhaarCategories.slice(0, 6).map(cat => {
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    className={`choice-chip ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setCategory(active ? '' : cat.value)}
                    disabled={busy}
                  >
                    {cat.label}
                  </button>
                );
              })}
              {udhaarCategories.length > 6 && (
                <button
                  type="button"
                  className="choice-chip choice-chip-add"
                  onClick={() => setShowMoreUdhaarCats(true)}
                  disabled={busy}
                >
                  <span>{t('moreCategories')}</span>
                </button>
              )}
              <button
                type="button"
                className="choice-chip choice-chip-add"
                onClick={() => setShowCustomCat(v => !v)}
                disabled={busy}
              >
                <span>{t('customCategory')}</span>
              </button>
            </div>
            {showMoreUdhaarCats && (
              <BottomSheet title={t('category')} onDismiss={() => setShowMoreUdhaarCats(false)}>
                <div className="chip-wrap-row" style={{ paddingBottom: '12px' }}>
                  {udhaarCategories.map(cat => {
                    const active = category === cat.value;
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        className={`choice-chip ${active ? 'is-active' : ''}`}
                        onClick={() => {
                          setCategory(active ? '' : cat.value);
                          setShowMoreUdhaarCats(false);
                        }}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </BottomSheet>
            )}
            {showCustomCat && (
              <div className="custom-chip-inline">
                <input
                  type="text"
                  className="form-control-input"
                  value={customCatInput}
                  onChange={e => setCustomCatInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomUdhaarCategory();
                    }
                  }}
                  maxLength={60}
                  placeholder={t('customCategoryPlaceholder')}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddCustomUdhaarCategory}
                >
                  {t('save')}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="form-field">
            <label>{t('paymentMethod')}</label>
            <div className="chip-wrap-row" role="group" aria-label={t('paymentMethod')}>
              {PAYMENT_METHODS.map(m => {
                const active = paymentMethod === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    className={`choice-chip ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setPaymentMethod(active ? '' : m.value)}
                    disabled={busy}
                  >
                    {t(m.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Date Options (Three simple options: Today / Yesterday / Pick date) */}
        <div className="form-field date-field-block">
          <label htmlFor="transaction-date" className="date-field-label">
            <CalendarDays size={16} aria-hidden="true" />
            <span>{t('date')}</span>
          </label>

          <div className="date-shortcuts-row">
            <button
              type="button"
              className={`date-chip ${date === todayStr && !showCustomDate ? 'active' : ''}`}
              onClick={() => {
                setDate(todayStr);
                setShowCustomDate(false);
              }}
            >
              {t('today')}
            </button>
            <button
              type="button"
              className={`date-chip ${date === yesterdayStr && !showCustomDate ? 'active' : ''}`}
              onClick={() => {
                setDate(yesterdayStr);
                setShowCustomDate(false);
              }}
            >
              {t('yesterday')}
            </button>
            <button
              type="button"
              className={`date-chip ${showCustomDate || (date !== todayStr && date !== yesterdayStr) ? 'active' : ''}`}
              onClick={() => setShowCustomDate(true)}
            >
              {t('pickDate')}
            </button>
          </div>

          {(showCustomDate || (date !== todayStr && date !== yesterdayStr)) && (
            <input
              id="transaction-date"
              className="custom-date-input"
              value={date}
              onChange={e => {
                setDate(e.target.value);
                if (errors.date) setErrors(prev => ({ ...prev, date: undefined }));
              }}
              type="date"
              aria-invalid={!!errors.date}
              aria-describedby={errors.date ? 'transaction-date-error' : undefined}
              disabled={busy}
            />
          )}

          {errors.date && (
            <p id="transaction-date-error" className="field-error" role="alert">
              {t(errors.date)}
            </p>
          )}
        </div>

        {/* Collapsed Options (+ Add due date, + Add items, + Add note) */}
        <div className="form-collapsed-options">
          {/* Due Date Option */}
          {!showDueDate && !dueDate ? (
            <button
              type="button"
              className="text-link-quiet"
              onClick={() => setShowDueDate(true)}
            >
              <Plus size={15} aria-hidden="true" />
              <span>{t('dueDate')}</span>
            </button>
          ) : (
            <div className="form-field due-date-block">
              <div className="flex items-center justify-between">
                <label htmlFor="transaction-due-date" className="text-sm text-muted">
                  <Clock size={14} aria-hidden="true" />
                  <span>{t('dueDate')}</span>
                </label>
                <button
                  type="button"
                  className="icon-button icon-button-sm"
                  onClick={() => {
                    setDueDate('');
                    setShowDueDate(false);
                  }}
                  aria-label="Remove due date"
                >
                  <X size={14} />
                </button>
              </div>
              <input
                id="transaction-due-date"
                type="date"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                disabled={busy}
              />
            </div>
          )}

          {/* Items Breakdown Option (Credit only) */}
          {credit && !showItems && items.length === 0 ? (
            <button
              type="button"
              className="text-link-quiet"
              onClick={() => addItem()}
            >
              <Plus size={15} aria-hidden="true" />
              <span>{t('items')}</span>
            </button>
          ) : credit && (
            <section
              ref={itemsSectionRef}
              className="items-section-block"
              style={{ paddingBottom: '96px', scrollMarginBottom: '110px' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{t('items')}</span>
                <button
                  type="button"
                  className="icon-button icon-button-sm"
                  onClick={() => {
                    setItems([]);
                    setShowItems(false);
                  }}
                  aria-label="Remove items"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Suggestions */}
              <div className="common-items-chips">
                {rememberedItems.map(item => (
                  <button
                    key={item.name}
                    type="button"
                    className="suggestion-chip"
                    onClick={() => addItem(item.name, item.defaultPricePaisa)}
                  >
                    + {item.name}
                    {item.defaultPricePaisa
                      ? ` (${Math.round(item.defaultPricePaisa / 100)})`
                      : ''}
                  </button>
                ))}
              </div>

              {/* Item Rows */}
              <div className="items-list-container">
                {items.map(item => {
                  const prod = item.productId
                    ? (ledger.products ?? []).find(p => p.id === item.productId)
                    : undefined;
                  const numQty = parseFloat(item.qty) || 0;
                  const isNegativeStock = prod && numQty > prod.stockQty;

                  return (
                    <div key={item.id} className="item-input-card">
                      <div className="item-input-row">
                        <input
                          className="item-name-input"
                          placeholder={t('itemName')}
                          value={item.name}
                          onChange={e => updateItem(item.id, 'name', e.target.value)}
                          disabled={busy}
                        />
                        <button
                          type="button"
                          className="icon-button item-remove-btn"
                          onClick={() => removeItem(item.id)}
                          aria-label="Remove item"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className="item-meta-inputs-row">
                        <input
                          aria-label={t('qty')}
                          placeholder={t('qtyPlaceholder')}
                          value={item.qty}
                          onChange={e => updateItem(item.id, 'qty', e.target.value)}
                          disabled={busy}
                        />
                        <input
                          aria-label={t('itemPrice')}
                          placeholder={t('itemPrice')}
                          value={item.price}
                          inputMode="decimal"
                          dir="ltr"
                          onChange={e => updateItem(item.id, 'price', e.target.value)}
                          disabled={busy}
                        />
                      </div>

                      {/* Stock Warning (non-blocking) */}
                      {isNegativeStock && (
                        <div
                          className="v3-amber-chip"
                          style={{
                            marginTop: '6px',
                            fontSize: '11px',
                            padding: '4px 8px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <AlertTriangle size={13} className="shrink-0" />
                          <span>
                            {t('stockWarningMsg', { stock: String(prod.stockQty), selling: String(numQty) }) ||
                              `Only ${prod.stockQty} in stock, selling ${numQty} will make stock negative`}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex flex-wrap gap-2" style={{ marginTop: '8px' }}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="add-item-blank-btn"
                    onClick={() => setIsPickerOpen(true)}
                  >
                    <Package size={14} aria-hidden="true" />
                    <span>{t('pickFromProducts') || 'Pick Product'}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="add-item-blank-btn"
                    onClick={() => setIsScannerOpen(true)}
                  >
                    <ScanBarcode size={14} aria-hidden="true" />
                    <span>{t('scanBarcode') || 'Scan'}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="add-item-blank-btn"
                    onClick={() => addItem()}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>{t('addBlankItem') || 'Blank Item'}</span>
                  </Button>
                </div>

                {itemsTotalPaisa > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="apply-total-btn"
                    onClick={() => setAmount((itemsTotalPaisa / 100).toFixed(2))}
                  >
                    {t('calculateTotalFromItems')}:{' '}
                    <bdi dir="ltr">{formatMoney(itemsTotalPaisa, t('currencyLabel'), prefs.numberFormat)}</bdi>
                  </Button>
                )}
              </div>
            </section>
          )}

          {/* Note Option */}
          {!showNote && !note ? (
            <button
              type="button"
              className="text-link-quiet"
              onClick={() => setShowNote(true)}
            >
              <Plus size={15} aria-hidden="true" />
              <span>{t('note')}</span>
            </button>
          ) : (
            <div className="form-field note-field-block">
              <div className="flex items-center justify-between">
                <label htmlFor="transaction-note">{t('note')}</label>
                {!note && (
                  <button
                    type="button"
                    className="icon-button icon-button-sm"
                    onClick={() => setShowNote(false)}
                    aria-label="Remove note"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <textarea
                id="transaction-note"
                className="expandable-note-input"
                value={note}
                onChange={e => setNote(e.target.value)}
                maxLength={500}
                rows={2}
                placeholder="Add a note"
                aria-invalid={!!errors.note}
                aria-describedby={errors.note ? 'transaction-note-error' : undefined}
                disabled={busy}
              />
              {errors.note && (
                <p id="transaction-note-error" className="field-error" role="alert">
                  {t(errors.note)}
                </p>
              )}
            </div>
          )}
        </div>

        {error && (
          <p className="field-error form-global-error" role="alert">
            {error}
          </p>
        )}

        {/* Sticky Bottom Action Bar (Aligned with page margins; New balance only when amount exists) */}
        <div
          className="transaction-form-sticky-bar"
          style={{ bottom: viewportBottom ? `${viewportBottom}px` : undefined }}
        >
          {previewAmount !== null && (
            <div className="sticky-balance-preview-box money-review">
              <span className="sr-only">
                {formatMoney(previewAmount, t('currencyLabel'), prefs.numberFormat)}
              </span>
              <span className="preview-label">{t('newBalance')}:</span>
              <strong className="preview-balance-value">
                {projected === null ? (
                  <span className="field-error text-xs">{t('balanceRangeError')}</span>
                ) : (
                  formatMoney(projected, t('currencyLabel'), prefs.numberFormat)
                )}
              </strong>
            </div>
          )}

          <div className="form-actions sticky-actions">
            <Button
              type="submit"
              className="tw-flex-1"
              disabled={busy || (projected === null && previewAmount !== null)}
            >
              <Check size={18} aria-hidden="true" />
              <span>{t(credit ? 'saveCredit' : 'savePayment')}</span>
            </Button>
            <Link className={buttonVariants({ variant: 'outline' })} to={backTo}>
              {t('cancel')}
            </Link>
          </div>
        </div>
      </form>

      {showSuccess && (
        <div className="save-success-overlay" aria-live="polite">
          <div className="save-success-card">
            <svg className="checkmark-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="3" opacity="0.25" />
              <path
                className="checkmark-path"
                d="M14 25l7 7 13-14"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleBarcodeScan}
        title={t('scanItemBarcode') || 'Scan Item'}
      />

      {/* Product Picker Modal */}
      {isPickerOpen && (
        <BottomSheet
          title={t('selectProduct') || 'Select Product'}
          onDismiss={() => {
            setIsPickerOpen(false);
            setProductSearch('');
          }}
        >
          <div style={{ padding: '0 4px 16px' }}>
            <div className="search-field flex items-center gap-2" style={{ marginTop: 0, marginBottom: '12px' }}>
              <Search size={18} className="search-icon" aria-hidden="true" />
              <input
                type="search"
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
                placeholder={t('searchItemsPlaceholder') || 'Search name, barcode, SKU...'}
                aria-label={t('searchItemsPlaceholder') || 'Search name, barcode, SKU...'}
                autoFocus
              />
            </div>

            <div style={{ maxHeight: '50vh', overflowY: 'auto' }}>
              {(() => {
                const activeShopId = customer?.shopId || ledger.activeShopId || 'shop_default';
                const availableProds = (ledger.products ?? []).filter(p => {
                  const matchesShop = p.shopId === activeShopId || !p.shopId;
                  if (!matchesShop) return false;
                  if (!productSearch.trim()) return true;
                  const q = productSearch.toLowerCase().trim();
                  return (
                    p.name.toLowerCase().includes(q) ||
                    (p.barcode && p.barcode.toLowerCase().includes(q)) ||
                    (p.sku && p.sku.toLowerCase().includes(q))
                  );
                });

                if (availableProds.length === 0) {
                  return (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-muted)' }}>
                      <Package size={32} style={{ margin: '0 auto 8px' }} aria-hidden="true" />
                      <p>{t('noProductsFound') || 'No products found'}</p>
                    </div>
                  );
                }

                return availableProds.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      addProductToItems(p);
                      setIsPickerOpen(false);
                      setProductSearch('');
                    }}
                    style={{
                      width: '100%',
                      minHeight: '52px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'transparent',
                      textAlign: 'start',
                      cursor: 'pointer',
                      borderBottom: '1px solid var(--color-border)',
                    }}
                  >
                    <div>
                      <strong style={{ display: 'block', fontSize: '14px', color: 'var(--color-text)' }}>
                        {p.name}
                      </strong>
                      <span style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
                        {t('stock')}: {p.stockQty} {p.unit}
                        {p.barcode && ` · #${p.barcode}`}
                      </span>
                    </div>
                    <div style={{ textAlign: 'end' }}>
                      <strong style={{ fontSize: '14px', color: 'var(--color-primary)' }} dir="ltr">
                        Rs {(p.salePricePaisa / 100).toFixed(2)}
                      </strong>
                    </div>
                  </button>
                ));
              })()}
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
