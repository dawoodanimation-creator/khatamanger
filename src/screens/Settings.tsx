import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SyncStatusPill } from '../components/SyncStatusPill';
import { isCloudConfigured, supabase } from '../services/supabase';
import { CloudBackupPanel } from '../components/CloudBackupPanel';
import { getBlockOversell, setBlockOversell } from '../utils/oversell';
import { SheetSyncPanel } from '../components/SheetSyncPanel';
import { TaxPanel } from '../components/TaxPanel';
import {
  Globe2,
  Moon,
  Lock,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  FlaskConical,
  KeyRound,
  BarChart3,
  Tag,
  Store,
  BookOpen,
  Eye,
  Database,
  HardDrive,
  Info,
  Hash,
  Receipt,
  RefreshCw,
  MonitorDown,
} from 'lucide-react';
import { Link } from 'react-router';
import { ReviewControls } from '../components/ReviewControls';
import { DemoBanner } from '../components/DemoBanner';
import { BottomSheet } from '../components/BottomSheet';
import { Modal } from '../components/Modal';
import { ShopSwitcherModal } from '../components/ShopSwitcherModal';
import { RecurringRulesModal } from '../components/RecurringRulesModal';
import { BillsModal } from '../components/BillsModal';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { REMINDER_PRESETS } from '../utils/reminderTemplates';
import { formatPakistaniPhoneInput } from '../utils/phone';
import { SHOP_TYPE_PRESETS } from '../utils/shopPresets';
import { localDate } from '../utils/dates';
import { daysSinceBackup, shouldShowBackupBanner } from '../utils/backupHelper';
import { downloadBackup } from '../utils/files';
import { resizeQrImageFile } from '../utils/imageResize';
import { getActiveShop } from '../utils/shops';
import { usePwaInstall } from '../utils/usePwaInstall';
import type { UseMode } from '../models/ledger';

declare const __COMMIT_HASH__: string;


/** Plain-language versions of the Supabase auth errors people actually hit. */
function authErrorText(message: string, status?: number): string {
  const m = message.toLowerCase();
  if (status === 429 || m.includes('rate limit') || m.includes('after') && m.includes('seconds'))
    return 'Too many tries. Wait a minute, then press Sign in (your account may already be created).';
  if (m.includes('email not confirmed'))
    return 'Email not confirmed yet. Open the confirmation link we emailed you (check Spam), then press Sign in.';
  if (m.includes('invalid login credentials'))
    return 'Wrong email or password. If you have no account yet, press Create account first.';
  if (m.includes('already registered')) return 'This email already has an account. Press Sign in.';
  if (m.includes('password') && m.includes('6')) return 'Password must be at least 6 characters.';
  return message;
}

