import * as React from 'react';
import { Input } from './input';
import { cn } from '@/lib/utils';

export interface DatePickerProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {}

export const DatePicker = React.forwardRef<HTMLInputElement, DatePickerProps>(
  ({ className, ...props }, ref) => (
    <Input ref={ref} type="date" dir="ltr" className={cn('tw-tabular-nums', className)} {...props} />
  )
);
DatePicker.displayName = 'DatePicker';
