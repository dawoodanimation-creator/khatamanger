import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { side?: 'start' | 'end' }
>(({ side = 'start', className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="tw-fixed tw-inset-0 tw-z-50 tw-bg-black/50" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'tw-fixed tw-inset-y-0 tw-z-50 tw-flex tw-w-80 tw-max-w-[85vw] tw-flex-col tw-gap-3 tw-overflow-y-auto tw-border-border tw-bg-card tw-p-4 tw-text-card-foreground tw-shadow-xl',
        side === 'start' ? 'tw-start-0 tw-border-e' : 'tw-end-0 tw-border-s',
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        aria-label="Close"
        className="tw-absolute tw-end-3 tw-top-3 tw-inline-flex tw-min-h-[36px] tw-min-w-[36px] tw-items-center tw-justify-center tw-rounded-full tw-text-muted-foreground hover:tw-bg-muted tw-cursor-pointer"
      >
        <X className="tw-h-4 tw-w-4" aria-hidden="true" />
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
SheetContent.displayName = 'SheetContent';

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('tw-flex tw-flex-col tw-gap-1 tw-pe-8 tw-text-start', className)} {...props} />;
}

export const SheetTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn('tw-text-base tw-font-semibold', className)} {...props} />
));
SheetTitle.displayName = 'SheetTitle';