export function Settings() {
  const {
    ledger,
    updateSettings,
    storageType,
    storageFallbackWarning,
    storageUsageBytes,
    isPersistentStorage,
  } = useLedger();
  const { prefs, setNumberFormat, setReminderTemplate, recordBackupNow } = useUiPrefs();
  const cloudEnabled = isCloudConfigured();
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [cloudAuthMsg, setCloudAuthMsg] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);

  useEffect(() => {
    if (!cloudEnabled || !supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      setCloudUserEmail(data.user?.email ?? null);
    });
  }, [cloudEnabled]);
  const { t, language } = useI18n();
  const [blockOversell, setBlockOversellState] = useState(getBlockOversell);
  const [backupNotice, setBackupNotice] = useState(false);
  const settings = ledger.settings;
  const useMode = settings.useMode ?? 'both';
  const shopTypes = settings.shopTypes ?? [];

  const [showPinModal, setShowPinModal] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showShopTypeSheet, setShowShopTypeSheet] = useState(false);
  const [showModeSheet, setShowModeSheet] = useState(false);
  const [showLangSheet, setShowLangSheet] = useState(false);
  const [showTemplateSheet, setShowTemplateSheet] = useState(false);
  const [showShopSwitcher, setShowShopSwitcher] = useState(false);
  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [showBillsModal, setShowBillsModal] = useState(false);
  const [devOpen, setDevOpen] = useState(false);

  const activeShop = getActiveShop(ledger);
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  function toggleShopType(id: string) {
    const next = shopTypes.includes(id)
      ? shopTypes.filter(x => x !== id)
      : [...shopTypes, id];
    void updateSettings({ shopTypes: next });
  }

  function savePin() {
    if (!/^\d{4}$/.test(pinValue)) {
      setPinError(t('enterPin'));
      return;
    }
    if (pinValue !== pinConfirm) {
      setPinError(t('pinMismatch'));
      return;
    }
    updateSettings({ pin: pinValue });
    setShowPinModal(false);
    setPinValue('');
    setPinConfirm('');
    setPinError('');
  }

  const pinActive = !!settings.pin;
  const modeLabel =
    useMode === 'khata'
      ? t('navKhata')
      : useMode === 'expenses'
        ? t('navExpenses')
        : t('useBoth');

  const firstShopName = shopTypes.length
    ? SHOP_TYPE_PRESETS.filter(p => shopTypes.includes(p.id))
        .slice(0, 2)
        .map(p => (language === 'ur' ? p.nameUr : p.nameEn))
        .join(', ')
    : t('openingNone');

  const lastBackupStr = prefs.lastBackupAt
    ? localDate(prefs.lastBackupAt.slice(0, 10), language)
    : t('never');
  const backupDays = daysSinceBackup(prefs.lastBackupAt);
  const showBackupChip = shouldShowBackupBanner(
    ledger.customers.length > 0 || ledger.transactions.length > 0 || (ledger.expenses?.length ?? 0) > 0,
    prefs.lastBackupAt,
    null
  );

  function handleQuickBackup() {
    downloadBackup(ledger);
    recordBackupNow();
    setBackupNotice(true);
    window.setTimeout(() => setBackupNotice(false), 3000);
  }

  return (
    <div className="page-content settings-content settings-with-nav v3-page-content" style={{ paddingTop: '20px' }}>
      <h1 className="v3-settings-screen-title v3-rise" style={{ '--rise-idx': 0 } as React.CSSProperties}>
        {t('settings')}
      </h1>

      {showBackupChip && (
        <div className="v3-amber-chip" style={{ marginBottom: '12px' }} role="status">
          <span className="v3-amber-text">
            {backupDays !== null ? t('lastBackupDaysAgo', { days: String(backupDays) }) : t('noBackupYet')}
          </span>
          <button type="button" className="v3-amber-cta-btn" onClick={handleQuickBackup}>
            {t('saveBackupAction')}
          </button>
        </div>
      )}
      {backupNotice && (
        <p className="text-sm" style={{ color: 'var(--color-primary)', marginBottom: '8px' }} role="status">
          {t('backupExported')}
        </p>
      )}

      {storageFallbackWarning && (
        <div className="v3-amber-chip" role="alert" style={{ marginBottom: '12px' }}>
          <span className="v3-amber-text">{t('idbUnavailableWarning')}</span>
        </div>
      )}

      <div className="tw-mb-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <SyncStatusPill />
      </div>

      {cloudEnabled && supabase && (
        <section className="settings-group tw-mb-4">
          <h2 className="v3-settings-group-label">Cloud Sync Account</h2>
          <div className="v3-list-card tw-p-4 tw-grid tw-gap-3">
            {cloudUserEmail ? (
              <>
              <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
                <span className="tw-text-sm tw-font-medium" dir="ltr">{cloudUserEmail}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={cloudBusy}
                  onClick={async () => {
                    if (!supabase) return;
                    setCloudBusy(true);
                    try {
                      // Sign out from cloud without wiping any local ledger data
                      await supabase.auth.signOut();
                      setCloudUserEmail(null);
                      setCloudAuthMsg('Signed out (local data kept)');
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                >
                  Sign out
                </Button>
              </div>
              <div className="tw-grid tw-gap-2">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="New password (6+ characters)"
                  aria-label="New password"
                  dir="ltr"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={cloudBusy || newPassword.length < 6}
                  onClick={async () => {
                    if (!supabase) return;
                    setCloudBusy(true);
                    try {
                      const { error: err } = await supabase.auth.updateUser({ password: newPassword });
                      setCloudAuthMsg(err ? authErrorText(err.message, err.status) : 'Password changed.');
                      if (!err) setNewPassword('');
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                >
                  Change password
                </Button>
              </div>
              <CloudBackupPanel />
              </>
            ) : (
              <div className="tw-grid tw-gap-2">
                <Input
                  type="email"
                  value={cloudEmail}
                  onChange={e => setCloudEmail(e.target.value)}
                  placeholder="Email"
                  aria-label="Cloud email"
                  dir="ltr"
                />
                <Input
                  type="password"
                  value={cloudPassword}
                  onChange={e => setCloudPassword(e.target.value)}
                  placeholder="Password"
                  aria-label="Cloud password"
                  dir="ltr"
                />
                <div className="tw-flex tw-gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={cloudBusy || !cloudEmail || !cloudPassword}
                    onClick={async () => {
                      if (!supabase) return;
                      setCloudBusy(true);
                      setCloudAuthMsg('');
                      try {
                        const { data, error: err } = await supabase.auth.signInWithPassword({
                          email: cloudEmail,
                          password: cloudPassword,
                        });
                        if (err) setCloudAuthMsg(authErrorText(err.message, err.status));
                        else setCloudUserEmail(data.user?.email ?? cloudEmail);
                      } finally {
                        setCloudBusy(false);
                      }
                    }}
                  >
                    Sign in
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={cloudBusy || !cloudEmail || !cloudPassword}
                    onClick={async () => {
                      if (!supabase) return;
                      setCloudBusy(true);
                      setCloudAuthMsg('');
                      try {
                        const { data, error: err } = await supabase.auth.signUp({
                          email: cloudEmail,
                          password: cloudPassword,
                        });
                        if (err) setCloudAuthMsg(authErrorText(err.message, err.status));
                        else if (data.session) {
                          setCloudUserEmail(data.user?.email ?? cloudEmail);
                          setCloudAuthMsg('Account created. You are signed in.');
                        } else {
                          setCloudAuthMsg(
                            'Account created. We sent a confirmation email to ' + cloudEmail + '. Open the link in it (check Spam too), then come back and press Sign in. Do not press Create account again.'
                          );
                        }
                      } finally {
                        setCloudBusy(false);
                      }
                    }}
                  >
                    Create account
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={cloudBusy || !cloudEmail}
                  onClick={async () => {
                    if (!supabase) return;
                    setCloudBusy(true);
                    setCloudAuthMsg('');
                    try {
                      const { error: err } = await supabase.auth.resetPasswordForEmail(cloudEmail, {
                        redirectTo: `${window.location.origin}/settings`,
                      });
                      setCloudAuthMsg(
                        err
                          ? authErrorText(err.message, err.status)
                          : 'If this email has an account, a reset link was sent. Open it (check Spam), then use Change password here.'
                      );
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                >
                  Forgot password? (type your email above)
                </Button>
              </div>
            )}
            {cloudAuthMsg && <p className="tw-text-xs tw-text-muted-foreground">{cloudAuthMsg}</p>}
          </div>
        </section>
      )}

      <section className="settings-group">
        <label className="tw-flex tw-min-h-[44px] tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-border tw-p-3 tw-text-sm">
          <input
            type="checkbox"
            className="tw-mt-0.5 tw-h-6 tw-w-6 tw-shrink-0"
            checked={blockOversell}
            onChange={e => {
              setBlockOversell(e.target.checked);
              setBlockOversellState(e.target.checked);
            }}
          />
          <span>
            <strong>{language === 'ur' ? 'اسٹاک سے زیادہ بیچنے سے روکیں' : 'Do not allow selling more than the stock'}</strong>
            <span className="tw-block tw-text-xs tw-text-muted-foreground">
              {language === 'ur'
                ? 'آن ہو تو بل میں موجود اسٹاک سے زیادہ تعداد کے ساتھ سیل مکمل نہیں ہوگی۔'
                : 'When on, a sale cannot be completed if a product is asked for more than you have in stock.'}
            </span>
          </span>
        </label>
      </section>

      <section className="settings-group">
        <TaxPanel />
      </section>

      <section className="settings-group">
        <SheetSyncPanel />
      </section>

      <DemoBanner mode="banner" />

      {/* PROFILE */}
      <section className="settings-group v3-rise" style={{ '--rise-idx': 1 } as React.CSSProperties}>
        <h2 className="v3-settings-group-label">{t('profileSection')}</h2>
        <div className="v3-list-card">
          <button type="button" className="v3-setting-row" onClick={() => setShowProfileSheet(true)}>
            <span className="v3-cat-circle-40 v3-tint-green">
              <Store size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title" dir="auto">
                {activeShop.name || settings.profile?.shopName?.trim() || t('shopName')}
              </strong>
              <span className="v3-setting-sub" dir="auto">
                {[settings.profile?.ownerName, settings.profile?.phone].filter(Boolean).join(' · ') ||
                  t('onboardingProfileStep')}
              </span>
            </span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>

          {/* Multi-business Shops Management */}
          <button type="button" className="v3-setting-row" onClick={() => setShowShopSwitcher(true)}>
            <span className="v3-cat-circle-40 v3-tint-green">
              <Store size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('shops')}</strong>
              <span className="v3-setting-sub" dir="auto">
                {activeShop.name} · {t('addAnotherShop')}
              </span>
            </span>
            <span className="v3-setting-val">{ledger.shops?.length ?? 1}</span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>

          {useMode !== 'expenses' && (
            <button type="button" className="v3-setting-row" onClick={() => setShowShopTypeSheet(true)}>
              <span className="v3-cat-circle-40 v3-tint-amber">
                <Tag size={20} aria-hidden="true" />
              </span>
              <span className="v3-setting-meta">
                <strong className="v3-setting-title">{t('shopTypesLabel')}</strong>
              </span>
              <span className="v3-setting-val" dir="auto">{firstShopName}</span>
              <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
            </button>
          )}

          <button type="button" className="v3-setting-row" onClick={() => setShowModeSheet(true)}>
            <span className="v3-cat-circle-40 v3-tint-blue">
              <BookOpen size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('iUse')}</strong>
            </span>
            <span className="v3-setting-val">{modeLabel}</span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* APPEARANCE */}
      <section className="settings-group v3-rise" style={{ '--rise-idx': 2 } as React.CSSProperties}>
        <h2 className="v3-settings-group-label">{t('appearance')}</h2>
        <div className="v3-list-card">
          <button
            type="button"
            className="v3-setting-row"
            onClick={() => setShowLangSheet(true)}
          >
            <span className="v3-cat-circle-40 v3-tint-purple">
              <Globe2 size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('language')}</strong>
            </span>
            <span className="v3-setting-val">{settings.language === 'en' ? t('english') : t('urdu')}</span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>

          <div className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-neutral">
              <Moon size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('darkMode')}</strong>
            </span>
            <button
              type="button"
              className="toggle v3-switch-52"
              role="switch"
              aria-checked={settings.darkMode}
              aria-label={t('darkMode')}
              onClick={() => updateSettings({ darkMode: !settings.darkMode })}
            >
              <span />
            </button>
          </div>

          <button
            type="button"
            className="v3-setting-row"
            onClick={() => setNumberFormat(prefs.numberFormat === 'pk' ? 'intl' : 'pk')}
          >
            <span className="v3-cat-circle-40 v3-tint-neutral">
              <Hash size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('numberFormat')}</strong>
            </span>
            <span className="v3-setting-val" dir="ltr">
              {prefs.numberFormat === 'pk' ? '75,83,535' : '7,583,535'}
            </span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* SECURITY */}
      <section className="settings-group v3-rise" style={{ '--rise-idx': 3 } as React.CSSProperties}>
        <h2 className="v3-settings-group-label">{t('security')}</h2>
        <div className="v3-list-card">
          <button
            type="button"
            className="v3-setting-row"
            onClick={() => {
              setShowPinModal(true);
              setPinValue('');
              setPinConfirm('');
              setPinError('');
            }}
          >
            <span className="v3-cat-circle-40 v3-tint-green">
              <Lock size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('appLockPin')}</strong>
            </span>
            <span className="v3-setting-val" style={{ color: pinActive ? 'var(--color-primary)' : undefined }}>
              {t(pinActive ? 'onLabel' : 'offLabel')}
            </span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>

          <div className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-neutral">
              <Eye size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('hideBalances')}</strong>
            </span>
            <button
              type="button"
              className="toggle v3-switch-52"
              role="switch"
              aria-checked={!!settings.hideBalances}
              aria-label={t('hideBalances')}
              onClick={() => updateSettings({ hideBalances: !settings.hideBalances })}
            >
              <span />
            </button>
          </div>
        </div>
      </section>

      {/* DATA */}
      <section className="settings-group v3-rise" style={{ '--rise-idx': 4 } as React.CSSProperties}>
        <h2 className="v3-settings-group-label">{t('data')}</h2>
        <div className="v3-list-card">
          <Link to="/settings/backup" className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-amber">
              <Database size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('backupAndRestore')}</strong>
            </span>
            <span className="v3-setting-val">{lastBackupStr}</span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </Link>

          {/* Storage Usage Row */}
          <div className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-blue">
              <HardDrive size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('storageUsage')}</strong>
              <span className="v3-setting-sub">
                {storageType.toUpperCase()} · {isPersistentStorage ? t('storagePersistentYes') : t('storagePersistentNo')}
              </span>
            </span>
            <span className="v3-setting-val">
              {storageUsageBytes !== null ? `${Math.round(storageUsageBytes / 1024)} KB` : 'IndexedDB'}
            </span>
          </div>

          <Link to="/settings/categories" className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-neutral">
              <BarChart3 size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('categoriesSection')}</strong>
            </span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </Link>

          {/* Recurring Expenses Row */}
          <button type="button" className="v3-setting-row" onClick={() => setShowRecurringModal(true)}>
            <span className="v3-cat-circle-40 v3-tint-blue">
              <RefreshCw size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('recurringExpenses')}</strong>
            </span>
            <span className="v3-setting-val">{ledger.recurringRules?.length ?? 0}</span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>

          {/* Bill Reminders Row */}
          <button type="button" className="v3-setting-row" onClick={() => setShowBillsModal(true)}>
            <span className="v3-cat-circle-40 v3-tint-amber">
              <Receipt size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('bills')}</strong>
            </span>
            <span className="v3-setting-val">{ledger.bills?.length ?? 0}</span>
            <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
          </button>

          {useMode !== 'expenses' && (
            <>
              <Link to="/summary" className="v3-setting-row">
                <span className="v3-cat-circle-40 v3-tint-green">
                  <BarChart3 size={20} aria-hidden="true" />
                </span>
                <span className="v3-setting-meta">
                  <strong className="v3-setting-title">{t('monthlySummary')}</strong>
                </span>
                <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
              </Link>

              <button type="button" className="v3-setting-row" onClick={() => setShowTemplateSheet(true)}>
                <span className="v3-cat-circle-40 v3-tint-blue">
                  <KeyRound size={20} aria-hidden="true" />
                </span>
                <span className="v3-setting-meta">
                  <strong className="v3-setting-title">{t('reminderTemplateLabel')}</strong>
                </span>
                <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </section>

      {/* ABOUT */}
      <section className="settings-group v3-rise" style={{ '--rise-idx': 5 } as React.CSSProperties}>
        <h2 className="v3-settings-group-label">{t('about')}</h2>
        <div className="v3-list-card">
          {(canInstall || isInstalled) && (
            <button
              type="button"
              className="v3-setting-row"
              disabled={isInstalled}
              onClick={() => void promptInstall()}
            >
              <span className="v3-cat-circle-40 v3-tint-green">
                <MonitorDown size={20} aria-hidden="true" />
              </span>
              <span className="v3-setting-meta">
                <strong className="v3-setting-title">
                  {isInstalled ? t('appInstalled') : t('installOnComputer')}
                </strong>
                <span className="v3-setting-sub">{t('installReadyHint')}</span>
              </span>
              {!isInstalled && (
                <ChevronRight size={18} className="text-muted shrink-0" aria-hidden="true" />
              )}
            </button>
          )}
          <div className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-neutral">
              <Info size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">{t('currency')}</strong>
            </span>
            <span className="v3-setting-val" dir="ltr">{t('currencyLabel')} (PKR)</span>
          </div>
          <div className="v3-setting-row">
            <span className="v3-cat-circle-40 v3-tint-neutral">
              <Info size={20} aria-hidden="true" />
            </span>
            <span className="v3-setting-meta">
              <strong className="v3-setting-title">App Version</strong>
            </span>
            <span className="v3-setting-val">
              {t('appVersion')} ({typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : 'dev'})
            </span>
          </div>
        </div>
        <p className="muted-copy text-center offline-notice">{t('offline')}</p>
      </section>

      {/* Data & Demo Reset Controls — always accessible */}
      <section className="settings-group developer-section" id="preview-controls">
        <button
          type="button"
          className="developer-toggle-btn"
          onClick={() => setDevOpen(p => !p)}
          aria-expanded={devOpen}
        >
          <div className="flex items-center gap-2">
            <FlaskConical size={18} className="text-muted" aria-hidden="true" />
            <span>{t('developerOptions')}</span>
          </div>
          {devOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </button>
        <div className={`developer-body ${devOpen ? 'expanded' : ''}`}>
          <ReviewControls />
        </div>
      </section>

      {/* /settings/backup route handles full Backup & CSV */}

      {/* Profile Bottom Sheet */}
      {showProfileSheet && (
        <BottomSheet title={t('profileSection')} onDismiss={() => setShowProfileSheet(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '12px' }}>
            <div className="form-field">
              <label htmlFor="profile-shop">{t('shopName')}</label>
              <Input
                id="profile-shop"
                value={settings.profile?.shopName ?? ''}
                onChange={e => updateSettings({ profile: { ...settings.profile, shopName: e.target.value } })}
                maxLength={100}
                dir="auto"
              />
            </div>
            <div className="form-field">
              <label htmlFor="profile-owner">{t('ownerName')}</label>
              <Input
                id="profile-owner"
                value={settings.profile?.ownerName ?? ''}
                onChange={e => updateSettings({ profile: { ...settings.profile, ownerName: e.target.value } })}
                maxLength={100}
                dir="auto"
              />
            </div>
            <div className="form-field">
              <label htmlFor="profile-phone">{t('phone')}</label>
              <Input
                id="profile-phone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={settings.profile?.phone ?? ''}
                onChange={e =>
                  updateSettings({
                    profile: { ...settings.profile, phone: formatPakistaniPhoneInput(e.target.value) },
                  })
                }
                placeholder="03XX-XXXXXXX"
              />
            </div>
            <div className="form-field">
              <label htmlFor="profile-payment">{t('paymentNumber')}</label>
              <Input
                id="profile-payment"
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={settings.profile?.paymentNumber ?? ''}
                onChange={e =>
                  updateSettings({
                    profile: { ...settings.profile, paymentNumber: formatPakistaniPhoneInput(e.target.value) },
                  })
                }
                placeholder="03XX-XXXXXXX"
              />
            </div>
            <div className="form-field">
              <label htmlFor="profile-qr">{t('paymentQr')}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {settings.profile?.paymentQrDataUrl && (
                  <img
                    src={settings.profile.paymentQrDataUrl}
                    alt={t('paymentQr')}
                    style={{ width: '64px', height: '64px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--v3-border-subtle)' }}
                  />
                )}
                <label className={buttonVariants({ variant: 'outline' })}>
                  <span>{t('uploadQr')}</span>
                  <input
                    id="profile-qr"
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const dataUrl = await resizeQrImageFile(file);
                        void updateSettings({ profile: { ...settings.profile, paymentQrDataUrl: dataUrl } });
                      } catch {
                        // ignore invalid image
                      }
                    }}
                  />
                </label>
                {settings.profile?.paymentQrDataUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    className="tw-text-destructive"
                    onClick={() => updateSettings({ profile: { ...settings.profile, paymentQrDataUrl: undefined } })}
                  >
                    {t('removeQr')}
                  </Button>
                )}
              </div>
              <p className="field-hint">{t('qrHint')}</p>
            </div>
            <Button type="button" size="lg" className="tw-w-full" onClick={() => setShowProfileSheet(false)}>
              {t('finish')}
            </Button>
          </div>
        </BottomSheet>
      )}

      {/* Shop Type Bottom Sheet */}
      {showShopTypeSheet && (
        <BottomSheet title={t('shopTypesLabel')} onDismiss={() => setShowShopTypeSheet(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '12px' }}>
            <div className="chip-wrap-row">
              {SHOP_TYPE_PRESETS.map(p => {
                const active = shopTypes.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`v3-pill-btn ${active ? 'is-active' : ''}`}
                    onClick={() => toggleShopType(p.id)}
                  >
                    {language === 'ur' ? p.nameUr : p.nameEn}
                  </button>
                );
              })}
            </div>
            <Button type="button" size="lg" className="tw-w-full" onClick={() => setShowShopTypeSheet(false)}>
              {t('finish')}
            </Button>
          </div>
        </BottomSheet>
      )}

      {/* I Use Mode Bottom Sheet */}
      {showModeSheet && (
        <BottomSheet title={t('iUse')} onDismiss={() => setShowModeSheet(false)}>
          <div className="onboarding-choice-stack" style={{ paddingBottom: '12px' }}>
            {(
              [
                { id: 'khata', key: 'navKhata' },
                { id: 'expenses', key: 'navExpenses' },
                { id: 'both', key: 'useBoth' },
              ] as Array<{ id: UseMode; key: 'navKhata' | 'navExpenses' | 'useBoth' }>
            ).map(opt => (
              <button
                key={opt.id}
                type="button"
                className={`onboarding-choice-btn ${useMode === opt.id ? 'is-active' : ''}`}
                onClick={() => {
                  void updateSettings({ useMode: opt.id });
                  setShowModeSheet(false);
                }}
              >
                <span>{t(opt.key)}</span>
                {useMode === opt.id && <Check size={18} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </BottomSheet>
      )}

      {/* Language Bottom Sheet */}
      {showLangSheet && (
        <BottomSheet title={t('language')} onDismiss={() => setShowLangSheet(false)}>
          <div className="onboarding-choice-stack" style={{ paddingBottom: '12px' }}>
            <button
              type="button"
              className={`onboarding-choice-btn ${settings.language === 'en' ? 'is-active' : ''}`}
              onClick={() => {
                void updateSettings({ language: 'en' });
                setShowLangSheet(false);
              }}
            >
              <span>{t('english')}</span>
              {settings.language === 'en' && <Check size={18} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className={`onboarding-choice-btn urdu-label ${settings.language === 'ur' ? 'is-active' : ''}`}
              dir="rtl"
              onClick={() => {
                void updateSettings({ language: 'ur' });
                setShowLangSheet(false);
              }}
            >
              <span>{t('urdu')}</span>
              {settings.language === 'ur' && <Check size={18} aria-hidden="true" />}
            </button>
          </div>
        </BottomSheet>
      )}

      {/* Reminder Template Bottom Sheet */}
      {showTemplateSheet && (
        <BottomSheet title={t('reminderTemplateLabel')} onDismiss={() => setShowTemplateSheet(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '12px' }}>
            <p className="text-xs text-muted">{t('reminderTemplateHelp')}</p>
            <textarea
              className="form-control-textarea template-textarea"
              rows={3}
              aria-label={t('reminderTemplateLabel')}
              value={prefs.reminderTemplate ?? REMINDER_PRESETS.roman}
              onChange={e => setReminderTemplate(e.target.value)}
            />
            <div className="template-presets-row">
              <button type="button" className="template-preset-btn" onClick={() => setReminderTemplate(REMINDER_PRESETS.en)}>
                {t('presetEnglish')}
              </button>
              <button type="button" className="template-preset-btn" onClick={() => setReminderTemplate(REMINDER_PRESETS.ur)}>
                {t('presetUrdu')}
              </button>
              <button type="button" className="template-preset-btn" onClick={() => setReminderTemplate(REMINDER_PRESETS.roman)}>
                {t('presetRomanUrdu')}
              </button>
              <button type="button" className="template-preset-btn" onClick={() => setReminderTemplate(null)}>
                {t('resetDefault')}
              </button>
            </div>
          </div>
        </BottomSheet>
      )}

      {/* PIN Setup Modal */}
      {showPinModal && (
        <Modal
          title={t(settings.pin ? 'changePin' : 'setPin')}
          onDismiss={() => setShowPinModal(false)}
          actions={
            <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
              {pinActive && (
                <button
                  type="button"
                  className="button button-danger"
                  onClick={() => {
                    updateSettings({ pin: undefined });
                    setShowPinModal(false);
                  }}
                >
                  {t('removePin')}
                </button>
              )}
              <Button type="button" className="tw-flex-1" onClick={savePin}>
                <Check aria-hidden="true" /> {t('save')}
              </Button>
            </div>
          }
        >
          <div className="pin-modal-content">
            <div className="form-field">
              <label htmlFor="input-pin">{t('enterPin')}</label>
              <input
                id="input-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={pinValue}
                onChange={e => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="pin-digit-input"
                autoFocus
              />
            </div>
            <div className="form-field">
              <label htmlFor="confirm-pin">{t('confirmPin')}</label>
              <input
                id="confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={pinConfirm}
                onChange={e => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="pin-digit-input"
              />
            </div>
            {pinError && <p className="field-error" role="alert">{pinError}</p>}
          </div>
        </Modal>
      )}

      {/* Shop Switcher Modal */}
      <ShopSwitcherModal
        isOpen={showShopSwitcher}
        onClose={() => setShowShopSwitcher(false)}
      />

      {/* Recurring Rules Modal */}
      <RecurringRulesModal
        isOpen={showRecurringModal}
        onClose={() => setShowRecurringModal(false)}
      />

      {/* Bills Modal */}
      <BillsModal
        isOpen={showBillsModal}
        onClose={() => setShowBillsModal(false)}
      />
    </div>
  );
}
