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
        'flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-start text-card-foreground',
        onClick && 'cursor-pointer hover:bg-muted/50',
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
