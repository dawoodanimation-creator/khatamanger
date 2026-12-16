// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { findOversold, getBlockOversell, setBlockOversell } from './oversell';

beforeEach(() => localStorage.clear());

describe('oversell guard', () => {
  it('is off by default and can be switched', () => {
    expect(getBlockOversell()).toBe(false);
    setBlockOversell(true);
    expect(getBlockOversell()).toBe(true);
    setBlockOversell(false);
    expect(getBlockOversell()).toBe(false);
  });
  it('finds a product asked for more than in stock, summing duplicate lines', () => {
    const stock = new Map([['a', 5], ['b', 0]]);
    const get = (id: string) => stock.get(id);
    expect(findOversold([{ productId: 'a', name: 'A', qty: 3 }], get)).toBeNull();
    expect(findOversold([{ productId: 'a', name: 'A', qty: 3 }, { productId: 'a', name: 'A', qty: 3 }], get)).toEqual({ name: 'A', have: 5 });
    expect(findOversold([{ productId: 'b', name: 'B', qty: 1 }], get)).toEqual({ name: 'B', have: 0 });
    expect(findOversold([{ name: 'Free item', qty: 99 }], get)).toBeNull();
  });
});
