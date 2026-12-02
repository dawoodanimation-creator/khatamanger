import { useEffect, useRef } from 'react';

/**
 * Listens for rapid keypress bursts from hardware USB/Bluetooth barcode scanners.
 * Hardware scanners type character keys with minimal latency (<50ms) followed by an Enter key.
 */
export function useBarcodeScannerHardware(onScan: (barcode: string) => void, enabled = true) {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is currently typing inside an input or textarea
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const now = Date.now();
      const timeSinceLast = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      if (e.key === 'Enter') {
        if (bufferRef.current.length >= 3 && timeSinceLast < 150) {
          e.preventDefault();
          const scanned = bufferRef.current;
          bufferRef.current = '';
          onScan(scanned);
        } else {
          bufferRef.current = '';
        }
        return;
      }

      // Printable single characters
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (timeSinceLast > 100) {
          // Reset buffer if delay too long for a hardware scanner
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onScan, enabled]);
}
