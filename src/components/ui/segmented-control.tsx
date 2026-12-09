import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  ariaLabel,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('tw-inline-flex tw-w-full tw-rounded-xl tw-bg-muted tw-p-1 tw-gap-1', className)}
    >
      {options.map(opt => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'tw-flex-1 tw-min-h-[44px] tw-border-0 tw-rounded-lg tw-px-3 tw-py-1.5 tw-text-sm tw-font-semibold tw-transition-colors tw-cursor-pointer tw-whitespace-nowrap',
              active
                ? 'tw-bg-primary tw-text-primary-foreground tw-shadow-sm'
                : 'tw-bg-transparent tw-text-muted-foreground hover:tw-text-foreground'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
