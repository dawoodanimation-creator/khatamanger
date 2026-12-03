import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { FileText, Search } from 'lucide-react';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { formatMoney } from '../utils/numberFormat';
import { localDate } from '../utils/dates';
import { getDisplayInvoiceNumber } from '../utils/invoiceNumber';
import {
  Badge,
  EmptyState,
  FilterChip,
  Input,
  ListRow,
  PageContainer,
} from '@/components/ui';

type InvoiceFilter = 'all' | 'paid' | 'partial' | 'khata' | 'void';

export function InvoicesList() {
  const { t, language } = useI18n();
  const { ledger } = useLedger();
  const { prefs } = useUiPrefs();
  const navigate = useNavigate();
  const isUr = language === 'ur';

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<InvoiceFilter>('all');

  const activeShop = getActiveShop(ledger);
  const customerMap = useMemo(
    () => new Map(ledger.customers.map(c => [c.id, c.name])),
    [ledger.customers]
  );

  const shopSales = useMemo(
    () =>
      (ledger.sales ?? [])
        .filter(s => !s.deletedAt && (s.shopId === activeShop.id || !s.shopId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [ledger.sales, activeShop.id]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shopSales.filter(s => {
      if (filter === 'void' && !s.voidedAt && !s.returnedAt) return false;
      if (filter === 'paid' && (s.voidedAt || s.khataPaisa > 0)) return false;
      if (filter === 'partial' && (s.voidedAt || s.paymentMethod !== 'partial')) return false;
      if (filter === 'khata' && (s.voidedAt || s.khataPaisa === 0)) return false;
      if (!q) return true;
      const inv = getDisplayInvoiceNumber(s, shopSales).toLowerCase();
      const cust = (s.customerId ? customerMap.get(s.customerId) ?? '' : '').toLowerCase();
      const items = s.lines.map(l => l.name.toLowerCase()).join(' ');
      return inv.includes(q) || cust.includes(q) || items.includes(q) || String(s.totalPaisa / 100).includes(q);
    });
  }, [shopSales, filter, query, customerMap]);

  return (
    <>
      <Header title={isUr ? 'انوائسز' : 'Invoices'} backTo="/sales" />
      <PageContainer className="tw-space-y-3">
        <div className="tw-relative">
          <Search
            className="tw-pointer-events-none tw-absolute tw-start-3 tw-top-1/2 tw-h-4 tw-w-4 -tw-translate-y-1/2 tw-text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={isUr ? 'انوائس نمبر، گاہک یا آئٹم تلاش کریں' : 'Search invoice #, customer, item'}
            className="tw-ps-9"
          />
        </div>

        <div className="tw-flex tw-gap-2 tw-overflow-x-auto tw-pb-1">
          <FilterChip active={filter === 'all'} count={shopSales.length} onClick={() => setFilter('all')}>
            {t('all')}
          </FilterChip>
          <FilterChip active={filter === 'paid'} onClick={() => setFilter('paid')}>
            {isUr ? 'ادائیگی مکمل' : 'Paid'}
          </FilterChip>
          <FilterChip active={filter === 'partial'} onClick={() => setFilter('partial')}>
            {isUr ? 'جزوی' : 'Partial'}
          </FilterChip>
          <FilterChip active={filter === 'khata'} onClick={() => setFilter('khata')}>
            {isUr ? 'کھاتہ' : 'On Khata'}
          </FilterChip>
          <FilterChip active={filter === 'void'} onClick={() => setFilter('void')}>
            {isUr ? 'منسوخ / واپسی' : 'Void / Returned'}
          </FilterChip>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<FileText className="tw-h-10 tw-w-10" aria-hidden="true" />}
            title={isUr ? 'کوئی انوائس نہیں ملی' : 'No invoices found'}
            description={isUr ? 'نئی سیل مکمل کرنے پر انوائس خود بن جائے گی۔' : 'Complete a sale to generate your first invoice.'}
          />
        ) : (
          <div className="tw-space-y-2">
            {filtered.map(sale => {
              const invNo = getDisplayInvoiceNumber(sale, shopSales);
              const custName = sale.customerId
                ? customerMap.get(sale.customerId) || t('customerLabel')
                : isUr ? 'واک ان گاہک' : 'Walk-in';
              return (
                <ListRow
                  key={sale.id}
                  onClick={() => navigate(`/invoices/${sale.id}`)}
                  title={
                    <span className="tw-flex tw-items-center tw-gap-2">
                      <span dir="ltr">{invNo}</span>
                      {sale.voidedAt && <Badge variant="destructive">VOID</Badge>}
                      {sale.returnedAt && !sale.voidedAt && <Badge variant="outline">RETURNED</Badge>}
                    </span>
                  }
                  subtitle={`${custName} · ${localDate(sale.date, language)}`}
                  trailing={
                    <span className="tw-font-bold tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                      {formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}
                    </span>
                  }
                />
              );
            })}
          </div>
        )}
      </PageContainer>
    </>
  );
}
