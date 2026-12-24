import { useState } from 'react';
import { useParams, Link } from 'react-router';
import { Printer } from 'lucide-react';
import { Header } from '../components/Header';
import { Button, buttonVariants } from '../components/ui/button';
import { FilterChip } from '../components/ui/filter-chip';
import { PageLoading } from '../components/PageLoading';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { localDate } from '../utils/dates';
import { getActiveShop } from '../utils/shops';

export function SaleReceiptPrint() {
  const { saleId } = useParams();
  const { ledger, isHydrated } = useLedger();
  const { prefs } = useUiPrefs();
  const { t, language } = useI18n();
  const [paperSize, setPaperSize] = useState<'a4' | '58mm'>('58mm');

  if (!isHydrated) return <PageLoading backTo="/sales" />;
  const sale = (ledger.sales ?? []).find(s => s.id === saleId);
  if (!sale) {
    return (
      <>
        <Header title={t('saleReceipt')} backTo="/sales" />
        <div className="page-content empty-state text-center">
          <p>{t('notFound')}</p>
          <Link to="/sales" className={`${buttonVariants({ variant: 'default' })} tw-mt-3`}>
            {t('sales')}
          </Link>
        </div>
      </>
    );
  }

  const shop = (ledger.shops ?? []).find(s => s.id === sale.shopId) || getActiveShop(ledger);
  const profile = shop.profile || ledger.settings.profile;
  const customer = sale.customerId
    ? ledger.customers.find(c => c.id === sale.customerId)
    : undefined;

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${paperSize === '58mm' ? '58mm auto' : 'A4'};
            margin: ${paperSize === '58mm' ? '2mm' : '14mm'};
          }
        }
      `}</style>

      <div className="no-print">
        <Header
          title={t('saleReceipt')}
          backTo="/sales"
          actions={
            <div className="flex items-center gap-2">
              <FilterChip
                active={paperSize === '58mm'}
                className="tw-min-h-[36px] tw-h-9"
                onClick={() => setPaperSize('58mm')}
              >
                58mm
              </FilterChip>
              <FilterChip
                active={paperSize === 'a4'}
                className="tw-min-h-[36px] tw-h-9"
                onClick={() => setPaperSize('a4')}
              >
                A4
              </FilterChip>
              <Button
                type="button"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer size={16} aria-hidden="true" />
                <span>{t('print')}</span>
              </Button>
            </div>
          }
        />
      </div>

      <div className="page-content v3-page-content" style={{ display: 'flex', justifyContent: 'center' }}>
        <section
          className="tw-rounded-xl tw-border tw-border-border tw-shadow-sm"
          style={{
            width: paperSize === '58mm' ? '58mm' : '100%',
            maxWidth: paperSize === '58mm' ? '58mm' : '720px',
            padding: paperSize === '58mm' ? '12px 10px' : '24px',
            background: '#ffffff',
            color: '#111815',
            fontSize: paperSize === '58mm' ? '12px' : '14px',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '12px', borderBottom: '1px dashed #cbd5e1', paddingBottom: '8px' }}>
            <strong style={{ fontSize: paperSize === '58mm' ? '14px' : '20px', display: 'block' }}>
              {profile?.shopName?.trim() || shop.name?.trim() || 'My Shop'}
            </strong>
            {profile?.phone && <span dir="ltr">{profile.phone}</span>}
            {ledger.settings.tax?.registrationNo && (
              <span dir="ltr">{language === 'ur' ? 'این ٹی این' : 'NTN/STRN'}: {ledger.settings.tax.registrationNo}</span>
            )}
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
              {localDate(sale.date, language)} · #{sale.id.slice(-6)}
            </div>
            {customer && <div style={{ marginTop: '4px' }}>{t('customerLabel')}: {customer.name}</div>}
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '10px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'start' }}>
                <th style={{ padding: '4px 0' }}>{t('itemName')}</th>
                <th style={{ padding: '4px 4px', textAlign: 'end' }}>{t('qty')}</th>
                <th style={{ padding: '4px 0', textAlign: 'end' }}>{t('amount')}</th>
              </tr>
            </thead>
            <tbody>
              {sale.lines.map(l => (
                <tr key={l.id} style={{ borderBottom: '1px dashed #e2e8f0' }}>
                  <td style={{ padding: '5px 0' }}>{l.name}</td>
                  <td style={{ padding: '5px 4px', textAlign: 'end' }} dir="ltr">{l.qty}</td>
                  <td style={{ padding: '5px 0', textAlign: 'end' }} dir="ltr">
                    {formatMoney(l.lineTotalPaisa, 'Rs', prefs.numberFormat)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ borderTop: '1px solid #0f172a', paddingTop: '8px', display: 'grid', gap: '4px' }}>
            {sale.discountPaisa > 0 && (
              <div className="flex justify-between">
                <span>{t('overallDiscount')}</span>
                <span dir="ltr">- {formatMoney(sale.discountPaisa, 'Rs', prefs.numberFormat)}</span>
              </div>
            )}
            {(sale.taxPaisa ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>
                  {language === 'ur' ? 'سیلز ٹیکس' : 'Sales tax'}
                  {sale.taxRatePct ? ` ${sale.taxRatePct}%` : ''}
                  {sale.taxMode === 'inclusive' ? (language === 'ur' ? ' (شامل)' : ' (incl.)') : ''}
                </span>
                <span dir="ltr">{formatMoney(sale.taxPaisa as number, 'Rs', prefs.numberFormat)}</span>
              </div>
            )}
            <div className="flex justify-between" style={{ fontWeight: 800, fontSize: paperSize === '58mm' ? '14px' : '18px' }}>
              <span>{t('totalLabel')}</span>
              <span dir="ltr">{formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}</span>
            </div>
            {sale.paidPaisa > 0 && (
              <div className="flex justify-between" style={{ fontSize: '12px' }}>
                <span>{t('paidNowRs')}</span>
                <span dir="ltr">{formatMoney(sale.paidPaisa, 'Rs', prefs.numberFormat)}</span>
              </div>
            )}
            {sale.khataPaisa > 0 && (
              <div className="flex justify-between" style={{ fontSize: '12px' }}>
                <span>{t('toKhataRemainder')}</span>
                <span dir="ltr">{formatMoney(sale.khataPaisa, 'Rs', prefs.numberFormat)}</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
