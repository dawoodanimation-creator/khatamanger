import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    listeners.forEach(fn => fn());
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach(fn => fn());
  });
}

export function usePwaInstall() {
  const [, setTick] = useState(0);
  const [isStandalone, setIsStandalone] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone)
    );
  });

  useEffect(() => {
    const update = () => setTick(t => t + 1);
    listeners.add(update);

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const onChange = (e: MediaQueryListEvent) => setIsStandalone(e.matches);
    mql?.addEventListener?.('change', onChange);

    return () => {
      listeners.delete(update);
      mql?.removeEventListener?.('change', onChange);
    };
  }, []);

  async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    if (result.outcome === 'accepted') {
      deferredPrompt = null;
    }
    listeners.forEach(fn => fn());
    return result.outcome;
  }

  return {
    canInstall: Boolean(deferredPrompt) && !isStandalone,
    isInstalled: isStandalone,
    promptInstall,
  };
}
