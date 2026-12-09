import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Input } from './input';

export interface ComboboxOption {
  value: string;
  label: string;
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  ariaLabel,
  className,
}: {
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = options.find(o => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(o => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  return (
    <div className={cn('tw-relative', className)}>
      <Button
        variant="outline"
        role="combobox"
        aria-expanded={open}
        aria-label={ariaLabel ?? placeholder}
        className="tw-w-full tw-justify-between tw-font-normal"
        onClick={() => setOpen(o => !o)}
      >
        <span className="tw-truncate">{selected ? selected.label : placeholder}</span>
        <ChevronsUpDown className="tw-h-4 tw-w-4 tw-shrink-0 tw-opacity-50" aria-hidden="true" />
      </Button>
      {open && (
        <div className="tw-absolute tw-z-50 tw-mt-1 tw-w-full tw-rounded-lg tw-border tw-border-border tw-bg-popover tw-p-2 tw-shadow-md">
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="tw-mb-2 tw-min-h-[38px]"
            autoFocus
          />
          <ul role="listbox" className="tw-max-h-56 tw-overflow-y-auto tw-space-y-1 tw-m-0 tw-p-0 tw-list-none">
            {filtered.map(opt => (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={opt.value === value}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={cn(
                    'tw-flex tw-min-h-[40px] tw-w-full tw-items-center tw-gap-2 tw-rounded-md tw-px-2 tw-py-1.5 tw-text-sm tw-text-start hover:tw-bg-accent hover:tw-text-accent-foreground tw-cursor-pointer',
                    opt.value === value && 'tw-bg-accent tw-text-accent-foreground tw-font-medium'
                  )}
                >
                  <Check
                    className={cn('tw-h-4 tw-w-4 tw-shrink-0', opt.value === value ? 'tw-opacity-100' : 'tw-opacity-0')}
                    aria-hidden="true"
                  />
                  <span className="tw-truncate">{opt.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
