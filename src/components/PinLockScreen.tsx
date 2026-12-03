import { Lock } from 'lucide-react';
import { useI18n } from '../i18n';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';

interface PinLockScreenProps {
  enteredPin: string;
  pinError: string;
  onPinChange: (val: string) => void;
  onUnlock: (pin?: string) => void;
}

export function PinLockScreen({
  enteredPin,
  pinError,
  onPinChange,
  onUnlock,
}: PinLockScreenProps) {
  const { t } = useI18n();

  return (
    <div className="tw-flex tw-flex-1 tw-items-center tw-justify-center tw-p-4">
      <Card className="tw-w-full tw-max-w-xs">
        <CardContent className="tw-p-6 tw-text-center tw-grid tw-gap-4">
          <span className="tw-mx-auto tw-inline-flex tw-h-12 tw-w-12 tw-items-center tw-justify-center tw-rounded-full tw-bg-primary/10 tw-text-primary">
            <Lock size={22} aria-hidden="true" />
          </span>
          <div className="tw-grid tw-gap-1">
            <h2 className="tw-text-lg tw-font-semibold">{t('pinLock')}</h2>
            <p className="tw-text-sm tw-text-muted-foreground">{t('enterPinToUnlock')}</p>
          </div>
          <Input
            type="password"
            inputMode="numeric"
            maxLength={4}
            pattern="\d{4}"
            autoFocus
            value={enteredPin}
            onChange={e => {
              const val = e.target.value.replace(/\D/g, '').slice(0, 4);
              onPinChange(val);
              if (val.length === 4) onUnlock(val);
            }}
            placeholder="••••"
            aria-label={t('pinLock')}
            className="tw-text-center tw-text-2xl tw-tracking-[0.5em]"
          />
          {pinError && (
            <p className="tw-text-xs tw-font-medium tw-text-destructive" role="alert">
              {pinError}
            </p>
          )}
          <Button type="button" className="tw-w-full" onClick={() => onUnlock()}>
            {t('unlock')}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
