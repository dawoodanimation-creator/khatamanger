import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Search, Plus, Columns3, ArrowUpDown, AlertCircle } from 'lucide-react';
import { Button, buttonVariants } from './ui/button';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { ledgerIndex } from '../utils/balance';
import { calculateCustomerOverdue } from '../utils/overdue';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop, getShopCustomers, getShopTransactions } from '../utils/shops';
import { customerPath } from '../utils/routes';
import { useMediaQuery } from '../utils/useMediaQuery';
import {
  computeVirtualWindow,
  filterAndSortRows,
  nextActiveRowIndex,
  type SortDirection,
} from '../utils/tableUtils';

type CustomerSortKey = 'name' | 'balance' | 'phone' | 'category';
type CustomerColKey = 'phone' | 'category' | 'overdue';

interface CustomersDesktopTableProps {
  selectedCustomerId?: string;
  onSelectCustomer?: (customerId: string) => void;
}

const ROW_HEIGHT = 52;

export function CustomersDesktopTable({
  selectedCustomerId,
  onSelectCustomer,
}: CustomersDesktopTableProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { ledger } = useLedger();
  const { prefs } = useUiPrefs();
  const isWideDesktop = useMediaQuery('(min-width: 1280px)');

  const searchRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<CustomerSortKey>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [scrollTop, setScrollTop] = useState(0);
  const [hasHorizOverflow, setHasHorizOverflow] = useState(false);
  const [activeRow, setActiveRow] = useState(-1);
  const [showColMenu, setShowColMenu] = useState(false);
  const [userCols, setUserCols] = useState<Partial<Record<CustomerColKey, boolean>>>({});

  const visibleCols = {
    phone: userCols.phone ?? true,
    category: userCols.category ?? isWideDesktop,
    overdue: userCols.overdue ?? isWideDesktop,
  };

  const activeShop = getActiveShop(ledger);
  const shopCustomers = useMemo(
    () => getShopCustomers(ledger, activeShop.id),
    [ledger, activeShop.id]
  );
  const shopTransactions = useMemo(
    () => getShopTransactions(ledger, activeShop.id),
    [ledger, activeShop.id]
  );

  const enriched = useMemo(() => {
    const idx = ledgerIndex({
      ...ledger,
      customers: shopCustomers,
      transactions: shopTransactions,
    });
    const txByCust = new Map<string, typeof shopTransactions>();
    for (const tx of shopTransactions) {
      const list = txByCust.get(tx.customerId);
      if (list) list.push(tx);
      else txByCust.set(tx.customerId, [tx]);
    }
    return shopCustomers.map(c => {
      const balance = idx.balances.get(c.id) ?? 0;
      const ov = calculateCustomerOverdue(txByCust.get(c.id) ?? []);
      return {
        customer: c,
        balance,
        isOverdue: ov.isOverdue,
      };
    });
  }, [ledger, shopCustomers, shopTransactions]);

  const rows = useMemo(() => {
    return filterAndSortRows(
      enriched,
      query,
      (row, q) =>
        row.customer.name.toLowerCase().includes(q) ||
        row.customer.phone.toLowerCase().includes(q) ||
        (row.customer.category?.toLowerCase().includes(q) ?? false),
      (a, b) => {
        if (sortBy === 'balance') return a.balance - b.balance;
        if (sortBy === 'phone') return a.customer.phone.localeCompare(b.customer.phone);
        if (sortBy === 'category')
          return (a.customer.category || '').localeCompare(b.customer.category || '');
        return a.customer.name.localeCompare(b.customer.name);
      },
      sortDir
    );
  }, [enriched, query, sortBy, sortDir]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => setHasHorizOverflow(el.scrollWidth > el.clientWidth + 2);
    check();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(check);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [rows.length, visibleCols.phone, visibleCols.category, visibleCols.overdue]);

  const viewportHeight = 520;
  const win = computeVirtualWindow(rows.length, scrollTop, viewportHeight, ROW_HEIGHT, 8);
  const visibleSlice = rows.slice(win.startIndex, win.endIndex);

  function toggleSort(key: CustomerSortKey) {
    if (sortBy === key) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'balance' ? 'desc' : 'asc');
    }
  }

  function openRow(customerId: string) {
    if (onSelectCustomer) onSelectCustomer(customerId);
    else navigate(customerPath(customerId));
  }

  function handleContainerKeyDown(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    const isInput =
      target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';

    if (e.key === '/' && !isInput) {
      e.preventDefault();
      searchRef.current?.focus();
      return;
    }
    if ((e.key === 'n' || e.key === 'N') && !isInput) {
      e.preventDefault();
      navigate('/customers/new');
      return;
    }
    if (isInput && target === searchRef.current && e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveRow(0);
      scrollRef.current?.focus();
      return;
    }
    if (!isInput && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      const next = nextActiveRowIndex(activeRow, rows.length, e.key);
      setActiveRow(next);
      if (scrollRef.current && next >= 0) {
        const top = next * ROW_HEIGHT;
        if (top < scrollRef.current.scrollTop) scrollRef.current.scrollTop = top;
        else if (top + ROW_HEIGHT > scrollRef.current.scrollTop + viewportHeight) {
          scrollRef.current.scrollTop = top + ROW_HEIGHT - viewportHeight;
        }
      }
      return;
    }
    if (!isInput && e.key === 'Enter' && activeRow >= 0 && rows[activeRow]) {
      e.preventDefault();
      openRow(rows[activeRow].customer.id);
    }
  }

  const colCount =
    2 +
    (visibleCols.phone ? 1 : 0) +
    (visibleCols.category ? 1 : 0) +
    (visibleCols.overdue ? 1 : 0);

  return (
    <div className="desktop-table-shell" onKeyDown={handleContainerKeyDown}>
      {/* Toolbar */}
      <div className="desktop-table-toolbar">
        <div
          className="search-field flex items-center gap-2"
          style={{ marginTop: 0, flex: '1 1 180px', minWidth: '160px', minHeight: '40px', height: '40px' }}
        >
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setActiveRow(-1);
            }}
            placeholder={t('searchCustomersShort')}
            aria-label={t('searchCustomersShort')}
          />
        </div>

        <div style={{ position: 'relative' }}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowColMenu(v => !v)}
            aria-expanded={showColMenu}
          >
            <Columns3 size={16} aria-hidden="true" />
            <span>{t('columns')}</span>
          </Button>
          {showColMenu && (
            <div className="desktop-popover" role="menu">
              {(['phone', 'category', 'overdue'] as const).map(col => (
                <label key={col} className="desktop-popover-item">
                  <input
                    type="checkbox"
                    checked={visibleCols[col]}
                    onChange={e => setUserCols(prev => ({ ...prev, [col]: e.target.checked }))}
                  />
                  <span>{col === 'phone' ? t('phone') : col === 'category' ? t('category') : t('filterOverdue')}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <Link to="/customers/new" className={buttonVariants({ variant: 'default', size: 'sm' })}>
          <Plus size={16} aria-hidden="true" />
          <span>{t('addCustomer')}</span>
        </Link>
      </div>

      {/* Virtualized Table */}
      <div
        ref={scrollRef}
        tabIndex={0}
        className={`desktop-table-scroll ${hasHorizOverflow ? 'has-horiz-scroll' : ''}`}
        style={{ maxHeight: `${viewportHeight}px` }}
        onScroll={e => {
          setScrollTop(e.currentTarget.scrollTop);
          setHasHorizOverflow(e.currentTarget.scrollWidth > e.currentTarget.clientWidth + 2);
        }}
        aria-label={t('customers')}
      >
        <table className="desktop-data-table">
          <thead>
            <tr>
              <th className="col-flex-name">
                <button type="button" className="desktop-sort-btn" onClick={() => toggleSort('name')}>
                  <span>{t('name')}</span>
                  <ArrowUpDown size={13} aria-hidden="true" />
                </button>
              </th>
              {visibleCols.phone && (
                <th className="col-compact">
                  <button type="button" className="desktop-sort-btn" onClick={() => toggleSort('phone')}>
                    <span>{t('phone')}</span>
                    <ArrowUpDown size={13} aria-hidden="true" />
                  </button>
                </th>
              )}
              {visibleCols.category && (
                <th className="col-compact">
                  <button type="button" className="desktop-sort-btn" onClick={() => toggleSort('category')}>
                    <span>{t('category')}</span>
                    <ArrowUpDown size={13} aria-hidden="true" />
                  </button>
                </th>
              )}
              {visibleCols.overdue && <th className="col-compact">{t('statusLabel')}</th>}
              <th className="col-compact-end" style={{ textAlign: 'end' }}>
                <button
                  type="button"
                  className="desktop-sort-btn"
                  style={{ marginInlineStart: 'auto' }}
                  onClick={() => toggleSort('balance')}
                >
                  <span>{t('balanceLabel')}</span>
                  <ArrowUpDown size={13} aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {win.offsetTop > 0 && (
              <tr aria-hidden="true" style={{ height: `${win.offsetTop}px` }}>
                <td colSpan={colCount} style={{ padding: 0, border: 0 }} />
              </tr>
            )}
            {visibleSlice.map((row, idx) => {
              const absIdx = win.startIndex + idx;
              const isSelected = selectedCustomerId === row.customer.id;
              const isFocused = activeRow === absIdx;
              return (
                <tr
                  key={row.customer.id}
                  data-row-index={absIdx}
                  className={`desktop-table-row ${isSelected ? 'is-selected' : ''} ${isFocused ? 'is-focused' : ''}`}
                  style={{ height: `${ROW_HEIGHT}px` }}
                  onClick={() => {
                    setActiveRow(absIdx);
                    openRow(row.customer.id);
                  }}
                >
                  <td className="col-flex-name">
                    <strong className="desktop-cell-primary">{row.customer.name}</strong>
                  </td>
                  {visibleCols.phone && (
                    <td dir="ltr" className="text-muted col-compact">
                      {row.customer.phone}
                    </td>
                  )}
                  {visibleCols.category && (
                    <td className="text-muted col-compact">{row.customer.category || '—'}</td>
                  )}
                  {visibleCols.overdue && (
                    <td className="col-compact">
                      {row.isOverdue ? (
                        <span className="desktop-stock-pill" data-status="out">
                          <AlertCircle size={12} aria-hidden="true" /> {t('filterOverdue')}
                        </span>
                      ) : (
                        <span className="text-muted text-xs">—</span>
                      )}
                    </td>
                  )}
                  <td className="col-compact-end" style={{ textAlign: 'end', fontWeight: 700 }} dir="ltr">
                    <span
                      style={{
                        color:
                          row.balance > 0
                            ? 'var(--color-owed)'
                            : row.balance < 0
                            ? 'var(--color-payable)'
                            : 'var(--color-muted)',
                      }}
                    >
                      {ledger.settings.hideBalances
                        ? '••••'
                        : formatMoney(Math.abs(row.balance), 'Rs', prefs.numberFormat)}
                    </span>
                  </td>
                </tr>
              );
            })}
            {win.totalHeight - (win.offsetTop + visibleSlice.length * ROW_HEIGHT) > 0 && (
              <tr
                aria-hidden="true"
                style={{
                  height: `${Math.max(0, win.totalHeight - (win.offsetTop + visibleSlice.length * ROW_HEIGHT))}px`,
                }}
              >
                <td colSpan={colCount} style={{ padding: 0, border: 0 }} />
              </tr>
            )}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="text-center text-muted" style={{ padding: '32px' }}>
            {t('emptyCustomers')}
          </div>
        )}
      </div>

      <div className="desktop-table-footer">
        <span>
          {rows.length} {t('customers')}
        </span>
        <span className="text-muted text-xs">{t('keyboardNavHint')}</span>
      </div>
    </div>
  );
}
