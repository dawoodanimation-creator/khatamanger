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
    <div className={cn('flex flex-col items-center justify-center gap-2 py-8 px-4 text-center', className)}>
      {icon && <div className="text-primary opacity-80">{icon}</div>}
      <h2 className="text-base font-semibold m-0 text-foreground">{title}</h2>
      {description && <p className="text-sm text-muted-foreground m-0 max-w-xs">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
