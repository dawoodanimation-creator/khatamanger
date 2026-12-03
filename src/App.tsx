import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Routes, Route, useLocation, useNavigate, Link, Navigate } from 'react-router';
import { BookOpen, ShieldCheck, Lock } from 'lucide-react';
import { useI18n } from './i18n';
import { useLedger } from './state/LedgerContext';
import { UiPrefsProvider } from './state/UiPrefsContext';
import { ActiveSectionProvider, useActiveSection } from './state/ActiveSectionContext';
import { ModeSegmentedSwitch } from './components/ModeSegmentedSwitch';
import { themeVariables, tokens } from './theme/tokens';
import { Home } from './screens/Home';
import { Settings } from './screens/Settings';
import { CustomerForm } from './screens/CustomerForm';
import { TransactionForm } from './screens/TransactionForm';
import { PageLoading } from './components/PageLoading';
import { LazyErrorBoundary } from './components/LazyErrorBoundary';
const Backup = lazy(() => import('./screens/Backup').then(m => ({ default: m.Backup })));
const MonthlySummary = lazy(() => import('./screens/MonthlySummary').then(m => ({ default: m.MonthlySummary })));
import { ExpensesHome } from './screens/ExpensesHome';
const AccountingReports = lazy(() => import('./screens/AccountingReports').then(m => ({ default: m.AccountingReports })));
const KitShowcase = import.meta.env.DEV
  ? lazy(() => import('./screens/KitShowcase').then(m => ({ default: m.KitShowcase })))
  : null;
import { ExpenseForm } from './screens/ExpenseForm';
const ExpenseReports = lazy(() => import('./screens/ExpenseReports').then(m => ({ default: m.ExpenseReports })));
const ExpenseCategoriesSettings = lazy(() => import('./screens/ExpenseCategoriesSettings').then(m => ({ default: m.ExpenseCategoriesSettings })));
const ProductForm = lazy(() => import('./screens/ProductForm').then(m => ({ default: m.ProductForm })));
const NewSale = lazy(() => import('./screens/NewSale').then(m => ({ default: m.NewSale })));
const NewPurchase = lazy(() => import('./screens/NewPurchase').then(m => ({ default: m.NewPurchase })));
const Suppliers = lazy(() => import('./screens/Suppliers').then(m => ({ default: m.Suppliers })));
const SalesHistory = lazy(() => import('./screens/SalesHistory').then(m => ({ default: m.SalesHistory })));
import { CustomersWorkspace } from './screens/DesktopWorkspaces';
const ItemsWorkspace = lazy(() => import('./screens/DesktopWorkspaces').then(m => ({ default: m.ItemsWorkspace })));
import { DesktopDashboard } from './components/DesktopDashboard';
import { DesktopSidebar } from './components/DesktopSidebar';
import { BottomNav } from './components/BottomNav';
import { Onboarding } from './components/Onboarding';
import { useMediaQuery } from './utils/useMediaQuery';
const StatementPrint = lazy(() =>
  import('./screens/StatementPrint').then(m => ({ default: m.StatementPrint }))
);
const BarcodeLabelsPrint = lazy(() =>
  import('./screens/BarcodeLabelsPrint').then(m => ({ default: m.BarcodeLabelsPrint }))
);
const InvoicesList = lazy(() =>
  import('./screens/InvoicesList').then(m => ({ default: m.InvoicesList }))
);
const InvoiceDetail = lazy(() =>
  import('./screens/InvoiceDetail').then(m => ({ default: m.InvoiceDetail }))
);
const StockEntry = lazy(() =>
  import('./screens/StockEntry').then(m => ({ default: m.StockEntry }))
);
const StockMovements = lazy(() =>
  import('./screens/StockMovements').then(m => ({ default: m.StockMovements }))
);
export default function App() {
  return (
    <ActiveSectionProvider>
      <AppShell />
    </ActiveSectionProvider>
  );
}

