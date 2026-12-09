import * as React from 'react';
import { cn } from '@/lib/utils';

export function ActionBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'tw-sticky tw-bottom-16 tw-z-30 tw-flex tw-items-center tw-gap-2 tw-rounded-2xl tw-border tw-border-border tw-bg-card/95 tw-p-2.5 tw-shadow-lg tw-backdrop-blur-sm',
        className
      )}
    >
      {children}
    </div>
  );
}
