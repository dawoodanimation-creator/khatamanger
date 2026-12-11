import { useEffect } from 'react';
import { flushSheetQueue, SHEET_EVENT } from '../services/sheetSync';

/** Invisible: sends queued Google Sheet rows when something was queued, when back online, when the app is shown, and every 30 s. */
export function SheetSyncAgent() {
  useEffect(() => {
    const go = () => void flushSheetQueue();
    const onVis = () => {
      if (document.visibilityState === 'visible') go();
    };
    let t: number | undefined;
    const onQueued = () => {
      window.clearTimeout(t);
      t = window.setTimeout(go, 1500);
    };
    window.addEventListener('online', go);
    window.addEventListener(SHEET_EVENT, onQueued);
    document.addEventListener('visibilitychange', onVis);
    const iv = window.setInterval(go, 30_000);
    go();
    return () => {
      window.removeEventListener('online', go);
      window.removeEventListener(SHEET_EVENT, onQueued);
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(iv);
      window.clearTimeout(t);
    };
  }, []);
  return null;
}
