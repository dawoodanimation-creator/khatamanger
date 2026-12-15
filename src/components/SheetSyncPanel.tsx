import { useEffect, useState } from 'react';
import { Sheet } from 'lucide-react';
import { useI18n } from '../i18n';
import { Button, Input } from './ui';
import {
  flushSheetQueue,
  getSheetConfig,
  isSheetReady,
  readQueue,
  readSheetStatus,
  saveSheetConfig,
  SHEET_EVENT,
  testSheetConnection,
} from '../services/sheetSync';

/** Settings card: connect the owner's own Google Sheet (Apps Script web app) to receive stock and sale rows. */
export function SheetSyncPanel() {
  const { language } = useI18n();
  const isUr = language === 'ur';
  const [cfg, setCfg] = useState(getSheetConfig);
  const [pending, setPending] = useState(() => readQueue().length);
  const [status, setStatus] = useState(readSheetStatus);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const on = () => {
      setPending(readQueue().length);
      setStatus(readSheetStatus());
    };
    window.addEventListener(SHEET_EVENT, on);
    return () => window.removeEventListener(SHEET_EVENT, on);
  }, []);

  const urlOk = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(cfg.url.trim());
  const tokenOk = cfg.token.trim().length >= 8;

  async function test() {
    setBusy(true);
    setMsg('');
    const r = await testSheetConnection({ ...cfg, url: cfg.url.trim(), token: cfg.token.trim() });
    setMsg(r.ok ? (isUr ? 'جڑ گیا۔ شیٹ تیار ہے۔' : r.message) : r.message);
    if (r.ok) {
      const next = { ...cfg, enabled: true };
      setCfg(next);
      saveSheetConfig(next);
      void flushSheetQueue();
    }
    setBusy(false);
  }

  const when = status ? new Date(status.at).toLocaleString(isUr ? 'ur-PK' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : null;

  return (
    <div className="tw-grid tw-gap-2 tw-rounded-lg tw-border tw-border-border tw-p-3">
      <div className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-font-semibold">
        <Sheet size={16} aria-hidden="true" />
        {isUr ? 'گوگل شیٹ رجسٹر' : 'Google Sheet register'}
      </div>
      <p className="tw-m-0 tw-text-xs tw-text-muted-foreground">
        {isUr
          ? 'ہر اسٹاک انٹری اور فروخت کی لائن آپ کی اپنی گوگل شیٹ میں ایک قطار بن کر جاتی ہے۔ سیٹ اپ کے مراحل docs/google-sheet/SETUP.md میں ہیں۔'
          : 'Every stock entry and sale line is added as a row in your own Google Sheet. Setup steps: docs/google-sheet/SETUP.md.'}
      </p>
      <label className="tw-grid tw-gap-1 tw-text-xs tw-font-medium">
        {isUr ? 'ویب ایپ کا پتہ (.../exec)' : 'Web app address (.../exec)'}
        <Input
          type="url"
          inputMode="url"
          autoComplete="off"
          value={cfg.url}
          onChange={e => setCfg({ ...cfg, url: e.target.value })}
          placeholder="https://script.google.com/macros/s/…/exec"
        />
      </label>
      <label className="tw-grid tw-gap-1 tw-text-xs tw-font-medium">
        {isUr ? 'خفیہ ٹوکن' : 'Secret token'}
        <Input
          type="password"
          autoComplete="off"
          value={cfg.token}
          onChange={e => setCfg({ ...cfg, token: e.target.value })}
        />
      </label>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button type="button" size="sm" disabled={busy || !urlOk || !tokenOk} onClick={() => void test()}>
          {isUr ? 'جانچیں اور آن کریں' : 'Test and turn on'}
        </Button>
        {cfg.enabled && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const next = { ...cfg, enabled: false };
              setCfg(next);
              saveSheetConfig(next);
              setMsg(isUr ? 'بند کر دیا' : 'Turned off');
            }}
          >
            {isUr ? 'بند کریں' : 'Turn off'}
          </Button>
        )}
        {cfg.enabled && isSheetReady(cfg) && pending > 0 && (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void flushSheetQueue()}>
            {isUr ? 'ابھی بھیجیں' : 'Send now'}
          </Button>
        )}
      </div>
      <p className="tw-m-0 tw-text-xs" role="status">
        {cfg.enabled ? (isUr ? 'آن ہے' : 'On') : isUr ? 'بند ہے' : 'Off'}
        {cfg.enabled && ` · ${isUr ? 'بھیجنے کے منتظر' : 'Waiting to send'}: ${pending}`}
        {cfg.enabled && status && ` · ${status.ok ? (isUr ? 'آخری کامیاب' : 'Last sent') : isUr ? 'آخری کوشش ناکام' : 'Last try failed'}: ${when}`}
        {cfg.enabled && status && !status.ok && status.error ? ` (${status.error})` : ''}
      </p>
      {msg && <p className="tw-m-0 tw-text-xs tw-font-medium" role="status">{msg}</p>}
    </div>
  );
}
