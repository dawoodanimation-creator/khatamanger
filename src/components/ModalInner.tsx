import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui';

export function ModalInner({
  title,
  children,
  onDismiss,
  actions,
}: {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  actions?: ReactNode;
}) {
  const { t } = useI18n();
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
