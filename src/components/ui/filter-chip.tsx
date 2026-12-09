import * as React from 'react';
import { cn } from '@/lib/utils';

export interface FilterChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  count?: number;
}

export function FilterChip({ active, count, children, className, ...props }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'tw-inline-flex tw-min-h-[44px] tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-px-4 tw-py-1.5 tw-text-sm tw-font-medium tw-whitespace-nowrap tw-transition-colors tw-cursor-pointer',
        active
          ? 'tw-border-primary tw-bg-primary tw-text-primary-foreground'
          : 'tw-border-border tw-bg-card tw-text-foreground hover:tw-bg-muted',
        className
      )}
      {...props}
    >
      <span>{children}</span>
      {typeof count === 'number' && (
        <span className={cn('tw-rounded-full tw-px-1.5 tw-py-0.5 tw-text-xs tw-tabular-nums', active ? 'tw-bg-primary-foreground/20' : 'tw-bg-muted')}>
          {count}
        </span>
      )}
    </button>
  );
}
