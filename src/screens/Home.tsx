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
import { buttonVariants } from '../components/ui/button';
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
import { getActiveShop, getShopCustomers, getShopTransactions } from '../utils/shops';
import { summarizeBills } from '../utils/bills';
import type { SortOrder } from '../utils/uiPrefs';

export function Home() {
  const { ledger, updateSettings, saveCustomer } = useLedger();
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

  const billSummary = useMemo(
    () => summarizeBills(ledger.bills ?? []),
    [ledger.bills]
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
        caption={t('app')}
        title={shopTitle}
        home
        titleExtra={
          <div className="flex items-center gap-2">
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
          </div>
        }
      />

      <div className="page-content home-content v3-page-content">
        <DemoBanner mode="banner" />
        {/* Single Dismissible Attention Row (merges low-stock, overdue & due-soon alerts) */}
        {(() => {
          const alertCount =
            (lowStockCount > 0 ? 1 : 0) +
            (billSummary.overdue.length > 0 ? 1 : 0) +
            (billSummary.dueSoon.length > 0 ? 1 : 0);
          if (alertCount === 0 || attentionDismissed) return null;
          return (
            <div className="home-attention-row" role="region" aria-label={t('alerts') || 'Alerts'}>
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
        })()}

        {/* Green Gradient Hero Card */}
        <BalanceSummary
          outstanding={index.outstanding}
          payable={index.payable}
          overdueCount={counts.overdue}
          hidden={hidden}
          onToggleHidden={() => updateSettings({ hideBalances: !hidden })}
        />

        {/* Primary Sale & Purchase CTAs */}
        <div className="tw-grid tw-grid-cols-2 tw-gap-2 tw-mb-3">
          <Link to="/sales/new" className={buttonVariants({ variant: 'default', size: 'lg' })}>
            <ShoppingCart size={18} aria-hidden="true" />
            <span>{t('newSale')}</span>
          </Link>
          <Link to="/purchases/new" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            <Truck size={18} aria-hidden="true" />
            <span>{t('newPurchase')}</span>
          </Link>
        </div>

        {/* Quick-Action Tiles */}
        <div className="v3-quick-tiles v3-rise" style={{ '--rise-idx': 1, gridTemplateColumns: 'repeat(4, 1fr)' } as React.CSSProperties}>
          <Link to="/sales/new" className="v3-quick-tile">
            <ShoppingCart size={20} aria-hidden="true" />
            <span>{t('newSale')}</span>
          </Link>
          <Link to="/customers/new" className="v3-quick-tile">
            <UserPlus size={20} aria-hidden="true" />
            <span>{t('addCustomer')}</span>
          </Link>
          <button
            type="button"
            className="v3-quick-tile"
            onClick={() => setShowBulkRemindSheet(true)}
          >
            <Bell size={20} aria-hidden="true" />
            <span>{t('remindersTile')}</span>
          </button>
          <Link to="/summary" className="v3-quick-tile">
            <BarChart3 size={20} aria-hidden="true" />
            <span>{t('summaryTile')}</span>
          </Link>
        </div>

        {/* Slim Amber Backup Chip */}
        {showBackupBanner && (
          <div className="v3-amber-chip v3-rise" style={{ '--rise-idx': 2 } as React.CSSProperties} role="status">
            <span className="v3-amber-text">
              {(() => {
                const days = daysSinceBackup(prefs.lastBackupAt);
                return days !== null ? t('lastBackupDaysAgo', { days: String(days) }) : t('noBackupYet');
              })()}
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
        )}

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
              className="button button-primary empty-state-cta"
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
              <button
                type="button"
                className="button button-secondary clear-filters-btn"
                onClick={clearSearchAndFilter}
              >
                {t('clearFilters')}
              </button>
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
                            className="button button-primary"
                            style={{ minHeight: '44px', padding: '0 12px', width: 'auto' }}
                            onClick={() => void saveCustomer({ ...c, lastRemindedAt: new Date().toISOString() }, c)}
                          >
                            <MessageCircle size={16} aria-hidden="true" />
                            <span>{t('whatsapp')}</span>
                          </a>
                        )}
                        {!wa && sms && (
                          <a
                            href={sms}
                            className="button button-secondary"
                            style={{ minHeight: '44px', padding: '0 12px', width: 'auto' }}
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
                className="button button-secondary"
                style={{ justifyContent: 'flex-start', gap: '10px', minHeight: '44px' }}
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
              <button
                type="button"
                className="button button-secondary"
                style={{ justifyContent: 'flex-start', gap: '10px', minHeight: '44px' }}
                onClick={() => {
                  setShowAttentionSheet(false);
                  setShowBillsModal(true);
                }}
              >
                <AlertTriangle size={18} className="text-danger" aria-hidden="true" />
                <span>{t('billsOverdueChip', { count: String(billSummary.overdue.length) })}</span>
              </button>
            )}
            {billSummary.dueSoon.length > 0 && (
              <button
                type="button"
                className="button button-secondary"
                style={{ justifyContent: 'flex-start', gap: '10px', minHeight: '44px' }}
                onClick={() => {
                  setShowAttentionSheet(false);
                  setShowBillsModal(true);
                }}
              >
                <Clock size={18} className="text-warning" aria-hidden="true" />
                <span>{t('billsDueSoonChip', { count: String(billSummary.dueSoon.length) })}</span>
              </button>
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
            <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setCategoryFilter('all');
                  setUdhaarCatFilter('all');
                  setBalanceRangeFilter('all');
                  setSortOrder('name');
                }}
              >
                {t('resetFilters')}
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => setShowFilterSheet(false)}
              >
                {t('applyFilters')}
              </button>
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
