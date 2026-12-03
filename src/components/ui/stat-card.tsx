import * as React from 'react';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  meta,
  className,
}: {
  label: string;
  value: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm', className)}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums whitespace-nowrap" dir="ltr">
        {value}
      </div>
      {meta && <div className="mt-1 text-xs text-muted-foreground">{meta}</div>}
    </div>
  );
}
