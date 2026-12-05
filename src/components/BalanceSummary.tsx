import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useI18n } from '../i18n';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';

interface BalanceSummaryProps {
  outstanding: number;
  payable: number;
  overdueCount?: number;
  sparkline?: number[];
  hidden: boolean;
  onToggleHidden: () => void;
}

function useMountCountUp(target: number, disabled: boolean): number {
  const [display, setDisplay] = useState(target);
  const animatedOnce = useRef(false);

  useEffect(() => {
    if (disabled || animatedOnce.current) {
      setDisplay(target);
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion || typeof requestAnimationFrame === 'undefined' || target === 0) {
      animatedOnce.current = true;
      setDisplay(target);
      return;
    }

    animatedOnce.current = true;
    const duration = 500;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(target * eased));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, disabled]);

  return disabled ? target : display;
}

function SparklineSvg({ values }: { values: number[] }) {
  const gradId = useId();
  if (!values || values.length < 2) return null;
  const w = 120;
  const h = 34;
  const pad = 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, idx) => {
    const x = pad + (idx / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `${pad},${h} ${pts.join(' ')} ${w - pad},${h}`;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
      aria-hidden="true"
      className="tw-shrink-0 tw-opacity-90"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill={`url(#${gradId})`} />
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BalanceSummary({
  outstanding,
  payable,
  overdueCount = 0,
  sparkline,
  hidden,
  onToggleHidden,
}: BalanceSummaryProps) {
  const { t, language } = useI18n();
  const { prefs } = useUiPrefs();
  const animOutstanding = useMountCountUp(outstanding, hidden);

  const finalOutstanding = hidden
    ? '••••••'
    : formatMoney(outstanding, t('currencyLabel'), prefs.numberFormat);
  const displayOutstanding = hidden
    ? '••••••'
    : formatMoney(animOutstanding, t('currencyLabel'), prefs.numberFormat);
  const payableText = hidden
    ? '••••••'
    : formatMoney(payable, t('currencyLabel'), prefs.numberFormat);

  const overdueLabel =
    language === 'ur' ? `${overdueCount} تاخیر` : `${overdueCount} overdue`;

  return (
    <section
      className="v3-hero-card v3-hero-khata v3-rise tw-rounded-xl tw-shadow-elevated"
      style={{ '--rise-idx': 0 } as React.CSSProperties}
      aria-label={t('overview')}
    >
      <div className="v3-hero-top">
        <span className="v3-hero-label">{t('toReceive')}</span>
        <span className="sr-only">{t('outstanding')}</span>
        <button
          type="button"
          className="summary-eye-btn v3-hero-eye"
          aria-label={hidden ? t('showBalances') : t('hideBalances')}
          onClick={onToggleHidden}
        >
          {hidden ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>

      <div className="tw-flex tw-items-end tw-justify-between tw-gap-3">
        <bdi
          dir="ltr"
          className="v3-hero-amount hero-receive-amount tw-tabular-nums"
          aria-live="off"
          aria-label={finalOutstanding}
        >
          {displayOutstanding}
        </bdi>
        {!hidden && sparkline && sparkline.length >= 2 && (
          <SparklineSvg values={sparkline} />
        )}
      </div>

      <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <span className="tw-inline-flex tw-items-center tw-gap-1.5 tw-rounded-full tw-bg-white/15 tw-px-2.5 tw-py-1 tw-text-xs tw-font-semibold tw-tabular-nums">
          <span>{t('toPay')}:</span>
          <bdi dir="ltr">{payableText}</bdi>
        </span>
        <span className="tw-inline-flex tw-items-center tw-gap-1 tw-rounded-full tw-bg-white/15 tw-px-2.5 tw-py-1 tw-text-xs tw-font-semibold tw-tabular-nums">
          {overdueLabel}
        </span>
      </div>
    </section>
  );
}
