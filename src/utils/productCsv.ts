import type { Product, ProductUnit } from '../models/product';

export interface CsvImportError {
  row: number;
  reason: string;
}

export interface CsvImportPreview {
  newCount: number;
  updateCount: number;
  errors: CsvImportError[];
  parsedProducts: {
    product: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'stockQty'>;
    initialStock: number;
    existingId?: string;
  }[];
}

const VALID_UNITS: Set<ProductUnit> = new Set(['pcs', 'kg', 'g', 'litre', 'dozen', 'packet']);

export function exportProductsToCsv(products: Product[]): string {
  const headers = [
    'name',
    'barcode',
    'sku',
    'category',
    'unit',
    'cost_price',
    'sale_price',
    'initial_stock',
    'low_stock_level',
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === undefined || val === null) return '';
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = products.map(p => {
    return [
      escapeCsv(p.name),
      escapeCsv(p.barcode || ''),
      escapeCsv(p.sku || ''),
      escapeCsv(p.category || ''),
      escapeCsv(p.unit || 'pcs'),
      escapeCsv((p.costPricePaisa / 100).toFixed(2)),
      escapeCsv((p.salePricePaisa / 100).toFixed(2)),
      escapeCsv(p.stockQty),
      escapeCsv(p.lowStockLevel ?? 5),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Parses simple CSV line respecting quotes.
 */
function parseCsvLine(text: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

export function parseProductsCsv(
  csvText: string,
  existingProducts: Product[],
  shopId: string
): CsvImportPreview {
  const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
  const errors: CsvImportError[] = [];
  const parsedProducts: CsvImportPreview['parsedProducts'] = [];

  if (lines.length <= 1) {
    return { newCount: 0, updateCount: 0, errors, parsedProducts };
  }

  // Find header indices
  const headerCols = parseCsvLine(lines[0]).map(h => h.toLowerCase().replace(/[\s_-]+/g, ''));
  const getIndex = (name: string) => headerCols.findIndex(h => h.includes(name));

  const nameIdx = getIndex('name');
  const barcodeIdx = getIndex('barcode');
  const skuIdx = getIndex('sku');
  const catIdx = getIndex('category');
  const unitIdx = getIndex('unit');
  const costIdx = getIndex('cost');
  const saleIdx = getIndex('sale');
  const stockIdx = getIndex('stock');
  const lowIdx = getIndex('low');

  if (nameIdx === -1) {
    errors.push({ row: 1, reason: 'Missing "name" header column' });
    return { newCount: 0, updateCount: 0, errors, parsedProducts };
  }

  let newCount = 0;
  let updateCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1;
    const cols = parseCsvLine(lines[i]);
    const name = cols[nameIdx]?.trim();

    if (!name) {
      errors.push({ row: rowNum, reason: 'Product name is required' });
      continue;
    }

    const barcode = barcodeIdx !== -1 ? cols[barcodeIdx]?.trim() || undefined : undefined;
    const sku = skuIdx !== -1 ? cols[skuIdx]?.trim() || undefined : undefined;
    const category = catIdx !== -1 ? cols[catIdx]?.trim() || undefined : undefined;

    let unit: ProductUnit = 'pcs';
    const rawUnit = unitIdx !== -1 ? cols[unitIdx]?.trim().toLowerCase() : '';
    if (rawUnit && VALID_UNITS.has(rawUnit as ProductUnit)) {
      unit = rawUnit as ProductUnit;
    }

    const rawCost = costIdx !== -1 ? parseFloat(cols[costIdx] || '0') : 0;
    const rawSale = saleIdx !== -1 ? parseFloat(cols[saleIdx] || '0') : 0;
    const costPricePaisa = isNaN(rawCost) || rawCost < 0 ? 0 : Math.round(rawCost * 100);
    const salePricePaisa = isNaN(rawSale) || rawSale < 0 ? 0 : Math.round(rawSale * 100);

    const rawStock = stockIdx !== -1 ? parseFloat(cols[stockIdx] || '0') : 0;
    const initialStock = isNaN(rawStock) ? 0 : rawStock;

    const rawLow = lowIdx !== -1 ? parseFloat(cols[lowIdx] || '5') : 5;
    const lowStockLevel = isNaN(rawLow) || rawLow < 0 ? 5 : rawLow;

    // Check if matching existing product in this shop by barcode or sku
    const existing = existingProducts.find(
      p =>
        (p.shopId === shopId || !p.shopId) &&
        ((barcode && p.barcode && p.barcode === barcode) || (sku && p.sku && p.sku === sku))
    );

    if (existing) {
      updateCount++;
    } else {
      newCount++;
    }

    parsedProducts.push({
      existingId: existing?.id,
      initialStock,
      product: {
        shopId,
        name,
        barcode,
        sku,
        category,
        unit,
        costPricePaisa,
        salePricePaisa,
        lowStockLevel,
      },
    });
  }

  return {
    newCount,
    updateCount,
    errors,
    parsedProducts,
  };
}
