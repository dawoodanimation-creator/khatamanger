import * as React from 'react';
import { cn } from '@/lib/utils';

export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  className,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'tw-flex tw-min-h-[52px] tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-rounded-xl tw-border tw-border-border tw-bg-card tw-px-3.5 tw-py-2.5 tw-text-start tw-text-card-foreground',
        onClick && 'tw-cursor-pointer hover:tw-bg-muted/50',
        className
      )}
    >
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-3">
        {leading && <div className="tw-shrink-0">{leading}</div>}
        <div className="tw-min-w-0">
          <div className="tw-truncate tw-text-sm tw-font-semibold">{title}</div>
          {subtitle && <div className="tw-truncate tw-text-xs tw-text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {trailing && <div className="tw-shrink-0 tw-text-end tw-tabular-nums tw-whitespace-nowrap">{trailing}</div>}
    </Tag>
  );
}
