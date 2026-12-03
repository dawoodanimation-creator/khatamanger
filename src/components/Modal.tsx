import { useEffect, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface ModalProps {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  actions?: ReactNode;
}

export function Modal({ title, children, onDismiss, actions }: ModalProps) {
  const { t } = useI18n();
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return (
    <Dialog open onOpenChange={open => { if (!open) onDismiss(); }}>
      <DialogContent
        onInteractOutside={e => e.preventDefault()}
        onPointerDownOutside={e => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="tw-text-sm tw-text-foreground">{children}</div>
        <DialogFooter>
          <Button variant="secondary" onClick={onDismiss}>
            {t('cancel')}
          </Button>
          {actions}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
