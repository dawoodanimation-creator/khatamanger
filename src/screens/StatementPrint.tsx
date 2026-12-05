import { useMemo } from 'react';
import { useParams } from 'react-router';
import { Printer } from 'lucide-react';
import { Header } from '../components/Header';
import { MissingCustomer } from '../components/MissingCustomer';
import { PageLoading } from '../components/PageLoading';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { balanceFor, runningHistoryFor } from '../utils/balance';
import { localDate } from '../utils/dates';
import { formatMoney } from '../utils/numberFormat';
import { customerPath } from '../utils/routes';
import { getActiveShop } from '../utils/shops';

export function StatementPrint() {
  const { customerId } = useParams();
  const { ledger, isHydrated } = useLedger();
  const { prefs } = useUiPrefs();
  const { t, language } = useI18n();

  const customer = ledger.customers.find(c => c.id === customerId);
  const history = useMemo(
    () => (customer ? runningHistoryFor(ledger, customer.id) : []),
    [ledger, customer]
  );

  if (!isHydrated) return <PageLoading backTo={customerId ? customerPath(customerId) : '/'} />;
  if (!customer) return <MissingCustomer />;

  const balance = balanceFor(ledger, customer.id);
  const customerShop =
    (ledger.shops ?? []).find(s => s.id === customer.shopId) || getActiveShop(ledger);
  const profile = customerShop?.profile || ledger.settings.profile;
  const firstDate = history.length > 0 ? localDate(history[0].transaction.date, language) : '-';
  const lastDate = history.length > 0 ? localDate(history[history.length - 1].transaction.date, language) : '-';

  return (
    <>
      <div className="no-print">
        <Header
          title={t('statementTitle')}
          backTo={customerPath(customer.id)}
          actions={
            <button
              type="button"
              className="v3-tonal-pill"
              onClick={() => window.print()}
            >
              <Printer size={16} aria-hidden="true" />
              <span>{t('printStatement')}</span>
            </button>
          }
        />
      </div>

      <div className="page-content v3-page-content statement-print-page">
        <section className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm statement-a4-sheet">
          <div className="statement-shop-header">
            <div>
              <h1 dir="auto" className="statement-shop-name">
                {profile?.shopName?.trim() || t('app')}
              </h1>
              {(profile?.ownerName || profile?.phone) && (
                <p className="statement-shop-sub" dir="auto">
                  {[profile.ownerName, profile.phone].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <span className="statement-badge">{t('statementTitle')}</span>
          </div>

          <div className="statement-meta-grid">
            <div>
              <span className="statement-meta-label">{t('customerLabel')}</span>
              <strong dir="auto">{customer.name}</strong>
              <span className="text-muted" dir="ltr">{customer.phone}</span>
              <span className="text-muted">{t('statementPeriod')}: {firstDate} — {lastDate}</span>
            </div>
            <div style={{ textAlign: 'end' }}>
              <span className="statement-meta-label">{t('closingBalance')}</span>
              <strong
                dir="ltr"
                className={balance > 0 ? 'balance-owed' : balance < 0 ? 'balance-payable' : ''}
                style={{ fontSize: '22px' }}
              >
                {formatMoney(balance, t('currencyLabel'), prefs.numberFormat)}
              </strong>
            </div>
          </div>

          <div className="statement-table-wrap">
            <table className="statement-table">
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th>{t('detailsLabel')}</th>
                  <th style={{ textAlign: 'end' }}>{t('amount')}</th>
                  <th style={{ textAlign: 'end' }}>{t('balanceShort')}</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center text-muted" style={{ padding: '20px' }}>
                      {t('emptyHistory')}
                    </td>
                  </tr>
                ) : (
                  history.map(({ transaction, balancePaisa }) => {
                    const isCredit = transaction.kind === 'credit';
                    return (
                      <tr key={transaction.id}>
                        <td>{localDate(transaction.date, language)}</td>
                        <td dir="auto">
                          {[
                            t(isCredit ? 'credit' : 'payment'),
                            transaction.category,
                            transaction.paymentMethod,
                            transaction.note,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </td>
                        <td dir="ltr" style={{ textAlign: 'end' }} className={isCredit ? 'balance-owed' : 'balance-payable'}>
                          {isCredit ? '+' : '−'} {formatMoney(transaction.amountPaisa, t('currencyLabel'), prefs.numberFormat)}
                        </td>
                        <td dir="ltr" style={{ textAlign: 'end' }}>
                          {formatMoney(balancePaisa, t('currencyLabel'), prefs.numberFormat)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {(profile?.paymentNumber || profile?.paymentQrDataUrl) && (
            <div className="statement-payment-box">
              <div>
                <strong>{t('paymentDetails')}</strong>
                {profile.paymentNumber && (
                  <p dir="ltr" style={{ margin: '4px 0 0' }}>
                    JazzCash / Easypaisa: {profile.paymentNumber}
                  </p>
                )}
              </div>
              {profile.paymentQrDataUrl && (
                <img
                  src={profile.paymentQrDataUrl}
                  alt={t('paymentQr')}
                  className="statement-qr-img"
                />
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
