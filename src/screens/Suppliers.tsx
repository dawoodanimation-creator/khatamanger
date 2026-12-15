import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Plus, Search, Truck, Wallet } from 'lucide-react';
import { Header } from '../components/Header';
import { Card, CardContent } from '../components/ui/card';
import { Button, buttonVariants } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Modal } from '../components/Modal';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { getActiveShop } from '../utils/shops';
import { formatMoney } from '../utils/numberFormat';
import { todayISO } from '../utils/dates';

interface SupplierSummary {
  name: string;
  phone?: string;
  totalPurchasedPaisa: number;
  totalPaidPaisa: number;
  payablePaisa: number;
  purchaseCount: number;
  lastDate: string;
}

export function Suppliers() {
  const { t, language } = useI18n();
  const { ledger, recordSupplierPayment } = useLedger();
  const { prefs } = useUiPrefs();
  const activeShop = getActiveShop(ledger);

  const [search, setSearch] = useState('');
  const [payingSupplier, setPayingSupplier] = useState<SupplierSummary | null>(null);
  const [payAmountRs, setPayAmountRs] = useState('');
  const [payNote, setPayNote] = useState('');
  const [busy, setBusy] = useState(false);

  const suppliers = useMemo(() => {
    const map = new Map<string, SupplierSummary>();
    for (const p of ledger.purchases ?? []) {
      if (p.shopId !== activeShop.id || p.deletedAt) continue;
      const key = p.supplierName.trim().toLowerCase();
      const cur = map.get(key) ?? {
        name: p.supplierName.trim(),
        phone: p.supplierPhone,
        totalPurchasedPaisa: 0,
        totalPaidPaisa: 0,
        payablePaisa: 0,
        purchaseCount: 0,
        lastDate: p.date,
      };
      cur.totalPurchasedPaisa += p.totalPaisa;
      cur.totalPaidPaisa += p.paidPaisa;
      cur.payablePaisa += p.payablePaisa;
      cur.purchaseCount += 1;
      if (p.date > cur.lastDate) cur.lastDate = p.date;
      if (!cur.phone && p.supplierPhone) cur.phone = p.supplierPhone;
      map.set(key, cur);
    }

    for (const sp of ledger.supplierPayments ?? []) {
      if (sp.shopId !== activeShop.id) continue;
      const key = sp.supplierName.trim().toLowerCase();
      const cur = map.get(key);
      if (cur) {
        cur.totalPaidPaisa += sp.amountPaisa;
        cur.payablePaisa = Math.max(0, cur.payablePaisa - sp.amountPaisa);
      }
    }

    for (const r of ledger.purchaseReturns ?? []) {
      if (r.reversedAt || r.shopId !== activeShop.id) continue;
      const cur = map.get(r.supplierName.trim().toLowerCase());
      if (cur) cur.payablePaisa = Math.max(0, cur.payablePaisa - r.appliedToPayablePaisa);
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter(s => !q || s.name.toLowerCase().includes(q) || (s.phone && s.phone.includes(q)))
      .sort((a, b) => b.payablePaisa - a.payablePaisa || b.lastDate.localeCompare(a.lastDate));
  }, [ledger.purchases, ledger.supplierPayments, ledger.purchaseReturns, activeShop.id, search]);

  async function handlePaySupplier() {
    if (!payingSupplier) return;
    const amountPaisa = Math.round((parseFloat(payAmountRs) || 0) * 100);
    if (amountPaisa <= 0) return;
    setBusy(true);
    try {
      await recordSupplierPayment({
        id: `sp_${Date.now()}`,
        shopId: activeShop.id,
        supplierName: payingSupplier.name,
        amountPaisa,
        date: todayISO(),
        note: payNote.trim() || undefined,
      });
      setPayingSupplier(null);
      setPayAmountRs('');
      setPayNote('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header title={t('suppliersTitle')} backTo="/" />
      <main className="tw-mx-auto tw-max-w-3xl tw-p-4 tw-pb-24 tw-grid tw-gap-4">
        <div className="tw-flex tw-items-center tw-gap-2">
          <div className="tw-relative tw-flex-1">
            <Search
              size={16}
              aria-hidden="true"
              className="tw-absolute tw-start-3 tw-top-1/2 tw--translate-y-1/2 tw-text-muted-foreground"
            />
            <Input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('search')}
              aria-label={t('search')}
              className="tw-ps-9"
            />
          </div>
          <Link to="/suppliers/return" className={buttonVariants({ variant: 'outline' })}>
            <span>{language === 'ur' ? 'مال واپس' : 'Return'}</span>
          </Link>
          <Link to="/purchases/new" className={buttonVariants({ variant: 'default' })}>
            <Plus size={16} aria-hidden="true" />
            <span>{t('newPurchase')}</span>
          </Link>
        </div>

        {suppliers.length === 0 ? (
          <Card>
            <CardContent className="tw-p-8 tw-text-center tw-grid tw-gap-3">
              <Truck size={36} className="tw-mx-auto tw-text-muted-foreground" aria-hidden="true" />
              <p className="tw-text-sm tw-text-muted-foreground">{t('noSuppliersYet')}</p>
              <div>
                <Link to="/purchases/new" className={buttonVariants({ variant: 'default' })}>
                  {t('newPurchase')}
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="tw-grid tw-gap-3">
            {suppliers.map(s => (
              <Card key={s.name}>
                <CardContent className="tw-p-4 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
                  <div className="tw-grid tw-gap-1">
                    <div className="tw-flex tw-items-center tw-gap-2">
                      <strong className="tw-text-base">{s.name}</strong>
                      {s.payablePaisa > 0 ? (
                        <Badge variant="destructive" dir="ltr">
                          {t('payableBalance')}: {formatMoney(s.payablePaisa, 'Rs', prefs.numberFormat)}
                        </Badge>
                      ) : (
                        <Badge variant="outline">{t('settled')}</Badge>
                      )}
                    </div>
                    <div className="tw-text-xs tw-text-muted-foreground" dir="ltr">
                      {t('totalPurchased')}: {formatMoney(s.totalPurchasedPaisa, 'Rs', prefs.numberFormat)} ·{' '}
                      {t('totalPaid')}: {formatMoney(s.totalPaidPaisa, 'Rs', prefs.numberFormat)}
                    </div>
                  </div>
                  {s.payablePaisa > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setPayingSupplier(s);
                        setPayAmountRs(String(Math.round(s.payablePaisa / 100)));
                      }}
                    >
                      <Wallet size={14} aria-hidden="true" />
                      <span>{t('recordPayment')}</span>
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>

      {payingSupplier && (
        <Modal
          title={`${t('recordPayment')} — ${payingSupplier.name}`}
          onDismiss={() => setPayingSupplier(null)}
          actions={
            <Button type="button" disabled={busy} onClick={() => void handlePaySupplier()}>
              {busy ? t('saving') : t('save')}
            </Button>
          }
        >
          <div className="tw-grid tw-gap-3">
            <div className="tw-grid tw-gap-1">
              <label htmlFor="sp-amount" className="tw-text-xs tw-font-medium">
                {t('amount')} (Rs)
              </label>
              <Input
                id="sp-amount"
                type="number"
                min="1"
                step="any"
                dir="ltr"
                value={payAmountRs}
                onChange={e => setPayAmountRs(e.target.value)}
                autoFocus
              />
            </div>
            <div className="tw-grid tw-gap-1">
              <label htmlFor="sp-note" className="tw-text-xs tw-font-medium">
                {t('note')}
              </label>
              <Input
                id="sp-note"
                value={payNote}
                onChange={e => setPayNote(e.target.value)}
                placeholder={t('optionalNote')}
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
