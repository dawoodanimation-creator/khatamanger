import { useLocation, useNavigate } from 'react-router';
import {
  BarChart3,
  BookOpen,
  FileText,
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
  const navigate = useNavigate();
  const isUr = language === 'ur';

  const activeShop = getActiveShop(ledger);
  const shopName = activeShop.profile?.shopName?.trim() || activeShop.name || 'My Shop';
  const products = (ledger.products ?? []).filter(
    p => p.shopId === activeShop.id || !p.shopId
  );
  const lowStockCount = products.filter(p => getStockStatus(p) !== 'normal').length;
  const salesCount = (ledger.sales ?? []).filter(
    s => !s.deletedAt && !s.voidedAt && (s.shopId === activeShop.id || !s.shopId)
  ).length;

  function go(to: string) {
    onOpenChange(false);
    navigate(to);
  }

  const groups: Array<{
    title: string;
    items: Array<{ label: string; to: string; icon: typeof Home; badge?: string | number }>;
  }> = [
    {
      title: isUr ? 'بنیادی' : 'MAIN',
      items: [
        { label: t('home'), to: '/', icon: Home },
        { label: t('customers'), to: '/customers', icon: Users, badge: ledger.customers.length || undefined },
        { label: t('newSale'), to: '/sales/new', icon: ShoppingCart },
        { label: isUr ? 'نیا خرچ' : 'Add Expense', to: '/expenses/new', icon: PlusCircle },
      ],
    },
    {
      title: isUr ? 'اسٹاک' : 'STOCK',
      items: [
        {
          label: isUr ? 'آئٹمز اور اسٹاک' : 'Products & Stock',
          to: '/items',
          icon: Package,
          badge: lowStockCount > 0 ? `${products.length} · ${lowStockCount}!` : products.length || undefined,
        },
        { label: isUr ? 'اسٹاک ان / آؤٹ' : 'Stock Entry', to: '/stock/entry', icon: PlusCircle },
        { label: isUr ? 'اسٹاک ہسٹری' : 'Stock Movements', to: '/stock/movements', icon: BookOpen },
        { label: isUr ? 'بارکوڈ لیبلز' : 'Barcode labels', to: '/items/labels', icon: Printer },
      ],
    },
    {
      title: isUr ? 'رقم اور رپورٹس' : 'MONEY',
      items: [
        { label: t('sales'), to: '/sales', icon: ReceiptText, badge: salesCount || undefined },
        { label: isUr ? 'انوائسز' : 'Invoices', to: '/invoices', icon: FileText },
        { label: isUr ? 'ماہانہ خلاصہ' : 'Reports', to: '/summary', icon: BarChart3 },
        { label: isUr ? 'اکاؤنٹنگ رپورٹس' : 'Accounting reports', to: '/accounting-reports', icon: BookOpen },
      ],
    },
    {
      title: isUr ? 'ایپ' : 'APP',
      items: [
        { label: t('settings'), to: '/settings', icon: Settings },
        { label: isUr ? 'بیک اپ اور ایکسپورٹ' : 'Backup & export', to: '/settings/backup', icon: Database },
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

        <div className="tw-space-y-4 tw-pt-2">
          {groups.map(group => (
            <div key={group.title} className="tw-space-y-1">
              <div className="tw-px-2 tw-text-[11px] tw-font-semibold tw-tracking-wider tw-text-muted-foreground">
                {group.title}
              </div>
              {group.items.map(item => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => go(item.to)}
                    className={`tw-flex tw-min-h-[44px] tw-w-full tw-items-center tw-justify-between tw-rounded-lg tw-px-2.5 tw-text-sm tw-font-medium tw-cursor-pointer ${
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
                  </button>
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
        </div>
      </SheetContent>
    </Sheet>
  );
}
