import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Save, ScanBarcode } from 'lucide-react';
import { Header } from '../components/Header';
import { useLedger } from '../state/LedgerContext';
import { useI18n } from '../i18n';
import { ProductPhotoPicker } from '../components/ProductPhotoPicker';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import type { Product, ProductUnit } from '../models/product';

export function ProductForm() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { productId } = useParams();
  const [searchParams] = useSearchParams();
  const { ledger, saveProduct, saveProductPhoto, deleteProductPhoto } = useLedger();

  const isEdit = Boolean(productId);
  const activeShopId = ledger.activeShopId || ledger.shops?.[0]?.id || 'shop_default';

  const existingProduct = isEdit
    ? (ledger.products ?? []).find(p => p.id === productId)
    : undefined;

  const [name, setName] = useState(existingProduct?.name || '');
  const [barcode, setBarcode] = useState(
    existingProduct?.barcode || searchParams.get('barcode') || ''
  );
  const [sku, setSku] = useState(existingProduct?.sku || '');
  const [category, setCategory] = useState(existingProduct?.category || '');
  const [unit, setUnit] = useState<ProductUnit>(existingProduct?.unit || 'pcs');
  const [costPrice, setCostPrice] = useState(
    existingProduct ? String(existingProduct.costPricePaisa / 100) : ''
  );
  const [salePrice, setSalePrice] = useState(
    existingProduct ? String(existingProduct.salePricePaisa / 100) : ''
  );
  const [lowStockLevel, setLowStockLevel] = useState(
    existingProduct ? String(existingProduct.lowStockLevel) : '5'
  );
  const [initialStock, setInitialStock] = useState('0');
  const [note, setNote] = useState(existingProduct?.note || '');
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isEdit && !existingProduct) {
      navigate('/items', { replace: true });
    }
  }, [isEdit, existingProduct, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('productNameRequired') || 'Product name is required');
      return;
    }

    if (barcode.trim()) {
      const conflict = (ledger.products ?? []).find(
        p =>
          p.id !== productId &&
          p.shopId === activeShopId &&
          p.barcode?.toLowerCase() === barcode.trim().toLowerCase()
      );
      if (conflict) {
        setError(t('barcodeAlreadyExists') || 'This barcode is already assigned to another product');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const parsedCost = parseFloat(costPrice) || 0;
      const parsedSale = parseFloat(salePrice) || 0;
      const costPaisa = Math.max(0, Math.round(parsedCost * 100));
      const salePaisa = Math.max(0, Math.round(parsedSale * 100));
      const lowStock = Math.max(0, parseFloat(lowStockLevel) || 5);
      const initStock = Math.max(0, parseFloat(initialStock) || 0);

      const id = existingProduct?.id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let photoId = existingProduct?.photoId;

      if (photoRemoved && photoId) {
        await deleteProductPhoto(photoId);
        photoId = undefined;
      }

      if (photoBlob) {
        photoId = photoId || `photo_${id}_${Date.now()}`;
        await saveProductPhoto(photoId, photoBlob);
      }

      const productData: Product = {
        id,
        shopId: activeShopId,
        name: name.trim(),
        barcode: barcode.trim() || undefined,
        sku: sku.trim() || undefined,
        category: category.trim() || undefined,
        unit,
        costPricePaisa: costPaisa,
        salePricePaisa: salePaisa,
        lowStockLevel: lowStock,
        stockQty: existingProduct?.stockQty ?? 0,
        photoId,
        note: note.trim() || undefined,
        createdAt: existingProduct?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const success = await saveProduct(productData, isEdit ? undefined : initStock);
      if (success) {
        navigate(`/items/${id}`);
      } else {
        setError(t('failedToSaveProduct') || 'Failed to save product');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error saving product');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Header
        title={isEdit ? t('editProduct') || 'Edit Product' : t('newProduct') || 'New Product'}
        backTo={isEdit && productId ? `/items/${productId}` : '/items'}
      />

      <form
        className="page-content"
        onSubmit={handleSubmit}
        style={{ paddingBottom: '96px', display: 'grid', gap: '16px' }}
      >
        {error && (
          <div className="v3-amber-chip" role="alert">
            <span className="v3-amber-text">{error}</span>
          </div>
        )}

        {/* Photo Picker */}
        <ProductPhotoPicker
          photoId={existingProduct?.photoId}
          category={category}
          onChange={blob => {
            if (blob) {
              setPhotoBlob(blob);
              setPhotoRemoved(false);
            } else {
              setPhotoBlob(null);
              setPhotoRemoved(true);
            }
          }}
        />

        {/* Product Name */}
        <div className="form-field">
          <label htmlFor="product-name">{t('productName') || 'Product Name'} *</label>
          <input
            id="product-name"
            type="text"
            className="form-control-input"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Milk 1L, Sugar, Rice"
            required
            dir="auto"
            data-entry-focus
          />
        </div>

        {/* Barcode with Scan button */}
        <div className="form-field">
          <label htmlFor="product-barcode">{t('barcode') || 'Barcode'}</label>
          <div className="flex items-center gap-2">
            <input
              id="product-barcode"
              type="text"
              className="form-control-input"
              value={barcode}
              onChange={e => setBarcode(e.target.value)}
              placeholder="e.g. 896400012345"
              dir="ltr"
              style={{ flex: 1 }}
            />
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="button button-secondary"
              style={{
                width: 'auto',
                minHeight: '52px',
                padding: '0 16px',
                flexShrink: 0,
              }}
              title={t('scanBarcode') || 'Scan Barcode'}
            >
              <ScanBarcode size={18} aria-hidden="true" />
              <span>{t('scan') || 'Scan'}</span>
            </button>
          </div>
        </div>

        {/* SKU and Category Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-field">
            <label htmlFor="product-sku">{t('sku') || 'SKU'}</label>
            <input
              id="product-sku"
              type="text"
              className="form-control-input"
              value={sku}
              onChange={e => setSku(e.target.value)}
              placeholder="e.g. GRO-01"
              dir="ltr"
            />
          </div>

          <div className="form-field">
            <label htmlFor="product-category">{t('category') || 'Category'}</label>
            <input
              id="product-category"
              type="text"
              className="form-control-input"
              value={category}
              onChange={e => setCategory(e.target.value)}
              placeholder="e.g. Grocery, Drinks"
              dir="auto"
            />
          </div>
        </div>

        {/* Unit and Low Stock Level */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-field">
            <label htmlFor="product-unit">{t('unit') || 'Unit'}</label>
            <select
              id="product-unit"
              className="form-control-input"
              value={unit}
              onChange={e => setUnit(e.target.value as ProductUnit)}
              style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)', padding: '0 12px' }}
            >
              <option value="pcs">{t('unitPcs') || 'Pieces (pcs)'}</option>
              <option value="kg">{t('unitKg') || 'Kilogram (kg)'}</option>
              <option value="g">{t('unitG') || 'Gram (g)'}</option>
              <option value="litre">{t('unitLitre') || 'Litre (L)'}</option>
              <option value="dozen">{t('unitDozen') || 'Dozen'}</option>
              <option value="packet">{t('unitPacket') || 'Packet'}</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="product-low-stock">{t('lowStockAlertLevel') || 'Low Stock Alert'}</label>
            <input
              id="product-low-stock"
              type="number"
              min="0"
              step="any"
              className="form-control-input"
              value={lowStockLevel}
              onChange={e => setLowStockLevel(e.target.value)}
              placeholder="5"
              dir="ltr"
            />
          </div>
        </div>

        {/* Pricing: Cost Price and Sale Price */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-field">
            <label htmlFor="product-cost-price">{t('costPrice') || 'Cost Price (Rs)'}</label>
            <input
              id="product-cost-price"
              type="number"
              min="0"
              step="any"
              className="form-control-input"
              value={costPrice}
              onChange={e => setCostPrice(e.target.value)}
              placeholder="0.00"
              dir="ltr"
            />
          </div>

          <div className="form-field">
            <label htmlFor="product-sale-price">{t('salePrice') || 'Sale Price (Rs)'} *</label>
            <input
              id="product-sale-price"
              type="number"
              min="0"
              step="any"
              className="form-control-input"
              value={salePrice}
              onChange={e => setSalePrice(e.target.value)}
              placeholder="0.00"
              required
              dir="ltr"
            />
          </div>
        </div>

        {/* Initial Stock (Only on creation) */}
        {!isEdit && (
          <div className="form-field">
            <label htmlFor="product-initial-stock">{t('initialStockQty') || 'Initial Stock Quantity'}</label>
            <input
              id="product-initial-stock"
              type="number"
              step="any"
              className="form-control-input"
              value={initialStock}
              onChange={e => setInitialStock(e.target.value)}
              placeholder="0"
              dir="ltr"
            />
          </div>
        )}

        {/* Note / Description */}
        <div className="form-field">
          <label htmlFor="product-note">{t('notes') || 'Notes'}</label>
          <textarea
            id="product-note"
            className="form-control-textarea"
            rows={2}
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder={t('productNotePlaceholder') || 'Optional details, brand, supplier...'}
            dir="auto"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="button button-primary"
          style={{ marginTop: '4px' }}
        >
          <Save size={18} aria-hidden="true" />
          <span>{isSubmitting ? t('saving') || 'Saving...' : t('saveProduct') || 'Save Product'}</span>
        </button>
      </form>

      {/* Barcode scanner sheet */}
      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={code => setBarcode(code)}
        title={t('scanBarcode') || 'Scan Barcode'}
      />
    </>
  );
}
