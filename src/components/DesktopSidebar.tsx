import { Link, useLocation } from 'react-router';
import {
  BookOpen,
  Package,
  ReceiptText,
  BarChart3,
  Settings,
  Store,
  ShoppingCart,
  Wallet,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useActiveSection } from '../state/ActiveSectionContext';
import { getActiveShop } from '../utils/shops';
import { ModeSegmentedSwitch } from './ModeSegmentedSwitch';

export function DesktopSidebar() {
  const { t } = useI18n();
  const { ledger } = useLedger();
  const { activeSection } = useActiveSection();
  const { pathname, search } = useLocation();

  const activeShop = getActiveShop(ledger);
  const isKhataMode = activeSection === 'khata';
  const isBillsTab = pathname === '/expenses' && search.includes('tab=bills');

  const navItems = isKhataMode
    ? [
        {
          to: '/',
          label: t('navKhata'),
          icon: BookOpen,
          active: pathname === '/' || pathname.startsWith('/customers') || pathname.startsWith('/customer/'),
        },
        {
          to: '/items',
          label: t('navItems') || 'Items',
          icon: Package,
          active: pathname.startsWith('/items'),
        },
        {
          to: '/sales',
          label: t('sales'),
          icon: ShoppingCart,
          active: pathname.startsWith('/sales'),
        },
        {
          to: '/summary',
          label: t('monthlySummary'),
          icon: BarChart3,
          active: pathname === '/summary',
        },
        {
          to: '/accounting-reports',
          label: t('accountingReportsTitle'),
          icon: BookOpen,
          active: pathname === '/accounting-reports',
        },
        {
          to: '/settings',
          label: t('navSettings'),
          icon: Settings,
          active: pathname.startsWith('/settings'),
        },
      ]
    : [
        {
          to: '/expenses',
          label: t('navExpenses'),
          icon: ReceiptText,
          active: (pathname === '/expenses' && !isBillsTab) || pathname.startsWith('/expenses/new') || pathname.endsWith('/edit'),
        },
        {
          to: '/expenses?tab=bills',
          label: t('budgetsAndBills'),
          icon: Wallet,
          active: isBillsTab,
        },
        {
          to: '/expenses/reports',
          label: t('expenseReports'),
          icon: BarChart3,
          active: pathname === '/expenses/reports',
        },
        {
          to: '/settings',
          label: t('navSettings'),
          icon: Settings,
          active: pathname.startsWith('/settings'),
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

      <div className="desktop-sidebar-mode-wrap">
        <ModeSegmentedSwitch compact />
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
