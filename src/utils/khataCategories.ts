import type { Language } from '../models/ledger';
import type { TranslationKey } from '../i18n';
import { categoriesForShopTypes } from './shopPresets';

export const PRESET_CUSTOMER_CATEGORIES: Array<{ value: string; labelKey: TranslationKey }> = [
  { value: 'Regular', labelKey: 'catRegular' },
  { value: 'Wholesale', labelKey: 'catWholesale' },
  { value: 'VIP', labelKey: 'catVip' },
  { value: 'Family', labelKey: 'catFamily' },
  { value: 'Friend/Neighbour', labelKey: 'catFriend' },
  { value: 'Staff', labelKey: 'catStaff' },
  { value: 'Supplier', labelKey: 'catSupplier' },
];

export function translateCustomerCategory(
  raw: string | undefined,
  t: (key: TranslationKey) => string
): string {
  const clean = raw?.trim();
  if (!clean) return '';
  const preset = PRESET_CUSTOMER_CATEGORIES.find(
    p => p.value.toLowerCase() === clean.toLowerCase()
  );
  if (preset) return t(preset.labelKey);
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

const GENERAL_UDHAAR_KEY_MAP: Record<string, TranslationKey> = {
  'rashan/grocery': 'udhaarGrocery',
  rashan: 'udhaarGrocery',
  grocery: 'udhaarGrocery',
  dairy: 'udhaarDairy',
  'vegetables & fruit': 'udhaarVegFruit',
  medicine: 'udhaarMedicine',
  'mobile load': 'udhaarMobileLoad',
  clothes: 'udhaarClothes',
  hardware: 'udhaarHardware',
  services: 'udhaarServices',
  'cash udhaar': 'udhaarCash',
  other: 'udhaarOther',
};

export function getUdhaarCategoryOptions(opts: {
  shopTypes?: string[];
  customShopTypes?: string[];
  customUdhaarCategories?: string[];
  usedValues: Map<string, number>;
  language: Language;
  t: (key: TranslationKey) => string;
}): Array<{ value: string; label: string; count: number }> {
  const presetCats = categoriesForShopTypes(opts.shopTypes, opts.customShopTypes).map(c => ({
    value: c.nameEn,
    label: opts.language === 'ur' ? c.nameUr : c.nameEn,
  }));

  const seen = new Set<string>();
  const result: Array<{ value: string; label: string; count: number }> = [];

  const addOption = (value: string, label: string) => {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    let count = 0;
    for (const [usedKey, usedCount] of opts.usedValues.entries()) {
      if (usedKey.toLowerCase() === key) count += usedCount;
    }
    result.push({ value, label, count });
  };

  for (const p of presetCats) addOption(p.value, p.label);
  for (const c of opts.customUdhaarCategories ?? []) addOption(c, c);

  for (const [usedVal] of opts.usedValues.entries()) {
    const lower = usedVal.toLowerCase();
    const mappedKey = GENERAL_UDHAAR_KEY_MAP[lower];
    addOption(usedVal, mappedKey ? opts.t(mappedKey) : usedVal);
  }

  return result;
}
