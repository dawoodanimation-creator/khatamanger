import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';

interface EmptyStateProps {
  title: string;
  description?: string;
  ctaLabel?: string;
  ctaTo?: string;
  onCtaClick?: () => void;
}

export function EmptyState({ title, description, ctaLabel, ctaTo, onCtaClick }: EmptyStateProps) {
  return (
    <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-text-center tw-rounded-2xl tw-border tw-border-dashed tw-border-border tw-bg-card/60 tw-px-6 tw-py-10 tw-gap-3">
      <svg
        width="76"
        height="76"
        viewBox="0 0 76 76"
        fill="none"
        aria-hidden="true"
        className="tw-text-primary tw-opacity-85"
      >
        <circle cx="38" cy="38" r="34" fill="currentColor" fillOpacity="0.08" />
        <rect x="20" y="23" width="36" height="30" rx="6" stroke="currentColor" strokeWidth="2.2" />
        <path d="M27 34H49M27 42H41" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="52" cy="49" r="9" fill="var(--color-surface)" stroke="currentColor" strokeWidth="2.2" />
        <path d="M52 45.5V52.5M48.5 49H55.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <h2 className="tw-text-base tw-font-bold tw-text-foreground">{title}</h2>
      {description && <p className="tw-text-sm tw-text-muted-foreground tw-max-w-xs">{description}</p>}
      {ctaLabel && ctaTo && (
        <Link to={ctaTo} className={buttonVariants({ variant: 'default', size: 'default' })}>
          {ctaLabel}
        </Link>
      )}
      {ctaLabel && !ctaTo && onCtaClick && (
        <button type="button" onClick={onCtaClick} className={buttonVariants({ variant: 'default', size: 'default' })}>
          {ctaLabel}
        </button>
      )}
    </div>
  );
}
