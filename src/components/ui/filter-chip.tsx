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
        'inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer',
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
