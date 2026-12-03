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
    <div className={cn('inline-flex items-center rounded-lg border border-input bg-background', className)} aria-label={ariaLabel}>
      <button
        type="button"
        aria-label="Decrease"
        onClick={() => onChange(Math.max(min, Number((value - step).toFixed(3))))}
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-foreground hover:bg-muted cursor-pointer"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="min-w-[3rem] px-2 text-center text-sm font-semibold tabular-nums whitespace-nowrap" dir="ltr">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase"
        onClick={() => onChange(Number((value + step).toFixed(3)))}
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-foreground hover:bg-muted cursor-pointer"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