function AppShell() {
  const { t, language, direction } = useI18n();
  const { ledger, loadError, storageError } = useLedger();
  const { activeSection } = useActiveSection();
  const location = useLocation();
  const navigate = useNavigate();
  const [unlocked, setUnlocked] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const sectionScroll = useRef<Record<string, number>>({});
  const isTabletOrDesktop = useMediaQuery('(min-width: 768px)');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const useMode = ledger.settings.useMode ?? 'both';
  const sectionKey = activeSection;

  const isLocked = Boolean(ledger.settings.pin && !unlocked);

  useEffect(() => {
    const onSwUpdate = () => setSwUpdateReady(true);
    window.addEventListener('khata-sw-update', onSwUpdate);
    return () => window.removeEventListener('khata-sw-update', onSwUpdate);
  }, []);

  useEffect(() => {
    if (!isTabletOrDesktop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === 's' || e.key === 'S') && !isLocked && location.pathname !== '/sales/new') {
        e.preventDefault();
        navigate('/sales/new');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isTabletOrDesktop, isLocked, location.pathname, navigate]);

  function tryUnlock(pinCandidate = enteredPin) {
    if (pinCandidate === ledger.settings.pin) {
      setUnlocked(true);
      setPinError('');
      setEnteredPin('');
    } else {
      setPinError(t('pinIncorrect'));
      setEnteredPin('');
    }
  }

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    document.title = t('app');
    document.documentElement.dataset.theme = ledger.settings.darkMode ? 'dark' : 'light';
    for (const [key, value] of Object.entries(themeVariables(ledger.settings.darkMode))) document.documentElement.style.setProperty(key, value);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokens.colors[ledger.settings.darkMode ? 'dark' : 'light'].primary);
  }, [language, direction, ledger.settings.darkMode, t]);
  useEffect(() => {
    const main = document.getElementById('preview-app');
    if (main) {
      main.scrollTop = sectionScroll.current[sectionKey] ?? 0;
      const onScroll = () => {
        sectionScroll.current[sectionKey] = main.scrollTop;
      };
      main.addEventListener('scroll', onScroll, { passive: true });
      return () => main.removeEventListener('scroll', onScroll);
    }
    return undefined;
  }, [location.pathname, sectionKey]);
  useEffect(() => {
    const main = document.getElementById('preview-app');
    const primaryField = main?.querySelector<HTMLInputElement>('[data-entry-focus]');
    if (primaryField) { primaryField.focus({ preventScroll: true }); return; }
    const heading = main?.querySelector<HTMLElement>('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [location.pathname]);
  return <UiPrefsProvider><div className="preview-layout">
    <aside className="preview-intro text-center"><div className="preview-eyebrow flex items-center justify-center gap-3"><span className="preview-dot" />{t('previewLabel')}<span className="stage-badge">{t('previewStep')}</span></div>
      <h2>{t('previewTitle')}</h2><p>{t('previewDescription')}</p>
    </aside>
    <div className="phone-frame"><div className="phone-screen" data-section={sectionKey}><div className="phone-sensor" aria-hidden="true" />
      {isTabletOrDesktop && <DesktopSidebar />}
      <main className="phone-app" data-section={sectionKey} key={location.pathname} id="preview-app" aria-label={t('app')}>
        {!isLocked && !isTabletOrDesktop && ['/', '/items', '/sales', '/expenses', '/expenses/reports', '/summary', '/settings'].includes(location.pathname) && (
          <div className="mobile-mode-switch-bar">
            <ModeSegmentedSwitch />
          </div>
        )}
        {isLocked ? (
          <div className="page-content empty-state flex flex-col items-center text-center" style={{ margin: 'auto 0' }}>
            <span className="foundation-icon" style={{ marginBottom: '16px' }}><Lock aria-hidden="true"/></span>
            <h2>{t('pinLock')}</h2>
            <p>{t('enterPinToUnlock')}</p>
            <div style={{ marginTop: '24px', width: '100%', maxWidth: '280px' }}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                autoFocus
                value={enteredPin}
                onChange={e => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setEnteredPin(val);
                  if (val.length === 4) tryUnlock(val);
                }}
                placeholder="••••"
                style={{
                  textAlign: 'center',
                  fontSize: '32px',
                  letterSpacing: '12px',
                  width: '100%',
                  padding: '12px',
                  borderRadius: '12px',
                  border: '2px solid var(--color-border)',
                  background: 'var(--color-surface)',
                  color: 'var(--color-text)',
                }}
              />
              {pinError && <p className="field-error" style={{ marginTop: '8px' }} role="alert">{pinError}</p>}
              <button
                type="button"
                className="button button-primary"
                style={{ marginTop: '16px' }}
                onClick={() => tryUnlock()}
              >
                {t('unlock')}
              </button>
            </div>
          </div>
        ) : loadError && location.pathname !== '/settings/backup' ? <div className="page-content empty-state"><BookOpen/><h1>{t('loadError')}</h1><p>{t('previewStorageError')}</p><Link className="button button-primary" to="/settings/backup">{t('import')}</Link></div>
          : <><LazyErrorBoundary resetKey={location.pathname}><Suspense fallback={<PageLoading />}><Routes>
            <Route path="/" element={useMode === 'expenses' && ledger.settings.onboarded ? <Navigate to="/expenses" replace/> : (isDesktop ? <DesktopDashboard/> : <Home/>)}/>
            <Route path="/settings" element={<Settings/>}/>
            <Route path="/summary" element={useMode === 'expenses' ? <Navigate to="/expenses/reports" replace/> : <MonthlySummary/>}/>
            <Route path="/customers" element={<CustomersWorkspace/>}/>
            <Route path="/customers/new" element={<CustomerForm/>}/>
            <Route path="/customer/:customerId" element={<CustomersWorkspace/>}/>
            <Route path="/customer/:customerId/edit" element={<CustomerForm/>}/>
            <Route path="/customer/:customerId/credit" element={<TransactionForm kind="credit"/>}/>
            <Route path="/customer/:customerId/payment" element={<TransactionForm kind="payment"/>}/>
            <Route
              path="/customer/:customerId/statement"
              element={
                <Suspense fallback={<div className="page-content" />}>
                  <StatementPrint />
                </Suspense>
              }
            />
            <Route path="/customers/:customerId" element={<CustomersWorkspace/>}/>
            <Route path="/customers/:customerId/edit" element={<CustomerForm/>}/>
            <Route path="/customers/:customerId/credit" element={<TransactionForm kind="credit"/>}/>
            <Route path="/customers/:customerId/payment" element={<TransactionForm kind="payment"/>}/>
            <Route
              path="/customers/:customerId/statement"
              element={
                <Suspense fallback={<div className="page-content" />}>
                  <StatementPrint />
                </Suspense>
              }
            />
            <Route path="/items" element={<ItemsWorkspace />} />
            <Route path="/items/new" element={<ProductForm />} />
            <Route
              path="/items/labels"
              element={
                <Suspense fallback={<div className="page-content" />}>
                  <BarcodeLabelsPrint />
                </Suspense>
              }
            />
            <Route path="/items/:productId" element={<ItemsWorkspace detailMode />} />
            <Route path="/items/:productId/edit" element={<ProductForm />} />
            <Route path="/stock/entry" element={<StockEntry />} />
            <Route path="/stock/movements" element={<StockMovements />} />
            <Route path="/sales" element={<SalesHistory />} />
            <Route path="/sales/new" element={<NewSale />} />
            <Route path="/purchases/new" element={<NewPurchase />} />
            <Route path="/suppliers" element={<Suppliers />} />
            <Route path="/invoices" element={<InvoicesList />} />
            <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
            <Route path="/sales/:saleId/receipt" element={<InvoiceDetail />} />
            <Route path="/settings/backup" element={<Backup/>}/>
            <Route path="/settings/categories" element={<ExpenseCategoriesSettings/>}/>
            <Route path="/expenses" element={useMode === 'khata' ? <Navigate to="/" replace/> : <ExpensesHome/>}/>
            <Route path="/accounting-reports" element={<AccountingReports/>}/>
            {KitShowcase && (
              <Route
                path="/__kit"
                element={
                  <Suspense fallback={<div className="page-content">Loading...</div>}>
                    <KitShowcase/>
                  </Suspense>
                }
              />
            )}
            <Route path="/expenses/new" element={useMode === 'khata' ? <Navigate to="/" replace/> : <ExpenseForm/>}/>
            <Route path="/expenses/:expenseId/edit" element={useMode === 'khata' ? <Navigate to="/" replace/> : <ExpenseForm/>}/>
            <Route path="/expenses/reports" element={useMode === 'khata' ? <Navigate to="/" replace/> : <ExpenseReports/>}/>
            <Route path="*" element={<div className="page-content empty-state"><h1>{t('notFound')}</h1><Link to="/" className="button button-primary">{t('home')}</Link></div>}/>
          </Routes></Suspense></LazyErrorBoundary>
          {!isTabletOrDesktop && ['/', '/items', '/sales', '/expenses', '/settings', '/summary', '/expenses/reports'].includes(location.pathname) && <BottomNav/>}
          {!onboardingDismissed && !ledger.settings.onboarded && ledger.customers.length === 0 && ledger.transactions.length === 0 && (ledger.expenses?.length ?? 0) === 0 && location.pathname === '/' && (
            <Onboarding onDismissed={() => setOnboardingDismissed(true)}/>
          )}
          {swUpdateReady && <div className="undo-snackbar" role="status"><span>{t('updateAvailable')}</span><button type="button" className="undo-snackbar-btn" onClick={() => window.location.reload()}>{t('reload')}</button></div>}{storageError && <p className="storage-error" role="alert">{t(storageError)}</p>}</>}
      </main><div className="phone-home-bar" aria-hidden="true" />
    </div></div>
    <footer className="preview-footer text-center"><p>{t('previewScope')}</p><p className="flex items-center justify-center gap-2"><ShieldCheck aria-hidden="true"/>{t('previewFooter')}</p></footer>
  </div></UiPrefsProvider>;
}
