import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export function ToastBanner({
  message,
  undoLabel = 'Undo',
  onUndo,
  onDismiss,
  className,
}: {
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'tw-flex tw-items-center tw-justify-between tw-gap-2 tw-rounded-xl tw-bg-foreground tw-px-3.5 tw-py-2.5 tw-text-sm tw-text-background tw-shadow-lg',
        className
      )}
    >
      <span className="tw-truncate">{message}</span>
      <div className="tw-flex tw-items-center tw-gap-1 tw-shrink-0">
        {onUndo && (
          <Button
            variant="ghost"
            size="sm"
            className="tw-text-background hover:tw-bg-background/15 tw-min-h-[36px]"
            onClick={onUndo}
          >
            {undoLabel}
          </Button>
        )}
        {onDismiss && (
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="tw-inline-flex tw-min-h-[36px] tw-min-w-[36px] tw-items-center tw-justify-center tw-rounded-full tw-text-background/80 hover:tw-bg-background/15 tw-cursor-pointer"
          >
            <X className="tw-h-4 tw-w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
