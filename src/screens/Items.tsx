import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, buttonVariants } from '../components/ui/button';
import { FilterChip } from '../components/ui/filter-chip';
import {
  Package,
  Search,
  ScanBarcode,
  Plus,
  AlertTriangle,
  ChevronRight,
  ArrowUpDown,
  ShoppingCart,
} from 'lucide-react';
import { useLedger } from '../state/LedgerContext';
import { useI18n } from '../i18n';
import { getStockStatus, formatStockQty } from '../utils/stock';
import { expiryStatus } from '../utils/expiry';
import { todayISO } from '../utils/dates';
import { formatMoney } from '../utils/numberFormat';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { useBarcodeScannerHardware } from '../utils/useBarcodeScannerHardware';
import { getAvatarPalette, getInitials } from '../utils/avatar';

export function Items() {
  const { t, language } = useI18n();
  const isUrItems = language === 'ur';
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { ledger, getProductPhoto } = useLedger();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showLowStockOnly, setShowLowStockOnly] = useState(
    searchParams.get('filter') === 'low_stock'
  );
  const [expiringOnly, setExpiringOnly] = useState(searchParams.get('filter') === 'expiring');
  const [sortBy, setSortBy] = useState<'name' | 'stock' | 'price'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [pageLimit, setPageLimit] = useState(50);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [showCodes, setShowCodes] = useState(false);
  const [compactView, setCompactView] = useState(false);

  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const activeShopId = ledger.activeShopId || ledger.shops?.[0]?.id || 'shop_default';

  const shopProducts = useMemo(() => {
    return (ledger.products ?? []).filter(
      p => p.shopId === activeShopId || (!p.shopId && activeShopId === 'shop_default')
    );
  }, [ledger.products, activeShopId]);

  useEffect(() => {
    if (searchParams.get('filter') === 'low_stock') {
      setShowLowStockOnly(true);
      setExpiringOnly(false);
    }
    if (searchParams.get('filter') === 'expiring') {
      setExpiringOnly(true);
      setShowLowStockOnly(false);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const urlsToRevoke: string[] = [];

    async function loadThumbnails() {
      const nextUrls: Record<string, string> = {};
      const visibleSlice = shopProducts.slice(0, pageLimit);

      for (const prod of visibleSlice) {
        if (prod.photoId && !photoUrls[prod.photoId]) {
          try {
            const blob = await getProductPhoto(prod.photoId);
            if (blob && active) {
              const url = URL.createObjectURL(blob);
              urlsToRevoke.push(url);
              nextUrls[prod.photoId] = url;
            }
          } catch {}
        }
      }

      if (active && Object.keys(nextUrls).length > 0) {
        setPhotoUrls(prev => ({ ...prev, ...nextUrls }));
      }
    }

    loadThumbnails();

    return () => {
      active = false;
      urlsToRevoke.forEach(u => URL.revokeObjectURL(u));
    };
  }, [shopProducts, pageLimit, getProductPhoto]);

  const categories = useMemo(() => {
    const cats = new Set<string>();
    for (const p of shopProducts) {
      if (p.category?.trim()) cats.add(p.category.trim());
    }
    return Array.from(cats).sort();
  }, [shopProducts]);

  const expiringCount = useMemo(() => shopProducts.filter(p => expiryStatus(p, todayISO())).length, [shopProducts]);

  const lowStockCount = useMemo(() => {
    return shopProducts.filter(p => getStockStatus(p) !== 'normal').length;
  }, [shopProducts]);

  const filteredProducts = useMemo(() => {
    return shopProducts
      .filter(p => {
        if (showLowStockOnly && getStockStatus(p) === 'normal') return false;
        if (expiringOnly && !expiryStatus(p, todayISO())) return false;
        if (selectedCategory !== 'all' && p.category?.trim() !== selectedCategory) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchName = p.name.toLowerCase().includes(q);
          const matchBarcode = p.barcode && p.barcode.toLowerCase().includes(q);
          const matchSku = p.sku && p.sku.toLowerCase().includes(q);
          const matchCategory = p.category && p.category.toLowerCase().includes(q);
          if (!matchName && !matchBarcode && !matchSku && !matchCategory) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'name') {
          cmp = a.name.localeCompare(b.name);
        } else if (sortBy === 'stock') {
          cmp = a.stockQty - b.stockQty;
        } else if (sortBy === 'price') {
          cmp = a.salePricePaisa - b.salePricePaisa;
        }
        return sortOrder === 'asc' ? cmp : -cmp;
      });
  }, [shopProducts, showLowStockOnly, expiringOnly, selectedCategory, searchQuery, sortBy, sortOrder]);

  const visibleProducts = filteredProducts.slice(0, pageLimit);

  const handleBarcodeScanned = (barcode: string) => {
    const match = shopProducts.find(p => p.barcode === barcode);
    if (match) {
      navigate(`/items/${match.id}`);
    } else {
      const confirmAdd = window.confirm(
        `${t('productNotFound') || 'Product not found'}: ${barcode}.\n${t('addNewProductWithBarcode') || 'Add new product with this barcode?'}`
      );
      if (confirmAdd) {
        navigate(`/items/new?barcode=${encodeURIComponent(barcode)}`);
      }
    }
  };

  useBarcodeScannerHardware(handleBarcodeScanned);

  return (
    <div className="page-content v3-page-content" style={{ paddingTop: '16px', paddingBottom: '96px' }}>
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3" style={{ marginBottom: '14px' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 'var(--type-size-title)', fontWeight: 700, margin: 0, lineHeight: 1.25 }}>
            {t('navItems') || 'Items'}
          </h1>
          <p style={{ fontSize: 'var(--type-size-xs)', color: 'var(--color-muted)', marginTop: '2px' }}>
            {shopProducts.length} {t('products') || 'products'}
          </p>
        </div>
        <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
          <Link
            to="/sales/new"
            className="icon-button"
            aria-label={t('newSale')}
            title={t('newSale')}
          >
            <ShoppingCart size={20} aria-hidden="true" />
          </Link>
          <Link
            to="/items/new"
            className={`${buttonVariants({ variant: 'default' })} tw-whitespace-nowrap`}
          >
            <Plus size={18} aria-hidden="true" />
            <span>{t('addItem') || 'Add Item'}</span>
          </Link>
        </div>
      </div>

      {/* Search Bar + Barcode Scanner Button */}
      <div className="flex items-center gap-2" style={{ marginBottom: '12px' }}>
        <div
          className="search-field flex items-center gap-2"
          style={{ marginTop: 0, flex: 1, minHeight: '46px' }}
        >
          <Search size={18} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t('searchItemsPlaceholder') || 'Search name, barcode, SKU...'}
            aria-label={t('searchItemsPlaceholder') || 'Search name, barcode, SKU...'}
          />
        </div>
        <button
          type="button"
          onClick={() => setIsScannerOpen(true)}
          className="icon-button"
          style={{
            width: '46px',
            height: '46px',
            borderRadius: 'var(--radius-control)',
            backgroundColor: 'var(--color-surface)',
          }}
          aria-label={t('scanBarcode') || 'Scan Barcode'}
        >
          <ScanBarcode size={20} aria-hidden="true" />
        </button>
      </div>

      {/* Filters and Low Stock Toggle Chips */}
      <div
        className="flex items-center gap-2"
        style={{
          overflowX: 'auto',
          paddingBottom: '6px',
          marginBottom: '10px',
          scrollbarWidth: 'none',
        }}
      >
        {expiringCount > 0 && (
          <FilterChip
            active={expiringOnly}
            onClick={() => {
              const next = !expiringOnly;
              setExpiringOnly(next);
              if (next) setShowLowStockOnly(false);
              setSearchParams(next ? { filter: 'expiring' } : {});
            }}
          >
            <span>{isUrItems ? 'میعاد ختم' : 'Expiring'} ({expiringCount})</span>
          </FilterChip>
        )}
        <FilterChip
          active={showLowStockOnly}
          onClick={() => {
            const next = !showLowStockOnly;
            if (next) setExpiringOnly(false);
            setShowLowStockOnly(next);
            setSearchParams(next ? { filter: 'low_stock' } : {});
          }}
          style={{
            borderColor: showLowStockOnly ? '#b91c1c' : undefined,
            backgroundColor: showLowStockOnly ? '#fee2e2' : undefined,
            color: showLowStockOnly ? '#991b1b' : undefined,
          }}
        >
          <span className="tw-inline-flex tw-items-center tw-gap-1.5">
            <AlertTriangle size={15} color={showLowStockOnly ? '#991b1b' : 'currentColor'} aria-hidden="true" />
            <span>{t('lowStock') || 'Low Stock'}</span>
            {lowStockCount > 0 && (
              <span
                style={{
                  backgroundColor: '#b91c1c',
                  color: '#ffffff',
                  fontSize: '11px',
                  fontWeight: 700,
                  borderRadius: '10px',
                  padding: '1px 6px',
                }}
              >
                {lowStockCount}
              </span>
            )}
          </span>
        </FilterChip>

        <FilterChip
          active={selectedCategory === 'all' && !showLowStockOnly}
          onClick={() => {
            setSelectedCategory('all');
            setShowLowStockOnly(false);
            setExpiringOnly(false);
            setSearchParams({});
          }}
        >
          {t('all') || 'All'}
        </FilterChip>

        {categories.map(cat => (
          <FilterChip
            key={cat}
            active={selectedCategory === cat && !showLowStockOnly}
            onClick={() => {
              setSelectedCategory(cat);
              setShowLowStockOnly(false);
              setSearchParams({});
            }}
          >
            {cat}
          </FilterChip>
        ))}
      </div>

      {/* Sort row */}
      <div
        className="flex items-center justify-between"
        style={{ fontSize: '12px', color: 'var(--color-muted)', marginBottom: '8px', padding: '0 4px' }}
      >
        <span>
          {filteredProducts.length} {t('results') || 'results'}
        </span>
        <div className="flex items-center gap-1">
          <ArrowUpDown size={13} aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              if (sortBy === 'name') setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
              else {
                setSortBy('name');
                setSortOrder('asc');
              }
            }}
            style={{
              background: 'none',
              border: 'none',
              minHeight: '44px',
              minWidth: '44px',
              padding: '0 8px',
              cursor: 'pointer',
              color: sortBy === 'name' ? 'var(--color-primary)' : 'inherit',
              fontWeight: sortBy === 'name' ? 600 : 400,
            }}
          >
            {t('name') || 'Name'}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => {
              if (sortBy === 'stock') setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
              else {
                setSortBy('stock');
                setSortOrder('asc');
              }
            }}
            style={{
              background: 'none',
              border: 'none',
              minHeight: '44px',
              padding: '0 6px',
              cursor: 'pointer',
              color: sortBy === 'stock' ? 'var(--color-primary)' : 'inherit',
              fontWeight: sortBy === 'stock' ? 600 : 400,
            }}
          >
            {t('stock') || 'Stock'}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => {
              if (sortBy === 'price') setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
              else {
                setSortBy('price');
                setSortOrder('desc');
              }
            }}
            style={{
              background: 'none',
              border: 'none',
              minHeight: '44px',
              padding: '0 6px',
              cursor: 'pointer',
              color: sortBy === 'price' ? 'var(--color-primary)' : 'inherit',
              fontWeight: sortBy === 'price' ? 600 : 400,
            }}
          >
            {t('price') || 'Price'}
          </button>
        </div>
      </div>

      {/* Product List */}
      {filteredProducts.length === 0 ? (
        <div className="empty-state text-center" style={{ padding: '40px 16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              backgroundColor: 'var(--color-primary-soft)',
              color: 'var(--color-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '12px',
            }}
          >
            <Package size={28} aria-hidden="true" />
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 600 }}>{t('noProductsFound') || 'No products found'}</h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginBottom: '16px' }}>
            {searchQuery || selectedCategory !== 'all' || showLowStockOnly
              ? t('tryAdjustingFilters') || 'Try adjusting your search or filters'
              : t('startAddingInventory') || 'Add your products to track stock and sell in khata'}
          </p>
          <Link
            to="/items/new"
            className={buttonVariants({ variant: 'default' })}
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t('addItem') || 'Add Product'}</span>
          </Link>
        </div>
      ) : (
        <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <button
            type="button"
            className={`choice-chip ${showCodes ? 'is-active' : ''}`}
            aria-pressed={showCodes}
            onClick={() => setShowCodes(v => !v)}
          >
            {t('showCodes')}
          </button>
          <button
            type="button"
            className={`choice-chip ${compactView ? 'is-active' : ''}`}
            aria-pressed={compactView}
            onClick={() => setCompactView(v => !v)}
          >
            {t('compactView')}
          </button>
        </div>
        <div style={{ display: 'grid', gap: compactView ? '6px' : '10px' }}>
          {visibleProducts.map(product => {
            const status = getStockStatus(product);
            const photoUrl = product.photoId ? photoUrls[product.photoId] : null;
            const pal = getAvatarPalette(product.name, ledger.settings.darkMode);

            return (
              <Link
                key={product.id}
                to={`/items/${product.id}`}
                className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: compactView ? '8px 12px' : '12px 14px',
                  textDecoration: 'none',
                  color: 'inherit',
                  gap: '12px',
                  minHeight: compactView ? '56px' : '68px',
                }}
              >
                {/* Thumbnail or Colored Initial Tile */}
                <div
                  style={{
                    width: compactView ? '40px' : '48px',
                    height: compactView ? '40px' : '48px',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    backgroundColor: photoUrl ? 'var(--color-primary-soft)' : pal.bg,
                    color: photoUrl ? 'var(--color-primary)' : pal.fg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: compactView ? '14px' : '16px',
                    flexShrink: 0,
                  }}
                >
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={product.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    getInitials(product.name)
                  )}
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: compactView ? '14px' : '15px',
                      fontWeight: 600,
                      lineHeight: 1.3,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      color: 'var(--color-text)',
                    }}
                  >
                    {product.name}
                  </h3>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      columnGap: '8px',
                      rowGap: '2px',
                      fontSize: '12px',
                      color: 'var(--color-muted)',
                      marginTop: '3px',
                    }}
                  >
                    {product.category && <span>{product.category}</span>}
                    {showCodes && product.sku && <span>SKU: {product.sku}</span>}
                    {showCodes && product.barcode && <span dir="ltr">#{product.barcode}</span>}
                  </div>
                </div>

                {/* Right: Stock Badge & Sale Price */}
                <div style={{ textAlign: 'end', flexShrink: 0 }}>
                  <div className="amount-nowrap" style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text)' }} dir="ltr">
                    {formatMoney(product.salePricePaisa, 'Rs')}
                  </div>

                  {expiryStatus(product, todayISO()) && (
                    <div
                      style={{
                        marginTop: '4px',
                        fontSize: '11px',
                        fontWeight: 700,
                        color: expiryStatus(product, todayISO()) === 'expired' ? '#991b1b' : '#92400e',
                      }}
                      dir="ltr"
                    >
                      {expiryStatus(product, todayISO()) === 'expired' ? (isUrItems ? 'میعاد ختم' : 'Expired') : (isUrItems ? 'جلد ختم' : 'Expires')} {product.expiryDate}
                    </div>
                  )}
                  <div style={{ marginTop: '4px' }}>
                    {status === 'out' ? (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          backgroundColor: '#fee2e2',
                          color: '#991b1b',
                          borderRadius: '6px',
                          padding: '2px 7px',
                          display: 'inline-block',
                        }}
                      >
                        {product.stockQty < 0
                          ? formatStockQty(product.stockQty, product.unit)
                          : t('outOfStock') || 'Out of stock'}
                      </span>
                    ) : status === 'low' ? (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          backgroundColor: '#fef3c7',
                          color: '#92400e',
                          borderRadius: '6px',
                          padding: '2px 7px',
                          display: 'inline-block',
                        }}
                      >
                        {formatStockQty(product.stockQty, product.unit)}
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          backgroundColor: '#dcfce7',
                          color: '#166534',
                          borderRadius: '6px',
                          padding: '2px 7px',
                          display: 'inline-block',
                        }}
                      >
                        {formatStockQty(product.stockQty, product.unit)}
                      </span>
                    )}
                  </div>
                </div>

                <ChevronRight size={18} style={{ color: 'var(--color-muted)', flexShrink: 0 }} aria-hidden="true" />
              </Link>
            );
          })}

          {filteredProducts.length > pageLimit && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPageLimit(prev => prev + 50)}
              className="tw-mt-1"
            >
              {t('loadMore') || 'Load more'} ({filteredProducts.length - pageLimit})
            </Button>
          )}
        </div>
        </>
      )}

      {/* Barcode scanner sheet */}
      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleBarcodeScanned}
        title={t('scanProductBarcode') || 'Scan Product Barcode'}
      />
    </div>
  );
}
