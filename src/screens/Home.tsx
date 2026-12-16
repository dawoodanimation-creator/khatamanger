import { saleNetTotalPaisa } from '../models/sale';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronDown,
  Clock,
  MessageCircle,
  MessageSquare,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { Link } from 'react-router';
import { computeSaleGrossProfit } from '../models/sale';
import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button, buttonVariants } from '../components/ui/button';
import { ReviewControls } from '../components/ReviewControls';
import { Header } from '../components/Header';
import { BalanceSummary } from '../components/BalanceSummary';
import { BottomSheet } from '../components/BottomSheet';
import { FilterChips, type CustomerFilter } from '../components/FilterChips';
import { CustomerCard } from '../components/CustomerCard';
import { ShopSwitcherModal } from '../components/ShopSwitcherModal';
import { BillsModal } from '../components/BillsModal';
import { DemoBanner } from '../components/DemoBanner';
import {
  PRESET_CUSTOMER_CATEGORIES,
  getUdhaarCategoryOptions,
  translateCustomerCategory,
} from '../utils/khataCategories';
import { getAbVariant } from '../utils/abVariant';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { useI18n } from '../i18n';
import { ledgerIndex } from '../utils/balance';
import { formatMoney } from '../utils/numberFormat';
import { phoneMatches } from '../utils/phone';
import { sortCustomers } from '../utils/customerSort';
import { calculateCustomerOverdue } from '../utils/overdue';
import { daysSinceBackup, localDayString, shouldShowBackupBanner } from '../utils/backupHelper';
import { downloadBackup } from '../utils/files';
import { buildReminderByLanguage, buildSmsUrl, buildWhatsAppUrl } from '../utils/reminderTemplates';
import { parseQuickEntry } from '../utils/quickEntryParser';
import { StockOverview } from '../components/StockOverview';
import { todayISO } from '../utils/dates';
import { getActiveShop, getShopCustomers, getShopTransactions } from '../utils/shops';
import { summarizeBills } from '../utils/bills';
import type { SortOrder } from '../utils/uiPrefs';

