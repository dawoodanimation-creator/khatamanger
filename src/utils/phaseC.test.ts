import { describe, expect, it } from 'vitest';
import { decodeLedger, encodeLedger } from './backup';
import { evaluateAmountExpression } from './calculator';
import { findCustomerDuplicateMatches, findRecentDuplicateTransaction } from './duplicateCheck';
import { normaliseE164Phone, whatsAppPhone } from './reminders';
import { buildReminderByLanguage } from './reminderTemplates';
import { buildStatementPdfFileName } from './statementShare';
import type { Ledger } from '../models/ledger';

describe('Phase C: phone normalisation', () => {
  it('normalises 03xx, +92, 0092, 92, and Urdu digits to E.164', () => {
    expect(whatsAppPhone('0300-1234567')).toBe('923001234567');
    expect(whatsAppPhone('+92 300 1234567')).toBe('923001234567');
    expect(whatsAppPhone('00923001234567')).toBe('923001234567');
    expect(whatsAppPhone('923001234567')).toBe('923001234567');
    expect(normaliseE164Phone('0300-1234567')).toBe('+923001234567');
    expect(normaliseE164Phone('۰۳۰۰۱۲۳۴۵۶۷')).toBe('+923001234567');
  });
});

describe('Phase C: message templating (3 languages)', () => {
  const profile = { shopName: 'Imran Electronics', paymentNumber: '0300-1234567' };

  it('builds Roman Urdu, Urdu, and English messages with shop and payment number', () => {
    const roman = buildReminderByLanguage('roman', 'Ali Khan', 'Rs 5,000', profile);
    expect(roman).toContain('Ali Khan');
    expect(roman).toContain('Imran Electronics');
    expect(roman).toContain('Rs 5,000');
    expect(roman).toContain('0300-1234567');

    const ur = buildReminderByLanguage('ur', 'علی خان', 'Rs 5,000', profile);
    expect(ur).toContain('علی خان');
    expect(ur).toContain('Imran Electronics');
    expect(ur).toContain('0300-1234567');

    const en = buildReminderByLanguage('en', 'Ali Khan', 'Rs 5,000', profile);
    expect(en).toContain('Ali Khan');
    expect(en).toContain('Imran Electronics');
    expect(en).toContain('0300-1234567');
  });

  it('omits payment number cleanly when not configured', () => {
    const roman = buildReminderByLanguage('roman', 'Ali', 'Rs 1,000', { shopName: 'My Shop' });
    expect(roman).not.toContain('JazzCash/Easypaisa');
  });
});

describe('Phase C: duplicate detection', () => {
  it('detects duplicate customers by phone or name', () => {
    const customers = [
      { id: 'c1', name: 'Ali Khan', phone: '0300-1234567', note: '' },
    ];
    expect(findCustomerDuplicateMatches(customers, { id: '', name: 'Different', phone: '03001234567' }).length).toBe(1);
    expect(findCustomerDuplicateMatches(customers, { id: '', name: 'ali khan', phone: '0311-9999999' }).length).toBe(1);
    expect(findCustomerDuplicateMatches(customers, { id: '', name: 'Sana', phone: '0311-9999999' }).length).toBe(0);
  });

  it('detects identical amount+kind on same customer within 2 minutes', () => {
    const now = Date.parse('2026-11-30T12:00:00.000Z');
    const txs = [
      {
        id: 't1',
        customerId: 'c1',
        kind: 'credit' as const,
        amountPaisa: 50000,
        date: '2026-11-30T00:00:00.000',
        createdAt: '2026-11-30T11:58:30.000Z',
        note: '',
      },
    ];
    expect(findRecentDuplicateTransaction(txs, 'c1', 'credit', 50000, now)).not.toBeNull();
    expect(findRecentDuplicateTransaction(txs, 'c1', 'payment', 50000, now)).toBeNull();
    expect(findRecentDuplicateTransaction(txs, 'c1', 'credit', 60000, now)).toBeNull();
    expect(findRecentDuplicateTransaction(txs, 'c1', 'credit', 50000, now + 5 * 60 * 1000)).toBeNull();
  });
});

describe('Phase C: safe calculator parser', () => {
  it('evaluates arithmetic expressions without eval', () => {
    expect(evaluateAmountExpression('500+250*2')).toBe(1000);
    expect(evaluateAmountExpression('(500+250)*2')).toBe(1500);
    expect(evaluateAmountExpression('1000/4 + 50.5')).toBe(300.5);
    expect(evaluateAmountExpression('۵۰۰+۲۵۰')).toBe(750);
  });

  it('rejects plain numbers, division by zero, and unsafe strings', () => {
    expect(evaluateAmountExpression('500')).toBeNull();
    expect(evaluateAmountExpression('100/0')).toBeNull();
    expect(evaluateAmountExpression('alert(1)')).toBeNull();
    expect(evaluateAmountExpression('500-600')).toBeNull();
  });
});

describe('Phase C: profile persistence and v1/v2 migration', () => {
  it('migrates v1 backup cleanly', () => {
    const v1 = JSON.stringify({
      schemaVersion: 1,
      customers: [{ id: 'c1', name: 'Ali', phone: '0300-1234567', note: '' }],
      transactions: [],
      settings: { language: 'en', darkMode: false },
    });
    const decoded = decodeLedger(v1);
    expect(decoded.customers).toHaveLength(1);
    expect(decoded.settings.profile).toBeUndefined();
  });

  it('round-trips v2 profile paymentNumber, paymentQrDataUrl, and lastRemindedAt', () => {
    const qr = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const ledger: Ledger = {
      customers: [
        {
          id: 'c1',
          name: 'علی خان',
          phone: '0300-1234567',
          note: 'نوٹ',
          lastRemindedAt: '2026-11-30T10:00:00.000Z',
        },
      ],
      transactions: [],
      settings: {
        language: 'ur',
        darkMode: false,
        profile: {
          shopName: 'Imran Electronics',
          ownerName: 'Imran',
          phone: '0300-1234567',
          paymentNumber: '0312-7654321',
          paymentQrDataUrl: qr,
        },
      },
      expenses: [],
      expenseCategories: [],
      budgets: [],
    };
    const decoded = decodeLedger(encodeLedger(ledger));
    expect(decoded.settings.profile?.paymentNumber).toBe('0312-7654321');
    expect(decoded.settings.profile?.paymentQrDataUrl).toBe(qr);
    expect(decoded.customers[0].lastRemindedAt).toBe('2026-11-30T10:00:00.000Z');
  });
});

describe('Phase C cleanup: statement PDF file name', () => {
  it('uses safe phone-date fallback when name has no latin letters', () => {
    expect(buildStatementPdfFileName({ name: 'علی خان', phone: '0300-1234567' }, '2026-11-30')).toBe(
      'statement-03001234567-2026-11-30.pdf'
    );
    expect(buildStatementPdfFileName({ name: 'Ali Khan', phone: '0300-1234567' }, '2026-11-30')).toBe(
      'statement-ali-khan-2026-11-30.pdf'
    );
  });
});
