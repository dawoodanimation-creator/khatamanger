import type { Product } from '../models/product';

export type LabelPresetId = 'a4_3x8' | 'a4_2x5' | 'thermal_50x30';

export interface LabelPreset {
  id: LabelPresetId;
  nameEn: string;
  nameUr: string;
  pageSize: 'A4' | '50mm 30mm';
  columns: number;
  rows: number;
  perSheet: number;
  labelWidthMm: number;
  labelHeightMm: number;
}

export const LABEL_PRESETS: Record<LabelPresetId, LabelPreset> = {
  a4_3x8: {
    id: 'a4_3x8',
    nameEn: 'A4 Sheet (3×8 · 24 labels)',
    nameUr: 'A4 شیٹ (3×8 · 24 لیبل)',
    pageSize: 'A4',
    columns: 3,
    rows: 8,
    perSheet: 24,
    labelWidthMm: 64,
    labelHeightMm: 34,
  },
  a4_2x5: {
    id: 'a4_2x5',
    nameEn: 'A4 Sheet (2×5 · 10 labels)',
    nameUr: 'A4 شیٹ (2×5 · 10 لیبل)',
    pageSize: 'A4',
    columns: 2,
    rows: 5,
    perSheet: 10,
    labelWidthMm: 95,
    labelHeightMm: 52,
  },
  thermal_50x30: {
    id: 'thermal_50x30',
    nameEn: 'Single Thermal Label (50×30mm)',
    nameUr: 'سنگل تھرمل لیبل (50×30mm)',
    pageSize: '50mm 30mm',
    columns: 1,
    rows: 1,
    perSheet: 1,
    labelWidthMm: 50,
    labelHeightMm: 30,
  },
};

export interface LabelPageChunk<T> {
  pageIndex: number;
  items: T[];
}

/**
 * Computes pagination chunks and total sheets needed for a given label preset.
 */
export function paginateLabels<T>(
  items: T[],
  presetId: LabelPresetId
): { sheets: LabelPageChunk<T>[]; perSheet: number; totalSheets: number } {
  const preset = LABEL_PRESETS[presetId];
  const perSheet = preset.columns * preset.rows;
  if (items.length === 0) {
    return { sheets: [], perSheet, totalSheets: 0 };
  }

  const sheets: LabelPageChunk<T>[] = [];
  for (let i = 0; i < items.length; i += perSheet) {
    sheets.push({
      pageIndex: sheets.length,
      items: items.slice(i, i + perSheet),
    });
  }

  return {
    sheets,
    perSheet,
    totalSheets: sheets.length,
  };
}

/**
 * Computes EAN-13 check digit for a 12-digit numeric string.
 */
export function computeEan13CheckDigit(twelveDigits: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

/**
 * Generates an internal EAN-13 (prefix 200 = in-store internal use) unique within the shop.
 */
export function generateUniqueShopBarcode(
  existingProducts: Product[],
  shopId: string,
  extraUsed: Set<string> = new Set()
): string {
  const used = new Set<string>(extraUsed);
  for (const p of existingProducts) {
    if ((p.shopId === shopId || (!p.shopId && shopId === 'shop_default')) && p.barcode) {
      used.add(p.barcode.trim());
    }
  }

  for (let attempt = 0; attempt < 200; attempt++) {
    const rand9 = String(Math.floor(100000000 + Math.random() * 900000000));
    const base12 = `200${rand9}`;
    const candidate = `${base12}${computeEan13CheckDigit(base12)}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  // Deterministic fallback using timestamp
  const tail9 = String(Date.now()).slice(-9).padStart(9, '0');
  const base12 = `200${tail9}`;
  return `${base12}${computeEan13CheckDigit(base12)}`;
}
