import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../components/Header';
import { Badge, Card, CardContent, EmptyState, FilterChip, PageContainer } from '@/components/ui';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { getActiveShop } from '../utils/shops';
import { localDate } from '../utils/dates';

type ActivityKind = 'all' | 'sale' | 'purchase' | 'stock' | 'khata' | 'expense';

interface ActivityRow {
  id: string;
  kind: Exclude<ActivityKind, 'all'>;
  title: string;
  subtitle: string;
  amountText?: string;
  date: string;
  createdAt: string;
  to?: string;
}

export function ActivityHistory() {
  const { t, language } = useI18n();
  const { ledger } = useLedger();
  const { prefs } = useUiPrefs();
  const activeShop = getActiveShop(ledger);
  const [filter, setFilter] = useState<ActivityKind>('all');

  const rows = useMemo(() => {
    const out: ActivityRow[] = [];
    const custMap = new Map(ledger.customers.map(c => [c.id, c.name]));
    const prodMap = new Map((ledger.products ?? []).map(p => [p.id, p.name]));

    for (const s of ledger.sales ?? []) {
      if (s.shopId !== activeShop.id || s.deletedAt) continue;
      out.push({
        id: `act_sale_${s.id}`,
        kind: 'sale',
        title: s.invoiceNumber || t('sales'),
        subtitle: s.customerId ? custMap.get(s.customerId) || t('walkInCustomer') : t('walkInCustomer'),
        amountText: formatMoney(s.totalPaisa, 'Rs', prefs.numberFormat),
        date: s.date,
        createdAt: s.createdAt,
        to: `/invoices/${s.id}`,
      });
    }

    for (const p of ledger.purchases ?? []) {
      if (p.shopId !== activeShop.id || p.deletedAt) continue;
      out.push({
        id: `act_pur_${p.id}`,
        kind: 'purchase',
        title: p.supplierName,
        subtitle: p.billNumber || t('newPurchase'),
        amountText: formatMoney(p.totalPaisa, 'Rs', prefs.numberFormat),
        date: p.date,
        createdAt: p.createdAt,
        to: '/suppliers',
      });
    }

    for (const m of ledger.stockMovements ?? []) {
      if (m.shopId !== activeShop.id) continue;
      out.push({
        id: `act_sm_${m.id}`,
        kind: 'stock',
        title: prodMap.get(m.productId) || t('items'),
        subtitle: `${m.qty > 0 ? '+' : ''}${m.qty} · ${m.reason}`,
        date: m.date,
        createdAt: m.createdAt,
        to: '/stock/movements',
      });
    }

    for (const tx of ledger.transactions) {
      const cust = ledger.customers.find(c => c.id === tx.customerId);
      if (cust?.shopId && cust.shopId !== activeShop.id) continue;
      out.push({
        id: `act_tx_${tx.id}`,
        kind: 'khata',
        title: custMap.get(tx.customerId) || t('customers'),
        subtitle: t(tx.kind === 'credit' ? 'credit' : 'payment'),
        amountText: formatMoney(tx.amountPaisa, 'Rs', prefs.numberFormat),
        date: tx.date,
        createdAt: tx.createdAt,
        to: `/customer/${tx.customerId}`,
      });
    }

    for (const e of ledger.expenses ?? []) {
      out.push({
        id: `act_exp_${e.id}`,
        kind: 'expense',
        title: e.note || e.categoryId,
        subtitle: t(e.kind === 'income' ? 'incomeKind' : 'expenseKind'),
        amountText: formatMoney(e.amountPaisa, 'Rs', prefs.numberFormat),
        date: e.date,
        createdAt: e.createdAt,
        to: '/expenses',
      });
    }

    return out
      .filter(r => filter === 'all' || r.kind === filter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 120);
  }, [ledger, activeShop.id, filter, prefs.numberFormat, t]);

  return (
    <>
      <Header title={t('activityHistoryTitle')} backTo="/" />
      <PageContainer className="tw-grid tw-gap-3 tw-pb-24">
        <div className="tw-flex tw-flex-wrap tw-gap-1.5">
          {(
            [
              ['all', t('allActivity')],
              ['sale', t('sales')],
              ['purchase', t('newPurchase')],
              ['stock', t('stockMovementsTitle')],
              ['khata', t('navKhata')],
              ['expense', t('navExpenses')],
            ] as const
          ).map(([id, label]) => (
            <FilterChip key={id} active={filter === id} onClick={() => setFilter(id)}>
              {label}
            </FilterChip>
          ))}
        </div>

        {rows.length === 0 ? (
          <EmptyState title={t('noActivity')} />
        ) : (
          <div className="tw-grid tw-gap-2">
            {rows.map(r => (
              <Card key={r.id}>
                <CardContent className="tw-p-3 tw-flex tw-items-center tw-justify-between tw-gap-2">
                  <div className="tw-min-w-0">
                    <div className="tw-flex tw-items-center tw-gap-2">
                      <Badge variant="outline">{r.kind}</Badge>
                      {r.to ? (
                        <Link to={r.to} className="tw-text-sm tw-font-semibold tw-truncate tw-no-underline tw-text-foreground hover:tw-underline">
                          {r.title}
                        </Link>
                      ) : (
                        <span className="tw-text-sm tw-font-semibold tw-truncate">{r.title}</span>
                      )}
                    </div>
                    <div className="tw-text-xs tw-text-muted-foreground tw-mt-0.5">
                      {r.subtitle} · {localDate(r.date, language)}
                    </div>
                  </div>
                  {r.amountText && (
                    <strong className="tw-text-sm tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                      {r.amountText}
                    </strong>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </PageContainer>
    </>
  );
}
