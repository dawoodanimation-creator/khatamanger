import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useLedger } from './LedgerContext';

export type AppSection = 'khata' | 'expenses';

const ACTIVE_SECTION_KEY = 'khata-preview.active_section';

interface ActiveSectionContextValue {
  activeSection: AppSection;
  setActiveSection: (next: AppSection, navigateToHome?: boolean) => void;
  showModeSwitch: boolean;
}

const ActiveSectionContext = createContext<ActiveSectionContextValue | null>(null);

function readStoredSection(): AppSection {
  try {
    if (typeof localStorage !== 'undefined') {
      const val = localStorage.getItem(ACTIVE_SECTION_KEY);
      if (val === 'expenses' || val === 'khata') return val;
    }
  } catch {}
  return 'khata';
}

export function ActiveSectionProvider({ children }: { children: ReactNode }) {
  const { ledger } = useLedger();
  const location = useLocation();
  const navigate = useNavigate();

  const useMode = ledger.settings.useMode ?? 'both';
  const [storedSection, setStoredSection] = useState<AppSection>(readStoredSection);

  const activeSection: AppSection =
    useMode === 'khata' ? 'khata' : useMode === 'expenses' ? 'expenses' : storedSection;

  // Auto-switch on deep links when useMode === 'both'
  useEffect(() => {
    if (useMode !== 'both') return;
    const p = location.pathname;
    if (p.startsWith('/expenses')) {
      if (storedSection !== 'expenses') {
        setStoredSection('expenses');
        try {
          localStorage.setItem(ACTIVE_SECTION_KEY, 'expenses');
        } catch {}
      }
    } else if (
      p === '/' ||
      p === '/summary' ||
      p.startsWith('/customers') ||
      p.startsWith('/customer/') ||
      p.startsWith('/items') ||
      p.startsWith('/sales')
    ) {
      if (storedSection !== 'khata') {
        setStoredSection('khata');
        try {
          localStorage.setItem(ACTIVE_SECTION_KEY, 'khata');
        } catch {}
      }
    }
  }, [location.pathname, useMode, storedSection]);

  function setActiveSection(next: AppSection, navigateToHome = true) {
    setStoredSection(next);
    try {
      localStorage.setItem(ACTIVE_SECTION_KEY, next);
    } catch {}
    if (navigateToHome) {
      navigate(next === 'expenses' ? '/expenses' : '/');
    }
  }

  return (
    <ActiveSectionContext.Provider
      value={{
        activeSection,
        setActiveSection,
        showModeSwitch: useMode === 'both',
      }}
    >
      {children}
    </ActiveSectionContext.Provider>
  );
}

export function useActiveSection() {
  const ctx = useContext(ActiveSectionContext);
  const { ledger } = useLedger();
  if (!ctx) {
    const mode = ledger.settings.useMode ?? 'both';
    return {
      activeSection: (mode === 'expenses' ? 'expenses' : 'khata') as AppSection,
      setActiveSection: () => {},
      showModeSwitch: mode === 'both',
    };
  }
  return ctx;
}
