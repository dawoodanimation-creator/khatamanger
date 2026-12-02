import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Plus, Download, Printer, Ban, TrendingUp } from 'lucide-react';
import { Header } from '../components/Header';
import { Modal } from '../components/Modal';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop } from '../utils/shops';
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
  const [voidTyped, setVoidTyped] = useState('');
  const [voidReason, setVoidReason] = useState('');

  const activeShop = getActiveShop(ledger);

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
    return (ledger.sales ?? [])
      .filter(s => (s.shopId === activeShop.id || (!s.shopId && activeShop.id === 'shop_default')) && !s.deletedAt)
      .filter(s => s.date >= fromDate && s.date <= toDate)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [ledger.sales, activeShop.id, fromDate, toDate]);

  const summary = useMemo(() => {
    let totalSales = 0;
    let totalDiscounts = 0;
    let cashPaid = 0;
    let khataPosted = 0;
    let grossProfit = 0;
    const itemStats = new Map<string, { name: string; qty: number; revenuePaisa: number }>();

    for (const s of filteredSales) {
      if (s.voidedAt) continue;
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

    return { totalSales, totalDiscounts, cashPaid, khataPosted, grossProfit, topItems };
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
            <Link to="/sales/new" className="button button-primary desktop-compact-btn" style={{ width: 'auto', padding: '0 14px', minHeight: '40px' }}>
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
              style={{ minHeight: '40px', height: '40px' }}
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

        {/* KPI Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('salesLabel')}</span>
            <strong style={{ display: 'block', fontSize: '18px', color: 'var(--color-primary)' }} dir="ltr">
              {formatMoney(summary.totalSales, 'Rs', prefs.numberFormat)}
            </strong>
          </div>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('grossProfit')}</span>
            <strong style={{ display: 'block', fontSize: '18px', color: 'var(--color-payable)' }} dir="ltr">
              {formatMoney(summary.grossProfit, 'Rs', prefs.numberFormat)}
            </strong>
          </div>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('cashVsKhata')}</span>
            <strong style={{ display: 'block', fontSize: '13px' }} dir="ltr">
              {formatMoney(summary.cashPaid, 'Rs', prefs.numberFormat)} / {formatMoney(summary.khataPosted, 'Rs', prefs.numberFormat)}
            </strong>
          </div>
          <div className="v3-card" style={{ padding: '14px' }}>
            <span className="text-xs text-muted">{t('discountsLabel')}</span>
            <strong style={{ display: 'block', fontSize: '18px' }} dir="ltr">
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
                <div key={item.name} className="flex items-center justify-between text-sm">
                  <span>{item.name} ({item.qty})</span>
                  <strong dir="ltr">{formatMoney(item.revenuePaisa, 'Rs', prefs.numberFormat)}</strong>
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
            {filteredSales.map(sale => {
              const profit = computeSaleGrossProfit(sale);
              return (
                <div key={sale.id} className="v3-card" style={{ padding: '14px', display: 'grid', gap: '8px', opacity: sale.voidedAt ? 0.65 : 1 }}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <strong style={{ fontSize: '15px' }}>
                        {localDate(sale.date, language)} · #{sale.id.slice(-6)}
                      </strong>
                      <div className="text-xs text-muted">
                        {sale.lines.length} {t('items')} · {sale.paymentMethod.toUpperCase()}
                        {sale.voidedAt && ` · ${t('voided')}`}
                      </div>
                    </div>
                    <div style={{ textAlign: 'end' }}>
                      <strong style={{ fontSize: '16px' }} dir="ltr">
                        {formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}
                      </strong>
                      {!sale.voidedAt && (
                        <div className="text-xs" style={{ color: 'var(--color-payable)' }} dir="ltr">
                          {t('profit')}: {formatMoney(profit, 'Rs', prefs.numberFormat)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link to={`/sales/${sale.id}/receipt`} className="button button-secondary desktop-compact-btn">
                      <Printer size={14} aria-hidden="true" />
                      <span>{t('shareReceipt')}</span>
                    </Link>
                    {!sale.voidedAt && (
                      <button
                        type="button"
                        className="button button-secondary desktop-compact-btn"
                        style={{ color: 'var(--color-owed)' }}
                        onClick={() => setVoidTarget(sale)}
                      >
                        <Ban size={14} aria-hidden="true" />
                        <span>{t('voidSale')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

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
