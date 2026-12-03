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
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-foreground hover:bg-muted',
        className
      )}
      {...props}
    >
      <span>{children}</span>
      {typeof count === 'number' && (
        <span className={cn('rounded-full px-1.5 py-0.5 text-xs tabular-nums', active ? 'bg-primary-foreground/20' : 'bg-muted')}>
          {count}
        </span>
      )}
    </button>
  );
}
