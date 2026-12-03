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
        'sticky bottom-16 z-30 flex items-center gap-2 rounded-2xl border border-border bg-card/95 p-2.5 shadow-lg backdrop-blur-sm',
        className
      )}
    >
      {children}
    </div>
  );
}
