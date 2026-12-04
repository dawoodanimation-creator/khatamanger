import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonVariants } from '../components/ui/button';
import { Plus, Download, Printer, Ban, TrendingUp, MoreVertical, Search } from 'lucide-react';
import { Input } from '../components/ui/input';
import { Header } from '../components/Header';
import { Modal } from '../components/Modal';
import { BottomSheet } from '../components/BottomSheet';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop, getShopCustomers } from '../utils/shops';
import { todayISO, localDate } from '../utils/dates';
import { downloadCsvFile } from '../utils/csvExport';
import { computeSaleGrossProfit, type Sale } from '../models/sale';

type DateRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

function shiftDate(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return todayISO(d);
}

export function salesToCsv(sales: Sale[]): string {
  const headers = ['id', 'date', 'paymentMethod', 'subtotal', 'discount', 'total', 'paid', 'khata', 'profit', 'status'];
  const rows = sales.map(s =>
    [
      s.id,
      s.date,
      s.paymentMethod,
      (s.subtotalPaisa / 100).toFixed(2),
      (s.discountPaisa / 100).toFixed(2),
      (s.totalPaisa / 100).toFixed(2),
      (s.paidPaisa / 100).toFixed(2),
      (s.khataPaisa / 100).toFixed(2),
      (computeSaleGrossProfit(s) / 100).toFixed(2),
      s.voidedAt ? 'voided' : 'completed',
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function SalesHistory() {
  const { t, language } = useI18n();
  const { ledger, voidSale } = useLedger();
  const { prefs } = useUiPrefs();

  const today = todayISO();
  const [range, setRange] = useState<DateRangePreset>('30d');
  const [customFrom, setCustomFrom] = useState(shiftDate(today, -30));
  const [customTo, setCustomTo] = useState(today);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);
  const [menuSale, setMenuSale] = useState<Sale | null>(null);
  const [voidTyped, setVoidTyped] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'cash' | 'khata' | 'returned' | 'voided'>('all');

  const activeShop = getActiveShop(ledger);
  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of getShopCustomers(ledger, activeShop.id)) {
      map.set(c.id, c.name);
    }
    return map;
  }, [ledger, activeShop.id]);

  const { fromDate, toDate } = useMemo(() => {
    if (range === 'today') return { fromDate: today, toDate: today };
    if (range === 'yesterday') {
      const y = shiftDate(today, -1);
      return { fromDate: y, toDate: y };
    }
    if (range === '7d') return { fromDate: shiftDate(today, -6), toDate: today };
    if (range === '30d') return { fromDate: shiftDate(today, -29), toDate: today };
    return { fromDate: customFrom, toDate: customTo };
  }, [range, today, customFrom, customTo]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (ledger.sales ?? [])
      .filter(s => (s.shopId === activeShop.id || (!s.shopId && activeShop.id === 'shop_default')) && !s.deletedAt)
      .filter(s => s.date >= fromDate && s.date <= toDate)
      .filter(s => {
        if (statusFilter === 'cash') return !s.voidedAt && !s.returnedAt && s.paymentMethod === 'cash';
        if (statusFilter === 'khata') return !s.voidedAt && !s.returnedAt && (s.paymentMethod === 'khata' || s.paymentMethod === 'partial');
        if (statusFilter === 'returned') return Boolean(s.returnedAt);
        if (statusFilter === 'voided') return Boolean(s.voidedAt);
        return true;
      })
      .filter(s => {
        if (!q) return true;
        const cname = s.customerId ? (customerNameById.get(s.customerId) || '').toLowerCase() : '';
        return (
          (s.invoiceNumber && s.invoiceNumber.toLowerCase().includes(q)) ||
          cname.includes(q) ||
          (s.note && s.note.toLowerCase().includes(q)) ||
          s.lines.some(l => l.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [ledger.sales, activeShop.id, fromDate, toDate, statusFilter, searchQuery, customerNameById]);

  const summary = useMemo(() => {
    let totalSales = 0;
    let totalDiscounts = 0;
    let cashPaid = 0;
    let khataPosted = 0;
    let grossProfit = 0;
    let billCount = 0;
    const itemStats = new Map<string, { name: string; qty: number; revenuePaisa: number }>();

    for (const s of filteredSales) {
      if (s.voidedAt) continue;
      billCount++;
      totalSales += s.totalPaisa;
      totalDiscounts += s.discountPaisa + s.lines.reduce((a, l) => a + l.discountPaisa, 0);
      cashPaid += s.paidPaisa;
      khataPosted += s.khataPaisa;
      grossProfit += computeSaleGrossProfit(s);

      for (const l of s.lines) {
        const key = l.productId || l.name;
        const cur = itemStats.get(key) || { name: l.name, qty: 0, revenuePaisa: 0 };
        cur.qty += l.qty;
        cur.revenuePaisa += l.lineTotalPaisa;
        itemStats.set(key, cur);
      }
    }

    const topItems = Array.from(itemStats.values())
      .sort((a, b) => b.revenuePaisa - a.revenuePaisa)
      .slice(0, 5);

    return { totalSales, totalDiscounts, cashPaid, khataPosted, grossProfit, billCount, topItems };
  }, [filteredSales]);

  async function confirmVoid() {
    if (!voidTarget || voidTyped.trim().toUpperCase() !== 'VOID') return;
    await voidSale(voidTarget.id, voidReason.trim() || undefined);
    setVoidTarget(null);
    setVoidTyped('');
    setVoidReason('');
  }

  return (
    <>
      <Header
        title={t('sales')}
        backTo="/"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="icon-button"
              onClick={() => downloadCsvFile(`khata-sales-${fromDate}-${toDate}.csv`, salesToCsv(filteredSales))}
              aria-label={`${t('export')} CSV`}
              title={`${t('export')} CSV`}
            >
              <Download size={18} aria-hidden="true" />
            </button>
            <Link to="/sales/new" className={buttonVariants({ variant: 'default', size: 'default' })}>
              <Plus size={16} aria-hidden="true" />
              <span>{t('newSale')}</span>
            </Link>
          </div>
        }
      />

      <div className="page-content v3-page-content" style={{ maxWidth: '960px', margin: '0 auto', paddingBottom: '96px', display: 'grid', gap: '14px' }}>
        {/* Date range presets */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['today', t('today')],
              ['yesterday', t('yesterday')],
              ['7d', t('last7Days')],
              ['30d', t('last30Days')],
              ['custom', t('customRange')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`filter-chip ${range === id ? 'filter-chip-active' : ''}`}
              style={{ minHeight: '44px', height: '44px' }}
              onClick={() => setRange(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div className="form-field">
              <label htmlFor="sales-from">{t('fromDate')}</label>
              <input id="sales-from" type="date" className="form-control-input" value={customFrom} onChange={e => setCustomFrom(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="sales-to">{t('toDate')}</label>
              <input id="sales-to" type="date" className="form-control-input" value={customTo} onChange={e => setCustomTo(e.target.value)} />
            </div>
          </div>
        )}

        {/* Search & Status Filters */}
        <div className="tw-grid tw-gap-2">
          <div className="tw-relative">
            <Search size={16} aria-hidden="true" className="tw-absolute tw-start-3 tw-top-1/2 tw--translate-y-1/2 tw-text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('search')}
              aria-label={t('search')}
              className="tw-ps-9"
            />
          </div>
          <div className="tw-flex tw-flex-wrap tw-gap-1.5">
            {(
              [
                ['all', t('allActivity')],
                ['cash', t('methodCash')],
                ['khata', t('navKhata')],
                ['returned', t('returnedBadge')],
                ['voided', t('voidLabel')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`filter-chip ${statusFilter === id ? 'filter-chip-active' : ''}`}
                onClick={() => setStatusFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* KPI Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('salesLabel')}</span>
            <strong className="amount-nowrap" style={{ display: 'block', fontSize: '18px', color: 'var(--color-primary)', marginTop: '2px' }} dir="ltr">
              {formatMoney(summary.totalSales, 'Rs', prefs.numberFormat)}
            </strong>
            <span className="text-xs text-muted" dir="ltr">
              {summary.billCount} {t('billsCountLabel')}
            </span>
          </div>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('grossProfit')}</span>
            <strong className="amount-nowrap" style={{ display: 'block', fontSize: '18px', color: 'var(--color-payable)', marginTop: '2px' }} dir="ltr">
              {formatMoney(summary.grossProfit, 'Rs', prefs.numberFormat)}
            </strong>
          </div>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('cashVsKhata')}</span>
            <div style={{ display: 'grid', gap: '2px', marginTop: '4px', fontSize: '12px' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">{t('methodCash')}</span>
                <strong className="amount-nowrap" dir="ltr">{formatMoney(summary.cashPaid, 'Rs', prefs.numberFormat)}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">{t('navKhata')}</span>
                <strong className="amount-nowrap" style={{ color: 'var(--color-owed)' }} dir="ltr">{formatMoney(summary.khataPosted, 'Rs', prefs.numberFormat)}</strong>
              </div>
            </div>
          </div>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('discountsLabel')}</span>
            <strong className="amount-nowrap" style={{ display: 'block', fontSize: '18px', marginTop: '2px' }} dir="ltr">
              {formatMoney(summary.totalDiscounts, 'Rs', prefs.numberFormat)}
            </strong>
          </div>
        </div>

        {/* Top Selling Items */}
        {summary.topItems.length > 0 && (
          <section className="v3-card" style={{ padding: '14px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <TrendingUp size={16} aria-hidden="true" />
              <span>{t('topSellingItems')}</span>
            </h2>
            <div style={{ display: 'grid', gap: '6px' }}>
              {summary.topItems.map(item => (
                <div key={item.name} className="flex items-center justify-between text-sm gap-2">
                  <span className="truncate">{item.name} ({item.qty})</span>
                  <strong className="amount-nowrap" dir="ltr">{formatMoney(item.revenuePaisa, 'Rs', prefs.numberFormat)}</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Sales List */}
        {filteredSales.length === 0 ? (
          <div className="v3-card text-center" style={{ padding: '28px' }}>
            <p className="text-muted">{t('noSalesInRange')}</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '10px' }}>
            {filteredSales.map((sale, idx) => {
              const profit = computeSaleGrossProfit(sale);
              const saleNum = String(1001 + (filteredSales.length - 1 - idx));
              const customerLabel = sale.customerId
                ? customerNameById.get(sale.customerId) || t('walkInCustomer')
                : t('walkInCustomer');
              const itemPreview = sale.lines
                .slice(0, 2)
                .map(l => l.name)
                .join(', ');
              const itemCountText =
                sale.lines.length === 1
                  ? t('itemSingular')
                  : t('itemPlural', { count: String(sale.lines.length) });
              const timeStr = sale.createdAt
                ? new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : '';

              return (
                <div
                  key={sale.id}
                  className="v3-card"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong style={{ fontSize: '14px', textDecoration: sale.voidedAt ? 'line-through' : 'none', opacity: sale.voidedAt ? 0.65 : 1 }}>
                        {t('saleNumber', { num: saleNum })} · {customerLabel}
                      </strong>
                      <span className="budget-state-badge is-ok" style={{ fontSize: '10px', textTransform: 'uppercase' }}>
                        {sale.paymentMethod}
                      </span>
                      {sale.voidedAt && (
                        <span className="budget-state-badge is-over" style={{ fontSize: '10px' }}>
                          {t('voided')}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted truncate" style={{ marginTop: '3px' }}>
                      {[localDate(sale.date, language), timeStr, itemCountText, itemPreview]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>

                  <div style={{ textAlign: 'end', flexShrink: 0 }}>
                    <strong
                      className="amount-nowrap"
                      style={{ fontSize: '15px', textDecoration: sale.voidedAt ? 'line-through' : 'none' }}
                      dir="ltr"
                    >
                      {formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}
                    </strong>
                    {!sale.voidedAt && (
                      <div className="text-xs amount-nowrap" style={{ color: 'var(--color-muted)' }} dir="ltr">
                        {t('profit')}: {formatMoney(profit, 'Rs', prefs.numberFormat)}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="icon-button"
                    style={{ width: '44px', height: '44px', flexShrink: 0 }}
                    aria-label={t('saleReceipt')}
                    onClick={() => setMenuSale(sale)}
                  >
                    <MoreVertical size={18} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {menuSale && (
        <BottomSheet
          title={t('saleReceipt')}
          onDismiss={() => setMenuSale(null)}
        >
          <div className="stack" style={{ gap: '10px' }}>
            <Link
              to={`/sales/${menuSale.id}/receipt`}
              className={`${buttonVariants({ variant: 'outline' })} tw-justify-start`}
              onClick={() => setMenuSale(null)}
            >
              <Printer size={18} aria-hidden="true" />
              <span>{t('shareReceipt')}</span>
            </Link>
            {!menuSale.voidedAt && (
              <Button
                type="button"
                variant="outline"
                className="tw-justify-start tw-text-destructive"
                onClick={() => {
                  const target = menuSale;
                  setMenuSale(null);
                  setVoidTarget(target);
                }}
              >
                <Ban size={18} aria-hidden="true" />
                <span>{t('voidSale')}</span>
              </Button>
            )}
          </div>
        </BottomSheet>
      )}

      {voidTarget && (
        <Modal
          title={t('voidSale')}
          onDismiss={() => {
            setVoidTarget(null);
            setVoidTyped('');
            setVoidReason('');
          }}
          actions={
            <button
              type="button"
              className="button button-danger"
              disabled={voidTyped.trim().toUpperCase() !== 'VOID'}
              onClick={() => void confirmVoid()}
            >
              {t('voidSale')}
            </button>
          }
        >
          <p style={{ marginBottom: '12px' }}>{t('typeVoidConfirm')}</p>
          <div style={{ display: 'grid', gap: '10px' }}>
            <div className="form-field">
              <label htmlFor="void-confirm-input">VOID</label>
              <input
                id="void-confirm-input"
                className="form-control-input"
                value={voidTyped}
                onChange={e => setVoidTyped(e.target.value)}
                placeholder="VOID"
                dir="ltr"
                autoFocus
              />
            </div>
            <div className="form-field">
              <label htmlFor="void-reason-input">{t('reason')}</label>
              <input
                id="void-reason-input"
                className="form-control-input"
                value={voidReason}
                onChange={e => setVoidReason(e.target.value)}
                placeholder={t('optionalNote')}
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
