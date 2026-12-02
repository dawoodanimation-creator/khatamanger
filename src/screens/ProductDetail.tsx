import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router';
import {
  Edit2,
  Trash2,
  Package,
  AlertTriangle,
  History,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Header } from '../components/Header';
import { PageLoading } from '../components/PageLoading';
import { BottomSheet } from '../components/BottomSheet';
import { Modal } from '../components/Modal';
import { useLedger } from '../state/LedgerContext';
import { useI18n } from '../i18n';
import { getStockStatus, formatStockQty } from '../utils/stock';
import { formatMoney } from '../utils/numberFormat';
import type { StockMovementReason } from '../models/stockMovement';

export function ProductDetail() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { productId } = useParams();
  const { ledger, isHydrated, deleteProduct, adjustStock, getProductPhoto } = useLedger();

  const product = (ledger.products ?? []).find(p => p.id === productId);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [movementFilter, setMovementFilter] = useState<string>('all');
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Adjust stock modal state
  const [adjustType, setAdjustType] = useState<'add' | 'remove'>('add');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState<StockMovementReason>('purchase');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustDate, setAdjustDate] = useState(new Date().toISOString().slice(0, 10));
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const isDark = ledger.settings.darkMode;

  // Load photo
  useEffect(() => {
    let active = true;
    let url: string | null = null;

    async function loadPhoto() {
      if (product?.photoId) {
        try {
          const blob = await getProductPhoto(product.photoId);
          if (blob && active) {
            url = URL.createObjectURL(blob);
            setPhotoUrl(url);
          }
        } catch {}
      }
    }

    loadPhoto();

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [product?.photoId, getProductPhoto]);

  // Movements for this product with chronological balanceAfter
  const productMovements = useMemo(() => {
    if (!productId) return [];
    const chronological = (ledger.stockMovements ?? [])
      .filter(m => m.productId === productId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let running = 0;
    const withBalance = chronological.map(m => {
      running = Number((running + m.qty).toFixed(3));
      return { ...m, balanceAfter: running };
    });

    return withBalance.reverse();
  }, [ledger.stockMovements, productId]);

  const filteredMovements = useMemo(() => {
    if (movementFilter === 'all') return productMovements;
    return productMovements.filter(m => m.reason === movementFilter);
  }, [productMovements, movementFilter]);

  if (!isHydrated) return <PageLoading backTo="/items" />;
  if (!product) {
    return (
      <>
        <Header title={t('items') || 'Products'} backTo="/items" />
        <div className="page-content empty-state text-center">
          <Package size={48} style={{ color: 'var(--color-muted)', margin: '0 auto 16px' }} aria-hidden="true" />
          <h2>{t('productNotFound') || 'Product Not Found'}</h2>
          <Link
            to="/items"
            className="button button-primary"
            style={{ width: 'auto', display: 'inline-flex', marginTop: '16px', padding: '0 20px' }}
          >
            {t('backToItems') || 'Back to Products'}
          </Link>
        </div>
      </>
    );
  }

  const stockStatus = getStockStatus(product);

  const confirmDelete = async () => {
    const ok = await deleteProduct(product.id);
    if (ok) {
      navigate('/items', { replace: true });
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyVal = parseFloat(adjustQty);
    if (isNaN(qtyVal) || qtyVal <= 0) {
      setAdjustError(t('enterValidQty') || 'Enter a valid quantity');
      return;
    }

    const finalQty = adjustType === 'add' ? qtyVal : -qtyVal;

    try {
      setAdjustError(null);
      await adjustStock({
        productId: product.id,
        shopId: product.shopId,
        qty: finalQty,
        reason: adjustReason,
        note: adjustNote.trim() || undefined,
        date: adjustDate,
      });

      setIsAdjustOpen(false);
      setAdjustQty('');
      setAdjustNote('');
    } catch (err: unknown) {
      setAdjustError(err instanceof Error ? err.message : 'Error adjusting stock');
    }
  };

  const heroBg =
    stockStatus === 'out'
      ? isDark
        ? 'rgba(185, 28, 28, 0.22)'
        : '#fef2f2'
      : stockStatus === 'low'
      ? isDark
        ? 'rgba(180, 83, 9, 0.22)'
        : '#fffbeb'
      : 'var(--color-surface)';

  const heroFg =
    stockStatus === 'out'
      ? isDark
        ? '#fca5a5'
        : '#991b1b'
      : stockStatus === 'low'
      ? isDark
        ? '#fcd34d'
        : '#92400e'
      : isDark
      ? '#4ade80'
      : '#166534';

  const heroBorder =
    stockStatus === 'out'
      ? isDark
        ? '1px solid rgba(248, 113, 113, 0.35)'
        : '1px solid #fecaca'
      : stockStatus === 'low'
      ? isDark
        ? '1px solid rgba(251, 191, 36, 0.35)'
        : '1px solid #fde68a'
      : '1px solid var(--color-border)';

  return (
    <>
      <Header
        title={product.name}
        backTo="/items"
        actions={
          <div className="flex items-center gap-2">
            <Link
              to={`/items/${product.id}/edit`}
              className="icon-button"
              aria-label={t('edit') || 'Edit'}
              title={t('edit') || 'Edit'}
            >
              <Edit2 size={18} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="icon-button"
              style={{ color: isDark ? '#f87171' : '#b91c1c' }}
              aria-label={t('delete') || 'Delete'}
              title={t('delete') || 'Delete'}
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        }
      />

      <div className="page-content v3-page-content" style={{ paddingBottom: '96px' }}>
        {/* Product Hero Info */}
        <div
          className="v3-card"
          style={{
            padding: '16px',
            marginBottom: '14px',
            display: 'flex',
            gap: '14px',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              width: '68px',
              height: '68px',
              borderRadius: '16px',
              overflow: 'hidden',
              backgroundColor: 'var(--color-primary-soft)',
              color: 'var(--color-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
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
              <Package size={30} aria-hidden="true" />
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 4px', lineHeight: 1.25 }}>
              {product.name}
            </h2>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '13px',
                color: 'var(--color-muted)',
              }}
            >
              {product.category && <span>{product.category}</span>}
              {product.barcode && <span dir="ltr">#{product.barcode}</span>}
              {product.sku && <span>SKU: {product.sku}</span>}
            </div>
          </div>
        </div>

        {/* Stock Level Hero Card */}
        <div
          className="v3-card"
          style={{
            padding: '20px',
            marginBottom: '14px',
            textAlign: 'center',
            backgroundColor: heroBg,
            border: heroBorder,
          }}
        >
          <span
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--color-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {t('currentStock') || 'Current Stock'}
          </span>

          <div
            style={{
              fontSize: '34px',
              fontWeight: 800,
              marginTop: '4px',
              color: heroFg,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatStockQty(product.stockQty, product.unit)}
          </div>

          {stockStatus === 'low' && (
            <div
              className="flex items-center justify-center gap-1"
              style={{ marginTop: '6px', color: heroFg, fontSize: '13px', fontWeight: 600 }}
            >
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                {t('lowStockAlertMsg') || 'Low stock alert'}: {product.lowStockLevel} {product.unit}
              </span>
            </div>
          )}

          {stockStatus === 'out' && (
            <div
              className="flex items-center justify-center gap-1"
              style={{ marginTop: '6px', color: heroFg, fontSize: '13px', fontWeight: 600 }}
            >
              <AlertTriangle size={15} aria-hidden="true" />
              <span>{t('outOfStockAlertMsg') || 'Out of stock! Adjust stock or record purchase.'}</span>
            </div>
          )}

          {/* Action Buttons: Stock In & Stock Out */}
          <div className="flex items-center justify-center gap-2" style={{ marginTop: '16px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setAdjustType('add');
                setAdjustReason('purchase');
                setIsAdjustOpen(true);
              }}
              className="button button-primary"
              style={{ width: 'auto', minHeight: '44px', padding: '0 18px' }}
            >
              <TrendingUp size={17} aria-hidden="true" />
              <span>{t('stockIn') || 'Stock In'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAdjustType('remove');
                setAdjustReason('damaged');
                setIsAdjustOpen(true);
              }}
              className="button button-secondary"
              style={{ width: 'auto', minHeight: '44px', padding: '0 18px' }}
            >
              <TrendingDown size={17} aria-hidden="true" />
              <span>{t('stockOut') || 'Stock Out'}</span>
            </button>
          </div>
        </div>

        {/* Pricing Summary Card */}
        <div
          className="v3-card"
          style={{
            padding: '16px',
            marginBottom: '20px',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '12px',
          }}
        >
          <div>
            <span style={{ fontSize: '12px', color: 'var(--color-muted)', display: 'block' }}>
              {t('salePrice') || 'Sale Price'}
            </span>
            <span style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text)' }} dir="ltr">
              {formatMoney(product.salePricePaisa, 'Rs')}
            </span>
          </div>

          <div>
            <span style={{ fontSize: '12px', color: 'var(--color-muted)', display: 'block' }}>
              {t('costPrice') || 'Cost Price'}
            </span>
            <span style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text)' }} dir="ltr">
              {formatMoney(product.costPricePaisa, 'Rs')}
            </span>
          </div>
        </div>

        {/* Movement History Header & Filter */}
        <div className="flex items-center justify-between gap-2" style={{ marginBottom: '12px' }}>
          <div className="flex items-center gap-2">
            <History size={18} style={{ color: 'var(--color-muted)' }} aria-hidden="true" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>
              {t('stockMovementHistory') || 'Movement History'}
            </h2>
          </div>

          <select
            aria-label={t('stockMovementHistory') || 'Filter movement history'}
            className="form-control-input"
            value={movementFilter}
            onChange={e => setMovementFilter(e.target.value)}
            style={{
              width: 'auto',
              minHeight: '44px',
              height: '44px',
              fontSize: '13px',
              padding: '0 10px',
              backgroundColor: 'var(--color-surface)',
              color: 'var(--color-text)',
            }}
          >
            <option value="all">{t('allReasons') || 'All Reasons'}</option>
            <option value="purchase">{t('reasonPurchase') || 'Purchase'}</option>
            <option value="sale">{t('reasonSale') || 'Sale'}</option>
            <option value="return">{t('reasonReturn') || 'Return'}</option>
            <option value="found">{t('reasonFound') || 'Found'}</option>
            <option value="damaged">{t('reasonDamaged') || 'Damaged'}</option>
            <option value="expired">{t('reasonExpired') || 'Expired'}</option>
            <option value="own_use">{t('reasonOwnUse') || 'Own Use'}</option>
            <option value="returned_to_supplier">{t('reasonReturnedToSupplier') || 'Returned to Supplier'}</option>
            <option value="lost">{t('reasonLost') || 'Lost'}</option>
            <option value="other">{t('reasonOther') || 'Other'}</option>
            <option value="adjustment">{t('reasonAdjustment') || 'Adjustment'}</option>
            <option value="opening">{t('reasonOpening') || 'Opening'}</option>
          </select>
        </div>

        {/* Movement History List */}
        {filteredMovements.length === 0 ? (
          <div className="v3-card text-center" style={{ padding: '24px', color: 'var(--color-muted)', fontSize: '14px' }}>
            {t('noMovementsYet') || 'No stock movements recorded yet.'}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '8px' }}>
            {filteredMovements.map(m => {
              const isPositive = m.qty > 0;
              return (
                <div
                  key={m.id}
                  className="v3-card"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        backgroundColor: isPositive ? '#dcfce7' : '#fee2e2',
                        color: isPositive ? '#166534' : '#991b1b',
                      }}
                      aria-hidden="true"
                    >
                      {isPositive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                    </span>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ fontSize: '14px', textTransform: 'capitalize' }}>
                          {t(`reason_${m.reason}`) || m.reason}
                        </strong>
                        {m.note && (
                          <span style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
                            · {m.note}
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
                        {m.date} · {t('balanceAfter')}: {formatStockQty(m.balanceAfter, product.unit)}
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: '15px',
                      fontWeight: 700,
                      color: isPositive
                        ? isDark
                          ? '#4ade80'
                          : '#15803d'
                        : isDark
                        ? '#f87171'
                        : '#b91c1c',
                      fontVariantNumeric: 'tabular-nums',
                      flexShrink: 0,
                    }}
                    dir="ltr"
                  >
                    {isPositive ? `+${m.qty}` : `${m.qty}`} {product.unit}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Adjust Stock BottomSheet */}
      {isAdjustOpen && (
        <BottomSheet
          title={t('adjustStock') || 'Adjust Stock'}
          onDismiss={() => setIsAdjustOpen(false)}
        >
          {adjustError && (
            <div className="v3-amber-chip" role="alert" style={{ marginBottom: '12px' }}>
              <span className="v3-amber-text">{adjustError}</span>
            </div>
          )}

          <form onSubmit={handleAdjustStock} style={{ display: 'grid', gap: '14px' }}>
            {/* Add vs Remove Segmented Control */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '6px',
                backgroundColor: 'var(--color-surface-muted)',
                padding: '4px',
                borderRadius: '12px',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setAdjustType('add');
                  setAdjustReason('purchase');
                }}
                style={{
                  minHeight: '44px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: adjustType === 'add' ? 'var(--color-surface)' : 'transparent',
                  color: adjustType === 'add' ? (isDark ? '#4ade80' : '#15803d') : 'var(--color-muted)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: adjustType === 'add' ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                }}
              >
                + {t('addStock') || 'Add Stock'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdjustType('remove');
                  setAdjustReason('adjustment');
                }}
                style={{
                  minHeight: '44px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: adjustType === 'remove' ? 'var(--color-surface)' : 'transparent',
                  color: adjustType === 'remove' ? (isDark ? '#f87171' : '#b91c1c') : 'var(--color-muted)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: adjustType === 'remove' ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                }}
              >
                - {t('removeStock') || 'Remove Stock'}
              </button>
            </div>

            {/* Quantity */}
            <div className="form-field">
              <label htmlFor="adjust-qty">
                {t('quantity') || 'Quantity'} ({product.unit}) *
              </label>
              <input
                id="adjust-qty"
                type="number"
                min="0.01"
                step="any"
                className="form-control-input"
                value={adjustQty}
                onChange={e => setAdjustQty(e.target.value)}
                placeholder="e.g. 10"
                required
                dir="ltr"
                autoFocus
              />
            </div>

            {/* Reason */}
            <div className="form-field">
              <label htmlFor="adjust-reason">{t('reason') || 'Reason'}</label>
              <select
                id="adjust-reason"
                className="form-control-input"
                value={adjustReason}
                onChange={e => setAdjustReason(e.target.value as StockMovementReason)}
                style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)', padding: '0 12px' }}
              >
                {adjustType === 'add' ? (
                  <>
                    <option value="purchase">{t('reasonPurchase') || 'Purchase'}</option>
                    <option value="return">{t('reasonReturn') || 'Return from customer'}</option>
                    <option value="opening">{t('reasonOpening') || 'Opening stock'}</option>
                    <option value="found">{t('reasonFound') || 'Found'}</option>
                  </>
                ) : (
                  <>
                    <option value="damaged">{t('reasonDamaged') || 'Damaged'}</option>
                    <option value="expired">{t('reasonExpired') || 'Expired'}</option>
                    <option value="own_use">{t('reasonOwnUse') || 'Own use'}</option>
                    <option value="returned_to_supplier">{t('reasonReturnedToSupplier') || 'Returned to supplier'}</option>
                    <option value="lost">{t('reasonLost') || 'Lost'}</option>
                    <option value="other">{t('reasonOther') || 'Other'}</option>
                    <option value="adjustment">{t('reasonAdjustment') || 'Adjustment'}</option>
                  </>
                )}
              </select>
            </div>

            {/* Date */}
            <div className="form-field">
              <label htmlFor="adjust-date">{t('date') || 'Date'}</label>
              <input
                id="adjust-date"
                type="date"
                className="form-control-input"
                value={adjustDate}
                onChange={e => setAdjustDate(e.target.value)}
              />
            </div>

            {/* Note */}
            <div className="form-field">
              <label htmlFor="adjust-note">{t('notes') || 'Note'}</label>
              <input
                id="adjust-note"
                type="text"
                className="form-control-input"
                value={adjustNote}
                onChange={e => setAdjustNote(e.target.value)}
                placeholder={t('optionalNote') || 'Optional note...'}
                dir="auto"
              />
            </div>

            <div className="flex gap-2" style={{ marginTop: '4px' }}>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setIsAdjustOpen(false)}
                style={{ flex: 1 }}
              >
                {t('cancel') || 'Cancel'}
              </button>
              <button type="submit" className="button button-primary" style={{ flex: 2 }}>
                {t('confirm') || 'Confirm Adjustment'}
              </button>
            </div>
          </form>
        </BottomSheet>
      )}

      {/* Confirm Delete Modal */}
      {confirmDeleteOpen && (
        <Modal
          title={t('delete') || 'Delete'}
          onDismiss={() => setConfirmDeleteOpen(false)}
          actions={
            <button type="button" className="button button-danger" onClick={confirmDelete}>
              {t('delete') || 'Delete'}
            </button>
          }
        >
          <p>{t('confirmDeleteProduct') || `Delete "${product.name}"?`}</p>
        </Modal>
      )}
    </>
  );
}
