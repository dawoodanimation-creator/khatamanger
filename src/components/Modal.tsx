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

interface ModalProps {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  actions?: ReactNode;
}

export function Modal({ title, children, onDismiss, actions }: ModalProps) {
  const { t } = useI18n();
  return (
    <Dialog open onOpenChange={open => { if (!open) onDismiss(); }}>
      <DialogContent>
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
