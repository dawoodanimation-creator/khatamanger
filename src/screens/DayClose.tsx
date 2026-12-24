import { useMemo, useState } from 'react';
import { Printer, Share2 } from 'lucide-react';
import { Header } from '../components/Header';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop } from '../utils/shops';
import { todayISO } from '../utils/dates';
import { computeDayClose } from '../utils/dayClose';

const METHOD: Record<string, [string, string]> = {
  cash: ['Cash', 'نقد'],
  jazzcash: ['JazzCash', 'جیز کیش'],
  easypaisa: ['Easypaisa', 'ایزی پیسہ'],
  bank: ['Bank', 'بینک'],
};

/** Daily closing: what was sold, what money should be in hand, returns/voids. Printable and shareable. */
export function DayClose() {
  const { language } = useI18n();
  const isUr = language === 'ur';
  const { ledger } = useLedger();
  const { prefs } = useUiPrefs();
  const shop = getActiveShop(ledger);
  const [date, setDate] = useState(todayISO());
  const d = useMemo(() => computeDayClose(ledger, shop.id, date), [ledger, shop.id, date]);
  const money = (p: number) => formatMoney(p, 'Rs', prefs.numberFormat);
  const mName = (k: string) => (METHOD[k] ? METHOD[k][isUr ? 1 : 0] : k);

  const rows: Array<[string, string, boolean?]> = [
    [isUr ? 'کل بلز' : 'Bills', String(d.bills)],
    [isUr ? 'کل فروخت' : 'Total sales', money(d.salesPaisa), true],
    [isUr ? 'ڈسکاؤنٹ' : 'Discounts', money(d.discountsPaisa)],
    ...(d.taxPaisa > 0
      ? ([[isUr ? 'اس میں سیلز ٹیکس' : 'Sales tax included in sales', money(d.taxPaisa)]] as Array<[string, string, boolean?]>)
      : []),
    [isUr ? 'مجموعی منافع' : 'Gross profit', money(d.profitPaisa)],
    [isUr ? 'آج ادھار پر بیچا' : 'Sold on khata today', money(d.khataPaisa)],
    [isUr ? 'واپسی (ریٹرن)' : 'Returns', `${d.returnsCount} · ${money(d.returnsPaisa)}`],
    [isUr ? 'واپسی میں نقد دیا' : 'Cash given back on returns', money(d.refundsPaisa)],
    [isUr ? 'منسوخ بل' : 'Voided bills', `${d.voidsCount} · ${money(d.voidsPaisa)}`],
  ];
  const text = [
    `${shop.name || 'Shop'} - ${isUr ? 'دن کا حساب' : 'Day close'} ${date}`,
    ...rows.map(([a, b]) => `${a}: ${b}`),
    `${isUr ? 'کاؤنٹر پر وصول' : 'Received at counter'}: ${money(d.receivedPaisa)}`,
    ...Object.entries(d.receivedByMethod).map(([k, v]) => `  ${mName(k)}: ${money(v)}`),
    `${isUr ? 'پرانا ادھار وصول' : 'Old khata collected'}: ${money(d.collectionsPaisa)}`,
    `${isUr ? 'کل ہاتھ/اکاؤنٹ میں' : 'Total in hand / accounts'}: ${money(d.inHandPaisa)}`,
  ].join('\n');

  return (
    <div className="tw-grid tw-gap-3">
      <Header title={isUr ? 'دن کا حساب' : 'Day close'} backTo="/sales" />
      <div className="tw-flex tw-flex-wrap tw-items-end tw-gap-2 tw-px-4 print:tw-hidden">
        <label className="tw-grid tw-gap-1 tw-text-xs tw-font-medium" htmlFor="dayclose-date">
          {isUr ? 'تاریخ' : 'Date'}
          <Input id="dayclose-date" type="date" value={date} max={todayISO()} onChange={e => e.target.value && setDate(e.target.value)} />
        </label>
        <Button type="button" variant="outline" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" />
          <span>{isUr ? 'پرنٹ' : 'Print'}</span>
        </Button>
        <a
          className="tw-inline-flex tw-min-h-[44px] tw-items-center tw-gap-2 tw-rounded-md tw-border tw-border-border tw-px-3 tw-text-sm tw-font-medium"
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
        >
          <Share2 size={16} aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
      </div>
      <div className="tw-grid tw-gap-3 tw-px-4">
        <Card className="tw-grid tw-gap-1 tw-p-3.5">
          {rows.map(([a, b, strong]) => (
            <div key={a} className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-sm">
              <span className="tw-text-muted-foreground">{a}</span>
              <strong className={strong ? 'tw-text-base' : ''} dir="ltr">{b}</strong>
            </div>
          ))}
        </Card>
        <Card className="tw-grid tw-gap-1 tw-p-3.5">
          <h2 className="tw-m-0 tw-text-sm tw-font-bold">{isUr ? 'پیسے کہاں آئے' : 'Where the money came in'}</h2>
          {Object.keys(d.receivedByMethod).length === 0 && Object.keys(d.collectionsByMethod).length === 0 && (
            <p className="tw-m-0 tw-text-xs tw-text-muted-foreground">{isUr ? 'اس دن کوئی وصولی نہیں۔' : 'No money received on this day.'}</p>
          )}
          {Object.entries(d.receivedByMethod).map(([k, v]) => (
            <div key={`r${k}`} className="tw-flex tw-justify-between tw-text-sm">
              <span>{isUr ? 'بل' : 'Bills'} · {mName(k)}</span><strong dir="ltr">{money(v)}</strong>
            </div>
          ))}
          {Object.entries(d.collectionsByMethod).map(([k, v]) => (
            <div key={`c${k}`} className="tw-flex tw-justify-between tw-text-sm">
              <span>{isUr ? 'پرانا ادھار' : 'Old khata'} · {mName(k)}</span><strong dir="ltr">{money(v)}</strong>
            </div>
          ))}
          <div className="tw-mt-1 tw-flex tw-justify-between tw-border-t tw-border-border tw-pt-2 tw-text-sm">
            <span className="tw-font-semibold">{isUr ? 'کل وصول' : 'Total in hand / accounts'}</span>
            <strong dir="ltr">{money(d.inHandPaisa)}</strong>
          </div>
        </Card>
      </div>
    </div>
  );
}
