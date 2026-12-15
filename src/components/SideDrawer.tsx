import { Link, useLocation } from 'react-router';
import {
  BarChart3,
  BookOpen,
  FileText,
  ClipboardCheck,
  Home,
  Moon,
  Package,
  PlusCircle,
  Printer,
  ReceiptText,
  Settings,
  ShoppingCart,
  Sun,
  Users,
  Database,
  Globe,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { getActiveShop } from '../utils/shops';
import { getStockStatus } from '../utils/stock';
import { SyncStatusPill } from './SyncStatusPill';
import {
  Badge,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui';

export function SideDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, language } = useI18n();
  const { ledger, updateSettings } = useLedger();
  const location = useLocation();
  const isUr = language === 'ur';

  const activeShop = getActiveShop(ledger);
  const shopName = activeShop.profile?.shopName?.trim() || activeShop.name || 'My Shop';
  const products = (ledger.products ?? []).filter(
    p => p.shopId === activeShop.id || !p.shopId
  );
  const lowStockCount = products.filter(p => getStockStatus(p) !== 'normal').length;
  const salesCount = (ledger.sales ?? []).filter(
    s => !s.deletedAt && !s.voidedAt && !s.returnedAt && (s.shopId === activeShop.id || !s.shopId)
  ).length;

  const groups: Array<{
    title: string;
    items: Array<{ label: string; to: string; icon: typeof Home; badge?: string | number }>;
  }> = [
    {
      title: t('drawerMain'),
      items: [
        { label: t('home'), to: '/', icon: Home },
        { label: t('customers'), to: '/customers', icon: Users, badge: ledger.customers.length || undefined },
        { label: t('newSale'), to: '/sales/new', icon: ShoppingCart },
        { label: t('newPurchase'), to: '/purchases/new', icon: PlusCircle },
        { label: t('suppliersTitle'), to: '/suppliers', icon: Users },
        { label: t('addExpenseLabel'), to: '/expenses/new', icon: PlusCircle },
      ],
    },
    {
      title: t('drawerStock'),
      items: [
        {
          label: t('productsAndStock'),
          to: '/items',
          icon: Package,
          badge: lowStockCount > 0 ? `${products.length} · ${lowStockCount}!` : products.length || undefined,
        },
        { label: t('stockEntryTitle'), to: '/stock/entry', icon: PlusCircle },
        { label: t('stockMovementsTitle'), to: '/stock/movements', icon: BookOpen },
        { label: language === 'ur' ? 'اسٹاک کی گنتی' : 'Stocktake', to: '/stock/count', icon: ClipboardCheck },
        { label: t('barcodeLabelsTitle'), to: '/items/labels', icon: Printer },
      ],
    },
    {
      title: t('drawerMoney'),
      items: [
        { label: t('sales'), to: '/sales', icon: ReceiptText, badge: salesCount || undefined },
        { label: t('invoicesTitle'), to: '/invoices', icon: FileText },
        { label: t('activityHistoryTitle'), to: '/activity', icon: BookOpen },
        { label: t('monthlySummary'), to: '/summary', icon: BarChart3 },
        { label: t('accountingReportsTitle'), to: '/accounting-reports', icon: BookOpen },
      ],
    },
    {
      title: t('drawerApp'),
      items: [
        { label: t('settings'), to: '/settings', icon: Settings },
        { label: t('backupAndExport'), to: '/settings/backup', icon: Database },
      ],
    },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="start" className="tw-overflow-y-auto tw-p-4">
        <SheetHeader>
          <SheetTitle className="tw-flex tw-items-center tw-gap-2">
            <span className="tw-truncate">{shopName}</span>
            {ledger.isDemo && <Badge variant="secondary">Demo</Badge>}
          </SheetTitle>
          <div className="tw-pt-1">
            <SyncStatusPill />
          </div>
        </SheetHeader>

        <nav aria-label={t('more')} className="tw-space-y-4 tw-pt-2">
          {groups.map(group => (
            <div key={group.title} className="tw-space-y-1">
              <div className="tw-px-2 tw-text-[11px] tw-font-semibold tw-tracking-wider tw-text-muted-foreground">
                {group.title}
              </div>
              {group.items.map(item => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => onOpenChange(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`tw-flex tw-min-h-[44px] tw-w-full tw-items-center tw-justify-between tw-rounded-lg tw-px-2.5 tw-text-sm tw-font-medium tw-no-underline ${
                      active
                        ? 'tw-bg-primary tw-text-primary-foreground'
                        : 'tw-text-foreground hover:tw-bg-muted'
                    }`}
                  >
                    <span className="tw-flex tw-items-center tw-gap-2.5 tw-truncate">
                      <Icon className="tw-h-4 tw-w-4 tw-shrink-0" aria-hidden="true" />
                      <span className="tw-truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <Badge variant={active ? 'secondary' : 'muted'}>{item.badge}</Badge>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}

          <Separator />

          <div className="tw-flex tw-gap-2">
            <button
              type="button"
              onClick={() => void updateSettings({ language: isUr ? 'en' : 'ur' })}
              className="tw-flex tw-min-h-[44px] tw-flex-1 tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-lg tw-border tw-border-border tw-bg-card tw-px-3 tw-text-xs tw-font-semibold tw-text-foreground hover:tw-bg-muted tw-cursor-pointer"
            >
              <Globe className="tw-h-4 tw-w-4" aria-hidden="true" />
              <span>{isUr ? 'English' : 'اردو'}</span>
            </button>
            <button
              type="button"
              onClick={() => void updateSettings({ darkMode: !ledger.settings.darkMode })}
              className="tw-flex tw-min-h-[44px] tw-flex-1 tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-lg tw-border tw-border-border tw-bg-card tw-px-3 tw-text-xs tw-font-semibold tw-text-foreground hover:tw-bg-muted tw-cursor-pointer"
            >
              {ledger.settings.darkMode ? (
                <Sun className="tw-h-4 tw-w-4" aria-hidden="true" />
              ) : (
                <Moon className="tw-h-4 tw-w-4" aria-hidden="true" />
              )}
              <span>{t('darkMode')}</span>
            </button>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
