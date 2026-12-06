import { describe, expect, it } from 'vitest';
import { parseQuickEntry } from './quickEntryParser';
import type { Customer } from '../models/customer';

const customers: Customer[] = [
  { id: 'c1', name: 'Ali Khan', phone: '03001234567', note: '' },
  { id: 'c2', name: 'Sana Tariq', phone: '03017654321', note: '' },
];

describe('parseQuickEntry', () => {
  it('parses udhaar/credit entries', () => {
    const res = parseQuickEntry('Ali 500 udhaar', customers);
    expect(res).not.toBeNull();
    expect(res?.customer.id).toBe('c1');
    expect(res?.amountPaisa).toBe(50000);
    expect(res?.type).toBe('credit');
  });

  it('parses payment/wasool entries', () => {
    const res = parseQuickEntry('Sana 1,000 payment', customers);
    expect(res).not.toBeNull();
    expect(res?.customer.id).toBe('c2');
    expect(res?.amountPaisa).toBe(100000);
    expect(res?.type).toBe('payment');
  });

  it('returns null when customer or amount is missing', () => {
    expect(parseQuickEntry('Unknown 500 udhaar', customers)).toBeNull();
    expect(parseQuickEntry('Ali udhaar', customers)).toBeNull();
    expect(parseQuickEntry('', customers)).toBeNull();
  });
});
