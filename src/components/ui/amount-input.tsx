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
      <span className="me-2 text-sm font-semibold text-muted-foreground whitespace-nowrap select-none">
        {currencyPrefix}
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        className="w-full border-0 bg-transparent py-2 text-base font-semibold tabular-nums text-foreground outline-none placeholder:text-muted-foreground"
        {...props}
      />
    </div>
  )
);
AmountInput.displayName = 'AmountInput';
