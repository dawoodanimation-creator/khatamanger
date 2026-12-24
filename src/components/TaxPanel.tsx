import { useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { Input } from './ui';
import type { TaxSettings } from '../models/ledger';

const DEFAULT_TAX: TaxSettings = { enabled: false, ratePct: 18, mode: 'exclusive' };

/** Settings card: optional sales tax (GST) added to or contained in new bills. Old bills are never changed. */
export function TaxPanel() {
  const { language } = useI18n();
  const isUr = language === 'ur';
  const { ledger, updateSettings } = useLedger();
  const tax = ledger.settings.tax ?? DEFAULT_TAX;
  const [rateText, setRateText] = useState(String(tax.ratePct));
  const [reg, setReg] = useState(tax.registrationNo ?? '');

  const rate = Math.min(100, Math.max(0, parseFloat(rateText) || 0));
  // Several fields can be changed before a save finishes; always merge into the newest value, never a stale render.
  const latest = useRef<TaxSettings>(tax);
  const pending = useRef(0);
  if (pending.current === 0) latest.current = tax;
  const save = (patch: Partial<TaxSettings>) => {
    const next: TaxSettings = { ...latest.current, ...patch };
    if (next.ratePct <= 0) next.enabled = false;
    if (!next.registrationNo) delete next.registrationNo;
    latest.current = next;
    pending.current += 1;
    void updateSettings({ tax: next }).finally(() => {
      pending.current -= 1;
    });
  };

  return (
    <div className="tw-space-y-3 tw-rounded-lg tw-border tw-border-border tw-p-3 tw-text-sm">
      <label className="tw-flex tw-min-h-[44px] tw-items-start tw-gap-3">
        <input
          type="checkbox"
          className="tw-mt-0.5 tw-h-6 tw-w-6 tw-shrink-0"
          checked={tax.enabled}
          onChange={e => save({ enabled: e.target.checked, ratePct: rate || tax.ratePct })}
        />
        <span>
          <strong>{isUr ? 'بل پر سیلز ٹیکس (GST) لگائیں' : 'Charge sales tax (GST) on bills'}</strong>
          <span className="tw-block tw-text-xs tw-text-muted-foreground">
            {isUr
              ? 'صرف نئے بلوں پر لگے گا۔ پرانے بل نہیں بدلیں گے۔ ٹیکس آمدن میں نہیں گنا جاتا۔'
              : 'Applies to new bills only. Old bills never change. Tax is not counted as your income.'}
          </span>
        </span>
      </label>

      {tax.enabled && (
        <>
          <div className="tw-flex tw-items-center tw-gap-3">
            <label htmlFor="tax-rate" className="tw-shrink-0">
              {isUr ? 'شرح (%)' : 'Rate (%)'}
            </label>
            <div className="tw-w-24 tw-shrink-0">
              <Input
                id="tax-rate"
                type="number"
                min="0"
                max="100"
                step="any"
                dir="ltr"
                value={rateText}
                onChange={e => setRateText(e.target.value)}
                onBlur={() => {
                  setRateText(String(rate));
                  save({ ratePct: rate });
                }}
              />
            </div>
          </div>

          <div role="radiogroup" aria-label={isUr ? 'ٹیکس کا طریقہ' : 'How tax is charged'} className="tw-grid tw-gap-2">
            {(
              [
                ['exclusive', isUr ? 'قیمت کے اوپر ٹیکس جمع ہو' : 'Add tax on top of the price', isUr ? 'مثال: 100 کی چیز، 18% ٹیکس، گاہک 118 دے گا' : 'Example: item 100, 18% tax, customer pays 118'],
                ['inclusive', isUr ? 'قیمت میں ٹیکس شامل ہے' : 'Price already includes tax', isUr ? 'مثال: 118 کی چیز میں 18 ٹیکس شامل ہے' : 'Example: item 118 already contains 18 tax'],
              ] as const
            ).map(([value, label, hint]) => (
              <label
                key={value}
                className="tw-flex tw-min-h-[44px] tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-border tw-p-3"
              >
                <input
                  type="radio"
                  name="tax-mode"
                  className="tw-mt-0.5 tw-h-5 tw-w-5 tw-shrink-0"
                  checked={tax.mode === value}
                  onChange={() => save({ mode: value })}
                />
                <span>
                  <strong>{label}</strong>
                  <span className="tw-block tw-text-xs tw-text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="tw-space-y-1">
            <label htmlFor="tax-reg">{isUr ? 'این ٹی این / ایس ٹی آر این (رسید پر چھپے گا)' : 'NTN / STRN (printed on receipts)'}</label>
            <Input
              id="tax-reg"
              type="text"
              dir="ltr"
              maxLength={40}
              value={reg}
              onChange={e => setReg(e.target.value)}
              onBlur={() => save({ registrationNo: reg.trim() || undefined })}
            />
          </div>
        </>
      )}
    </div>
  );
}
