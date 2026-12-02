import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Printer, Sparkles } from 'lucide-react';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { encodeCode128B, code128ToSvgBars } from '../utils/code128';
import {
  LABEL_PRESETS,
  paginateLabels,
  generateUniqueShopBarcode,
  type LabelPresetId,
} from '../utils/barcodeLabels';
import type { Product } from '../models/product';

function BarcodeSvg({ value }: { value: string }) {
  const { viewBoxWidth, bars } = useMemo(() => {
    const encoded = encodeCode128B(value);
    return code128ToSvgBars(encoded, 8);
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${viewBoxWidth} 36`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Barcode ${value}`}
      style={{ width: '100%', height: '32px', display: 'block', background: '#ffffff' }}
    >
      <rect x="0" y="0" width={viewBoxWidth} height="36" fill="#ffffff" />
      {bars.map((bar, i) => (
        <rect key={i} x={bar.x} y="2" width={bar.width} height="32" fill="#000000" />
      ))}
    </svg>
  );
}

export function BarcodeLabelsPrint() {
  const { t, language } = useI18n();
  const { ledger, saveProduct } = useLedger();
  const { prefs } = useUiPrefs();
  const [searchParams] = useSearchParams();

  const [presetId, setPresetId] = useState<LabelPresetId>('a4_3x8');
  const [copies, setCopies] = useState(1);

  const activeShopId = ledger.activeShopId || ledger.shops?.[0]?.id || 'shop_default';
  const shopProducts = useMemo(
    () =>
      (ledger.products ?? []).filter(
        p => p.shopId === activeShopId || (!p.shopId && activeShopId === 'shop_default')
      ),
    [ledger.products, activeShopId]
  );

  const selectedProducts = useMemo(() => {
    const rawIds = searchParams.get('ids');
    if (!rawIds) return shopProducts;
    const idSet = new Set(rawIds.split(',').map(s => s.trim()).filter(Boolean));
    return shopProducts.filter(p => idSet.has(p.id));
  }, [shopProducts, searchParams]);

  const missingBarcodeCount = selectedProducts.filter(p => !p.barcode?.trim()).length;

  async function generateMissingBarcodes() {
    const extraUsed = new Set<string>();
    for (const p of selectedProducts) {
      if (!p.barcode?.trim()) {
        const code = generateUniqueShopBarcode(shopProducts, activeShopId, extraUsed);
        extraUsed.add(code);
        await saveProduct({ ...p, barcode: code });
      }
    }
  }

  const expandedLabels = useMemo(() => {
    const list: Array<{ key: string; product: Product; code: string }> = [];
    const safeCopies = Math.max(1, Math.min(50, copies));
    for (const p of selectedProducts) {
      const code = p.barcode?.trim() || p.sku?.trim() || p.id.slice(-8);
      for (let c = 0; c < safeCopies; c++) {
        list.push({ key: `${p.id}_${c}`, product: p, code });
      }
    }
    return list;
  }, [selectedProducts, copies]);

  const preset = LABEL_PRESETS[presetId];
  const { sheets } = useMemo(
    () => paginateLabels(expandedLabels, presetId),
    [expandedLabels, presetId]
  );

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${preset.pageSize};
            margin: ${presetId === 'thermal_50x30' ? '1mm' : '8mm'};
          }
        }
      `}</style>

      <div className="no-print">
        <Header
          title={t('printLabels')}
          backTo="/items"
          actions={
            <button
              type="button"
              className="button button-primary desktop-compact-btn"
              onClick={() => window.print()}
            >
              <Printer size={16} aria-hidden="true" />
              <span>{t('print')}</span>
            </button>
          }
        />

        <div className="labels-controls-bar">
          <div className="form-field" style={{ minWidth: '220px' }}>
            <label htmlFor="label-preset-select">{t('labelPreset')}</label>
            <select
              id="label-preset-select"
              className="form-control-input"
              value={presetId}
              onChange={e => setPresetId(e.target.value as LabelPresetId)}
              style={{ minHeight: '40px', padding: '0 10px', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
            >
              {(Object.keys(LABEL_PRESETS) as LabelPresetId[]).map(id => (
                <option key={id} value={id}>
                  {language === 'ur' ? LABEL_PRESETS[id].nameUr : LABEL_PRESETS[id].nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field" style={{ width: '110px' }}>
            <label htmlFor="label-copies-input">{t('copies')}</label>
            <input
              id="label-copies-input"
              type="number"
              min="1"
              max="50"
              className="form-control-input"
              value={copies}
              onChange={e => setCopies(Math.max(1, parseInt(e.target.value || '1', 10)))}
              dir="ltr"
              style={{ minHeight: '40px' }}
            />
          </div>

          {missingBarcodeCount > 0 && (
            <button
              type="button"
              className="button button-secondary desktop-compact-btn"
              onClick={() => void generateMissingBarcodes()}
              style={{ alignSelf: 'flex-end' }}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>{t('generateMissingBarcodes')} ({missingBarcodeCount})</span>
            </button>
          )}
        </div>
      </div>

      <div className="labels-print-workspace">
        {sheets.length === 0 ? (
          <div className="v3-card text-center" style={{ padding: '32px' }}>
            <p className="text-muted">{t('noProductsFound')}</p>
          </div>
        ) : (
          sheets.map(sheet => (
            <section
              key={sheet.pageIndex}
              className={`label-sheet label-sheet--${presetId}`}
              aria-label={`Label sheet ${sheet.pageIndex + 1}`}
            >
              {sheet.items.map(item => (
                <div key={item.key} className="barcode-label-card">
                  <div className="barcode-label-name" dir="auto">
                    {item.product.name}
                  </div>
                  <div className="barcode-label-price" dir="ltr">
                    {formatMoney(item.product.salePricePaisa, 'Rs', prefs.numberFormat)}
                  </div>
                  <BarcodeSvg value={item.code} />
                  <div className="barcode-label-code" dir="ltr">
                    {item.code}
                  </div>
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </>
  );
}
