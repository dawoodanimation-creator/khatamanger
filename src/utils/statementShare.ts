import type { Customer } from '../models/customer';
import type { Language, ProfileSettings } from '../models/ledger';
import type { HistoryEntry } from './balance';
import { localDate, todayISO } from './dates';
import { formatMoney } from './numberFormat';
import { latinDigits } from './phone';
import { whatsAppPhone } from './reminders';
import type { NumberFormatMode } from './uiPrefs';

export function buildStatementPdfFileName(
  customer: Pick<Customer, 'name' | 'phone'>,
  dateIso: string = todayISO()
): string {
  const slug = customer.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const phoneDigits = latinDigits(customer.phone).replace(/[^0-9]/g, '');
  const fallback = phoneDigits || 'customer';
  return `statement-${slug || fallback}-${dateIso}.pdf`;
}

export function buildStatementWhatsAppText(
  customer: Customer,
  history: HistoryEntry[],
  currentBalance: number,
  currencyLabel: string,
  numberFormat: NumberFormatMode,
  language: Language,
  profile?: ProfileSettings
): string {
  const isUrdu = language === 'ur';
  const recent = history.slice(-20);
  const lines: string[] = [];

  const title = profile?.shopName
    ? `*${profile.shopName}*`
    : isUrdu
      ? `*کھاتہ مینیجر - حساب کی تفصیل*`
      : `*Khata Manager - Account Statement*`;
  lines.push(title);
  if (profile?.ownerName || profile?.phone) {
    lines.push([profile.ownerName, profile.phone].filter(Boolean).join(' • '));
  }
  lines.push(`${isUrdu ? 'گاہک' : 'Customer'}: ${customer.name}`);
  lines.push(
    `${isUrdu ? 'موجودہ بقایا' : 'Current balance'}: ${formatMoney(
      currentBalance,
      currencyLabel,
      numberFormat
    )}`
  );
  lines.push('');

  if (recent.length > 0) {
    lines.push(isUrdu ? `*آخری ${recent.length} اندراجات:*` : `*Last ${recent.length} entries:*`);
    for (const entry of recent) {
      const tx = entry.transaction;
      const sign = tx.kind === 'credit' ? '+' : '-';
      const label =
        tx.kind === 'credit'
          ? isUrdu
            ? 'ادھار'
            : 'Udhaar'
          : isUrdu
          ? 'وصولی'
          : 'Payment';
      lines.push(
        `• ${localDate(tx.date, language)} | ${label} ${sign}${formatMoney(
          tx.amountPaisa,
          currencyLabel,
          numberFormat
        )}`
      );
    }
  }

  return lines.join('\n');
}

export function statementWhatsAppLink(
  customer: Customer,
  history: HistoryEntry[],
  currentBalance: number,
  currencyLabel: string,
  numberFormat: NumberFormatMode,
  language: Language,
  profile?: ProfileSettings
): string {
  const text = buildStatementWhatsAppText(
    customer,
    history,
    currentBalance,
    currencyLabel,
    numberFormat,
    language,
    profile
  );
  const phone = whatsAppPhone(customer.phone);
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}
