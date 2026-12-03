// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LedgerProvider } from '../state/LedgerContext';
import { Modal } from './Modal';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <LedgerProvider>
      <button type="button" onClick={() => setOpen(true)}>
        Open Modal
      </button>
      {open && (
        <Modal title="Confirm" onDismiss={() => setOpen(false)}>
          <p>Body</p>
        </Modal>
      )}
    </LedgerProvider>
  );
}

describe('Modal behaviour', () => {
  afterEach(() => cleanup());

  it('stays open on backdrop click, closes on Escape, and returns focus to opener', async () => {
    render(<ModalHarness />);
    const opener = screen.getByRole('button', { name: 'Open Modal' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();

    // Backdrop / pointer-down outside should NOT dismiss Modal
    fireEvent.pointerDown(document.body);
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Escape closes Modal and returns focus to opener
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});
