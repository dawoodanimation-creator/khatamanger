import { useState } from 'react';
import { FlaskConical, X, Trash2, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { countRecordsAfterDemo, emptyResetPatch } from '../utils/demo';
import { getAbVariant } from '../utils/abVariant';
import { Modal } from './Modal';
import { BottomSheet } from './BottomSheet';

const DEMO_BANNER_DISMISSED_KEY = 'khata-preview.demo_banner_dismissed';

export function DemoBanner({ mode = 'banner' }: { mode?: 'banner' | 'chip' }) {
  const { t } = useI18n();
  const { ledger, replaceRecords, clearAllProductPhotos, revision } = useLedger();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DEMO_BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!ledger.isDemo || dismissed) return null;

  const extraCount = countRecordsAfterDemo(ledger);
  const variant = import.meta.env.DEV ? getAbVariant() : 'A';

  async function handleKeep() {
    if (busy) return;
    setBusy(true);
    try {
      await replaceRecords(
        {
          customers: ledger.customers,
          transactions: ledger.transactions,
          isDemo: false,
          demoLoadedAt: undefined,
        },
        revision
      );
      setSheetOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await replaceRecords(emptyResetPatch(ledger), revision);
      if (ok) {
        await clearAllProductPhotos();
        try {
          sessionStorage.removeItem(DEMO_BANNER_DISMISSED_KEY);
        } catch {}
        setConfirmClearOpen(false);
        setSheetOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  function handleDismissSession() {
    try {
      sessionStorage.setItem(DEMO_BANNER_DISMISSED_KEY, '1');
    } catch {}
    setDismissed(true);
  }

  const clearModal = confirmClearOpen && (
    <Modal
      title={t('clearDemoTitle')}
      onDismiss={() => setConfirmClearOpen(false)}
      actions={
        <button
          type="button"
          className="button button-danger"
          disabled={busy}
          onClick={() => void handleClear()}
        >
          <Trash2 size={16} aria-hidden="true" />
          <span>{t('clearDemoData')}</span>
        </button>
      }
    >
      <p style={{ marginBottom: extraCount > 0 ? '10px' : 0 }}>{t('clearDemoBody')}</p>
      {extraCount > 0 && (
        <p className="field-error" role="alert" style={{ fontWeight: 600 }}>
          {t('clearDemoExtraWarn', { count: String(extraCount) })}
        </p>
      )}
    </Modal>
  );

  // Dev-only Variant B: compact chip beside title opening BottomSheet
  if (import.meta.env.DEV && variant === 'B' && mode === 'chip') {
    return (
      <>
        <button
          type="button"
          className="choice-chip is-active"
          style={{ minHeight: '44px', gap: '6px' }}
          onClick={() => setSheetOpen(true)}
        >
          <FlaskConical size={14} aria-hidden="true" />
          <span>{t('demoBannerText')}</span>
        </button>
        {sheetOpen && (
          <BottomSheet title={t('demoBannerText')} onDismiss={() => setSheetOpen(false)}>
            <div className="stack" style={{ gap: '10px' }}>
              <button
                type="button"
                className="button button-primary"
                disabled={busy}
                onClick={() => void handleKeep()}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{t('keepStartUsing')}</span>
              </button>
              <button
                type="button"
                className="button button-danger-outline"
                disabled={busy}
                onClick={() => {
                  setSheetOpen(false);
                  setConfirmClearOpen(true);
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>{t('clearDemoData')}</span>
              </button>
            </div>
          </BottomSheet>
        )}
        {clearModal}
      </>
    );
  }

  if (import.meta.env.DEV && variant === 'B' && mode === 'banner') {
    return null;
  }

  return (
    <>
      <div className="demo-banner" role="region" aria-label={t('demoBannerText')}>
        <div className="demo-banner-head">
          <span className="demo-banner-label">
            <FlaskConical size={15} aria-hidden="true" />
            <span>{t('demoBannerText')}</span>
          </span>
          <button
            type="button"
            className="demo-banner-dismiss"
            aria-label={t('dismiss') || 'Dismiss'}
            onClick={handleDismissSession}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="demo-banner-actions">
          <button
            type="button"
            className="button button-secondary demo-banner-btn"
            disabled={busy}
            onClick={() => setConfirmClearOpen(true)}
          >
            {t('clearDemoData')}
          </button>
          <button
            type="button"
            className="button button-primary demo-banner-btn"
            disabled={busy}
            onClick={() => void handleKeep()}
          >
            {t('keepStartUsing')}
          </button>
        </div>
      </div>
      {clearModal}
    </>
  );
}
