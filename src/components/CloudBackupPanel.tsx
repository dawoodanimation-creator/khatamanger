import { useEffect, useState } from 'react';
import { CloudUpload, CloudDownload } from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from './ui';
import {
  backupToCloud,
  CLOUD_BACKUP_EVENT,
  getRemoteUpdatedAt,
  CloudBackupError,
  fetchCloudSnapshot,
  markRestoredFromCloud,
  readLastState,
  type CloudBackupState,
} from '../services/cloudBackup';

function errorText(code: string, isUr: boolean): string {
  const m: Record<string, [string, string]> = {
    demo: ['Demo data is not backed up. Press "Keep & start using" first.', 'ڈیمو ڈیٹا کا بیک اپ نہیں ہوتا۔ پہلے "Keep & start using" دبائیں۔'],
    blank: ['Nothing to back up yet.', 'ابھی بیک اپ کے لیے کوئی ڈیٹا نہیں۔'],
    too_large: ['Data is too large for cloud backup. Use the file backup.', 'ڈیٹا کلاؤڈ بیک اپ کے لیے بہت بڑا ہے۔ فائل بیک اپ استعمال کریں۔'],
    network: ['No internet. It will retry when you are back online.', 'انٹرنیٹ نہیں ہے۔ واپس آنے پر دوبارہ کوشش ہو گی۔'],
    server: ['Cloud error. Please try again.', 'کلاؤڈ میں مسئلہ آیا۔ دوبارہ کوشش کریں۔'],
    empty: ['No cloud backup found for this account.', 'اس اکاؤنٹ کا کوئی کلاؤڈ بیک اپ نہیں ملا۔'],
    not_signed_in: ['Please sign in again.', 'دوبارہ سائن اِن کریں۔'],
    needs_choice: [
      'This account already has a cloud backup. Choose: restore it here, or replace it with this device.',
      'اس اکاؤنٹ میں پہلے سے کلاؤڈ بیک اپ موجود ہے۔ فیصلہ کریں: اسے یہاں بحال کریں یا اس ڈیوائس کے ڈیٹا سے بدل دیں۔',
    ],
  };
  const e = m[code] ?? m.server;
  return isUr ? e[1] : e[0];
}

/** Manual cloud backup / restore. The background agent does the routine uploads. */
export function CloudBackupPanel() {
  const { language } = useI18n();
  const isUr = language === 'ur';
  const { ledger, revision, restore } = useLedger();
  const [state, setState] = useState<CloudBackupState | null>(() => readLastState());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState<'restore' | 'replace' | null>(null);

  useEffect(() => {
    const on = (e: Event) => setState((e as CustomEvent<CloudBackupState>).detail);
    window.addEventListener(CLOUD_BACKUP_EVENT, on);
    return () => window.removeEventListener(CLOUD_BACKUP_EVENT, on);
  }, []);

  const needsChoice = state && !state.ok && state.reason === 'needs_choice';

  async function upload(force = false) {
    setBusy(true);
    setMsg('');
    try {
      // a device that never backed up/restored must not silently replace an existing cloud copy
      if (!force && state?.ok !== true && (await getRemoteUpdatedAt())) {
        setConfirm('replace');
        return;
      }
      await backupToCloud(ledger);
      setMsg(isUr ? 'بیک اپ ہو گیا' : 'Backed up');
    } catch (e) {
      setMsg(errorText(e instanceof CloudBackupError ? e.code : 'server', isUr));
    } finally {
      setBusy(false);
    }
  }

  async function doRestore() {
    setBusy(true);
    setMsg('');
    try {
      const snap = await fetchCloudSnapshot();
      if (await restore(snap.ledger, revision)) {
        markRestoredFromCloud();
        setMsg(isUr ? 'کلاؤڈ سے ڈیٹا بحال ہو گیا' : 'Restored from cloud');
      } else {
        setMsg(errorText('server', isUr));
      }
    } catch (e) {
      setMsg(errorText(e instanceof CloudBackupError ? e.code : 'server', isUr));
    } finally {
      setBusy(false);
    }
  }

  const when = state ? new Date(state.at).toLocaleString(isUr ? 'ur-PK' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : null;

  return (
    <div className="tw-grid tw-gap-2 tw-border-t tw-border-border tw-pt-3">
      <div className="tw-text-sm tw-font-semibold">{isUr ? 'کلاؤڈ بیک اپ' : 'Cloud backup'}</div>
      <p className="tw-m-0 tw-text-xs tw-text-muted-foreground" role="status">
        {state?.ok
          ? `${isUr ? 'آخری بیک اپ' : 'Last backup'}: ${when}`
          : needsChoice
            ? errorText('needs_choice', isUr)
            : state
              ? `${isUr ? 'آخری کوشش ناکام' : 'Last attempt failed'}: ${errorText(state.reason, isUr)}`
              : isUr
                ? 'ابھی تک بیک اپ نہیں ہوا۔ ڈیٹا بدلنے کے 30 سیکنڈ بعد خود بخود ہو گا۔'
                : 'Not backed up yet. It runs automatically 30 seconds after you change data.'}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={() => void upload()}>
          <CloudUpload size={16} aria-hidden="true" />
          <span>{isUr ? 'ابھی بیک اپ کریں' : 'Back up now'}</span>
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setConfirm('restore')}>
          <CloudDownload size={16} aria-hidden="true" />
          <span>{isUr ? 'کلاؤڈ سے بحال کریں' : 'Restore from cloud'}</span>
        </Button>
      </div>
      <p className="tw-m-0 tw-text-[11px] tw-text-muted-foreground">
        {isUr
          ? 'بل اور آئٹم کی تصاویر کلاؤڈ میں نہیں جاتیں، وہ صرف اس فون میں رہتی ہیں۔'
          : 'Bill and product photos are not uploaded; they stay on this phone.'}
      </p>
      {msg && <p className="tw-m-0 tw-text-xs tw-font-medium" role="status">{msg}</p>}

      <AlertDialog open={confirm !== null} onOpenChange={o => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'restore'
                ? isUr ? 'کلاؤڈ سے بحال کریں؟' : 'Restore from cloud?'
                : isUr ? 'کلاؤڈ بیک اپ بدل دیں؟' : 'Replace the cloud backup?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'restore'
                ? isUr
                  ? 'اس فون کا موجودہ ڈیٹا کلاؤڈ والے ڈیٹا سے بدل جائے گا۔ اگر اس فون میں نیا کام ہے جو بیک اپ نہیں ہوا تو وہ ضائع ہو جائے گا۔'
                  : 'The data on this phone will be replaced by the cloud copy. Anything on this phone that was not backed up will be lost.'
                : isUr
                  ? 'کلاؤڈ میں موجود پرانا بیک اپ اس فون کے ڈیٹا سے بدل جائے گا۔'
                  : 'The existing cloud backup will be overwritten with the data on this phone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{isUr ? 'منسوخ' : 'Cancel'}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                void (c === 'restore' ? doRestore() : upload(true));
              }}
            >
              {confirm === 'restore' ? (isUr ? 'بحال کریں' : 'Restore') : isUr ? 'بدل دیں' : 'Replace'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
