import * as React from 'react';
import { cn } from '@/lib/utils';

export function PageContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('tw-mx-auto tw-w-full tw-max-w-5xl tw-px-4 tw-pb-24 tw-pt-2', className)}>
      {children}
    </div>
  );
}
