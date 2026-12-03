import * as React from 'react';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  subtitle,
  leading,
  actions,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('tw-flex tw-items-center tw-justify-between tw-gap-3 tw-py-2', className)}>
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
        {leading}
        <div className="tw-min-w-0">
          <h1 className="tw-truncate tw-text-lg tw-font-bold tw-m-0 tw-text-foreground">{title}</h1>
          {subtitle && <p className="tw-truncate tw-text-xs tw-text-muted-foreground tw-m-0">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="tw-flex tw-shrink-0 tw-items-center tw-gap-2">{actions}</div>}
    </header>
  );
}
