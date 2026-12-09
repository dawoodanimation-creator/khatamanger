import * as React from 'react';
import { cn } from '@/lib/utils';

export interface AmountInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  currencyPrefix?: string;
}

export const AmountInput = React.forwardRef<HTMLInputElement, AmountInputProps>(
  ({ currencyPrefix = 'Rs', className, ...props }, ref) => (
    <div
      dir="ltr"
      className={cn(
        'tw-flex tw-min-h-[44px] tw-w-full tw-items-center tw-rounded-lg tw-border tw-border-input tw-bg-background tw-px-3 focus-within:tw-ring-2 focus-within:tw-ring-ring',
        className
      )}
    >
      <span className="tw-me-2 tw-text-sm tw-font-semibold tw-text-muted-foreground tw-whitespace-nowrap tw-select-none">
        {currencyPrefix}
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        className="tw-w-full tw-border-0 tw-bg-transparent tw-py-2 tw-text-base tw-font-semibold tw-tabular-nums tw-text-foreground tw-outline-none placeholder:tw-text-muted-foreground"
        {...props}
      />
    </div>
  )
);
AmountInput.displayName = 'AmountInput';
