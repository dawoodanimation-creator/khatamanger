import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Save, ScanBarcode } from 'lucide-react';
import { Header } from '../components/Header';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useLedger } from '../state/LedgerContext';
import { useI18n } from '../i18n';
import { ProductPhotoPicker } from '../components/ProductPhotoPicker';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import type { Product, ProductUnit } from '../models/product';

export function ProductForm() {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const { productId } = useParams();
  const [searchParams] = useSearchParams();
  const { ledger, saveProduct, saveProductPhoto, deleteProductPhoto } = useLedger();

  const isEdit = Boolean(productId);
  const activeShopId = ledger.activeShopId || ledger.shops?.[0]?.id || 'shop_default';

  const existingProduct = isEdit
    ? (ledger.products ?? []).find(p => p.id === productId)
    : undefined;

  const [name, setName] = useState(existingProduct?.name || searchParams.get('name') || '');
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
  const [expiryDate, setExpiryDate] = useState(existingProduct?.expiryDate ?? '');
  const [lowStockLevel, setLowStockLevel] = useState(
    existingProduct ? String(existingProduct.lowStockLevel) : '5'
  );
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');

  const existingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of ledger.products ?? []) {
      if ((p.shopId === activeShopId || (!p.shopId && activeShopId === 'shop_default')) && p.category?.trim()) {
        set.add(p.category.trim());
      }
    }
    if (category.trim()) set.add(category.trim());
    return Array.from(set).sort();
  }, [ledger.products, activeShopId, category]);

  const marginInfo = useMemo(() => {
    const cost = parseFloat(costPrice);
    const sale = parseFloat(salePrice);
    if (isNaN(cost) || isNaN(sale) || sale <= 0) return null;
    const diff = sale - cost;
    const pct = Math.round((diff / sale) * 100);
    return { diff: diff.toFixed(diff % 1 === 0 ? 0 : 2), pct };
  }, [costPrice, salePrice]);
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
        ...(expiryDate ? { expiryDate } : {}),
        stockQty: existingProduct?.stockQty ?? 0,
        photoId,
        note: note.trim() || undefined,
        createdAt: existingProduct?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const success = await saveProduct(productData, isEdit ? undefined : initStock);
      if (success) {
        if (!isEdit && searchParams.get('from') === 'stock') {
          // Came from Stock Entry: go back with the new product added to the draft.
          navigate(`/stock/entry?product=${id}&type=${searchParams.get('type') || 'in'}`, { replace: true });
        } else {
          navigate(`/items/${id}`);
        }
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
        style={{ paddingBottom: '120px', display: 'grid', gap: '16px' }}
      >
        {error && (
          <div className="v3-amber-chip" role="alert">
            <span className="v3-amber-text">{error}</span>
          </div>
        )}

        {/* Basic Card */}
        <section className="v3-form-card" style={{ padding: '16px', display: 'grid', gap: '14px' }}>
          <h2 className="section-heading" style={{ margin: 0 }}>{t('sectionBasic')}</h2>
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

          <div className="form-field">
            <label htmlFor="product-name">{t('productName') || 'Product Name'} *</label>
            <Input
              id="product-name"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Milk 1L, Sugar, Rice"
              required
              dir="auto"
              data-entry-focus
            />
          </div>

          <div className="form-field">
            <label htmlFor="product-category">{t('category') || 'Category'}</label>
            <div className="home-status-scroll-wrap">
              <div className="v3-filter-scroll" role="group" aria-label={t('category') || 'Category'}>
                {existingCategories.map(cat => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`v3-pill-btn ${active ? 'is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setCategory(active ? '' : cat)}
                    >
                      {cat}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="v3-pill-btn choice-chip-add"
                  onClick={() => setShowNewCat(v => !v)}
                >
                  {t('addNewCategory')}
                </button>
              </div>
            </div>
            {showNewCat && (
              <div className="flex items-center gap-2" style={{ marginTop: '8px' }}>
                <Input
                  id="product-category"
                  type="text"
                  value={newCatInput}
                  onChange={e => setNewCatInput(e.target.value)}
                  placeholder="e.g. Grocery, Drinks"
                  dir="auto"
                  className="tw-flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const clean = newCatInput.trim();
                    if (clean) {
                      setCategory(clean);
                      setNewCatInput('');
                      setShowNewCat(false);
                    }
                  }}
                >
                  {t('applyFilters')}
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* Pricing Card */}
        <section className="v3-form-card" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
          <h2 className="section-heading" style={{ margin: 0 }}>{t('sectionPricing')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-field">
              <label htmlFor="product-cost-price">{t('costPrice') || 'Cost Price (Rs)'}</label>
              <Input
                id="product-cost-price"
                type="number"
                min="0"
                step="any"
                value={costPrice}
                onChange={e => setCostPrice(e.target.value)}
                placeholder="0.00"
                dir="ltr"
              />
            </div>

            <div className="form-field">
              <label htmlFor="product-sale-price">{t('salePrice') || 'Sale Price (Rs)'} *</label>
              <Input
                id="product-sale-price"
                type="number"
                min="0"
                step="any"
                value={salePrice}
                onChange={e => setSalePrice(e.target.value)}
                placeholder="0.00"
                required
                dir="ltr"
              />
            </div>
          </div>
          {marginInfo && (
            <div className="text-xs font-semibold" style={{ color: Number(marginInfo.diff) >= 0 ? 'var(--color-payable)' : 'var(--color-owed)' }} dir="auto">
              {t('marginPreview', { amount: marginInfo.diff, pct: String(marginInfo.pct) })}
            </div>
          )}
        </section>

        {/* Stock Card */}
        <section className="v3-form-card" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
          <h2 className="section-heading" style={{ margin: 0 }}>{t('sectionStock')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-field">
              <label htmlFor="product-unit">{t('unit') || 'Unit'}</label>
              <select
                id="product-unit"
                className="tw-flex tw-min-h-[44px] tw-w-full tw-rounded-md tw-border tw-border-input tw-bg-background tw-px-3 tw-text-sm tw-text-foreground"
                value={unit}
                onChange={e => setUnit(e.target.value as ProductUnit)}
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
              <Input
                id="product-low-stock"
                type="number"
                min="0"
                step="any"
                value={lowStockLevel}
                onChange={e => setLowStockLevel(e.target.value)}
                placeholder="5"
                dir="ltr"
              />
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="product-expiry">{language === 'ur' ? 'میعاد ختم ہونے کی تاریخ (اختیاری)' : 'Expiry date (optional)'}</label>
            <Input id="product-expiry" type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} dir="ltr" />
          </div>

          {!isEdit && (
            <div className="form-field">
              <label htmlFor="product-initial-stock">{t('initialStockQty') || 'Initial Stock Quantity'}</label>
              <Input
                id="product-initial-stock"
                type="number"
                step="any"
                value={initialStock}
                onChange={e => setInitialStock(e.target.value)}
                placeholder="0"
                dir="ltr"
              />
            </div>
          )}
        </section>

        {/* Codes & Notes Card */}
        <section className="v3-form-card" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
          <h2 className="section-heading" style={{ margin: 0 }}>{t('sectionCodes')}</h2>
          <div className="form-field">
            <label htmlFor="product-barcode">{t('barcode') || 'Barcode'}</label>
            <div className="flex items-center gap-2">
              <Input
                id="product-barcode"
                type="text"
                value={barcode}
                onChange={e => setBarcode(e.target.value)}
                placeholder="e.g. 896400012345"
                dir="ltr"
                className="tw-flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setIsScannerOpen(true)}
                title={t('scanBarcode') || 'Scan Barcode'}
              >
                <ScanBarcode size={18} aria-hidden="true" />
                <span>{t('scan') || 'Scan'}</span>
              </Button>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="product-sku">{t('sku') || 'SKU'}</label>
            <Input
              id="product-sku"
              type="text"
              value={sku}
              onChange={e => setSku(e.target.value)}
              placeholder="e.g. GRO-01"
              dir="ltr"
            />
          </div>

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
        </section>

        {/* Sticky Save Bar */}
        <div className="customer-form-sticky-bar v3-sticky-bar-72">
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting}
            className="tw-w-full"
          >
            <Save size={18} aria-hidden="true" />
            <span>{isSubmitting ? t('saving') || 'Saving...' : t('saveProduct') || 'Save Product'}</span>
          </Button>
        </div>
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
