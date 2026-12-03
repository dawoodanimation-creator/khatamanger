import * as React from 'react';
import { cn } from '@/lib/utils';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-2 tw-py-8 tw-px-4 tw-text-center', className)}>
      {icon && <div className="tw-text-primary tw-opacity-80">{icon}</div>}
      <h2 className="tw-text-base tw-font-semibold tw-m-0 tw-text-foreground">{title}</h2>
      {description && <p className="tw-text-sm tw-text-muted-foreground tw-m-0 tw-max-w-xs">{description}</p>}
      {action && <div className="tw-mt-2">{action}</div>}
    </div>
  );
}
