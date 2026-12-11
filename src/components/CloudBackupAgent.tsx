import { useEffect, useRef } from 'react';
import { useLedger } from '../state/LedgerContext';
import { autoBackupToCloud, CloudBackupError } from '../services/cloudBackup';
import { isCloudConfigured, supabase } from '../services/supabase';

const DEBOUNCE_MS = 30_000;

/**
 * Invisible: while the owner is signed in, online and not in demo mode, uploads a fresh
 * snapshot 30 s after the ledger last changed, and right away when the app is hidden/closed.
 * Failures are remembered (shown in Settings) and retried on the next change or when back online.
 */
export function CloudBackupAgent() {
  const { ledger, revision } = useLedger();
  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;
  const dirty = useRef(false);
  const signedIn = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef(false);
  const seen = useRef(false);

  useEffect(() => {
    if (!isCloudConfigured() || !supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      signedIn.current = !!data.session;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const was = signedIn.current;
      signedIn.current = !!session;
      if (!was && session) dirty.current = true; // first sign-in: upload what is on this device
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isCloudConfigured()) return;
    async function flush() {
      if (running.current || !dirty.current || !signedIn.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (ledgerRef.current.isDemo) return;
      running.current = true;
      dirty.current = false;
      try {
        await autoBackupToCloud(ledgerRef.current);
      } catch (e) {
        const code = e instanceof CloudBackupError ? e.code : '';
        // blank / demo / needs_choice: wait for a real change or for the owner to decide in Settings
        if (code !== 'blank' && code !== 'demo' && code !== 'needs_choice') dirty.current = true;
      } finally {
        running.current = false;
      }
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const onOnline = () => void flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('online', onOnline);
    // a change just happened (revision moved after first render): schedule an upload
    if (seen.current) dirty.current = true;
    seen.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), DEBOUNCE_MS);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('online', onOnline);
      window.clearTimeout(timer.current);
    };
  }, [revision]);

  return null;
}
