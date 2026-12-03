import * as React from 'react';
import { Label } from './label';
import { cn } from '@/lib/utils';

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('tw-flex tw-flex-col tw-gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="tw-text-xs tw-text-muted-foreground tw-m-0">{hint}</p>}
      {error && (
        <p className="tw-text-xs tw-font-medium tw-text-destructive tw-m-0" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
