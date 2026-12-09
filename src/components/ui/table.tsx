import * as React from 'react';
import { cn } from '@/lib/utils';

export const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <div className="tw-relative tw-w-full tw-overflow-auto">
      <table ref={ref} className={cn('tw-w-full tw-caption-bottom tw-text-sm', className)} {...props} />
    </div>
  )
);
Table.displayName = 'Table';

export const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <thead ref={ref} className={cn('[&_tr]:tw-border-b tw-border-border', className)} {...props} />
  )
);
TableHeader.displayName = 'TableHeader';

export const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={cn('[&_tr:last-child]:tw-border-0', className)} {...props} />
  )
);
TableBody.displayName = 'TableBody';

export const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tfoot ref={ref} className={cn('tw-border-t tw-border-border tw-bg-muted/50 tw-font-medium', className)} {...props} />
  )
);
TableFooter.displayName = 'TableFooter';

export const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn('tw-border-b tw-border-border tw-transition-colors hover:tw-bg-muted/50', className)}
      {...props}
    />
  )
);
TableRow.displayName = 'TableRow';

export const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th
      ref={ref}
      className={cn('tw-h-10 tw-px-3 tw-text-start tw-align-middle tw-font-medium tw-text-muted-foreground tw-whitespace-nowrap', className)}
      {...props}
    />
  )
);
TableHead.displayName = 'TableHead';

export const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} className={cn('tw-p-3 tw-align-middle', className)} {...props} />
  )
);
TableCell.displayName = 'TableCell';

export function DataTable<T>({
  rows,
  columns,
  maxHeight = 420,
}: {
  rows: T[];
  columns: Array<{ key: string; header: string; render: (row: T) => React.ReactNode; align?: 'start' | 'end' }>;
  maxHeight?: number;
}) {
  return (
    <div style={{ maxHeight }} className="tw-overflow-auto tw-rounded-xl tw-border tw-border-border tw-bg-card">
      <table className="tw-w-full tw-text-sm">
        <TableHeader className="tw-sticky tw-top-0 tw-bg-card tw-z-10">
          <TableRow>
            {columns.map(c => (
              <TableHead key={c.key} className={c.align === 'end' ? 'tw-text-end' : 'tw-text-start'}>
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, idx) => (
            <TableRow key={idx}>
              {columns.map(c => (
                <TableCell key={c.key} className={c.align === 'end' ? 'tw-text-end' : 'tw-text-start'}>
                  {c.render(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </table>
    </div>
  );
}
