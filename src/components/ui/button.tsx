import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'tw-inline-flex tw-items-center tw-justify-center tw-gap-2 tw-border tw-border-transparent tw-whitespace-nowrap tw-rounded-lg tw-text-sm tw-font-semibold tw-transition-all active:tw-scale-[0.98] motion-reduce:active:tw-scale-100 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-ring focus-visible:tw-ring-offset-2 disabled:tw-pointer-events-none disabled:tw-opacity-50 tw-min-h-[44px] tw-px-4 tw-py-2 tw-cursor-pointer',
  {
    variants: {
      variant: {
        default: 'tw-bg-primary tw-text-primary-foreground hover:tw-opacity-90',
        secondary: 'tw-bg-secondary tw-text-secondary-foreground hover:tw-opacity-90',
        destructive: 'tw-bg-destructive tw-text-destructive-foreground hover:tw-opacity-90',
        outline: 'tw-border tw-border-input tw-bg-background tw-text-foreground hover:tw-bg-muted',
        ghost: 'tw-bg-transparent tw-text-foreground hover:tw-bg-muted',
        link: 'tw-bg-transparent tw-text-primary tw-underline-offset-4 hover:tw-underline tw-min-h-0 tw-px-1 tw-py-0.5',
      },
      size: {
        default: 'tw-min-h-[44px] tw-px-4 tw-py-2',
        sm: 'tw-min-h-[36px] tw-rounded-md tw-px-3 tw-text-xs',
        lg: 'tw-min-h-[48px] tw-rounded-xl tw-px-6 tw-text-base',
        icon: 'tw-min-h-[44px] tw-min-w-[44px] tw-p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = 'Button';
