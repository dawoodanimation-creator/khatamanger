export type SortDirection = 'asc' | 'desc';

export interface VirtualWindow {
  startIndex: number;
  endIndex: number;
  offsetTop: number;
  totalHeight: number;
}

/**
 * Computes visible slice indices for a fixed-row-height virtualized list/table.
 */
export function computeVirtualWindow(
  totalCount: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight = 52,
  overscan = 8
): VirtualWindow {
  const safeTotal = Math.max(0, totalCount);
  const totalHeight = safeTotal * rowHeight;
  if (safeTotal === 0) {
    return { startIndex: 0, endIndex: 0, offsetTop: 0, totalHeight: 0 };
  }

  const rawStart = Math.floor(Math.max(0, scrollTop) / rowHeight) - overscan;
  const visibleCount = Math.ceil(Math.max(rowHeight, viewportHeight) / rowHeight);
  const rawEnd = Math.floor(Math.max(0, scrollTop) / rowHeight) + visibleCount + overscan;

  const startIndex = Math.max(0, Math.min(safeTotal - 1, rawStart));
  const endIndex = Math.min(safeTotal, Math.max(startIndex + 1, rawEnd));
  const offsetTop = startIndex * rowHeight;

  return { startIndex, endIndex, offsetTop, totalHeight };
}

/**
 * Computes next active row index on ArrowDown / ArrowUp / Home / End.
 */
export function nextActiveRowIndex(
  currentIndex: number,
  totalCount: number,
  key: 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'
): number {
  if (totalCount <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return totalCount - 1;
  if (key === 'ArrowDown') {
    return currentIndex < 0 ? 0 : Math.min(totalCount - 1, currentIndex + 1);
  }
  return currentIndex <= 0 ? 0 : currentIndex - 1;
}

export function filterAndSortRows<T>(
  rows: readonly T[],
  query: string,
  matches: (row: T, normalizedQuery: string) => boolean,
  compare: (a: T, b: T) => number,
  direction: SortDirection
): T[] {
  const q = query.trim().toLowerCase();
  const filtered = q ? rows.filter(r => matches(r, q)) : [...rows];
  filtered.sort((a, b) => {
    const cmp = compare(a, b);
    return direction === 'asc' ? cmp : -cmp;
  });
  return filtered;
}
