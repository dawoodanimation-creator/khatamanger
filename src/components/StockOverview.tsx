import { useMemo } from 'react';
import { Link } from 'react-router';
import { PackagePlus, ChevronRight } from 'lucide-react';
import type { Product } from '../models/product';
import { Badge } from './ui/badge';
import { buttonVariants } from './ui/button';
import { useI18n } from '../i18n';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { formatStockQty, getStockStatus } from '../utils/stock';
import { expiryStatus } from '../utils/expiry';
import { todayISO } from '../utils/dates';

interface Props {
  products: Product[];
  hidden?: boolean;
  /** how many restock rows to show */
  limit?: number;
}

/**
 * Stock snapshot for Home: total stock value, healthy / low / out split, and a
 * "restock now" list where each row opens Stock Entry (Stock In) with the item
 * already added. Everything is derived from ledger.products (stock is derived
 * from movements), no extra state.
 */
export function StockOverview({ products, hidden = false, limit = 4 }: Props) {
  const { language } = useI18n();
  const { prefs } = useUiPrefs();
  const isUr = language === 'ur';

  const data = useMemo(() => {
    let valuePaisa = 0;
    let ok = 0;
    let low = 0;
    let out = 0;
    const needs: Array<{ p: Product; status: 'low' | 'out' }> = [];
    for (const p of products) {
      const qty = Math.max(0, p.stockQty ?? 0);
      valuePaisa += Math.round(qty * (p.costPricePaisa ?? 0));
      const s = getStockStatus(p);
      if (s === 'out') {
        out += 1;
        needs.push({ p, status: 'out' });
      } else if (s === 'low') {
        low += 1;
        needs.push({ p, status: 'low' });
      } else ok += 1;
    }
    // out of stock first, then lowest ratio of stock to threshold
    needs.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'out' ? -1 : 1;
      const ra = (a.p.stockQty ?? 0) / Math.max(1, a.p.lowStockLevel ?? 5);
      const rb = (b.p.stockQty ?? 0) / Math.max(1, b.p.lowStockLevel ?? 5);
      return ra - rb;
    });
    const today = todayISO();
    const expiring = products
      .map(p => ({ p, st: expiryStatus(p, today) }))
      .filter((x): x is { p: Product; st: 'expired' | 'soon' } => x.st !== null)
      .sort((a, b) => (a.p.expiryDate ?? '').localeCompare(b.p.expiryDate ?? ''));
    return { valuePaisa, ok, low, out, total: products.length, needs, expiring };
  }, [products]);

  if (data.total === 0) return null;

  const pct = (n: number) => (data.total ? (n / data.total) * 100 : 0);
  const mask = (s: string) => (hidden ? '••••' : s);

  return (
    <section
      className="tw-mb-3 tw-rounded-2xl tw-border tw-border-border tw-bg-card tw-p-3 tw-shadow-xs"
      aria-label={isUr ? 'اسٹاک کی صورتحال' : 'Stock overview'}
    >
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
        <div className="tw-min-w-0">
          <div className="tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wide tw-text-muted-foreground">
            {isUr ? 'اسٹاک کی مالیت' : 'Stock value'}
          </div>
          <div className="tw-text-xl tw-font-bold tw-tabular-nums" dir="ltr">
            {mask(formatMoney(data.valuePaisa, 'Rs', prefs.numberFormat))}
          </div>
        </div>
        <Link
          to="/stock/entry?type=in"
          className={`${buttonVariants({ variant: 'default', size: 'default' })} tw-shrink-0`}
        >
          <PackagePlus size={16} aria-hidden="true" />
          <span>{isUr ? 'اسٹاک شامل کریں' : 'Add stock'}</span>
        </Link>
      </div>

      {/* health bar: healthy / low / out */}
      <div
        className="tw-mt-3 tw-flex tw-h-2.5 tw-w-full tw-overflow-hidden tw-rounded-full tw-bg-muted"
        role="img"
        aria-label={`${data.ok} ${isUr ? 'ٹھیک' : 'healthy'}, ${data.low} ${isUr ? 'کم' : 'low'}, ${data.out} ${
          isUr ? 'ختم' : 'out of stock'
        }`}
      >
        <span className="tw-bg-primary" style={{ width: `${pct(data.ok)}%` }} />
        <span className="tw-bg-warning" style={{ width: `${pct(data.low)}%` }} />
        <span className="tw-bg-destructive" style={{ width: `${pct(data.out)}%` }} />
      </div>
      <div className="tw-mt-2 tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-text-xs tw-text-muted-foreground">
        <span className="tw-inline-flex tw-items-center tw-gap-1.5">
          <i className="tw-inline-block tw-h-2 tw-w-2 tw-rounded-full tw-bg-primary" aria-hidden="true" />
          {isUr ? 'ٹھیک' : 'Healthy'} <b className="tw-text-foreground tw-tabular-nums">{data.ok}</b>
        </span>
        <span className="tw-inline-flex tw-items-center tw-gap-1.5">
          <i className="tw-inline-block tw-h-2 tw-w-2 tw-rounded-full tw-bg-warning" aria-hidden="true" />
          {isUr ? 'کم' : 'Low'} <b className="tw-text-foreground tw-tabular-nums">{data.low}</b>
        </span>
        <span className="tw-inline-flex tw-items-center tw-gap-1.5">
          <i className="tw-inline-block tw-h-2 tw-w-2 tw-rounded-full tw-bg-destructive" aria-hidden="true" />
          {isUr ? 'ختم' : 'Out'} <b className="tw-text-foreground tw-tabular-nums">{data.out}</b>
        </span>
      </div>

      {data.expiring.length > 0 && (
        <div className="tw-mt-3 tw-border-t tw-border-border tw-pt-2">
          <div className="tw-mb-1 tw-text-xs tw-font-semibold tw-text-muted-foreground">
            {isUr ? 'میعاد ختم / جلد ختم' : 'Expired / expiring soon'}
          </div>
          <ul className="tw-m-0 tw-list-none tw-p-0">
            {data.expiring.slice(0, 3).map(({ p, st }) => (
              <li key={p.id}>
                <Link
                  to={`/items/${p.id}`}
                  className="tw-flex tw-min-h-[48px] tw-items-center tw-gap-2 tw-rounded-lg tw-text-inherit tw-no-underline hover:tw-bg-muted"
                >
                  <span className="tw-min-w-0 tw-flex-1">
                    <span className="tw-block tw-truncate tw-text-sm tw-font-medium">{p.name}</span>
                    <span className="tw-block tw-text-xs tw-text-muted-foreground" dir="ltr">
                      {formatStockQty(Math.max(0, p.stockQty ?? 0), p.unit)} · {p.expiryDate}
                    </span>
                  </span>
                  <Badge variant={st === 'expired' ? 'destructive' : 'secondary'} className="tw-shrink-0">
                    {st === 'expired' ? (isUr ? 'ختم' : 'Expired') : isUr ? 'جلد' : 'Soon'}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
          {data.expiring.length > 3 && (
            <Link to="/items?filter=expiring" className="tw-mt-1 tw-flex tw-min-h-[44px] tw-items-center tw-text-xs tw-font-semibold tw-text-primary tw-no-underline">
              {isUr ? `سب ${data.expiring.length} دیکھیں` : `View all ${data.expiring.length}`}
            </Link>
          )}
        </div>
      )}

      {data.needs.length > 0 && (
        <div className="tw-mt-3 tw-border-t tw-border-border tw-pt-2">
          <div className="tw-mb-1 tw-text-xs tw-font-semibold tw-text-muted-foreground">
            {isUr ? 'ابھی منگوائیں' : 'Restock now'}
          </div>
          <ul className="tw-m-0 tw-list-none tw-p-0">
            {data.needs.slice(0, limit).map(({ p, status }) => (
              <li key={p.id}>
                <Link
                  to={`/stock/entry?product=${encodeURIComponent(p.id)}&type=in`}
                  className="tw-flex tw-min-h-[48px] tw-items-center tw-gap-2 tw-rounded-lg tw-text-inherit tw-no-underline hover:tw-bg-muted"
                  aria-label={`${isUr ? 'اسٹاک شامل کریں' : 'Add stock'}: ${p.name}`}
                >
                  <span className="tw-min-w-0 tw-flex-1">
                    <span className="tw-block tw-truncate tw-text-sm tw-font-medium">{p.name}</span>
                    <span className="tw-block tw-text-xs tw-text-muted-foreground" dir="ltr">
                      {formatStockQty(Math.max(0, p.stockQty ?? 0), p.unit)} · {isUr ? 'حد' : 'min'}{' '}
                      {p.lowStockLevel ?? 5}
                    </span>
                  </span>
                  <Badge variant={status === 'out' ? 'destructive' : 'secondary'} className="tw-shrink-0">
                    {status === 'out' ? (isUr ? 'ختم' : 'Out') : isUr ? 'کم' : 'Low'}
                  </Badge>
                  <ChevronRight size={16} className="tw-shrink-0 tw-text-muted-foreground rtl:tw-rotate-180" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {data.needs.length > limit && (
            <Link
              to="/items?filter=low_stock"
              className="tw-mt-1 tw-flex tw-min-h-[44px] tw-items-center tw-text-xs tw-font-semibold tw-text-primary tw-no-underline"
            >
              {isUr ? `باقی ${data.needs.length - limit} دیکھیں` : `View all ${data.needs.length}`}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
