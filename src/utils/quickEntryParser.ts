import type { Customer } from '../models/customer';

export interface ParsedQuickEntry {
  customer: Customer;
  amountPaisa: number;
  type: 'credit' | 'payment';
  note: string;
}

const PAYMENT_KEYWORDS = new Set([
  'payment',
  'paid',
  'pay',
  'wasool',
  'jama',
  'received',
  'rec',
  'وصول',
  'جمع',
]);

const CREDIT_KEYWORDS = new Set([
  'udhaar',
  'udhar',
  'credit',
  'khata',
  'bill',
  'ادھار',
  'کھاتہ',
]);

export function parseQuickEntry(
  input: string,
  customers: Customer[]
): ParsedQuickEntry | null {
  const trimmed = input.trim();
  if (!trimmed || customers.length === 0) return null;

  const tokens = trimmed.split(/\s+/);
  let amountRs: number | null = null;
  let amountIdx = -1;

  for (let i = 0; i < tokens.length; i++) {
    const cleaned = tokens[i].replace(/,/g, '');
    if (/^\d+(\.\d{1,2})?$/.test(cleaned)) {
      const val = parseFloat(cleaned);
      if (val > 0) {
        amountRs = val;
        amountIdx = i;
        break;
      }
    }
  }

  if (amountRs === null || amountIdx < 0) return null;

  let type: 'credit' | 'payment' = 'credit';
  const nameTokens: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    if (i === amountIdx) continue;
    const lower = tokens[i].toLowerCase();
    if (PAYMENT_KEYWORDS.has(lower)) {
      type = 'payment';
    } else if (CREDIT_KEYWORDS.has(lower)) {
      type = 'credit';
    } else {
      nameTokens.push(tokens[i]);
    }
  }

  const query = nameTokens.join(' ').trim().toLowerCase();
  if (!query) return null;

  const exact = customers.find(c => c.name.trim().toLowerCase() === query);
  const starts = customers.find(c => c.name.trim().toLowerCase().startsWith(query));
  const includes = customers.find(c => c.name.trim().toLowerCase().includes(query));
  const customer = exact || starts || includes;

  if (!customer) return null;

  return {
    customer,
    amountPaisa: Math.round(amountRs * 100),
    type,
    note: trimmed,
  };
}
