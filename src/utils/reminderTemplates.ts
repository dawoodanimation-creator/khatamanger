import type { Customer } from '../models/customer';
import type { ProfileSettings } from '../models/ledger';
import { translate } from '../i18n';
import { formatMoney } from './numberFormat';
import { latinDigits } from './phone';
import { whatsAppPhone } from './reminders';
import type { NumberFormatMode } from './uiPrefs';

export type ReminderLang = 'en' | 'ur' | 'roman';

export const REMINDER_PRESETS: Record<ReminderLang, string> = {
  en: 'Assalam o Alaikum {name}, your balance at {shop} is {amount}. Payment: JazzCash/Easypaisa {number}. Thank you.',
  ur: 'السلام علیکم {name}، {shop} کے کھاتہ میں آپ کا بقایا {amount} ہے۔ ادائیگی: JazzCash/Easypaisa {number}۔ شکریہ۔',
  roman:
    'Assalam o Alaikum {name}, {shop} ke khata mein aap ka baqaya {amount} hai. Payment: JazzCash/Easypaisa {number}. Shukriya.',
};

export function buildReminderByLanguage(
  lang: ReminderLang,
  customerName: string,
  formattedAmount: string,
  profile?: ProfileSettings
): string {
  const shop = profile?.shopName?.trim() || (lang === 'ur' ? 'کھاتہ' : 'Khata Manager');
  const payNum = profile?.paymentNumber?.trim();

  if (lang === 'ur') {
    const payPart = payNum ? ` ادائیگی: JazzCash/Easypaisa ${payNum}۔` : '';
    return `السلام علیکم ${customerName}، ${shop} کے کھاتہ میں آپ کا بقایا ${formattedAmount} ہے۔${payPart} شکریہ۔`;
  }
  if (lang === 'roman') {
    const payPart = payNum ? ` Payment: JazzCash/Easypaisa ${payNum}.` : '';
    return `Assalam o Alaikum ${customerName}, ${shop} ke khata mein aap ka baqaya ${formattedAmount} hai.${payPart} Shukriya.`;
  }
  const payPart = payNum ? ` Payment: JazzCash/Easypaisa ${payNum}.` : '';
  return `Assalam o Alaikum ${customerName}, your balance at ${shop} is ${formattedAmount}.${payPart} Thank you.`;
}

export function formatReminderWithTemplate(
  template: string | null,
  customerName: string,
  formattedAmount: string,
  profile?: ProfileSettings
): string {
  if (!template || !template.trim()) {
    return translate('en', 'reminderTemplate', { name: customerName, amount: formattedAmount });
  }
  const shop = profile?.shopName?.trim() || 'Khata Manager';
  const payNum = profile?.paymentNumber?.trim() || '';
  let msg = template
    .replace(/\{name\}/g, customerName)
    .replace(/\{amount\}/g, formattedAmount)
    .replace(/\{shop\}/g, shop)
    .replace(/\{number\}/g, payNum);
  if (!payNum) {
    msg = msg.replace(/\s*(?:Payment|ادائیگی):\s*JazzCash\/Easypaisa\s*[.۔]?/gi, '');
  }
  return msg.replace(/\s{2,}/g, ' ').trim();
}

export function buildCustomReminderMessage(
  customer: Customer,
  balance: number,
  template: string | null,
  numberFormat: NumberFormatMode,
  currencyLabel: string,
  profile?: ProfileSettings
): string {
  const formattedAmount = formatMoney(balance, currencyLabel, numberFormat);
  const base = formatReminderWithTemplate(template, customer.name, formattedAmount, profile);
  if (template && template.includes('{shop}')) return base;
  const sigParts = [profile?.shopName, profile?.ownerName, profile?.phone].filter(Boolean);
  return sigParts.length > 0 ? `${base} (${sigParts.join(' - ')})` : base;
}

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const normalized = whatsAppPhone(phone);
  return normalized ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}` : null;
}

export function buildSmsUrl(phone: string, message: string): string | null {
  const clean = latinDigits(phone).replace(/[^0-9+]/g, '');
  return clean ? `sms:${clean}?body=${encodeURIComponent(message)}` : null;
}

export function buildCustomReminderLink(
  customer: Customer,
  balance: number,
  whatsapp: boolean,
  template: string | null,
  numberFormat: NumberFormatMode,
  currencyLabel: string,
  profile?: ProfileSettings
): string | null {
  if (balance <= 0) return null;
  const message = buildCustomReminderMessage(
    customer,
    balance,
    template,
    numberFormat,
    currencyLabel,
    profile
  );
  return whatsapp ? buildWhatsAppUrl(customer.phone, message) : buildSmsUrl(customer.phone, message);
}
