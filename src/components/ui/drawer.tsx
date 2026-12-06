import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Drawer = DialogPrimitive.Root;
export const DrawerTrigger = DialogPrimitive.Trigger;
export const DrawerClose = DialogPrimitive.Close;

export const DrawerContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="tw-fixed tw-inset-0 tw-z-50 tw-bg-black/50" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'tw-animate-sheet-up tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-50 tw-mx-auto tw-flex tw-max-h-[85vh] tw-w-full tw-max-w-lg tw-flex-col tw-gap-3 tw-rounded-t-2xl tw-border-t tw-border-border tw-bg-card tw-p-4 tw-pb-6 tw-text-card-foreground tw-shadow-xl',
        className
      )}
      {...props}
    >
      <div className="tw-mx-auto tw-h-1 tw-w-10 tw-rounded-full tw-bg-muted" aria-hidden="true" />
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
DrawerContent.displayName = 'DrawerContent';

export function DrawerHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('tw-flex tw-flex-col tw-gap-1 tw-pe-8 tw-text-start', className)} {...props} />;
}

export const DrawerTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn('tw-text-base tw-font-semibold', className)} {...props} />
));
DrawerTitle.displayName = 'DrawerTitle';
