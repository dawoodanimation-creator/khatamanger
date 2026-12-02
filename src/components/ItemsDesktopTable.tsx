import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Search,
  Plus,
  Columns3,
  ArrowUpDown,
  Printer,
  Tag,
  Trash2,
  Download,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { formatStockQty, getStockStatus } from '../utils/stock';
import { exportProductsToCsv } from '../utils/productCsv';
import { downloadCsvFile } from '../utils/csvExport';
import { generateUniqueShopBarcode } from '../utils/barcodeLabels';
import { useMediaQuery } from '../utils/useMediaQuery';
import {
  computeVirtualWindow,
  filterAndSortRows,
  nextActiveRowIndex,
  type SortDirection,
} from '../utils/tableUtils';
import { Modal } from './Modal';
import type { Product } from '../models/product';

type ItemSortKey = 'name' | 'category' | 'salePrice' | 'stock';
type ItemColKey = 'barcode' | 'sku' | 'category' | 'costPrice' | 'salePrice' | 'stock';

interface ItemsDesktopTableProps {
  selectedProductId?: string;
  onSelectProduct?: (productId: string) => void;
  initialLowStockOnly?: boolean;
}

const ROW_HEIGHT = 52;

export function ItemsDesktopTable({
  selectedProductId,
  onSelectProduct,
  initialLowStockOnly = false,
}: ItemsDesktopTableProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { ledger, saveProduct, adjustStock, deleteProduct } = useLedger();
  const { prefs } = useUiPrefs();
  const isWideDesktop = useMediaQuery('(min-width: 1280px)');
  const isExtraWide = useMediaQuery('(min-width: 1360px)');

  const searchRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly);
  const [sortBy, setSortBy] = useState<ItemSortKey>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [scrollTop, setScrollTop] = useState(0);
  const [hasHorizOverflow, setHasHorizOverflow] = useState(false);
  const [activeRow, setActiveRow] = useState(-1);
  const [showColMenu, setShowColMenu] = useState(false);
  const [userCols, setUserCols] = useState<Partial<Record<ItemColKey, boolean>>>({});

  const visibleCols = {
    barcode: userCols.barcode ?? isExtraWide,
    sku: userCols.sku ?? false,
    category: userCols.category ?? isWideDesktop,
    costPrice: userCols.costPrice ?? false,
    salePrice: userCols.salePrice ?? true,
    stock: userCols.stock ?? true,
  };

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingCell, setEditingCell] = useState<{
    productId: string;
    field: 'salePrice' | 'stock';
    value: string;
  } | null>(null);

  const [undoInfo, setUndoInfo] = useState<{
    label: string;
    revert: () => Promise<void>;
  } | null>(null);

  // Bulk modals
  const [bulkCatOpen, setBulkCatOpen] = useState(false);
  const [bulkCatValue, setBulkCatValue] = useState('');
  const [bulkStockOpen, setBulkStockOpen] = useState(false);
  const [bulkStockDelta, setBulkStockDelta] = useState('');
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteTyped, setBulkDeleteTyped] = useState('');

  const activeShopId = ledger.activeShopId || ledger.shops?.[0]?.id || 'shop_default';

  const shopProducts = useMemo(
    () =>
      (ledger.products ?? []).filter(
        p => p.shopId === activeShopId || (!p.shopId && activeShopId === 'shop_default')
      ),
    [ledger.products, activeShopId]
  );

  const rows = useMemo(() => {
    const base = lowStockOnly
      ? shopProducts.filter(p => getStockStatus(p) !== 'normal')
      : shopProducts;
    return filterAndSortRows(
      base,
      query,
      (p, q) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode?.toLowerCase().includes(q) ?? false) ||
        (p.sku?.toLowerCase().includes(q) ?? false) ||
        (p.category?.toLowerCase().includes(q) ?? false),
      (a, b) => {
        if (sortBy === 'salePrice') return a.salePricePaisa - b.salePricePaisa;
        if (sortBy === 'stock') return a.stockQty - b.stockQty;
        if (sortBy === 'category') return (a.category || '').localeCompare(b.category || '');
        return a.name.localeCompare(b.name);
      },
      sortDir
    );
  }, [shopProducts, lowStockOnly, query, sortBy, sortDir]);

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
  }, [rows.length, visibleCols.barcode, visibleCols.sku, visibleCols.category, visibleCols.costPrice, visibleCols.salePrice, visibleCols.stock]);

  const viewportHeight = 520;
  const win = computeVirtualWindow(rows.length, scrollTop, viewportHeight, ROW_HEIGHT, 8);
  const visibleSlice = rows.slice(win.startIndex, win.endIndex);

  const allVisibleSelected =
    rows.length > 0 && rows.every(r => selectedIds.has(r.id));

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map(r => r.id)));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSort(key: ItemSortKey) {
    if (sortBy === key) setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(key);
      setSortDir(key === 'salePrice' ? 'desc' : 'asc');
    }
  }

  function openRow(productId: string) {
    if (onSelectProduct) onSelectProduct(productId);
    else navigate(`/items/${productId}`);
  }

  async function commitInlineEdit() {
    if (!editingCell) return;
    const prod = shopProducts.find(p => p.id === editingCell.productId);
    const cell = editingCell;
    setEditingCell(null);
    if (!prod) return;

    const num = parseFloat(cell.value);
    if (isNaN(num)) return;

    if (cell.field === 'salePrice') {
      const nextPaisa = Math.max(0, Math.round(num * 100));
      if (nextPaisa === prod.salePricePaisa) return;
      const prevPaisa = prod.salePricePaisa;
      const ok = await saveProduct({ ...prod, salePricePaisa: nextPaisa });
      if (ok) {
        setUndoInfo({
          label: `${prod.name}: ${t('salePrice')}`,
          revert: async () => {
            await saveProduct({ ...prod, salePricePaisa: prevPaisa });
          },
        });
      }
    } else {
      const delta = num - prod.stockQty;
      if (Math.abs(delta) < 1e-9) return;
      const ok = await adjustStock({
        productId: prod.id,
        shopId: prod.shopId,
        qty: delta,
        reason: 'adjustment',
        note: 'Inline table edit',
        date: new Date().toISOString().slice(0, 10),
      });
      if (ok) {
        setUndoInfo({
          label: `${prod.name}: ${t('stock')}`,
          revert: async () => {
            await adjustStock({
              productId: prod.id,
              shopId: prod.shopId,
              qty: -delta,
              reason: 'adjustment',
              note: 'Undo inline edit',
              date: new Date().toISOString().slice(0, 10),
            });
          },
        });
      }
    }
  }

  async function handlePrintLabels() {
    const selectedProducts = shopProducts.filter(p => selectedIds.has(p.id));
    if (selectedProducts.length === 0) return;

    const extraUsed = new Set<string>();
    for (const p of selectedProducts) {
      if (!p.barcode?.trim()) {
        const code = generateUniqueShopBarcode(shopProducts, activeShopId, extraUsed);
        extraUsed.add(code);
        await saveProduct({ ...p, barcode: code });
      }
    }
    const idsParam = encodeURIComponent(selectedProducts.map(p => p.id).join(','));
    navigate(`/items/labels?ids=${idsParam}`);
  }

  function handleExportSelectedCsv() {
    const selectedProducts = shopProducts.filter(p => selectedIds.has(p.id));
    if (selectedProducts.length === 0) return;
    const csv = exportProductsToCsv(selectedProducts);
    downloadCsvFile(`khata-products-selected-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  async function applyBulkCategory() {
    const clean = bulkCatValue.trim();
    const selectedProducts = shopProducts.filter(p => selectedIds.has(p.id));
    for (const p of selectedProducts) {
      await saveProduct({ ...p, category: clean || undefined });
    }
    setBulkCatOpen(false);
    setBulkCatValue('');
  }

  async function applyBulkStock() {
    const delta = parseFloat(bulkStockDelta);
    if (isNaN(delta) || delta === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const selectedProducts = shopProducts.filter(p => selectedIds.has(p.id));
    for (const p of selectedProducts) {
      await adjustStock({
        productId: p.id,
        shopId: p.shopId,
        qty: delta,
        reason: delta > 0 ? 'purchase' : 'adjustment',
        note: 'Bulk adjustment',
        date: today,
      });
    }
    setBulkStockOpen(false);
    setBulkStockDelta('');
  }

  async function applyBulkDelete() {
    if (bulkDeleteTyped.trim().toUpperCase() !== 'DELETE') return;
    const idsToDelete = Array.from(selectedIds);
    for (const id of idsToDelete) {
      await deleteProduct(id);
    }
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
    setBulkDeleteTyped('');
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
      navigate('/items/new');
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
      openRow(rows[activeRow].id);
    }
  }

  const colCount =
    2 +
    (visibleCols.barcode ? 1 : 0) +
    (visibleCols.sku ? 1 : 0) +
    (visibleCols.category ? 1 : 0) +
    (visibleCols.costPrice ? 1 : 0) +
    (visibleCols.salePrice ? 1 : 0) +
    (visibleCols.stock ? 1 : 0);

  return (
    <div className="desktop-table-shell" onKeyDown={handleContainerKeyDown}>
      {/* Toolbar */}
      <div className="desktop-table-toolbar">
        <div
          className="search-field flex items-center gap-2"
          style={{ marginTop: 0, flex: '1 1 180px', minWidth: '150px', minHeight: '40px', height: '40px' }}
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
            placeholder={t('searchItemsShort')}
            aria-label={t('searchItemsShort')}
          />
        </div>

        <button
          type="button"
          className={`filter-chip ${lowStockOnly ? 'filter-chip-active' : ''}`}
          onClick={() => setLowStockOnly(v => !v)}
          style={{ minHeight: '36px', height: '36px', padding: '0 12px' }}
        >
          <span>{t('lowStock')}</span>
        </button>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="button button-secondary desktop-compact-btn"
            onClick={() => setShowColMenu(v => !v)}
            aria-expanded={showColMenu}
          >
            <Columns3 size={16} aria-hidden="true" />
            <span>{t('columns')}</span>
          </button>
          {showColMenu && (
            <div className="desktop-popover" role="menu">
              {(
                [
                  ['barcode', t('barcode')],
                  ['sku', t('sku')],
                  ['category', t('category')],
                  ['costPrice', t('costPrice')],
                  ['salePrice', t('salePrice')],
                  ['stock', t('stock')],
                ] as const
              ).map(([col, label]) => (
                <label key={col} className="desktop-popover-item">
                  <input
                    type="checkbox"
                    checked={visibleCols[col]}
                    onChange={e => setUserCols(prev => ({ ...prev, [col]: e.target.checked }))}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <Link to="/items/new" className="button button-primary desktop-compact-btn">
          <Plus size={16} aria-hidden="true" />
          <span>{t('addItem')}</span>
        </Link>
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.size > 0 && (
        <div className="desktop-bulk-bar" role="region" aria-label={t('bulkActions')}>
          <strong>
            {selectedIds.size} {t('selected')}
          </strong>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="button button-primary desktop-compact-btn" onClick={() => void handlePrintLabels()}>
              <Printer size={15} aria-hidden="true" />
              <span>{t('printLabels')}</span>
            </button>
            <button type="button" className="button button-secondary desktop-compact-btn" onClick={() => setBulkCatOpen(true)}>
              <Tag size={15} aria-hidden="true" />
              <span>{t('changeCategory')}</span>
            </button>
            <button type="button" className="button button-secondary desktop-compact-btn" onClick={() => setBulkStockOpen(true)}>
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>{t('adjustStock')}</span>
            </button>
            <button type="button" className="button button-secondary desktop-compact-btn" onClick={handleExportSelectedCsv}>
              <Download size={15} aria-hidden="true" />
              <span>{t('export')} CSV</span>
            </button>
            <button
              type="button"
              className="button button-secondary desktop-compact-btn"
              style={{ color: 'var(--color-owed)' }}
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>{t('delete')}</span>
            </button>
          </div>
        </div>
      )}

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
        aria-label={t('items')}
      >
        <table className="desktop-data-table">
          <thead>
            <tr>
              <th style={{ width: '34px' }}>
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  aria-label={t('selectAll')}
                />
              </th>
              <th className="col-flex-name">
                <button type="button" className="desktop-sort-btn" onClick={() => toggleSort('name')}>
                  <span>{t('productName')}</span>
                  <ArrowUpDown size={13} aria-hidden="true" />
                </button>
              </th>
              {visibleCols.barcode && <th className="col-compact">{t('barcode')}</th>}
              {visibleCols.sku && <th className="col-compact">{t('sku')}</th>}
              {visibleCols.category && (
                <th className="col-compact">
                  <button type="button" className="desktop-sort-btn" onClick={() => toggleSort('category')}>
                    <span>{t('category')}</span>
                    <ArrowUpDown size={13} aria-hidden="true" />
                  </button>
                </th>
              )}
              {visibleCols.costPrice && (
                <th className="col-compact-end" style={{ textAlign: 'end' }}>
                  {t('costPrice')}
                </th>
              )}
              {visibleCols.salePrice && (
                <th className="col-compact-end" style={{ textAlign: 'end' }}>
                  <button
                    type="button"
                    className="desktop-sort-btn"
                    style={{ marginInlineStart: 'auto' }}
                    onClick={() => toggleSort('salePrice')}
                  >
                    <span>{t('salePrice')}</span>
                    <ArrowUpDown size={13} aria-hidden="true" />
                  </button>
                </th>
              )}
              {visibleCols.stock && (
                <th className="col-compact-end" style={{ textAlign: 'end' }}>
                  <button
                    type="button"
                    className="desktop-sort-btn"
                    style={{ marginInlineStart: 'auto' }}
                    onClick={() => toggleSort('stock')}
                  >
                    <span>{t('stock')}</span>
                    <ArrowUpDown size={13} aria-hidden="true" />
                  </button>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {win.offsetTop > 0 && (
              <tr aria-hidden="true" style={{ height: `${win.offsetTop}px` }}>
                <td colSpan={colCount} style={{ padding: 0, border: 0 }} />
              </tr>
            )}
            {visibleSlice.map((p: Product, idx: number) => {
              const absIdx = win.startIndex + idx;
              const isSelected = selectedProductId === p.id;
              const isFocused = activeRow === absIdx;
              const isEditingPrice =
                editingCell?.productId === p.id && editingCell.field === 'salePrice';
              const isEditingStock =
                editingCell?.productId === p.id && editingCell.field === 'stock';

              return (
                <tr
                  key={p.id}
                  data-row-index={absIdx}
                  className={`desktop-table-row ${isSelected ? 'is-selected' : ''} ${isFocused ? 'is-focused' : ''}`}
                  style={{ height: `${ROW_HEIGHT}px` }}
                  onClick={() => {
                    setActiveRow(absIdx);
                    openRow(p.id);
                  }}
                >
                  <td style={{ width: '34px' }} onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(p.id)}
                      onChange={() => toggleSelectOne(p.id)}
                      aria-label={p.name}
                    />
                  </td>
                  <td className="col-flex-name">
                    <strong className="desktop-cell-primary">{p.name}</strong>
                  </td>
                  {visibleCols.barcode && (
                    <td dir="ltr" className="text-muted text-xs col-compact">
                      {p.barcode || '—'}
                    </td>
                  )}
                  {visibleCols.sku && (
                    <td dir="ltr" className="text-muted text-xs col-compact">
                      {p.sku || '—'}
                    </td>
                  )}
                  {visibleCols.category && (
                    <td className="text-muted col-compact">{p.category || '—'}</td>
                  )}
                  {visibleCols.costPrice && (
                    <td className="col-compact-end" style={{ textAlign: 'end' }} dir="ltr">
                      <span className="text-muted">
                        {formatMoney(p.costPricePaisa, 'Rs', prefs.numberFormat)}
                      </span>
                    </td>
                  )}
                  {visibleCols.salePrice && (
                    <td className="col-compact-end" style={{ textAlign: 'end' }} dir="ltr" onClick={e => e.stopPropagation()}>
                      {isEditingPrice ? (
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="desktop-inline-input"
                          value={editingCell.value}
                          autoFocus
                          onChange={e =>
                            setEditingCell(prev => (prev ? { ...prev, value: e.target.value } : null))
                          }
                          onBlur={() => void commitInlineEdit()}
                          onKeyDown={e => {
                            if (e.key === 'Enter') void commitInlineEdit();
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          className="desktop-inline-trigger"
                          title={t('clickToEdit')}
                          onClick={() =>
                            setEditingCell({
                              productId: p.id,
                              field: 'salePrice',
                              value: (p.salePricePaisa / 100).toFixed(2),
                            })
                          }
                        >
                          {formatMoney(p.salePricePaisa, 'Rs', prefs.numberFormat)}
                        </button>
                      )}
                    </td>
                  )}
                  {visibleCols.stock && (
                    <td className="col-compact-end" style={{ textAlign: 'end' }} onClick={e => e.stopPropagation()}>
                      {isEditingStock ? (
                        <input
                          type="number"
                          step="any"
                          className="desktop-inline-input"
                          value={editingCell.value}
                          autoFocus
                          onChange={e =>
                            setEditingCell(prev => (prev ? { ...prev, value: e.target.value } : null))
                          }
                          onBlur={() => void commitInlineEdit()}
                          onKeyDown={e => {
                            if (e.key === 'Enter') void commitInlineEdit();
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          className="desktop-stock-pill"
                          data-status={getStockStatus(p)}
                          title={t('clickToEdit')}
                          onClick={() =>
                            setEditingCell({
                              productId: p.id,
                              field: 'stock',
                              value: String(p.stockQty),
                            })
                          }
                        >
                          {formatStockQty(p.stockQty, p.unit)}
                        </button>
                      )}
                    </td>
                  )}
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
            {t('noProductsFound')}
          </div>
        )}
      </div>

      <div className="desktop-table-footer">
        <span>
          {rows.length} {t('products')}
        </span>
        <span className="text-muted text-xs">{t('keyboardNavHint')}</span>
      </div>

      {/* Undo toast */}
      {undoInfo && (
        <div className="undo-snackbar" role="status">
          <span>
            {t('updated')}: {undoInfo.label}
          </span>
          <button
            type="button"
            className="undo-snackbar-btn"
            onClick={async () => {
              const fn = undoInfo.revert;
              setUndoInfo(null);
              await fn();
            }}
          >
            <RotateCcw size={14} aria-hidden="true" /> {t('undo')}
          </button>
        </div>
      )}

      {/* Bulk Change Category Modal */}
      {bulkCatOpen && (
        <Modal
          title={t('changeCategory')}
          onDismiss={() => setBulkCatOpen(false)}
          actions={
            <button type="button" className="button button-primary" onClick={() => void applyBulkCategory()}>
              {t('save')}
            </button>
          }
        >
          <div className="form-field">
            <label htmlFor="bulk-cat-input">{t('category')}</label>
            <input
              id="bulk-cat-input"
              className="form-control-input"
              value={bulkCatValue}
              onChange={e => setBulkCatValue(e.target.value)}
              placeholder="e.g. Grocery"
              autoFocus
            />
          </div>
        </Modal>
      )}

      {/* Bulk Adjust Stock Modal */}
      {bulkStockOpen && (
        <Modal
          title={t('adjustStock')}
          onDismiss={() => setBulkStockOpen(false)}
          actions={
            <button type="button" className="button button-primary" onClick={() => void applyBulkStock()}>
              {t('confirm')}
            </button>
          }
        >
          <div className="form-field">
            <label htmlFor="bulk-stock-delta">{t('stockDeltaPrompt')}</label>
            <input
              id="bulk-stock-delta"
              type="number"
              step="any"
              className="form-control-input"
              value={bulkStockDelta}
              onChange={e => setBulkStockDelta(e.target.value)}
              placeholder="e.g. 10 or -2"
              dir="ltr"
              autoFocus
            />
          </div>
        </Modal>
      )}

      {/* Bulk Delete Typed Confirmation Modal */}
      {bulkDeleteOpen && (
        <Modal
          title={t('delete')}
          onDismiss={() => {
            setBulkDeleteOpen(false);
            setBulkDeleteTyped('');
          }}
          actions={
            <button
              type="button"
              className="button button-danger"
              disabled={bulkDeleteTyped.trim().toUpperCase() !== 'DELETE'}
              onClick={() => void applyBulkDelete()}
            >
              {t('delete')} ({selectedIds.size})
            </button>
          }
        >
          <p style={{ marginBottom: '12px' }}>
            {t('typeDeleteConfirm', { count: String(selectedIds.size) })}
          </p>
          <div className="form-field">
            <label htmlFor="bulk-delete-confirm">DELETE</label>
            <input
              id="bulk-delete-confirm"
              className="form-control-input"
              value={bulkDeleteTyped}
              onChange={e => setBulkDeleteTyped(e.target.value)}
              placeholder="DELETE"
              dir="ltr"
              autoFocus
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
