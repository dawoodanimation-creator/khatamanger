import { useState } from 'react';
import { useNavigate } from 'react-router';
import { BookOpen, ReceiptText, Layers, Check, Plus, ArrowLeft } from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import type { Language, UseMode } from '../models/ledger';
import { formatPakistaniPhoneInput } from '../utils/phone';
import { SHOP_TYPE_PRESETS } from '../utils/shopPresets';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';

export function Onboarding({ onDismissed }: { onDismissed: () => void }) {
  const { t } = useI18n();
  const { ledger, updateSettings } = useLedger();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [language, setLanguage] = useState<Language>(ledger.settings.language);
  const [shopName, setShopName] = useState(ledger.settings.profile?.shopName ?? '');
  const [ownerName, setOwnerName] = useState(ledger.settings.profile?.ownerName ?? '');
  const [phone, setPhone] = useState(ledger.settings.profile?.phone ?? '');
  const [useMode, setUseMode] = useState<UseMode>(ledger.settings.useMode ?? 'both');
  const [shopTypes, setShopTypes] = useState<string[]>(ledger.settings.shopTypes ?? []);
  const [customShopTypes, setCustomShopTypes] = useState<string[]>(
    ledger.settings.customShopTypes ?? []
  );
  const [showCustomShop, setShowCustomShop] = useState(false);
  const [customShopInput, setCustomShopInput] = useState('');

  const totalSteps = 3;

  function toggleShopType(id: string) {
    setShopTypes(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }

  function addCustomShop() {
    const clean = customShopInput.trim().slice(0, 60);
    if (!clean) return;
    if (!customShopTypes.includes(clean)) {
      setCustomShopTypes(prev => [...prev, clean]);
    }
    setCustomShopInput('');
    setShowCustomShop(false);
  }

  async function handleSkip() {
    await updateSettings({ onboarded: true });
    onDismissed();
  }

  async function handleFinish() {
    const profile = {
      ...(shopName.trim() ? { shopName: shopName.trim() } : {}),
      ...(ownerName.trim() ? { ownerName: ownerName.trim() } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
    };
    await updateSettings({
      language,
      onboarded: true,
      useMode,
      ...(shopTypes.length > 0 ? { shopTypes } : {}),
      ...(customShopTypes.length > 0 ? { customShopTypes } : {}),
      ...(Object.keys(profile).length > 0 ? { profile } : {}),
    });
    onDismissed();
    if (useMode === 'expenses') {
      navigate('/expenses', { replace: true });
    }
  }

  return (
    <div
      className="onboarding-overlay tw-fixed tw-inset-0 tw-z-50 tw-flex tw-items-center tw-justify-center tw-bg-black/50 tw-p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('onboardingWelcome')}
    >
      <div className="tw-w-full tw-max-w-md tw-rounded-2xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-p-5 tw-shadow-xl tw-grid tw-gap-4">
        <div className="tw-flex tw-items-center tw-justify-between">
          <Badge variant="muted" dir="ltr">
            {step} / {totalSteps}
          </Badge>
          <Button type="button" variant="ghost" size="sm" onClick={() => void handleSkip()}>
            {t('skip')}
          </Button>
        </div>

        <h1 className="tw-text-xl tw-font-bold tw-tracking-tight">{t('onboardingWelcome')}</h1>

        {step === 1 && (
          <div className="tw-grid tw-gap-4">
            <div className="tw-grid tw-gap-2">
              <p className="tw-text-sm tw-text-muted-foreground">{t('onboardingLanguageStep')}</p>
              <div className="tw-grid tw-grid-cols-2 tw-gap-2">
                <Button
                  type="button"
                  variant={language === 'en' ? 'default' : 'outline'}
                  onClick={() => {
                    setLanguage('en');
                    void updateSettings({ language: 'en' });
                  }}
                >
                  <span>English</span>
                  {language === 'en' && <Check size={16} aria-hidden="true" />}
                </Button>
                <Button
                  type="button"
                  variant={language === 'ur' ? 'default' : 'outline'}
                  className="urdu-label"
                  dir="rtl"
                  onClick={() => {
                    setLanguage('ur');
                    void updateSettings({ language: 'ur' });
                  }}
                >
                  <span>اردو</span>
                  {language === 'ur' && <Check size={16} aria-hidden="true" />}
                </Button>
              </div>
            </div>

            <div className="tw-grid tw-gap-2">
              <p className="tw-text-sm tw-text-muted-foreground">{t('onboardingUseStep')}</p>
              <div className="tw-grid tw-gap-2">
                {(
                  [
                    ['both', t('useBoth'), Layers],
                    ['khata', t('useKhataOnly'), BookOpen],
                    ['expenses', t('useExpensesOnly'), ReceiptText],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <Button
                    key={mode}
                    type="button"
                    variant={useMode === mode ? 'default' : 'outline'}
                    className="tw-justify-between"
                    onClick={() => setUseMode(mode)}
                  >
                    <span className="tw-flex tw-items-center tw-gap-2">
                      <Icon size={16} aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {useMode === mode && <Check size={16} aria-hidden="true" />}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="tw-grid tw-gap-3">
            <p className="tw-text-sm tw-text-muted-foreground">{t('onboardingProfileStep')}</p>
            <div className="tw-grid tw-gap-1">
              <label htmlFor="onb-shop" className="tw-text-xs tw-font-medium">
                {t('shopName')}
              </label>
              <Input
                id="onb-shop"
                value={shopName}
                onChange={e => setShopName(e.target.value)}
                maxLength={100}
                dir="auto"
                placeholder={t('shopName')}
              />
            </div>
            <div className="tw-grid tw-gap-1">
              <label htmlFor="onb-owner" className="tw-text-xs tw-font-medium">
                {t('ownerName')}
              </label>
              <Input
                id="onb-owner"
                value={ownerName}
                onChange={e => setOwnerName(e.target.value)}
                maxLength={100}
                dir="auto"
                placeholder={t('ownerName')}
              />
            </div>
            <div className="tw-grid tw-gap-1">
              <label htmlFor="onb-phone" className="tw-text-xs tw-font-medium">
                {t('phone')}
              </label>
              <div className="tw-flex tw-items-center tw-gap-2" dir="ltr">
                <span className="tw-inline-flex tw-items-center tw-justify-center tw-min-h-[44px] tw-px-3 tw-rounded-lg tw-border tw-border-input tw-bg-muted tw-text-sm tw-font-medium">
                  +92
                </span>
                <Input
                  id="onb-phone"
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={phone}
                  onChange={e => setPhone(formatPakistaniPhoneInput(e.target.value))}
                  placeholder="03XX-XXXXXXX"
                  className="tw-flex-1"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="tw-grid tw-gap-3">
            <p className="tw-text-sm tw-text-muted-foreground">{t('onboardingShopTypeStep')}</p>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {SHOP_TYPE_PRESETS.map(preset => {
                const active = shopTypes.includes(preset.id);
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    aria-pressed={active}
                    onClick={() => toggleShopType(preset.id)}
                  >
                    {language === 'ur' ? preset.nameUr : preset.nameEn}
                  </Button>
                );
              })}
              {customShopTypes.map(cs => (
                <Button
                  key={cs}
                  type="button"
                  size="sm"
                  variant="default"
                  onClick={() => setCustomShopTypes(prev => prev.filter(x => x !== cs))}
                >
                  {cs}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCustomShop(v => !v)}
              >
                <Plus size={14} aria-hidden="true" />
                <span>{t('customShopType').replace(/^\+\s*/, '')}</span>
              </Button>
            </div>
            {showCustomShop && (
              <div className="tw-flex tw-items-center tw-gap-2">
                <Input
                  type="text"
                  value={customShopInput}
                  onChange={e => setCustomShopInput(e.target.value)}
                  maxLength={60}
                  placeholder={t('customCategoryPlaceholder')}
                />
                <Button type="button" variant="secondary" onClick={addCustomShop}>
                  {t('save')}
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="tw-flex tw-items-center tw-gap-2 tw-pt-2">
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(prev => (prev - 1) as 1 | 2 | 3)}
              aria-label={t('back')}
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </Button>
          )}
          {step < totalSteps ? (
            <Button
              type="button"
              className="tw-flex-1"
              onClick={() => setStep(prev => (prev + 1) as 1 | 2 | 3)}
            >
              {t('next')}
            </Button>
          ) : (
            <Button type="button" className="tw-flex-1" onClick={() => void handleFinish()}>
              {t('finish')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
