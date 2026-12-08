import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { buttonVariants } from './ui/button';
import { FilterChip } from './ui/filter-chip';
import {
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  Package,
  Plus,
  ReceiptText,
  TrendingUp,
  Users,
  Store,
  ChevronRight,
  ShoppingCart,
  Search,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { ledgerIndex } from '../utils/balance';
import { formatMoney, formatCompactMoney } from '../utils/numberFormat';
import { calculateCustomerOverdue } from '../utils/overdue';
import { getStockStatus, formatStockQty } from '../utils/stock';
import { getActiveShop, getShopCustomers, getShopTransactions } from '../utils/shops';
import { todayISO } from '../utils/dates';
import { customerPath } from '../utils/routes';
import { SalesExpensesChart, type DailySeriesPoint } from './SalesExpensesChart';
import { ShopSwitcherModal } from './ShopSwitcherModal';
import { DemoBanner } from './DemoBanner';
import { ReviewControls } from './ReviewControls';

export function DesktopDashboard() {
  const { t, language } = useI18n();
  const { ledger } = useLedger();
  const { prefs } = useUiPrefs();
  const [showShopSwitcher, setShowShopSwitcher] = useState(false);
  const [desktopQuery, setDesktopQuery] = useState('');

  const activeShop = getActiveShop(ledger);
  const shops = ledger.shops ?? [];
  const shopCustomers = useMemo(
    () => getShopCustomers(ledger, activeShop.id),
    [ledger, activeShop.id]
  );
  const shopTransactions = useMemo(
    () => getShopTransactions(ledger, activeShop.id),
    [ledger, activeShop.id]
  );
  const shopProducts = useMemo(
    () =>
      (ledger.products ?? []).filter(
        p => p.shopId === activeShop.id || (!p.shopId && activeShop.id === 'shop_default')
      ),
    [ledger.products, activeShop.id]
  );

  const today = todayISO();
  const currentMonth = today.slice(0, 7);

  const { toReceive, toPay, todaySales, monthExpenses, overdueList, lowStockList, series30d, recentActivity, expenseDonut, topProducts } =
    useMemo(() => {
      const idx = ledgerIndex({
        ...ledger,
        customers: shopCustomers,
        transactions: shopTransactions,
      });

      let recv = 0;
      let pay = 0;
      const overdue: Array<{ id: string; name: string; overduePaisa: number; earliestDueDate: string | null }> = [];

      const custTxMap = new Map<string, typeof shopTransactions>();
      for (const tx of shopTransactions) {
        const list = custTxMap.get(tx.customerId);
        if (list) list.push(tx);
        else custTxMap.set(tx.customerId, [tx]);
      }

      for (const c of shopCustomers) {
        const bal = idx.balances.get(c.id) ?? 0;
        if (bal > 0) recv += bal;
        else if (bal < 0) pay += Math.abs(bal);

        const ov = calculateCustomerOverdue(custTxMap.get(c.id) ?? [], today);
        if (ov.isOverdue) {
          overdue.push({
            id: c.id,
            name: c.name,
            overduePaisa: ov.overdueTotalPaisa,
            earliestDueDate: ov.earliestDueDate,
          });
        }
      }
      overdue.sort((a, b) => b.overduePaisa - a.overduePaisa);

      let tSales = 0;
      for (const tx of shopTransactions) {
        if (tx.kind === 'credit' && tx.date.slice(0, 10) === today) {
          tSales += tx.amountPaisa;
        }
      }
      const shopSales = (ledger.sales ?? []).filter(
        s => (s.shopId === activeShop.id || (!s.shopId && activeShop.id === 'shop_default')) && !s.voidedAt && !s.deletedAt
      );
      for (const s of shopSales) {
        if (s.date.slice(0, 10) === today) {
          // Avoid double-counting khata portion if already in shopTransactions
          tSales += s.paidPaisa;
        }
      }
      let mExp = 0;
      for (const exp of ledger.expenses ?? []) {
        if (exp.kind === 'income' && exp.date.slice(0, 10) === today) {
          tSales += exp.amountPaisa;
        }
        if (exp.kind === 'expense' && exp.date.slice(0, 7) === currentMonth) {
          mExp += exp.amountPaisa;
        }
      }

      const lowStock = shopProducts
        .filter(p => getStockStatus(p) !== 'normal')
        .sort((a, b) => a.stockQty - b.stockQty);

      // Build 30-day series
      const daySales = new Map<string, number>();
      const dayExp = new Map<string, number>();
      for (const tx of shopTransactions) {
        if (tx.kind === 'credit') {
          const d = tx.date.slice(0, 10);
          daySales.set(d, (daySales.get(d) ?? 0) + tx.amountPaisa);
        }
      }
      for (const s of shopSales) {
        const d = s.date.slice(0, 10);
        daySales.set(d, (daySales.get(d) ?? 0) + s.paidPaisa);
      }
      for (const exp of ledger.expenses ?? []) {
        const d = exp.date.slice(0, 10);
        if (exp.kind === 'income') {
          daySales.set(d, (daySales.get(d) ?? 0) + exp.amountPaisa);
        } else {
          dayExp.set(d, (dayExp.get(d) ?? 0) + exp.amountPaisa);
        }
      }

      const points: DailySeriesPoint[] = [];
      const base = new Date(`${today}T00:00:00`);
      for (let i = 29; i >= 0; i--) {
        const d = new Date(base);
        d.setDate(base.getDate() - i);
        const iso = todayISO(d);
        const label = d.toLocaleDateString(language === 'ur' ? 'ur-PK' : 'en-PK', {
          month: 'short',
          day: 'numeric',
        });
        points.push({
          date: iso,
          label,
          salesPaisa: daySales.get(iso) ?? 0,
          expensesPaisa: dayExp.get(iso) ?? 0,
        });
      }

      // Recent activity (merged transactions + expenses)
      const custNameMap = new Map(shopCustomers.map(c => [c.id, c.name]));
      const recent = [
        ...shopTransactions.map(tx => ({
          id: `tx_${tx.id}`,
          title: custNameMap.get(tx.customerId) || t('customerLabel'),
          sub: tx.kind === 'credit' ? t('credit') : t('payment'),
          date: tx.date.slice(0, 10),
          createdAt: tx.createdAt,
          amountPaisa: tx.amountPaisa,
          isPositive: tx.kind === 'payment',
          to: customerPath(tx.customerId),
        })),
        ...(ledger.expenses ?? []).map(exp => ({
          id: `exp_${exp.id}`,
          title: exp.note || (exp.kind === 'income' ? t('incomeLabel') : t('expensesLabel')),
          sub: exp.kind === 'income' ? t('incomeLabel') : t('expensesLabel'),
          date: exp.date.slice(0, 10),
          createdAt: exp.createdAt,
          amountPaisa: exp.amountPaisa,
          isPositive: exp.kind === 'income',
          to: '/expenses',
        })),
      ]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8);

      // Expense categories donut (this month)
      const expCatMap = new Map<string, { label: string; color: string; totalPaisa: number }>();
      const catLookup = new Map((ledger.expenseCategories ?? []).map(c => [c.id, c]));
      const fallbackColors = ['#0f766e', '#d97706', '#2563eb', '#dc2626', '#7c3aed', '#0891b2'];
      let colorIdx = 0;
      for (const exp of ledger.expenses ?? []) {
        if (exp.kind !== 'expense' || !exp.date.startsWith(currentMonth)) continue;
        const cat = exp.categoryId ? catLookup.get(exp.categoryId) : undefined;
        const key = cat?.id || 'other';
        const existing = expCatMap.get(key);
        if (existing) {
          existing.totalPaisa += exp.amountPaisa;
        } else {
          expCatMap.set(key, {
            label: cat ? (language === 'ur' ? cat.nameUr || cat.nameEn : cat.nameEn) : language === 'ur' ? 'دیگر' : 'Other',
            color: cat?.color || fallbackColors[colorIdx++ % fallbackColors.length],
            totalPaisa: exp.amountPaisa,
          });
        }
      }
      const donutSlices = Array.from(expCatMap.values())
        .filter(s => s.totalPaisa > 0)
        .sort((a, b) => b.totalPaisa - a.totalPaisa)
        .slice(0, 5);

      // Top products by sales revenue
      const prodRevMap = new Map<string, { name: string; qty: number; revenuePaisa: number }>();
      for (const s of shopSales) {
        for (const line of s.lines) {
          const key = line.productId || line.name;
          const prev = prodRevMap.get(key);
          if (prev) {
            prev.qty += line.qty;
            prev.revenuePaisa += line.lineTotalPaisa;
          } else {
            prodRevMap.set(key, {
              name: line.name,
              qty: line.qty,
              revenuePaisa: line.lineTotalPaisa,
            });
          }
        }
      }
      const topProdList = Array.from(prodRevMap.values())
        .sort((a, b) => b.revenuePaisa - a.revenuePaisa)
        .slice(0, 5);

      return {
        toReceive: recv,
        toPay: pay,
        todaySales: tSales,
        monthExpenses: mExp,
        overdueList: overdue,
        lowStockList: lowStock,
        series30d: points,
        recentActivity: recent,
        expenseDonut: donutSlices,
        topProducts: topProdList,
      };
    }, [ledger, shopCustomers, shopTransactions, shopProducts, today, currentMonth, language, t]);

  const searchMatches = useMemo(() => {
    const q = desktopQuery.trim().toLowerCase();
    if (!q) return [];
    const out: Array<{ id: string; label: string; sub: string; to: string }> = [];
    for (const c of shopCustomers) {
      if (c.name.toLowerCase().includes(q) || c.phone.includes(q)) {
        out.push({ id: `c_${c.id}`, label: c.name, sub: c.phone, to: customerPath(c.id) });
      }
      if (out.length >= 4) break;
    }
    for (const p of shopProducts) {
      if (p.name.toLowerCase().includes(q) || (p.barcode && p.barcode.toLowerCase().includes(q))) {
        out.push({
          id: `p_${p.id}`,
          label: p.name,
          sub: formatMoney(p.salePricePaisa, 'Rs', prefs.numberFormat),
          to: `/items/${p.id}`,
        });
      }
      if (out.length >= 8) break;
    }
    return out;
  }, [desktopQuery, shopCustomers, shopProducts, prefs.numberFormat]);

  const hidden = ledger.settings.hideBalances;
  const fmt = (paisa: number) =>
    hidden ? '••••' : formatCompactMoney(paisa, 'Rs', prefs.numberFormat);

  return (
    <div className="desktop-page-container">
      {/* Header */}
      <header className="desktop-page-header">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="desktop-page-title">{t('dashboard')}</h1>
            {shops.length >= 2 && (
              <FilterChip
                onClick={() => setShowShopSwitcher(true)}
                className="tw-min-h-[36px] tw-h-9"
              >
                <span className="tw-inline-flex tw-items-center tw-gap-1.5">
                  <Store size={14} aria-hidden="true" />
                  <span>{activeShop.name}</span>
                </span>
              </FilterChip>
            )}
          </div>
          <p className="desktop-page-subtitle">
            {activeShop.name} · {shopCustomers.length} {t('customers')} · {shopProducts.length} {t('products')}
          </p>
        </div>

        <div className="tw-flex tw-items-center tw-gap-2 tw-flex-wrap">
          <div className="tw-relative">
            <div className="tw-flex tw-items-center tw-rounded-xl tw-border tw-border-border tw-bg-card tw-px-2.5 tw-shadow-xs tw-min-w-[220px]">
              <Search size={15} strokeWidth={1.75} className="tw-text-muted-foreground tw-shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={desktopQuery}
                onChange={e => setDesktopQuery(e.target.value)}
                placeholder={t('search')}
                aria-label={t('search')}
                className="tw-w-full tw-min-h-[38px] tw-border-0 tw-bg-transparent tw-px-2 tw-text-xs tw-text-foreground placeholder:tw-text-muted-foreground focus:tw-outline-none"
              />
              {desktopQuery && (
                <button
                  type="button"
                  onClick={() => setDesktopQuery('')}
                  aria-label="Clear search"
                  className="tw-text-muted-foreground hover:tw-text-foreground tw-p-1"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            {searchMatches.length > 0 && (
              <div className="tw-absolute tw-end-0 tw-mt-1.5 tw-w-72 tw-rounded-xl tw-border tw-border-border tw-bg-card tw-p-1.5 tw-shadow-elevated tw-z-40">
                {searchMatches.map(m => (
                  <Link
                    key={m.id}
                    to={m.to}
                    onClick={() => setDesktopQuery('')}
                    className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-px-2.5 tw-py-2 tw-text-xs hover:tw-bg-muted tw-no-underline tw-text-foreground"
                  >
                    <span className="tw-font-semibold tw-truncate">{m.label}</span>
                    <span className="tw-text-muted-foreground tw-shrink-0 tw-tabular-nums" dir="ltr">{m.sub}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <Link to="/sales/new" className={buttonVariants({ variant: 'default', size: 'sm' })}>
            <ShoppingCart size={16} aria-hidden="true" />
            <span>{t('newSale')}</span>
          </Link>
          <Link to="/customers" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Users size={16} aria-hidden="true" />
            <span>{t('customers')}</span>
          </Link>
          <Link to="/customers/new" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Plus size={16} aria-hidden="true" />
            <span>{t('addCustomer')}</span>
          </Link>
          <Link to="/items/new" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Package size={16} aria-hidden="true" />
            <span>{t('addItem')}</span>
          </Link>
        </div>
      </header>

      <DemoBanner />
      {shopCustomers.length === 0 && shopProducts.length === 0 && !ledger.isDemo && (
        <div style={{ marginBottom: '16px' }}>
          <ReviewControls compact />
        </div>
      )}

      {/* 5 KPI Cards */}
      <section className="desktop-kpi-grid" aria-label={t('dashboardKpis')}>
        <Link to="/customers" className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-kpi-card">
          <span className="desktop-kpi-label">{t('toReceive')}</span>
          <strong className="desktop-kpi-value" style={{ color: 'var(--color-owed)' }} dir="ltr">
            {fmt(toReceive)}
          </strong>
          <span className="desktop-kpi-meta">
            <ArrowDownLeft size={14} aria-hidden="true" /> {t('owedLabel')}
          </span>
        </Link>

        <Link to="/customers" className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-kpi-card">
          <span className="desktop-kpi-label">{t('toPay')}</span>
          <strong className="desktop-kpi-value" style={{ color: 'var(--color-payable)' }} dir="ltr">
            {fmt(toPay)}
          </strong>
          <span className="desktop-kpi-meta">
            <ArrowUpRight size={14} aria-hidden="true" /> {t('payableLabel')}
          </span>
        </Link>

        <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-kpi-card">
          <span className="desktop-kpi-label">{t('todaysSales')}</span>
          <strong className="desktop-kpi-value" style={{ color: 'var(--color-primary)' }} dir="ltr">
            {fmt(todaySales)}
          </strong>
          <span className="desktop-kpi-meta">
            <TrendingUp size={14} aria-hidden="true" /> {t('today')}
          </span>
        </div>

        <Link to="/items?filter=low_stock" className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-kpi-card">
          <span className="desktop-kpi-label">{t('lowStock')}</span>
          <strong
            className="desktop-kpi-value"
            style={{ color: lowStockList.length > 0 ? 'var(--color-warning-text)' : 'var(--color-text)' }}
          >
            {lowStockList.length}
          </strong>
          <span className="desktop-kpi-meta">
            <AlertTriangle size={14} aria-hidden="true" /> {t('itemsNeedRestock')}
          </span>
        </Link>

        <Link to="/expenses" className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-kpi-card">
          <span className="desktop-kpi-label">{t('thisMonthExpenses')}</span>
          <strong className="desktop-kpi-value" dir="ltr">
            {fmt(monthExpenses)}
          </strong>
          <span className="desktop-kpi-meta">
            <ReceiptText size={14} aria-hidden="true" /> {t('navExpenses')}
          </span>
        </Link>
      </section>

      {/* 30-day Sales vs Expenses Chart */}
      <SalesExpensesChart points={series30d} />

      {/* Expenses by Category Donut + Top Products */}
      <section className="tw-grid tw-grid-cols-1 lg:tw-grid-cols-2 tw-gap-4 tw-mt-4" aria-label={language === 'ur' ? 'تجزیاتی چارٹس' : 'Analytics charts'}>
        <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-panel-card">
          <div className="desktop-card-header">
            <h2 className="desktop-card-title">{language === 'ur' ? 'اخراجات بلحاظ زمرہ' : 'Expenses by category'}</h2>
            <Link to="/expenses/reports" className="desktop-card-link">
              {t('seeAll')} <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {expenseDonut.length === 0 ? (
            <p className="text-muted text-sm">{language === 'ur' ? 'اس ماہ کوئی اخراجات نہیں' : 'No expenses this month'}</p>
          ) : (
            <div className="tw-flex tw-items-center tw-gap-5">
              {(() => {
                const total = expenseDonut.reduce((s, d) => s + d.totalPaisa, 0) || 1;
                const radius = 40;
                const circ = 2 * Math.PI * radius;
                let offset = 0;
                return (
                  <svg width="112" height="112" viewBox="0 0 112 112" className="tw-shrink-0" aria-hidden="true">
                    <circle cx="56" cy="56" r={radius} fill="none" stroke="var(--color-border-subtle)" strokeWidth="14" />
                    {expenseDonut.map(slice => {
                      const dash = (slice.totalPaisa / total) * circ;
                      const currentOffset = offset;
                      offset += dash;
                      return (
                        <circle
                          key={slice.label}
                          cx="56"
                          cy="56"
                          r={radius}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth="14"
                          strokeDasharray={`${dash} ${circ - dash}`}
                          strokeDashoffset={-currentOffset}
                          transform="rotate(-90 56 56)"
                        />
                      );
                    })}
                    <text x="56" y="59" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--color-text)">
                      {expenseDonut.length} {language === 'ur' ? 'زمروں' : 'cats'}
                    </text>
                  </svg>
                );
              })()}
              <div className="tw-flex-1 tw-grid tw-gap-2 tw-min-w-0">
                {expenseDonut.map(slice => (
                  <div key={slice.label} className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-xs">
                    <span className="tw-flex tw-items-center tw-gap-2 tw-min-w-0">
                      <span className="tw-w-2.5 tw-h-2.5 tw-rounded-full tw-shrink-0" style={{ background: slice.color }} />
                      <span className="tw-truncate tw-font-medium">{slice.label}</span>
                    </span>
                    <span className="tw-font-bold tw-tabular-nums tw-shrink-0" dir="ltr">
                      {hidden ? '••••' : formatCompactMoney(slice.totalPaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-panel-card">
          <div className="desktop-card-header">
            <h2 className="desktop-card-title">{language === 'ur' ? 'نمایاں مصنوعات' : 'Top products'}</h2>
            <Link to="/items" className="desktop-card-link">
              {t('seeAll')} <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {topProducts.length === 0 ? (
            <p className="text-muted text-sm">{language === 'ur' ? 'ابھی تک کوئی فروخت نہیں ہوئی' : 'No sales recorded yet'}</p>
          ) : (
            <div className="tw-grid tw-gap-2.5">
              {(() => {
                const maxRev = Math.max(...topProducts.map(p => p.revenuePaisa), 1);
                return topProducts.map(prod => {
                  const pct = Math.max(8, Math.round((prod.revenuePaisa / maxRev) * 100));
                  return (
                    <div key={prod.name} className="tw-grid tw-gap-1">
                      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-xs">
                        <span className="tw-font-medium tw-truncate">{prod.name}</span>
                        <span className="tw-font-bold tw-tabular-nums tw-shrink-0" dir="ltr">
                          {hidden ? '••••' : formatCompactMoney(prod.revenuePaisa, 'Rs', prefs.numberFormat)} · {prod.qty}
                        </span>
                      </div>
                      <div className="tw-h-2 tw-w-full tw-rounded-full tw-bg-muted tw-overflow-hidden">
                        <div className="tw-h-full tw-rounded-full tw-bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      </section>

      {/* 3-Column Bottom Grid */}
      <section className="desktop-panels-grid">
        {/* Recent Activity */}
        <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-panel-card">
          <div className="desktop-card-header">
            <h2 className="desktop-card-title">{t('recentActivity')}</h2>
            <Link to="/customers" className="desktop-card-link">
              {t('seeAll')} <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-muted text-sm">{t('noRecentActivity')}</p>
          ) : (
            <ul className="desktop-mini-list">
              {recentActivity.map(item => (
                <li key={item.id}>
                  <Link to={item.to} className="desktop-mini-row">
                    <div style={{ minWidth: 0 }}>
                      <strong className="desktop-mini-title">{item.title}</strong>
                      <span className="desktop-mini-sub">
                        {item.sub} · {item.date}
                      </span>
                    </div>
                    <span
                      className="desktop-mini-amount"
                      style={{ color: item.isPositive ? 'var(--color-payable)' : 'var(--color-owed)' }}
                      dir="ltr"
                    >
                      {hidden ? '••••' : formatMoney(item.amountPaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Overdue Customers */}
        <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-panel-card">
          <div className="desktop-card-header">
            <h2 className="desktop-card-title">{t('filterOverdue')}</h2>
            <span className="count-badge">{overdueList.length}</span>
          </div>
          {overdueList.length === 0 ? (
            <p className="text-muted text-sm">{t('noOverdueCustomers')}</p>
          ) : (
            <ul className="desktop-mini-list">
              {overdueList.slice(0, 6).map(c => (
                <li key={c.id}>
                  <Link to={customerPath(c.id)} className="desktop-mini-row">
                    <div style={{ minWidth: 0 }}>
                      <strong className="desktop-mini-title">{c.name}</strong>
                      {c.earliestDueDate && (
                        <span className="desktop-mini-sub">{t('dueDate')}: {c.earliestDueDate}</span>
                      )}
                    </div>
                    <span className="desktop-mini-amount" style={{ color: 'var(--color-owed)' }} dir="ltr">
                      {hidden ? '••••' : formatMoney(c.overduePaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Low Stock List */}
        <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-panel-card">
          <div className="desktop-card-header">
            <h2 className="desktop-card-title">{t('lowStock')}</h2>
            <Link to="/items?filter=low_stock" className="desktop-card-link">
              {t('seeAll')} <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {lowStockList.length === 0 ? (
            <p className="text-muted text-sm">{t('allStockHealthy')}</p>
          ) : (
            <ul className="desktop-mini-list">
              {lowStockList.slice(0, 6).map(p => (
                <li key={p.id}>
                  <Link to={`/items/${p.id}`} className="desktop-mini-row">
                    <div style={{ minWidth: 0 }}>
                      <strong className="desktop-mini-title">{p.name}</strong>
                      <span className="desktop-mini-sub">
                        {p.category || t('products')}
                      </span>
                    </div>
                    <span
                      className="desktop-stock-pill"
                      data-status={getStockStatus(p)}
                    >
                      {formatStockQty(p.stockQty, p.unit)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ShopSwitcherModal isOpen={showShopSwitcher} onClose={() => setShowShopSwitcher(false)} />
    </div>
  );
}
