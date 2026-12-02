import { Link, useLocation } from 'react-router';
import { BookOpen, ReceiptText, Settings, Package, ShoppingCart, BarChart3, Wallet } from 'lucide-react';
import { useI18n } from '../i18n';
import { useActiveSection } from '../state/ActiveSectionContext';

export function BottomNav() {
  const { t } = useI18n();
  const { activeSection } = useActiveSection();
  const { pathname, search } = useLocation();

  const isKhataMode = activeSection === 'khata';
  const isBillsTab = pathname === '/expenses' && search.includes('tab=bills');
  const isExpensesHome = pathname === '/expenses' && !isBillsTab;
  const isReports = pathname === '/expenses/reports';
  const isSettings = pathname === '/settings';

  const items: Array<{ to: string; label: string; fullLabel: string; icon: typeof BookOpen; active: boolean }> = isKhataMode
    ? [
        {
          to: '/',
          label: t('navKhata'),
          fullLabel: t('navKhata'),
          icon: BookOpen,
          active: pathname === '/' || pathname === '/summary',
        },
        {
          to: '/items',
          label: t('navItems') || 'Items',
          fullLabel: t('navItems') || 'Items',
          icon: Package,
          active: pathname.startsWith('/items'),
        },
        {
          to: '/sales',
          label: t('sales'),
          fullLabel: t('sales'),
          icon: ShoppingCart,
          active: pathname.startsWith('/sales'),
        },
        {
          to: '/settings',
          label: t('navSettings'),
          fullLabel: t('navSettings'),
          icon: Settings,
          active: isSettings,
        },
      ]
    : [
        {
          to: '/expenses',
          label: t('navExpenses'),
          fullLabel: t('navExpenses'),
          icon: ReceiptText,
          active: isExpensesHome,
        },
        {
          to: '/expenses?tab=bills',
          label: t('navBillsShort'),
          fullLabel: t('budgetsAndBills'),
          icon: Wallet,
          active: isBillsTab,
        },
        {
          to: '/expenses/reports',
          label: t('navReportsShort'),
          fullLabel: t('expenseReports'),
          icon: BarChart3,
          active: isReports,
        },
        {
          to: '/settings',
          label: t('navSettings'),
          fullLabel: t('navSettings'),
          icon: Settings,
          active: isSettings,
        },
      ];

  return (
    <nav
      className="bottom-nav v3-bottom-nav"
      style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
      aria-label="Main navigation"
    >
      {items.map(item => {
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            className={`bottom-nav-item ${item.active ? 'is-active' : ''}`}
            aria-current={item.active ? 'page' : undefined}
            aria-label={item.fullLabel}
            title={item.fullLabel}
          >
            <span className="v3-nav-pill">
              <Icon size={20} aria-hidden="true" />
            </span>
            <span className="bottom-nav-label">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
