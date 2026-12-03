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
              'flex-1 min-h-[40px] rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap',
              active
                ? 'tw-bg-primary tw-text-primary-foreground tw-shadow-sm'
                : 'tw-text-muted-foreground hover:tw-text-foreground'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
