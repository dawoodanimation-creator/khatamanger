// @vitest-environment jsdom
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { LedgerProvider } from '../state/LedgerContext';
import { StockOverview } from './StockOverview';
import type { Product } from '../models/product';

const mk = (id: string, name: string, stockQty: number, lowStockLevel = 5, cost = 10000): Product => ({
  id, name, unit: 'pcs', costPricePaisa: cost, salePricePaisa: cost * 2, stockQty, lowStockLevel,
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
});

afterEach(cleanup);
const W = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><UiPrefsProvider><LedgerProvider>{children}</LedgerProvider></UiPrefsProvider></MemoryRouter>
);

describe('StockOverview', () => {
  it('links each restock row to Stock Entry with the product preselected, out of stock first', () => {
    render(
      <W>
        <StockOverview products={[mk('a', 'Low One', 2), mk('b', 'Out One', 0), mk('c', 'Fine', 50)]} />
      </W>
    );
    const links = screen.getAllByRole('link', { name: /Add stock: /i });
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe('/stock/entry?product=b&type=in');
    expect(links[1].getAttribute('href')).toBe('/stock/entry?product=a&type=in');
  });

  it('renders nothing without products and hides the value when balances are hidden', () => {
    const { container, rerender } = render(
      <W><StockOverview products={[]} /></W>
    );
    expect(container.firstChild).toBeNull();
    rerender(<W><StockOverview hidden products={[mk('a', 'A', 10)]} /></W>);
    expect(screen.getByText('••••')).toBeTruthy();
  });
});