export function Home() {
  const { ledger, updateSettings, saveCustomer, addTransaction } = useLedger();
  const { prefs, setSortOrder, dismissBackupBannerToday, recordBackupNow } = useUiPrefs();
  const { t, language } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [udhaarCatFilter, setUdhaarCatFilter] = useState<string>('all');
  const [balanceRangeFilter, setBalanceRangeFilter] = useState<'all' | 'gt1000' | 'gt5000' | 'gt10000'>('all');
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [showAllCatsInAb, setShowAllCatsInAb] = useState(false);
  const [showAttentionSheet, setShowAttentionSheet] = useState(false);
  const [attentionDismissed, setAttentionDismissed] = useState(false);
  const [showBulkRemindSheet, setShowBulkRemindSheet] = useState(false);
  const [showShopSwitcher, setShowShopSwitcher] = useState(false);
  const [showBillsModal, setShowBillsModal] = useState(false);
  const [quickEntryText, setQuickEntryText] = useState('');
  const [quickEntryBusy, setQuickEntryBusy] = useState(false);

  const activeShop = useMemo(() => getActiveShop(ledger), [ledger]);
  const shopCustomers = useMemo(
    () => getShopCustomers(ledger, activeShop.id),
    [ledger, activeShop.id]
  );
  const shopTransactions = useMemo(
    () => getShopTransactions(ledger, activeShop.id),
    [ledger, activeShop.id]
  );

  const shopLedger = useMemo(
    () => ({
      ...ledger,
      customers: shopCustomers,
      transactions: shopTransactions,
    }),
    [ledger, shopCustomers, shopTransactions]
  );

  const index = ledgerIndex(shopLedger);
  const hidden = !!ledger.settings.hideBalances;
  const todayStr = localDayString();

  const bentoStats = useMemo(() => {
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = localDayString(yesterdayDate);

    const dayDates: string[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dayDates.push(localDayString(d));
    }
    const daySalesMap = new Map<string, number>();
    for (const d of dayDates) daySalesMap.set(d, 0);

    let todaySales = 0;
    let yesterdaySales = 0;
    let todayProfit = 0;
    let yesterdayProfit = 0;

    for (const s of ledger.sales ?? []) {
      if (s.voidedAt || s.returnedAt) continue;
      if ((s.shopId || 'shop_default') !== activeShop.id) continue;
      const d = s.date.slice(0, 10);
      if (daySalesMap.has(d)) {
        daySalesMap.set(d, (daySalesMap.get(d) ?? 0) + saleNetTotalPaisa(s));
      }
      const profit = computeSaleGrossProfit(s);
      if (d === todayStr) {
        todaySales += saleNetTotalPaisa(s);
        todayProfit += profit;
      } else if (d === yesterdayStr) {
        yesterdaySales += saleNetTotalPaisa(s);
        yesterdayProfit += profit;
      }
    }

    const deltaPct = (cur: number, prev: number): number | null => {
      if (prev < 50000) return null; // baseline under Rs 500 makes % misleading
      return Math.round(((cur - prev) / prev) * 100);
    };

    return {
      todaySales,
      todayProfit,
      salesDelta: deltaPct(todaySales, yesterdaySales),
      profitDelta: deltaPct(todayProfit, yesterdayProfit),
      sparkline: dayDates.map(d => daySalesMap.get(d) ?? 0),
    };
  }, [ledger.sales, activeShop.id, todayStr]);

  const greetingText = useMemo(() => {
    if (language === 'ur') return 'السلام علیکم';
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  }, [language]);

  const billSummary = useMemo(
    () => summarizeBills(ledger.bills ?? []),
    [ledger.bills]
  );

  const shopProducts = useMemo(
    () =>
      (ledger.products ?? []).filter(
        p => p.shopId === activeShop.id || (!p.shopId && activeShop.id === 'shop_default')
      ),
    [ledger.products, activeShop.id]
  );

  const lowStockCount = useMemo(() => {
    return (ledger.products ?? [])
      .filter(p => p.shopId === activeShop.id || (!p.shopId && activeShop.id === 'shop_default'))
      .filter(p => (p.stockQty ?? 0) <= (p.lowStockLevel ?? 5)).length;
  }, [ledger.products, activeShop.id]);

  const overdueByCustomer = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const c of shopCustomers) {
      const history = index.histories.get(c.id) ?? [];
      const res = calculateCustomerOverdue(
        history.map(h => h.transaction),
        todayStr
      );
      if (res.isOverdue) map.set(c.id, res.earliestDueDate);
    }
    return map;
  }, [shopCustomers, index.histories, todayStr]);

  const sorted = useMemo(
    () => sortCustomers(shopCustomers, index, prefs.sortOrder, prefs.pinnedCustomerIds),
    [shopCustomers, index, prefs.sortOrder, prefs.pinnedCustomerIds]
  );

  const counts = useMemo(() => {
    let receive = 0;
    let pay = 0;
    let settled = 0;
    let overdue = 0;
    for (const c of shopCustomers) {
      const bal = index.balances.get(c.id) ?? 0;
      if (bal > 0) receive++;
      else if (bal < 0) pay++;
      else settled++;
      if (overdueByCustomer.has(c.id)) overdue++;
    }
    return { all: shopCustomers.length, receive, pay, settled, overdue };
  }, [shopCustomers, index.balances, overdueByCustomer]);

  const customerCategoryOptions = useMemo(() => {
    const countsByKey = new Map<string, { value: string; count: number }>();
    for (const c of shopCustomers) {
      const clean = c.category?.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const prev = countsByKey.get(key);
      countsByKey.set(key, { value: prev?.value ?? clean, count: (prev?.count ?? 0) + 1 });
    }

    const seen = new Set<string>();
    const options: Array<{ value: string; label: string; count: number }> = [];
    const addOpt = (value: string, label: string) => {
      const key = value.trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      options.push({ value, label, count: countsByKey.get(key)?.count ?? 0 });
    };

    for (const preset of PRESET_CUSTOMER_CATEGORIES) {
      addOpt(preset.value, t(preset.labelKey));
    }
    for (const custom of prefs.customCustomerCategories ?? []) {
      addOpt(custom, custom);
    }
    for (const cfg of ledger.customerCategories ?? []) {
      if (!cfg.hidden) {
        addOpt(cfg.nameEn, language === 'ur' ? cfg.nameUr : cfg.nameEn);
      }
    }
    for (const { value } of countsByKey.values()) {
      addOpt(value, translateCustomerCategory(value, t));
    }
    return options;
  }, [shopCustomers, prefs.customCustomerCategories, ledger.customerCategories, language, t]);

  const getCategoryLabel = (cat: string) => translateCustomerCategory(cat, t);

  const udhaarCategoryOptions = useMemo(() => {
    const usedValues = new Map<string, number>();
    for (const tx of shopTransactions) {
      if (tx.kind === 'credit' && tx.category?.trim()) {
        const clean = tx.category.trim();
        usedValues.set(clean, (usedValues.get(clean) ?? 0) + 1);
      }
    }
    return getUdhaarCategoryOptions({
      shopTypes: ledger.settings.shopTypes,
      customShopTypes: ledger.settings.customShopTypes,
      customUdhaarCategories: prefs.customUdhaarCategories,
      usedValues,
      language,
      t,
    });
  }, [
    shopTransactions,
    ledger.settings.shopTypes,
    ledger.settings.customShopTypes,
    prefs.customUdhaarCategories,
    language,
    t,
  ]);

  const matchingCustomers = useMemo(() => {
    const search = query.trim().toLowerCase();
    return sorted.filter(c => {
      const matchesSearch =
        !search ||
        c.name.toLowerCase().includes(search) ||
        phoneMatches(c.phone, search) ||
        (c.address ? c.address.toLowerCase().includes(search) : false);
      if (!matchesSearch) return false;

      if (
        categoryFilter !== 'all' &&
        (c.category?.trim().toLowerCase() ?? '') !== categoryFilter.toLowerCase()
      ) {
        return false;
      }

      if (udhaarCatFilter !== 'all') {
        const hist = index.histories.get(c.id) ?? [];
        if (
          !hist.some(
            h =>
              h.transaction.kind === 'credit' &&
              (h.transaction.category?.trim().toLowerCase() ?? '') === udhaarCatFilter.toLowerCase()
          )
        ) {
          return false;
        }
      }

      const bal = index.balances.get(c.id) ?? 0;
      if (balanceRangeFilter === 'gt1000' && Math.abs(bal) <= 100000) return false;
      if (balanceRangeFilter === 'gt5000' && Math.abs(bal) <= 500000) return false;
      if (balanceRangeFilter === 'gt10000' && Math.abs(bal) <= 1000000) return false;

      if (filter === 'receive') return bal > 0;
      if (filter === 'pay') return bal < 0;
      if (filter === 'settled') return bal === 0;
      if (filter === 'overdue') return overdueByCustomer.has(c.id);
      return true;
    });
  }, [sorted, query, filter, categoryFilter, udhaarCatFilter, balanceRangeFilter, index.balances, index.histories, overdueByCustomer]);

  const pinnedSet = useMemo(() => new Set(prefs.pinnedCustomerIds), [prefs.pinnedCustomerIds]);
  const showBackupBanner = shouldShowBackupBanner(
    shopCustomers.length > 0 || shopTransactions.length > 0,
    prefs.lastBackupAt,
    prefs.backupBannerDismissedDate
  );

  const matchesSet = useMemo(
    () => new Set(matchingCustomers.map(c => c.id)),
    [matchingCustomers]
  );

  const parsedQuickEntry = useMemo(
    () => parseQuickEntry(quickEntryText, shopCustomers),
    [quickEntryText, shopCustomers]
  );

  async function handleSaveQuickEntry() {
    if (!parsedQuickEntry || quickEntryBusy) return;
    setQuickEntryBusy(true);
    try {
      const ok = await addTransaction(
        {
          id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          customerId: parsedQuickEntry.customer.id,
          shopId: activeShop.id,
          kind: parsedQuickEntry.type,
          amountPaisa: parsedQuickEntry.amountPaisa,
          date: todayISO(),
          note: parsedQuickEntry.note,
          createdAt: new Date().toISOString(),
        },
        parsedQuickEntry.customer
      );
      if (ok) setQuickEntryText('');
    } finally {
      setQuickEntryBusy(false);
    }
  }

  const khataHealth = useMemo(() => {
    const monthPrefix = todayISO().slice(0, 7);
    let monthCredit = 0;
    let monthPayment = 0;
    for (const tx of shopTransactions) {
      if (!tx.date.startsWith(monthPrefix)) continue;
      if (tx.kind === 'credit') monthCredit += tx.amountPaisa;
      else if (tx.kind === 'payment') monthPayment += tx.amountPaisa;
    }
    const collectionRate =
      monthCredit > 0 ? Math.min(100, Math.round((monthPayment / monthCredit) * 100)) : 100;

    const topDefaulters = [...shopCustomers]
      .map(c => ({ customer: c, balance: index.balances.get(c.id) ?? 0 }))
      .filter(x => x.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 3);

    const itemQty = new Map<string, number>();
    for (const s of ledger.sales ?? []) {
      if (s.voidedAt || s.returnedAt || !s.date.startsWith(monthPrefix)) continue;
      if (s.shopId && s.shopId !== activeShop.id) continue;
      for (const l of s.lines) {
        itemQty.set(l.name, (itemQty.get(l.name) ?? 0) + l.qty);
      }
    }
    let bestItem: { name: string; qty: number } | null = null;
    for (const [name, qty] of itemQty.entries()) {
      if (!bestItem || qty > bestItem.qty) bestItem = { name, qty };
    }
    return { collectionRate, topDefaulters, bestItem };
  }, [shopTransactions, shopCustomers, index.balances, ledger.sales, activeShop.id]);

  function clearSearchAndFilter() {
    setQuery('');
    setFilter('all');
    setCategoryFilter('all');
    setUdhaarCatFilter('all');
    setBalanceRangeFilter('all');
  }

  const hasAdvancedFilters =
    categoryFilter !== 'all' ||
    udhaarCatFilter !== 'all' ||
    balanceRangeFilter !== 'all' ||
    prefs.sortOrder !== 'name';

  const hasFilterOrSearch =
    query.trim().length > 0 ||
    filter !== 'all' ||
    categoryFilter !== 'all' ||
    udhaarCatFilter !== 'all' ||
    balanceRangeFilter !== 'all';

  const shopTitle = activeShop.name.trim() || t('app');
  const hasMultipleShops = (ledger.shops?.length ?? 1) >= 2;

  return (
    <>
      <Header
        caption={greetingText}
        title={shopTitle}
        home
        titleExtra={
          <div className="tw-flex tw-items-center tw-gap-1.5">
            {hasMultipleShops && (
              <button
                type="button"
                data-testid="shop-switcher-chip"
                className="v3-shop-switcher-chip flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface border border-border hover:border-primary text-text transition-colors"
                style={{ minHeight: '44px', minWidth: '44px' }}
                aria-label={t('switchShop')}
                onClick={() => setShowShopSwitcher(true)}
              >
                <Store size={14} className="text-primary" aria-hidden="true" />
                <ChevronDown size={14} className="text-muted" aria-hidden="true" />
              </button>
            )}
            <DemoBanner mode="chip" />
            <button
              type="button"
              data-testid="home-lang-toggle"
              className="tw-inline-flex tw-items-center tw-justify-center tw-min-h-[44px] tw-min-w-[44px] tw-rounded-full tw-border tw-border-border tw-bg-card tw-px-2.5 tw-text-xs tw-font-bold tw-text-foreground hover:tw-border-primary"
              aria-label={language === 'ur' ? 'Switch to English' : 'اردو میں تبدیل کریں'}
              onClick={() => void updateSettings({ language: language === 'ur' ? 'en' : 'ur' })}
            >
              {language === 'ur' ? 'EN' : 'اردو'}
            </button>
          </div>
        }
      />

      <div className="page-content home-content v3-page-content">
        {/* Single Dismissible Notices Card (max 1 visible at a time) */}
        {(() => {
          const alertCount =
            (lowStockCount > 0 ? 1 : 0) +
            (billSummary.overdue.length > 0 ? 1 : 0) +
            (billSummary.dueSoon.length > 0 ? 1 : 0);

          if (ledger.isDemo) {
            return <DemoBanner mode="banner" />;
          }
          if (alertCount > 0 && !attentionDismissed) {
            return (
              <div className="home-attention-row tw-mb-2.5" role="region" aria-label={t('alerts') || 'Alerts'}>
                <button
                  type="button"
                  className="home-attention-trigger"
                  onClick={() => setShowAttentionSheet(true)}
                >
                  <AlertTriangle size={15} aria-hidden="true" />
                  <span>{t('attentionAlerts', { count: String(alertCount) })}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="home-attention-dismiss"
                  aria-label={t('dismiss') || 'Dismiss'}
                  onClick={() => setAttentionDismissed(true)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            );
          }
          if (showBackupBanner) {
            const days = daysSinceBackup(prefs.lastBackupAt);
            return (
              <div className="v3-amber-chip v3-rise tw-mb-2.5" style={{ '--rise-idx': 0 } as React.CSSProperties} role="status">
                <span className="v3-amber-text">
                  {days !== null ? t('lastBackupDaysAgo', { days: String(days) }) : t('noBackupYet')}
                </span>
                <button
                  type="button"
                  className="v3-amber-cta-btn"
                  onClick={() => {
                    downloadBackup(ledger);
                    recordBackupNow();
                  }}
                >
                  {t('saveBackupAction')}
                </button>
                <button
                  type="button"
                  className="backup-banner-dismiss"
                  aria-label={t('dismiss')}
                  onClick={() => dismissBackupBannerToday(todayStr)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            );
          }
          return null;
        })()}

        {/* Hero Card with 30-day sparkline & mini stat pills */}
        <BalanceSummary
          outstanding={index.outstanding}
          payable={index.payable}
          overdueCount={counts.overdue}
          sparkline={bentoStats.sparkline}
          hidden={hidden}
          onToggleHidden={() => updateSettings({ hideBalances: !hidden })}
        />

        {/* Bento KPI Grid (4 tiles with trend deltas & tap-through) */}
        <div className="tw-grid tw-grid-cols-2 sm:tw-grid-cols-4 tw-gap-2.5 tw-mb-3">
          <Link to="/sales" className="tw-no-underline">
            <Card className="tw-p-3 tw-h-full tw-transition-transform active:tw-scale-[0.98]">
              <div className="tw-flex tw-items-center tw-justify-between tw-gap-1">
                <span className="tw-text-xs tw-font-medium tw-text-muted-foreground tw-truncate">
                  {t('todaysSales')}
                </span>
                {bentoStats.salesDelta !== null && (
                  <Badge variant={bentoStats.salesDelta >= 0 ? 'default' : 'secondary'} className="tw-text-[10px] tw-px-1.5 tw-py-0">
                    {bentoStats.salesDelta >= 0 ? `+${bentoStats.salesDelta}%` : `${bentoStats.salesDelta}%`}
                  </Badge>
                )}
              </div>
              <strong className="tw-block tw-mt-1 tw-text-base tw-font-bold tw-text-foreground tw-tabular-nums" dir="ltr">
                {hidden ? '••••' : formatMoney(bentoStats.todaySales, 'Rs', prefs.numberFormat)}
              </strong>
            </Card>
          </Link>

          <Link to="/summary" className="tw-no-underline">
            <Card className="tw-p-3 tw-h-full tw-transition-transform active:tw-scale-[0.98]">
              <div className="tw-flex tw-items-center tw-justify-between tw-gap-1">
                <span className="tw-text-xs tw-font-medium tw-text-muted-foreground tw-truncate">
                  {language === 'ur' ? 'آج کا منافع' : "Today's profit"}
                </span>
                {bentoStats.profitDelta !== null && (
                  <Badge variant={bentoStats.profitDelta >= 0 ? 'default' : 'secondary'} className="tw-text-[10px] tw-px-1.5 tw-py-0">
                    {bentoStats.profitDelta >= 0 ? `+${bentoStats.profitDelta}%` : `${bentoStats.profitDelta}%`}
                  </Badge>
                )}
              </div>
              <strong className="tw-block tw-mt-1 tw-text-base tw-font-bold tw-text-success tw-tabular-nums" dir="ltr">
                {hidden ? '••••' : formatMoney(bentoStats.todayProfit, 'Rs', prefs.numberFormat)}
              </strong>
            </Card>
          </Link>

          <Link to="/items?filter=low_stock" className="tw-no-underline">
            <Card className="tw-p-3 tw-h-full tw-transition-transform active:tw-scale-[0.98]">
              <span className="tw-block tw-text-xs tw-font-medium tw-text-muted-foreground tw-truncate">
                {t('lowStock')}
              </span>
              <strong
                className={`tw-block tw-mt-1 tw-text-base tw-font-bold tw-tabular-nums ${
                  lowStockCount > 0 ? 'tw-text-warning' : 'tw-text-foreground'
                }`}
              >
                {lowStockCount}
              </strong>
            </Card>
          </Link>

          <button
            type="button"
            onClick={() => setFilter('overdue')}
            className="tw-text-start tw-bg-transparent tw-border-0 tw-p-0 tw-cursor-pointer"
          >
            <Card className="tw-p-3 tw-h-full tw-transition-transform active:tw-scale-[0.98]">
              <span className="tw-block tw-text-xs tw-font-medium tw-text-muted-foreground tw-truncate">
                {t('filterOverdue')}
              </span>
              <strong
                className={`tw-block tw-mt-1 tw-text-base tw-font-bold tw-tabular-nums ${
                  counts.overdue > 0 ? 'tw-text-destructive' : 'tw-text-foreground'
                }`}
              >
                {counts.overdue}
              </strong>
            </Card>
          </button>
        </div>

        {/* Horizontal Quick-Action Scroll Row */}
        <div
          className="tw-flex tw-gap-2 tw-overflow-x-auto tw-pb-1 tw-mb-3"
          role="region"
          aria-label={language === 'ur' ? 'فوری عمل' : 'Quick actions'}
        >
          <Link to="/customers/new" className={`${buttonVariants({ variant: 'outline', size: 'default' })} tw-shrink-0`}>
            <UserPlus size={16} aria-hidden="true" />
            <span>{t('addCustomer')}</span>
          </Link>
          <Button
            type="button"
            variant="outline"
            className="tw-shrink-0"
            onClick={() => setShowBulkRemindSheet(true)}
          >
            <Bell size={16} aria-hidden="true" />
            <span>{t('remindersTile')}</span>
          </Button>
          <Link to="/invoices" className={`${buttonVariants({ variant: 'outline', size: 'default' })} tw-shrink-0`}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>{t('invoicesTitle')}</span>
          </Link>
          <Link to="/summary" className={`${buttonVariants({ variant: 'outline', size: 'default' })} tw-shrink-0`}>
            <BarChart3 size={16} aria-hidden="true" />
            <span>{t('summaryTile')}</span>
          </Link>
        </div>

        {!hasFilterOrSearch && <StockOverview products={shopProducts} hidden={hidden} />}

        {/* Local Quick-Entry Bar (e.g. "Ali 500 udhaar") */}
        <div className="tw-mb-3 tw-rounded-xl tw-border tw-border-border tw-bg-card tw-p-2.5 tw-shadow-xs">
          <div className="tw-flex tw-items-center tw-gap-2">
            <input
              type="text"
              value={quickEntryText}
              onChange={e => setQuickEntryText(e.target.value)}
              placeholder={language === 'ur' ? 'فوری اندراج: مثلاً "Ali 500 udhaar"' : 'Quick entry: e.g. "Ali 500 udhaar" or "Sana 1000 payment"'}
              aria-label={language === 'ur' ? 'فوری اندراج' : 'Quick entry'}
              className="tw-flex-1 tw-min-h-[44px] tw-border-0 tw-bg-transparent tw-px-2 tw-text-sm tw-text-foreground placeholder:tw-text-muted-foreground focus:tw-outline-none"
            />
            {parsedQuickEntry && (
              <Button
                type="button"
                size="sm"
                disabled={quickEntryBusy}
                onClick={() => void handleSaveQuickEntry()}
                className="tw-shrink-0 tw-min-h-[40px]"
              >
                {t('save')}
              </Button>
            )}
          </div>
          {parsedQuickEntry && (
            <div className="tw-mt-1.5 tw-flex tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-bg-muted/50 tw-px-2.5 tw-py-1.5 tw-text-xs">
              <span className="tw-font-semibold tw-truncate">{parsedQuickEntry.customer.name}</span>
              <span className={parsedQuickEntry.type === 'payment' ? 'tw-text-emerald-600 dark:tw-text-emerald-400 tw-font-bold tw-tabular-nums' : 'tw-text-destructive tw-font-bold tw-tabular-nums'} dir="ltr">
                {parsedQuickEntry.type === 'payment' ? 'Payment' : 'Udhaar'} · {formatMoney(parsedQuickEntry.amountPaisa, 'Rs', prefs.numberFormat)}
              </span>
            </div>
          )}
        </div>

        {/* Monthly Khata Health Card */}
        {hasFilterOrSearch ? null : (shopCustomers.length > 0 && khataHealth.topDefaulters.length > 0 && (
          <Card className="tw-mb-3 tw-p-3.5 tw-rounded-2xl tw-border-border/80 tw-shadow-soft">
            <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-mb-2">
              <span className="tw-text-xs tw-font-bold tw-uppercase tw-tracking-wide tw-text-muted-foreground">
                {language === 'ur' ? 'ماہانہ کھاتہ صحت' : 'Khata health (this month)'}
              </span>
              <Badge variant={khataHealth.collectionRate >= 70 ? 'default' : 'secondary'} dir="ltr" className="tw-tabular-nums">
                {khataHealth.collectionRate}% {language === 'ur' ? 'وصولی' : 'collected'}
              </Badge>
            </div>
            {khataHealth.bestItem && (
              <p className="tw-text-xs tw-text-muted-foreground tw-mb-2">
                {language === 'ur' ? 'سب سے زیادہ فروخت:' : 'Best-selling:'}{' '}
                <strong className="tw-text-foreground">{khataHealth.bestItem.name}</strong> ({khataHealth.bestItem.qty})
              </p>
            )}
            <div className="tw-grid tw-gap-1.5">
              {khataHealth.topDefaulters.map(({ customer, balance }) => {
                const msg = buildReminderByLanguage(
                  language,
                  customer.name,
                  formatMoney(balance, 'Rs', prefs.numberFormat),
                  ledger.settings.profile
                );
                const waUrl = buildWhatsAppUrl(customer.whatsappPhone || customer.phone, msg) || '#';
                return (
                  <div key={customer.id} className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-xs">
                    <span className="tw-truncate tw-font-medium" data-testid="health-defaulter-name">
                      {customer.name} (Defaulter)
                    </span>
                    <div className="tw-flex tw-items-center tw-gap-2 tw-shrink-0">
                      <span className="tw-font-bold tw-text-destructive tw-tabular-nums" dir="ltr">
                        {formatMoney(balance, 'Rs', prefs.numberFormat)}
                      </span>
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tw-inline-flex tw-items-center tw-justify-center tw-min-h-[44px] tw-min-w-[44px] tw-px-2 tw-rounded-md tw-bg-emerald-500/15 tw-text-emerald-700 dark:tw-text-emerald-300 tw-font-semibold"
                        aria-label={`WhatsApp ${customer.name}`}
                      >
                        WA
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ))}

        {/* Search Bar + Sort Control */}
        <div className="search-sort-row">
          <div className="search-field flex items-center gap-2">
            <Search aria-hidden="true" className="search-icon" size={18} />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              aria-label={t('search')}
              placeholder={t('search')}
              className="search-input-minimal"
            />
            {query && (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          {shopCustomers.length > 0 && (
            <button
              type="button"
              className={`home-filter-trigger-btn ${hasAdvancedFilters ? 'is-active' : ''}`}
              aria-label={t('filters')}
              onClick={() => setShowFilterSheet(true)}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              <span>{t('filters')}</span>
              {hasAdvancedFilters && <span className="home-filter-dot" aria-hidden="true" />}
            </button>
          )}
        </div>

        {/* Status Tabs with horizontal scroll + edge fade */}
        {shopCustomers.length > 0 && (
          <FilterChips current={filter} onChange={setFilter} counts={counts} />
        )}

        {/* Active Advanced Filter Chips (removable) */}
        {(categoryFilter !== 'all' || udhaarCatFilter !== 'all' || balanceRangeFilter !== 'all' || prefs.sortOrder !== 'name') && (
          <div className="home-active-filters-row" role="region" aria-label={t('filters')}>
            {categoryFilter !== 'all' && (
              <button
                type="button"
                className="home-active-filter-chip"
                onClick={() => setCategoryFilter('all')}
              >
                <span>{getCategoryLabel(categoryFilter)}</span>
                <X size={13} aria-hidden="true" />
              </button>
            )}
            {udhaarCatFilter !== 'all' && (
              <button
                type="button"
                className="home-active-filter-chip"
                onClick={() => setUdhaarCatFilter('all')}
              >
                <span>{udhaarCatFilter}</span>
                <X size={13} aria-hidden="true" />
              </button>
            )}
            {balanceRangeFilter !== 'all' && (
              <button
                type="button"
                className="home-active-filter-chip"
                onClick={() => setBalanceRangeFilter('all')}
              >
                <span>
                  {balanceRangeFilter === 'gt1000'
                    ? t('balanceGt1000')
                    : balanceRangeFilter === 'gt5000'
                    ? t('balanceGt5000')
                    : t('balanceGt10000')}
                </span>
                <X size={13} aria-hidden="true" />
              </button>
            )}
            {prefs.sortOrder !== 'name' && (
              <button
                type="button"
                className="home-active-filter-chip"
                onClick={() => setSortOrder('name')}
              >
                <span>
                  {prefs.sortOrder === 'highest'
                    ? t('sortHighest')
                    : prefs.sortOrder === 'recent'
                    ? t('sortRecent')
                    : t('sortOldest')}
                </span>
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Empty States */}
        {shopCustomers.length === 0 ? (
          <div className="empty-state-minimal text-center">
            <svg width="72" height="72" viewBox="0 0 72 72" fill="none" aria-hidden="true" style={{ margin: '0 auto 12px', color: 'var(--color-primary)' }}>
              <rect x="14" y="10" width="44" height="52" rx="8" stroke="currentColor" strokeWidth="2.5" opacity="0.3" />
              <circle cx="36" cy="30" r="9" stroke="currentColor" strokeWidth="2.5" />
              <path d="M22 50c3-6 25-6 28 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            <h2 className="empty-state-headline">{t('emptyCustomers')}</h2>
            <p className="empty-state-subtext">{t('emptyCustomersBody')}</p>
            <Link
              className={`${buttonVariants({ variant: 'default' })} empty-state-cta`}
              to="/customers/new"
            >
              <UserPlus size={18} aria-hidden="true" />
              <span>{t('addFirstCustomer')}</span>
            </Link>
            <ReviewControls compact />
          </div>
        ) : matchingCustomers.length === 0 ? (
          <div className="empty-state-minimal text-center">
            <h2 className="empty-state-headline">{t('noMatches')}</h2>
            <p className="empty-state-subtext">{t('noFilterMatches')}</p>
            {hasFilterOrSearch && (
              <Button
                type="button"
                variant="outline"
                className="clear-filters-btn"
                onClick={clearSearchAndFilter}
              >
                {t('clearFilters')}
              </Button>
            )}
          </div>
        ) : (
          <div className="v3-list-card v3-rise" style={{ '--rise-idx': 4 } as React.CSSProperties}>
            {sorted.map((customer, idx) => {
              const balance = index.balances.get(customer.id) ?? 0;
              const history = index.histories.get(customer.id);
              const latestTx =
                history && history.length > 0
                  ? history[history.length - 1].transaction
                  : null;
              const isVisible = matchesSet.has(customer.id);

              return (
                <div
                  className={`v3-list-row-wrap ${isVisible && idx < 8 ? 'v3-row-rise' : ''}`}
                  style={isVisible && idx < 8 ? ({ '--stagger-idx': idx } as React.CSSProperties) : undefined}
                  key={customer.id}
                  hidden={!isVisible}
                >
                  <CustomerCard
                    customer={customer}
                    balance={balance}
                    lastActivityDate={latestTx?.date}
                    isPinned={pinnedSet.has(customer.id)}
                    overdueDueDate={overdueByCustomer.get(customer.id) ?? null}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Sticky Primary Actions Bar (New sale + New purchase) */}
        <div className="tw-sticky tw-bottom-[68px] lg:tw-bottom-2 tw-z-20 tw-mt-4 tw-rounded-xl tw-border tw-border-border tw-bg-card/95 tw-backdrop-blur tw-p-2 tw-shadow-elevated tw-grid tw-grid-cols-2 tw-gap-2">
          <Link to="/sales/new" className={buttonVariants({ variant: 'default', size: 'lg' })}>
            <ShoppingCart size={18} aria-hidden="true" />
            <span>{t('newSale')}</span>
          </Link>
          <Link to="/purchases/new" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            <Truck size={18} aria-hidden="true" />
            <span>{t('newPurchase')}</span>
          </Link>
        </div>
      </div>

      {/* Bulk Overdue Reminders Checklist Sheet */}
      {showBulkRemindSheet && (
        <BottomSheet title={t('remindAllOverdue')} onDismiss={() => setShowBulkRemindSheet(false)}>
          {(() => {
            const overdueList = sorted.filter(c => overdueByCustomer.has(c.id) && (index.balances.get(c.id) ?? 0) > 0);
            if (overdueList.length === 0) {
              return <p className="text-sm text-muted" style={{ paddingBottom: '12px' }}>{t('noOverdueCustomers')}</p>;
            }
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '12px' }}>
                {overdueList.map(c => {
                  const bal = index.balances.get(c.id) ?? 0;
                  const formatted = formatMoney(bal, t('currencyLabel'), prefs.numberFormat);
                  const msg = buildReminderByLanguage(
                    language === 'ur' ? 'ur' : 'roman',
                    c.name,
                    formatted,
                    {
                      ...(activeShop.profile || ledger.settings.profile),
                      shopName:
                        activeShop.profile?.shopName?.trim() ||
                        activeShop.name?.trim() ||
                        ledger.settings.profile?.shopName?.trim() ||
                        'My Shop',
                    }
                  );
                  const wa = buildWhatsAppUrl(c.whatsappPhone || c.phone, msg);
                  const sms = buildSmsUrl(c.phone, msg);
                  const remindedDays = daysSinceBackup(c.lastRemindedAt ?? null);
                  return (
                    <div key={c.id} className="bulk-remind-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong dir="auto" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.name}
                        </strong>
                        <span className="text-xs text-muted" dir="ltr">
                          {formatted}
                          {remindedDays !== null
                            ? ` · ${remindedDays === 0 ? t('lastRemindedToday') : t('lastRemindedDays', { days: String(remindedDays) })}`
                            : ''}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        {wa && (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={buttonVariants({ variant: 'default', size: 'sm' })}
                            onClick={() => void saveCustomer({ ...c, lastRemindedAt: new Date().toISOString() }, c)}
                          >
                            <MessageCircle size={16} aria-hidden="true" />
                            <span>{t('whatsapp')}</span>
                          </a>
                        )}
                        {!wa && sms && (
                          <a
                            href={sms}
                            className={buttonVariants({ variant: 'outline', size: 'sm' })}
                            onClick={() => void saveCustomer({ ...c, lastRemindedAt: new Date().toISOString() }, c)}
                          >
                            <MessageSquare size={16} aria-hidden="true" />
                            <span>{t('sms')}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </BottomSheet>
      )}

      {/* Shop Switcher Bottom Sheet */}
      <ShopSwitcherModal
        isOpen={showShopSwitcher}
        onClose={() => setShowShopSwitcher(false)}
      />

      {/* Bills Modal */}
      <BillsModal
        isOpen={showBillsModal}
        onClose={() => setShowBillsModal(false)}
      />

      {/* Attention Sheet */}
      {showAttentionSheet && (
        <BottomSheet title={t('attentionTitle')} onDismiss={() => setShowAttentionSheet(false)}>
          <div className="stack" style={{ gap: '10px' }}>
            {lowStockCount > 0 && (
              <Link
                to="/items?filter=low_stock"
                className={`${buttonVariants({ variant: 'outline' })} tw-justify-start`}
                onClick={() => setShowAttentionSheet(false)}
              >
                <AlertTriangle size={18} className="text-warning" aria-hidden="true" />
                <span>
                  {t('itemsLowStockBanner', { count: String(lowStockCount) }) ||
                    `${lowStockCount} items low on stock`}
                </span>
              </Link>
            )}
            {billSummary.overdue.length > 0 && (
              <Button
                type="button"
                variant="outline"
                className="tw-justify-start"
                onClick={() => {
                  setShowAttentionSheet(false);
                  setShowBillsModal(true);
                }}
              >
                <AlertTriangle size={18} className="text-danger" aria-hidden="true" />
                <span>{t('billsOverdueChip', { count: String(billSummary.overdue.length) })}</span>
              </Button>
            )}
            {billSummary.dueSoon.length > 0 && (
              <Button
                type="button"
                variant="outline"
                className="tw-justify-start"
                onClick={() => {
                  setShowAttentionSheet(false);
                  setShowBillsModal(true);
                }}
              >
                <Clock size={18} className="text-warning" aria-hidden="true" />
                <span>{t('billsDueSoonChip', { count: String(billSummary.dueSoon.length) })}</span>
              </Button>
            )}
          </div>
        </BottomSheet>
      )}

      {/* Customer Filters BottomSheet */}
      {showFilterSheet && (
        <BottomSheet
          title={t('filters')}
          onDismiss={() => setShowFilterSheet(false)}
          actions={
            <div className="tw-flex tw-gap-2 tw-w-full">
              <Button
                type="button"
                variant="outline"
                className="tw-flex-1"
                onClick={() => {
                  setCategoryFilter('all');
                  setUdhaarCatFilter('all');
                  setBalanceRangeFilter('all');
                  setSortOrder('name');
                }}
              >
                {t('resetFilters')}
              </Button>
              <Button
                type="button"
                className="tw-flex-1"
                onClick={() => setShowFilterSheet(false)}
              >
                {t('applyFilters')}
              </Button>
            </div>
          }
        >
          <div className="stack" style={{ gap: '20px' }}>
            <div>
              <div className="text-muted" style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '4px', marginBottom: '10px' }}>
                {t('category')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className={`choice-chip ${categoryFilter === 'all' ? 'is-active' : ''}`}
                  aria-pressed={categoryFilter === 'all'}
                  onClick={() => setCategoryFilter('all')}
                >
                  {t('allCategories')}
                </button>
                {(() => {
                  const isAbB = import.meta.env.DEV && getAbVariant() === 'B';
                  const usedOnly = customerCategoryOptions.filter(o => o.count > 0);
                  const visibleCats =
                    isAbB && !showAllCatsInAb && usedOnly.length > 0
                      ? usedOnly
                      : customerCategoryOptions;
                  return (
                    <>
                      {visibleCats.map(opt => {
                        const active = categoryFilter.toLowerCase() === opt.value.toLowerCase();
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            className={`choice-chip ${active ? 'is-active' : ''}`}
                            aria-pressed={active}
                            onClick={() => setCategoryFilter(active ? 'all' : opt.value)}
                          >
                            <span>{opt.label}</span>
                            {opt.count > 0 && (
                              <span className="home-status-badge" style={{ marginInlineStart: '4px' }}>
                                {opt.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {isAbB && !showAllCatsInAb && usedOnly.length > 0 && usedOnly.length < customerCategoryOptions.length && (
                        <button
                          type="button"
                          className="choice-chip choice-chip-add"
                          onClick={() => setShowAllCatsInAb(true)}
                        >
                          + {t('more')}
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            <div>
              <div className="text-muted" style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '8px' }}>
                {t('udhaarCategoryFilter')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className={`choice-chip ${udhaarCatFilter === 'all' ? 'is-active' : ''}`}
                  aria-pressed={udhaarCatFilter === 'all'}
                  onClick={() => setUdhaarCatFilter('all')}
                >
                  {t('filterAll')}
                </button>
                {udhaarCategoryOptions.map(opt => {
                  const active = udhaarCatFilter.toLowerCase() === opt.value.toLowerCase();
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`choice-chip ${active ? 'is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setUdhaarCatFilter(active ? 'all' : opt.value)}
                    >
                      <span>{opt.label}</span>
                      {opt.count > 0 && (
                        <span className="home-status-badge" style={{ marginInlineStart: '4px' }}>
                          {opt.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-muted" style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '8px' }}>
                {t('balanceRange')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(
                  [
                    ['all', t('balanceAny')],
                    ['gt1000', t('balanceGt1000')],
                    ['gt5000', t('balanceGt5000')],
                    ['gt10000', t('balanceGt10000')],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`choice-chip ${balanceRangeFilter === val ? 'is-active' : ''}`}
                    aria-pressed={balanceRangeFilter === val}
                    onClick={() => setBalanceRangeFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-muted" style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '8px' }}>
                {t('sortBy')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(
                  [
                    ['recent', t('sortRecent')],
                    ['highest', t('sortHighest')],
                    ['name', t('sortName')],
                    ['oldest', t('sortOldest')],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`choice-chip ${prefs.sortOrder === val ? 'is-active' : ''}`}
                    aria-pressed={prefs.sortOrder === val}
                    onClick={() => setSortOrder(val as SortOrder)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
