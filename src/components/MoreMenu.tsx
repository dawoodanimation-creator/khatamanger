import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { MoreVertical } from 'lucide-react';
import { Button } from './ui/button';

export interface MoreMenuItem {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onClick?: () => void;
  to?: string;
}

export interface MoreMenuProps {
  items: MoreMenuItem[];
  ariaLabel?: string;
}

export function MoreMenu({ items, ariaLabel = 'More options' }: MoreMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="tw-relative tw-inline-block" ref={containerRef}>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(prev => !prev)}
      >
        <MoreVertical size={20} aria-hidden="true" />
      </Button>

      {isOpen && (
        <div
          className="tw-absolute tw-end-0 tw-top-full tw-z-40 tw-mt-1 tw-min-w-[180px] tw-rounded-xl tw-border tw-border-border tw-bg-card tw-p-1.5 tw-shadow-lg tw-grid tw-gap-0.5"
        >
          {items.map((item, idx) => {
            const cls = `tw-flex tw-min-h-[44px] tw-w-full tw-items-center tw-gap-2.5 tw-rounded-lg tw-px-3 tw-text-sm tw-font-medium tw-no-underline tw-transition-colors ${
              item.danger
                ? 'tw-text-destructive hover:tw-bg-destructive/10'
                : 'tw-text-foreground hover:tw-bg-muted'
            }`;
            if (item.to) {
              return (
                <Link
                  key={idx}
                  to={item.to}
                  className={cls}
                  onClick={() => {
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                >
                  {item.icon && <span className="tw-shrink-0" aria-hidden="true">{item.icon}</span>}
                  <span>{item.label}</span>
                </Link>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                className={cls}
                onClick={() => {
                  setIsOpen(false);
                  triggerRef.current?.focus();
                  item.onClick?.();
                }}
              >
                {item.icon && <span className="tw-shrink-0" aria-hidden="true">{item.icon}</span>}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
