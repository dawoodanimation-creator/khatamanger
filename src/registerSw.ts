export function registerServiceWorker(): void {
  if (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    window.location.protocol.startsWith('http')
  ) {
    window.addEventListener('load', () => {
      const swUrl = `${import.meta.env.BASE_URL}sw.js`;
      navigator.serviceWorker
        .register(swUrl)
        .then(reg => {
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                window.dispatchEvent(new CustomEvent('khata-sw-update'));
              }
            });
          });
        })
        .catch(() => {});

      const warmLazyRoutes = () => {
        if (!navigator.onLine) return;
        const loaders = [
          () => import('./screens/Backup'),
          () => import('./screens/MonthlySummary'),
          () => import('./screens/AccountingReports'),
          () => import('./screens/ExpenseReports'),
          () => import('./screens/ExpenseCategoriesSettings'),
          () => import('./screens/ProductForm'),
          () => import('./screens/NewSale'),
          () => import('./screens/SalesHistory'),
          () => import('./screens/InvoicesList'),
          () => import('./screens/InvoiceDetail'),
          () => import('./screens/StockEntry'),
          () => import('./screens/StockMovements'),
          () => import('./screens/DesktopWorkspaces'),
          () => import('./screens/StatementPrint'),
        ];
        loaders.forEach(load => {
          void load().catch(() => {});
        });
      };
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
      if (ric) ric(warmLazyRoutes);
      else setTimeout(warmLazyRoutes, 1500);
    });
  }
}

registerServiceWorker();
