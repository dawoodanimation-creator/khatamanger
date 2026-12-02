import { useEffect, useState } from 'react';
import { Cloud, CloudOff, HardDrive } from 'lucide-react';
import { SyncEngine, type SyncStatus } from '../services/sync';

export function SyncStatusPill() {
  const [status, setStatus] = useState<SyncStatus>({
    pendingCount: 0,
    quarantineCount: 0,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    cloudConfigured: false,
  });

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      void SyncEngine.getSyncStatus().then(s => {
        if (mounted) setStatus(s);
      });
    };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      mounted = false;
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);

  if (!status.cloudConfigured) {
    return (
      <span className="filter-chip" title="Local-only mode">
        <HardDrive size={14} aria-hidden="true" />
        <span>All data saved locally</span>
      </span>
    );
  }

  if (!status.online) {
    return (
      <span className="filter-chip">
        <CloudOff size={14} aria-hidden="true" />
        <span>Offline{status.pendingCount > 0 ? ` · ${status.pendingCount} pending` : ''}</span>
      </span>
    );
  }

  return (
    <span className="filter-chip">
      <Cloud size={14} aria-hidden="true" />
      <span>
        {status.pendingCount > 0 ? `${status.pendingCount} entries pending` : 'Synced'}
      </span>
    </span>
  );
}
