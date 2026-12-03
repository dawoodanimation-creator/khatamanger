import { useEffect, useState } from 'react';
import { Cloud, CloudOff, HardDrive } from 'lucide-react';
import { SyncEngine, type SyncStatus } from '../services/sync';
import { Badge } from '@/components/ui';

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
      <Badge variant="muted" title="Local-only mode">
        <HardDrive className="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
        <span>All data saved locally</span>
      </Badge>
    );
  }

  if (!status.online) {
    return (
      <Badge variant="outline">
        <CloudOff className="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
        <span>Offline{status.pendingCount > 0 ? ` · ${status.pendingCount} pending` : ''}</span>
      </Badge>
    );
  }

  return (
    <Badge variant="secondary">
      <Cloud className="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
      <span>
        {status.pendingCount > 0 ? `${status.pendingCount} entries pending` : 'Synced'}
      </span>
    </Badge>
  );
}
