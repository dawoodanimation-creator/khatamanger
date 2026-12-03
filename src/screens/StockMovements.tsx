import { useMemo, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { getActiveShop } from '../utils/shops';
import { localDate } from '../utils/dates';
import {
  Badge,
  Button,
  EmptyState,
  FilterChip,
  Input,
  ListRow,
  PageContainer,
} from '@/components/ui';

export function StockMovements() {
  const { t, language } = useI18n();
  const { ledger, reverseStockBatch } = useLedger();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'in' | 'out'>('all');

  const activeShop = getActiveShop(ledger);
  const productMap = useMemo(
    () => new Map((ledger.products ?? []).map(p => [p.id, p.name])),
    [ledger.products]
  );

  const reversedRefs = useMemo(() => {
    const set = new Set<string>();
    for (const m of ledger.stockMovements ?? []) {
      if (m.refId?.startsWith('rev_')) {
        set.add(m.refId.slice(4));
      }
    }
    return set;
  }, [ledger.stockMovements]);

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
      <Header title={t('stockMovementsTitle')} backTo="/items" />
      <PageContainer className="tw-space-y-3">
        <Input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={language === 'ur' ? 'آئٹم یا وجہ تلاش کریں' : 'Search product or reason'}
        />
        <div className="tw-flex tw-gap-2">
          <FilterChip active={typeFilter === 'all'} onClick={() => setTypeFilter('all')}>
            {t('all')}
          </FilterChip>
          <FilterChip active={typeFilter === 'in'} onClick={() => setTypeFilter('in')}>
            {t('stockInLabel')}
          </FilterChip>
          <FilterChip active={typeFilter === 'out'} onClick={() => setTypeFilter('out')}>
            {t('stockOutLabel')}
          </FilterChip>
        </div>

        {movements.length === 0 ? (
          <EmptyState
            icon={<History className="tw-h-10 tw-w-10" aria-hidden="true" />}
            title={language === 'ur' ? 'کوئی حرکت نہیں ملی' : 'No stock movements'}
          />
        ) : (
          <div className="tw-space-y-2">
            {movements.map(m => {
              const canReverse =
                Boolean(m.refId) &&
                !m.refId!.startsWith('rev_') &&
                !reversedRefs.has(m.refId!) &&
                m.reason !== 'sale';
              const isReversed = Boolean(m.refId && reversedRefs.has(m.refId));
              return (
                <ListRow
                  key={m.id}
                  title={
                    <span className={isReversed ? 'tw-line-through tw-opacity-60' : undefined}>
                      {productMap.get(m.productId) || m.productId}
                    </span>
                  }
                  subtitle={`${m.reason} · ${localDate(m.date, language)}${m.note ? ` · ${m.note}` : ''}`}
                  trailing={
                    <div className="tw-flex tw-items-center tw-gap-2">
                      {isReversed && <Badge variant="muted">{t('reversedLabel')}</Badge>}
                      <Badge variant={m.qty >= 0 ? 'secondary' : 'destructive'}>
                        <span dir="ltr">{m.qty >= 0 ? `+${m.qty}` : m.qty}</span>
                      </Badge>
                      {canReverse && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('undoEntryLabel')}
                          onClick={() => void reverseStockBatch(m.refId!)}
                        >
                          <RotateCcw className="tw-h-4 tw-w-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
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
