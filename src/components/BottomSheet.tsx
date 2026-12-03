import type { ReactNode } from 'react';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';

interface BottomSheetProps {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  actions?: ReactNode;
}

export function BottomSheet({ title, children, onDismiss, actions }: BottomSheetProps) {
  return (
    <Drawer open onOpenChange={open => { if (!open) onDismiss(); }}>
      <DrawerContent
        onOpenAutoFocus={e => {
          const target = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
            '[aria-label="Close"]'
          );
          if (target) {
            e.preventDefault();
            target.focus({ preventScroll: true });
          }
        }}
      >
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="tw-overflow-y-auto tw-text-sm tw-text-foreground">{children}</div>
        {actions && <div className="tw-flex tw-flex-wrap tw-justify-end tw-gap-2 tw-pt-2">{actions}</div>}
      </DrawerContent>
    </Drawer>
  );
}
