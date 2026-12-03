import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Stepper({
  value,
  onChange,
  min = 0,
  step = 1,
  className,
  ariaLabel = 'Quantity',
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  step?: number;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={cn('tw-inline-flex tw-items-center tw-rounded-lg tw-border tw-border-input tw-bg-background', className)} aria-label={ariaLabel}>
      <button
        type="button"
        aria-label="Decrease"
        onClick={() => onChange(Math.max(min, Number((value - step).toFixed(3))))}
        className="tw-inline-flex tw-min-h-[44px] tw-min-w-[44px] tw-items-center tw-justify-center tw-text-foreground hover:tw-bg-muted tw-cursor-pointer"
      >
        <Minus className="tw-h-4 tw-w-4" aria-hidden="true" />
      </button>
      <span className="tw-min-w-[3rem] tw-px-2 tw-text-center tw-text-sm tw-font-semibold tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase"
        onClick={() => onChange(Number((value + step).toFixed(3)))}
        className="tw-inline-flex tw-min-h-[44px] tw-min-w-[44px] tw-items-center tw-justify-center tw-text-foreground hover:tw-bg-muted tw-cursor-pointer"
      >
        <Plus className="tw-h-4 tw-w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
