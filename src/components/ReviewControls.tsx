import { useRef, useState } from 'react';
import { FlaskConical, RotateCcw, Download } from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { demoRecords, hasRealRecords, seedDemoProductPhotos } from '../utils/demo';
import { downloadBackup } from '../utils/files';
import { Modal } from './Modal';

export function ReviewControls({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const { ledger, replaceRecords, saveProductPhoto, clearDemoData, revision, writeError } = useLedger();
  const confirmedRevision = useRef(revision);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<'demo' | 'reset' | null>(null);
  const [message, setMessage] = useState('');

  const realDataPresent = hasRealRecords(ledger);

  async function apply() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      if (action === 'reset') {
        const saved = await clearDemoData();
        if (saved) {
          setMessage(t('dataReset'));
          setAction(null);
        } else {
          setMessage(t(writeError()));
        }
        return;
      }
      const patch = demoRecords(t);
      const saved = await replaceRecords(patch, confirmedRevision.current);
      if (saved) {
        await seedDemoProductPhotos(saveProductPhoto).catch(() => {});
        try {
          sessionStorage.removeItem('khata-preview.demo_banner_dismissed');
        } catch {}
        setMessage(t('demoLoaded'));
        setAction(null);
      } else {
        setMessage(t(writeError()));
      }
    } catch {
      setMessage(t('error'));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <section className={compact ? 'review-controls compact-controls' : 'settings-card review-controls'} id="preview-controls">
      {!compact && (
        <>
          <h2>{t('previewOnly')}</h2>
          <p className="muted-copy">{t('reviewHelp')}</p>
        </>
      )}
      <button
        type="button"
        className="button button-secondary"
        onClick={() => {
          confirmedRevision.current = revision;
          setMessage('');
          setAction('demo');
        }}
      >
        <FlaskConical size={18} aria-hidden="true" />
        <span>{t('loadDemo')}</span>
      </button>
      {!compact && (
        <button
          type="button"
          className="button button-danger-outline"
          onClick={() => {
            confirmedRevision.current = revision;
            setMessage('');
            setAction('reset');
          }}
        >
          <RotateCcw size={18} aria-hidden="true" />
          <span>{t('resetAllData')}</span>
        </button>
      )}
      {message && (
        <p className="inline-message" role="status">
          {message}
        </p>
      )}
      {action && (
        <Modal
          title={t(action === 'demo' ? 'demoTitle' : 'resetTitle')}
          onDismiss={() => setAction(null)}
          actions={
            <div className="flex flex-wrap gap-2" style={{ width: '100%' }}>
              {action === 'demo' && realDataPresent && (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => downloadBackup(ledger)}
                >
                  <Download size={16} aria-hidden="true" />
                  <span>{t('downloadBackupFirst')}</span>
                </button>
              )}
              <button
                type="button"
                className={`button ${action === 'reset' ? 'button-danger' : 'button-primary'}`}
                disabled={busy}
                onClick={apply}
              >
                {t(action === 'demo' ? 'loadDemo' : 'resetAllData')}
              </button>
            </div>
          }
        >
          <p>{t(action === 'demo' ? 'demoWarning' : 'resetAllWarning')}</p>
          {message && (
            <p className="field-error" role="alert">
              {message}
            </p>
          )}
        </Modal>
      )}
    </section>
  );
}
