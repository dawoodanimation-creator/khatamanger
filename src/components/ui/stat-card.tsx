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
    <div className={cn('tw-rounded-xl tw-border tw-border-border tw-bg-card tw-p-4 tw-text-card-foreground tw-shadow-sm', className)}>
      <div className="tw-text-xs tw-font-medium tw-text-muted-foreground">{label}</div>
      <div className="tw-mt-1 tw-text-xl tw-font-bold tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
        {value}
      </div>
      {meta && <div className="tw-mt-1 tw-text-xs tw-text-muted-foreground">{meta}</div>}
    </div>
  );
}
