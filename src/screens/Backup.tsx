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
import { exportProductsToCsv, parseProductsCsv, type CsvImportPreview } from '../utils/productCsv';
import { resolveExpenseCategories } from '../utils/expenseCategories';
import { getActiveShop, getShopCustomers, getShopTransactions } from '../utils/shops';
import { localDate } from '../utils/dates';
import { downloadBackup, readBackupFileWithPhotos } from '../utils/files';
import { blobToDataUrl, dataUrlToBlob } from '../utils/imageResize';

export function Backup({ embedded = false }: { embedded?: boolean }) {
  const {
    ledger,
    restore,
    revision,
    loadError,
    writeError,
    getAllProductPhotos,
    saveProductPhoto,
    importProducts,
  } = useLedger();
  const { prefs, recordBackupNow } = useUiPrefs();
  const { t, language } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const csvInput = useRef<HTMLInputElement>(null);
  const [candidate, setCandidate] = useState<{
    ledger: Ledger;
    name: string;
    revision: string | null;
    photos?: Record<string, string>;
  } | null>(null);
  const [csvPreview, setCsvPreview] = useState<CsvImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [restored, setRestored] = useState(false);
  const reading = useRef(false);

  async function exportBackup() {
    setError('');
    setMessage('');
    try {
      const allBlobs = await getAllProductPhotos();
      const photosMap: Record<string, string> = {};
      for (const [id, blob] of Object.entries(allBlobs)) {
        try {
          photosMap[id] = await blobToDataUrl(blob);
        } catch {}
      }

      const json = encodeLedger(ledger, photosMap);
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

      downloadBackup(ledger, photosMap);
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
      const csv = expensesToCsv(ledger.expenses ?? [], cats);
      downloadCsvFile(`khata-expenses-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      setMessage(t('csvExported'));
    } catch {
      setError(t('error'));
    }
  }

  function exportProductsCsvAction() {
    setError('');
    setMessage('');
    try {
      const activeShop = getActiveShop(ledger);
      const prods = (ledger.products ?? []).filter(
        p => p.shopId === activeShop.id || (!p.shopId && activeShop.id === 'shop_default')
      );
      const csv = exportProductsToCsv(prods);
      downloadCsvFile(`khata-products-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      setMessage(t('csvExported'));
    } catch {
      setError(t('error'));
    }
  }

  async function pickCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const activeShop = getActiveShop(ledger);
      const preview = parseProductsCsv(text, ledger.products ?? [], activeShop.id);
      setCsvPreview(preview);
    } catch {
      setError(t('badCsv') || 'Invalid CSV file');
    } finally {
      if (event.target) event.target.value = '';
    }
  }

  async function applyCsvImport() {
    if (!csvPreview || busy) return;
    try {
      setBusy(true);
      await importProducts(csvPreview.parsedProducts);
      setCsvPreview(null);
      setMessage(t('csvProductsImported') || 'Products successfully imported!');
    } catch {
      setError(t('error'));
    } finally {
      setBusy(false);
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
      const result = await readBackupFileWithPhotos(file);
      setCandidate({
        ledger: result.ledger,
        name: file.name,
        revision,
        photos: result.photos,
      });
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
        if (candidate.photos) {
          for (const [id, dataUrl] of Object.entries(candidate.photos)) {
            try {
              await saveProductPhoto(id, dataUrlToBlob(dataUrl));
            } catch {}
          }
        }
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

        {/* Primary Backup & Restore Card */}
        <div className="backup-card">
          <div className="flex items-center justify-between gap-2" style={{ marginBottom: '8px' }}>
            <p className="text-xs text-muted last-backup-text" style={{ margin: 0 }}>
              {t('lastBackup', {
                date: prefs.lastBackupAt
                  ? localDate(prefs.lastBackupAt.slice(0, 10), language)
                  : t('never'),
              })}
            </p>
            <span
              className={`budget-state-badge ${
                !prefs.lastBackupAt
                  ? 'is-warning'
                  : (Date.now() - Date.parse(prefs.lastBackupAt)) / 86400000 >= 7
                  ? 'is-over'
                  : 'is-ok'
              }`}
            >
              {!prefs.lastBackupAt
                ? t('never')
                : (Date.now() - Date.parse(prefs.lastBackupAt)) / 86400000 >= 7
                ? t('backupStatusDue')
                : t('backupStatusUpToDate')}
            </span>
          </div>
          <p className="backup-description-text">{t('backupHelp')}</p>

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
          </div>

          <h2 className="section-heading">{t('exportDataHeading')}</h2>
          <div className="settings-group-card">
            <button
              type="button"
              className="setting-row"
              disabled={busy || loadError}
              onClick={exportCustomersCsv}
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvCustomers')}</span>
              </span>
              <Download size={16} className="text-muted" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="setting-row"
              disabled={busy || loadError}
              onClick={exportTransactionsCsv}
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvTransactions')}</span>
              </span>
              <Download size={16} className="text-muted" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="setting-row"
              disabled={busy || loadError}
              onClick={exportExpensesCsv}
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvExpenses')}</span>
              </span>
              <Download size={16} className="text-muted" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="setting-row"
              disabled={busy || loadError}
              onClick={exportProductsCsvAction}
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>{t('exportCsvProducts') || 'Export Products CSV'}</span>
              </span>
              <Download size={16} className="text-muted" aria-hidden="true" />
            </button>
          </div>

          <h2 className="section-heading">{t('importDataHeading')}</h2>
          <div className="settings-group-card">
            <button
              type="button"
              className="setting-row"
              disabled={busy || loadError}
              onClick={() => csvInput.current?.click()}
            >
              <span className="flex items-center gap-2">
                <Upload size={16} aria-hidden="true" />
                <span>{t('importCsvProducts') || 'Import Products CSV'}</span>
              </span>
              <Upload size={16} className="text-muted" aria-hidden="true" />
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
          <input
            ref={csvInput}
            type="file"
            tabIndex={-1}
            className="sr-only"
            accept=".csv,text/csv"
            aria-label="Import products CSV"
            onChange={pickCsvFile}
          />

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

        {/* CSV Import Preview Modal */}
        {csvPreview && (
          <Modal
            title={t('importProductsCsv') || 'Import Products CSV'}
            onDismiss={() => setCsvPreview(null)}
            actions={
              <button
                type="button"
                className="button button-primary"
                disabled={busy || (csvPreview.newCount === 0 && csvPreview.updateCount === 0)}
                onClick={applyCsvImport}
              >
                {t('confirmImport') || 'Confirm Import'}
              </button>
            }
          >
            <p style={{ marginBottom: '16px' }}>
              {t('csvPreviewSummary') || 'Preview of products to import into current shop:'}
            </p>
            <dl className="backup-counts" style={{ marginBottom: '16px' }}>
              <div>
                <dt>{t('newProducts') || 'New'}</dt>
                <dd style={{ color: '#16a34a' }}>{csvPreview.newCount}</dd>
              </div>
              <div>
                <dt>{t('updatedProducts') || 'Updated'}</dt>
                <dd style={{ color: '#3b82f6' }}>{csvPreview.updateCount}</dd>
              </div>
              <div>
                <dt>{t('errors') || 'Errors'}</dt>
                <dd style={{ color: csvPreview.errors.length > 0 ? '#dc2626' : 'inherit' }}>
                  {csvPreview.errors.length}
                </dd>
              </div>
            </dl>

            {csvPreview.errors.length > 0 && (
              <div
                style={{
                  maxHeight: '140px',
                  overflowY: 'auto',
                  backgroundColor: '#fee2e2',
                  borderRadius: '8px',
                  padding: '8px 12px',
                  fontSize: '12px',
                  color: '#991b1b',
                }}
              >
                <strong>{t('errorsFound') || 'Errors in CSV rows (these rows will be skipped):'}</strong>
                <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                  {csvPreview.errors.map(err => (
                    <li key={err.row}>
                      Row {err.row}: {err.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Modal>
        )}
      </div>
    </>
  );
}
