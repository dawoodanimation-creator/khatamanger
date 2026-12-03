import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { getActiveShop } from '../utils/shops';
import { localDate } from '../utils/dates';
import {
  Badge,
  EmptyState,
  FilterChip,
  Input,
  ListRow,
  PageContainer,
} from '@/components/ui';

export function StockMovements() {
  const { language } = useI18n();
  const { ledger } = useLedger();
  const isUr = language === 'ur';
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'in' | 'out'>('all');

  const activeShop = getActiveShop(ledger);
  const productMap = useMemo(
    () => new Map((ledger.products ?? []).map(p => [p.id, p.name])),
    [ledger.products]
  );

  const movements = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (ledger.stockMovements ?? [])
      .filter(m => !m.shopId || m.shopId === activeShop.id)
      .filter(m => {
        if (typeFilter === 'in' && m.qty <= 0) return false;
        if (typeFilter === 'out' && m.qty >= 0) return false;
        if (!q) return true;
        const name = (productMap.get(m.productId) ?? '').toLowerCase();
        return name.includes(q) || m.reason.toLowerCase().includes(q);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [ledger.stockMovements, activeShop.id, typeFilter, query, productMap]);

  return (
    <>
      <Header title={isUr ? 'اسٹاک ہسٹری' : 'Stock Movements'} backTo="/items" />
      <PageContainer className="tw-space-y-3">
        <Input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={isUr ? 'آئٹم یا وجہ تلاش کریں' : 'Search product or reason'}
        />
        <div className="tw-flex tw-gap-2">
          <FilterChip active={typeFilter === 'all'} onClick={() => setTypeFilter('all')}>
            {isUr ? 'سب' : 'All'}
          </FilterChip>
          <FilterChip active={typeFilter === 'in'} onClick={() => setTypeFilter('in')}>
            {isUr ? 'ان' : 'Stock In'}
          </FilterChip>
          <FilterChip active={typeFilter === 'out'} onClick={() => setTypeFilter('out')}>
            {isUr ? 'آؤٹ' : 'Stock Out'}
          </FilterChip>
        </div>

        {movements.length === 0 ? (
          <EmptyState
            icon={<History className="tw-h-10 tw-w-10" aria-hidden="true" />}
            title={isUr ? 'کوئی حرکت نہیں ملی' : 'No stock movements'}
          />
        ) : (
          <div className="tw-space-y-2">
            {movements.map(m => (
              <ListRow
                key={m.id}
                title={productMap.get(m.productId) || m.productId}
                subtitle={`${m.reason} · ${localDate(m.date, language)}${m.note ? ` · ${m.note}` : ''}`}
                trailing={
                  <Badge variant={m.qty >= 0 ? 'secondary' : 'destructive'}>
                    <span dir="ltr">{m.qty >= 0 ? `+${m.qty}` : m.qty}</span>
                  </Badge>
                }
              />
            ))}
          </div>
        )}
      </PageContainer>
    </>
  );
}
