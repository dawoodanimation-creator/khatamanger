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
        'flex min-h-[44px] w-full items-center rounded-lg border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring',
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
