import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'tw-inline-flex tw-items-center tw-gap-1 tw-rounded-full tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold tw-whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'tw-bg-primary tw-text-primary-foreground',
        secondary: 'tw-bg-secondary tw-text-secondary-foreground',
        destructive: 'tw-bg-destructive tw-text-destructive-foreground',
        outline: 'tw-border tw-border-border tw-text-foreground',
        muted: 'tw-bg-muted tw-text-muted-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
