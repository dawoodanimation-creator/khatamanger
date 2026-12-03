import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 min-h-[44px] px-4 py-2 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'tw-bg-primary tw-text-primary-foreground hover:tw-opacity-90',
        secondary: 'tw-bg-secondary tw-text-secondary-foreground hover:tw-opacity-90',
        destructive: 'tw-bg-destructive tw-text-destructive-foreground hover:tw-opacity-90',
        outline: 'tw-border tw-border-input tw-bg-background tw-text-foreground hover:tw-bg-muted',
        ghost: 'tw-text-foreground hover:tw-bg-muted',
        link: 'tw-text-primary tw-underline-offset-4 hover:tw-underline tw-min-h-0 tw-px-1 tw-py-0.5',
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
