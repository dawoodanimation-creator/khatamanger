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

  const { toReceive, toPay, todaySales, monthExpenses, overdueList, lowStockList, series30d, recentActivity } =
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

      return {
        toReceive: recv,
        toPay: pay,
        todaySales: tSales,
        monthExpenses: mExp,
        overdueList: overdue,
        lowStockList: lowStock,
        series30d: points,
        recentActivity: recent,
      };
    }, [ledger, shopCustomers, shopTransactions, shopProducts, today, currentMonth, language, t]);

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

        <div className="tw-flex tw-items-center tw-gap-2">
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
