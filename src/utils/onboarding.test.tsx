// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LedgerProvider } from '../state/LedgerContext';
import { UiPrefsProvider } from '../state/UiPrefsContext';
import { Onboarding } from '../components/Onboarding';

const storageMap = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => { storageMap.set(k, String(v)); },
  removeItem: (k: string) => { storageMap.delete(k); },
  clear: () => { storageMap.clear(); },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() { return storageMap.size; },
};

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });
});

afterEach(() => {
  cleanup();
});

describe('Step 3: 3-screen Onboarding wizard', () => {
  beforeEach(() => {
    storageMap.clear();
  });

  it('walks through 3 screens with +92 phone and business type chips', async () => {
    const onDismissed = vi.fn();
    render(
      <MemoryRouter>
        <UiPrefsProvider>
          <LedgerProvider>
            <Onboarding onDismissed={onDismissed} />
          </LedgerProvider>
        </UiPrefsProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('1 / 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    expect(await screen.findByText('2 / 3')).toBeTruthy();
    expect(screen.getByText('+92')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/shop name/i), { target: { value: 'Bismillah Mart' } });
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    expect(await screen.findByText('3 / 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));

    await vi.waitFor(() => expect(onDismissed).toHaveBeenCalledTimes(1));
  });
});
