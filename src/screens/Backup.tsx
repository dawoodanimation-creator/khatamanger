import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Upload, FileJson, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { Header } from '../components/Header';
import { Modal } from '../components/Modal';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import type { Ledger } from '../models/ledger';
import { encodeLedger } from '../utils/backup';
import { ledgerIndex } from '../utils/balance';
import { customersToCsv, downloadCsvFile, expensesToCsv, transactionsToCsv } from '../utils/csvExport';
import { resolveExpenseCategories } from '../utils/expenseCategories';
import { getActiveShop, getShopCustomers, getShopTransactions } from '../utils/shops';
import { localDate } from '../utils/dates';
import { downloadBackup, readBackupFile } from '../utils/files';

export function Backup({ embedded = false }: { embedded?: boolean }) {
  const { ledger, restore, revision, loadError, writeError } = useLedger();
  const { prefs, recordBackupNow } = useUiPrefs();
  const { t, language } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [candidate, setCandidate] = useState<{
    ledger: Ledger;
    name: string;
    revision: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [restored, setRestored] = useState(false);
  const reading = useRef(false);

  async function exportBackup() {
    setError('');
    setMessage('');
    try {
      const json = encodeLedger(ledger);
      const filename = `khata-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([json], filename, { type: 'application/json' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({ files: [file], title: filename });
          recordBackupNow();
          setMessage(t('exported'));
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') return;
        }
      }

      downloadBackup(ledger);
      recordBackupNow();
      setMessage(t('downloadStarted'));
    } catch {
      setError(t('error'));
    }
  }

  function exportCustomersCsv() {
    setError('');
    setMessage('');
    try {
      const activeShop = getActiveShop(ledger);
      const shopCusts = getShopCustomers(ledger, activeShop.id);
      const shopTxs = getShopTransactions(ledger, activeShop.id);
      const index = ledgerIndex({ ...ledger, customers: shopCusts, transactions: shopTxs });
      const csv = customersToCsv(shopCusts, index);
      downloadCsvFile(`khata-customers-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      setMessage(t('csvExported'));
    } catch {
      setError(t('error'));
    }
  }

  function exportTransactionsCsv() {
    setError('');
    setMessage('');
    try {
      const activeShop = getActiveShop(ledger);
      const shopCusts = getShopCustomers(ledger, activeShop.id);
      const shopTxs = getShopTransactions(ledger, activeShop.id);
      const csv = transactionsToCsv(shopCusts, shopTxs);
      downloadCsvFile(`khata-transactions-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      setMessage(t('csvExported'));
    } catch {
      setError(t('error'));
    }
  }

  function exportExpensesCsv() {
    setError('');
    setMessage('');
    try {
      const cats = resolveExpenseCategories(ledger.expenseCategories);
      const csv = expensesToCsv(ledger.expenses ?? [], cats, language);
      downloadCsvFile(`khata-expenses-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      setMessage(t('csvExported'));
    } catch {
      setError(t('error'));
    }
  }

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || reading.current) return;

    reading.current = true;
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const imported = await readBackupFile(file);
      setCandidate({ ledger: imported, name: file.name, revision });
    } catch (failure) {
      setError(t(failure instanceof RangeError ? 'safeBalanceError' : 'badBackup'));
    } finally {
      reading.current = false;
      setBusy(false);
    }
  }

  async function apply() {
    if (!candidate || busy) return;
    setBusy(true);

    try {
      if (await restore(candidate.ledger, candidate.revision)) {
        setCandidate(null);
        setMessage('');
        setError('');
        setRestored(true);
      } else {
        setError(t(writeError()));
      }
    } catch {
      setError(t('error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!embedded && (
        <Header title={t('backup')} backTo={loadError ? '/' : '/settings'} />
      )}

      <div className={embedded ? 'backup-embedded' : 'page-content backup-content'}>
        {loadError && (
          <p className="field-error" role="alert">
            {t('previewStorageError')}
          </p>
        )}

        {/* Backup Actions Card */}
        <div className="backup-card">
          <p className="backup-description-text">{t('backupHelp')}</p>
          <p className="text-xs text-muted last-backup-text">
            {t('lastBackup', {
              date: prefs.lastBackupAt
                ? localDate(prefs.lastBackupAt.slice(0, 10), language)
                : t('never'),
            })}
          </p>

          <div className="backup-buttons-row">
            <button
              type="button"
              className="button button-primary backup-primary-btn"
              disabled={busy || loadError}
              onClick={() => void exportBackup()}
            >
              <Download size={18} aria-hidden="true" />
              <span>{t('export')}</span>
            </button>

            <button
              type="button"
              className="button button-secondary backup-secondary-btn"
              disabled={busy}
              onClick={() => {
                setRestored(false);
                input.current?.click();
              }}
            >
              <Upload size={18} aria-hidden="true" />
              <span>{t('import')}</span>
            </button>

            <div className="csv-export-row">
              <button
                type="button"
                className="button button-secondary csv-export-btn"
                disabled={busy || loadError}
                onClick={exportCustomersCsv}
              >
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvCustomers')}</span>
              </button>
              <button
                type="button"
                className="button button-secondary csv-export-btn"
                disabled={busy || loadError}
                onClick={exportTransactionsCsv}
              >
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvTransactions')}</span>
              </button>
              <button
                type="button"
                className="button button-secondary csv-export-btn"
                disabled={busy || loadError}
                onClick={exportExpensesCsv}
              >
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvExpenses')}</span>
              </button>
            </div>

            <input
              ref={input}
              type="file"
              tabIndex={-1}
              className="sr-only"
              accept=".json,application/json"
              aria-label={t('import')}
              onChange={pickFile}
            />
          </div>

          {busy && (
            <p role="status" className="inline-message">
              {t('fileReading')}
            </p>
          )}
          {message && (
            <p role="status" className="inline-message inline-success">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>{message}</span>
            </p>
          )}
          {restored && (
            <p role="status" className="inline-message inline-success">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>{t('imported')}</span>
            </p>
          )}
          {error && !candidate && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>

        {/* Only show offline note once if not embedded */}
        {!embedded && <p className="muted-copy text-center">{t('offline')}</p>}

        {/* Restore Confirmation Modal */}
        {candidate && (
          <Modal
            title={t('restoreTitle')}
            onDismiss={() => {
              setCandidate(null);
              setError('');
            }}
            actions={
              <button
                type="button"
                className="button button-danger"
                disabled={busy}
                onClick={apply}
              >
                {t('restore')}
              </button>
            }
          >
            <p>{t('restoreWarning')}</p>
            <div className="backup-file">
              <FileJson size={28} aria-hidden="true" />
              <div>
                <span>{t('fileSelected')}</span>
                <strong>{candidate.name}</strong>
              </div>
            </div>
            <dl className="backup-counts">
              <div>
                <dt>{t('customers')}</dt>
                <dd>{candidate.ledger.customers.length}</dd>
              </div>
              <div>
                <dt>{t('entries')}</dt>
                <dd>{candidate.ledger.transactions.length}</dd>
              </div>
            </dl>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
          </Modal>
        )}
      </div>
    </>
  );
}
