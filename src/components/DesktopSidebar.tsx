import { Link, useLocation } from 'react-router';
import { BookOpen, Package, ReceiptText, BarChart3, Settings, Store } from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { getActiveShop } from '../utils/shops';

export function DesktopSidebar() {
  const { t } = useI18n();
  const { ledger } = useLedger();
  const { pathname } = useLocation();

  const useMode = ledger.settings.useMode ?? 'both';
  const showKhata = useMode !== 'expenses';
  const showExpenses = useMode !== 'khata';
  const activeShop = getActiveShop(ledger);

  const isDashboard = pathname === '/' || pathname === '/summary';
  const isCustomers = pathname.startsWith('/customers') || pathname.startsWith('/customer/');
  const isItems = pathname.startsWith('/items');
  const isExpenses = pathname === '/expenses' || pathname.startsWith('/expenses/new') || pathname.endsWith('/edit');
  const isReports = pathname === '/expenses/reports' || pathname === '/summary';
  const isSettings = pathname.startsWith('/settings');

  const navItems = [
    ...(showKhata
      ? [
          {
            to: '/',
            label: t('navKhata'),
            icon: BookOpen,
            active: isDashboard || isCustomers,
          },
        ]
      : []),
    {
      to: '/items',
      label: t('navItems') || 'Items',
      icon: Package,
      active: isItems,
    },
    ...(showExpenses
      ? [
          {
            to: '/expenses',
            label: t('navExpenses'),
            icon: ReceiptText,
            active: isExpenses && !isReports,
          },
        ]
      : []),
    {
      to: useMode === 'khata' ? '/summary' : '/expenses/reports',
      label: t('expenseReports'),
      icon: BarChart3,
      active: isReports,
    },
    {
      to: '/settings',
      label: t('navSettings'),
      icon: Settings,
      active: isSettings,
    },
  ];

  return (
    <aside className="desktop-sidebar" aria-label="Primary sidebar navigation">
      <div className="desktop-sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          <Store size={20} />
        </div>
        <div className="desktop-sidebar-brand-text">
          <strong>{activeShop?.name || t('app')}</strong>
          <span>{t('app')}</span>
        </div>
      </div>

      <nav className="desktop-sidebar-nav" aria-label="Main sections">
        {navItems.map(item => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`desktop-sidebar-link ${item.active ? 'is-active' : ''}`}
              aria-current={item.active ? 'page' : undefined}
              title={item.label}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="desktop-sidebar-label">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
