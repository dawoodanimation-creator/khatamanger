import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useI18n } from '../i18n';
import { Button } from '../components/ui/button';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { todayISO } from '../utils/dates';
import {
  computeBalanceSheet,
  computeProfitAndLoss,
  computeTrialBalance,
  convertLedgerToJournal,
} from '../services/localLedger';

type ReportTab = 'trial' | 'pnl' | 'balance';

export function AccountingReports() {
  const { language } = useI18n();
  const { ledger } = useLedger();
  const { prefs } = useUiPrefs();
  const [tab, setTab] = useState<ReportTab>('trial');
  const today = todayISO();
  const [fromDate, setFromDate] = useState(`${today.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today);

  const { accounts, journalEntries, journalLines } = useMemo(
    () => convertLedgerToJournal(ledger),
    [ledger]
  );

  const trialRows = useMemo(
    () => computeTrialBalance(accounts, journalEntries, journalLines, fromDate, toDate),
    [accounts, journalEntries, journalLines, fromDate, toDate]
  );
  const pnl = useMemo(
    () => computeProfitAndLoss(accounts, journalEntries, journalLines, fromDate, toDate),
    [accounts, journalEntries, journalLines, fromDate, toDate]
  );
  const bs = useMemo(
    () => computeBalanceSheet(accounts, journalEntries, journalLines, toDate),
    [accounts, journalEntries, journalLines, toDate]
  );

  const fmt = (paisa: number) => formatMoney(paisa, 'Rs', prefs.numberFormat);
  const totalDr = trialRows.reduce((s, r) => s + r.totalDebitPaisa, 0);
  const totalCr = trialRows.reduce((s, r) => s + r.totalCreditPaisa, 0);

  return (
    <div className="page-content">
      <header className="flex items-center justify-between gap-2" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>
          {language === 'ur' ? 'اکاؤنٹنگ رپورٹس' : 'Accounting Reports'}
        </h1>
        <Button
          type="button"
          variant="outline"
          onClick={() => window.print()}
        >
          <Printer size={16} aria-hidden="true" />
          <span>{language === 'ur' ? 'پی ڈی ایف / پرنٹ' : 'Export PDF'}</span>
        </Button>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist" style={{ marginBottom: 12 }}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'trial'}
          className={`filter-chip ${tab === 'trial' ? 'is-active' : ''}`}
          onClick={() => setTab('trial')}
        >
          {language === 'ur' ? 'ٹرائل بیلنس' : 'Trial Balance'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pnl'}
          className={`filter-chip ${tab === 'pnl' ? 'is-active' : ''}`}
          onClick={() => setTab('pnl')}
        >
          {language === 'ur' ? 'نفع و نقصان' : 'Profit & Loss'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'balance'}
          className={`filter-chip ${tab === 'balance' ? 'is-active' : ''}`}
          onClick={() => setTab('balance')}
        >
          {language === 'ur' ? 'بیلنس شیٹ' : 'Balance Sheet'}
        </button>
      </div>

      <div className="v3-card flex flex-wrap items-center gap-2" style={{ marginBottom: 16 }}>
        {tab !== 'balance' && (
          <label className="flex items-center gap-2">
            <span>{language === 'ur' ? 'سے' : 'From'}</span>
            <input
              type="date"
              className="text-input"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
            />
          </label>
        )}
        <label className="flex items-center gap-2">
          <span>{tab === 'balance' ? (language === 'ur' ? 'تاریخ تک' : 'As of') : (language === 'ur' ? 'تک' : 'To')}</span>
          <input
            type="date"
            className="text-input"
            value={toDate}
            onChange={e => setToDate(e.target.value)}
          />
        </label>
      </div>

      {tab === 'trial' && (
        <section className="v3-card">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'start' }}>{language === 'ur' ? 'اکاؤنٹ' : 'Account'}</th>
                <th style={{ textAlign: 'end' }}>{language === 'ur' ? 'ڈیبٹ' : 'Debit'}</th>
                <th style={{ textAlign: 'end' }}>{language === 'ur' ? 'کریڈٹ' : 'Credit'}</th>
              </tr>
            </thead>
            <tbody>
              {trialRows.map(r => (
                <tr key={r.accountId}>
                  <td>{r.code} · {language === 'ur' ? r.nameUr : r.nameEn}</td>
                  <td style={{ textAlign: 'end' }} dir="ltr">{fmt(r.totalDebitPaisa)}</td>
                  <td style={{ textAlign: 'end' }} dir="ltr">{fmt(r.totalCreditPaisa)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td><strong>{language === 'ur' ? 'کل' : 'Total'}</strong></td>
                <td style={{ textAlign: 'end' }} dir="ltr"><strong>{fmt(totalDr)}</strong></td>
                <td style={{ textAlign: 'end' }} dir="ltr"><strong>{fmt(totalCr)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {tab === 'pnl' && (
        <section className="v3-card">
          <h3>{language === 'ur' ? 'آمدن' : 'Income'}</h3>
          {pnl.incomeRows.map(r => (
            <div key={r.accountId} className="flex justify-between">
              <span>{language === 'ur' ? r.nameUr : r.nameEn}</span>
              <span dir="ltr">{fmt(r.netPaisa)}</span>
            </div>
          ))}
          <h3 style={{ marginTop: 12 }}>{language === 'ur' ? 'اخراجات' : 'Expenses'}</h3>
          {pnl.expenseRows.map(r => (
            <div key={r.accountId} className="flex justify-between">
              <span>{language === 'ur' ? r.nameUr : r.nameEn}</span>
              <span dir="ltr">{fmt(r.netPaisa)}</span>
            </div>
          ))}
          <hr />
          <div className="flex justify-between">
            <strong>{language === 'ur' ? 'خالص منافع' : 'Net Profit'}</strong>
            <strong dir="ltr">{fmt(pnl.netProfitPaisa)}</strong>
          </div>
        </section>
      )}

      {tab === 'balance' && (
        <section className="v3-card">
          <h3>{language === 'ur' ? 'اثاثے' : 'Assets'}</h3>
          {bs.assetRows.map(r => (
            <div key={r.accountId} className="flex justify-between">
              <span>{language === 'ur' ? r.nameUr : r.nameEn}</span>
              <span dir="ltr">{fmt(r.balancePaisa)}</span>
            </div>
          ))}
          <div className="flex justify-between" style={{ marginTop: 8 }}>
            <strong>{language === 'ur' ? 'کل اثاثے' : 'Total Assets'}</strong>
            <strong dir="ltr">{fmt(bs.totalAssetsPaisa)}</strong>
          </div>
          <hr />
          <h3>{language === 'ur' ? 'واجبات اور سرمایہ' : 'Liabilities & Equity'}</h3>
          {bs.liabilityRows.map(r => (
            <div key={r.accountId} className="flex justify-between">
              <span>{language === 'ur' ? r.nameUr : r.nameEn}</span>
              <span dir="ltr">{fmt(r.balancePaisa)}</span>
            </div>
          ))}
          {bs.equityRows.map(r => (
            <div key={r.accountId} className="flex justify-between">
              <span>{language === 'ur' ? r.nameUr : r.nameEn}</span>
              <span dir="ltr">{fmt(r.balancePaisa)}</span>
            </div>
          ))}
          <div className="flex justify-between">
            <span>{language === 'ur' ? 'خالص منافع' : 'Net Profit'}</span>
            <span dir="ltr">{fmt(bs.netProfitPaisa)}</span>
          </div>
          <div className="flex justify-between" style={{ marginTop: 8 }}>
            <strong>{language === 'ur' ? 'کل واجبات و سرمایہ' : 'Total Liabilities & Equity'}</strong>
            <strong dir="ltr">{fmt(bs.totalLiabilitiesPaisa + bs.totalEquityPaisa)}</strong>
          </div>
        </section>
      )}
    </div>
  );
}
