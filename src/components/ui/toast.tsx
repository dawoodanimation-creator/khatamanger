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
        'flex items-center justify-between gap-2 rounded-xl bg-foreground px-3.5 py-2.5 text-sm text-background shadow-lg',
        className
      )}
    >
      <span className="truncate">{message}</span>
      <div className="flex items-center gap-1 shrink-0">
        {onUndo && (
          <Button
            variant="ghost"
            size="sm"
            className="text-background hover:bg-background/15 min-h-[36px]"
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
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-background/80 hover:bg-background/15 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
