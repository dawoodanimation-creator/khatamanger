import { BookOpen, ReceiptText } from 'lucide-react';
import { useI18n } from '../i18n';
import { useActiveSection } from '../state/ActiveSectionContext';

export function ModeSegmentedSwitch({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const { activeSection, setActiveSection, showModeSwitch } = useActiveSection();

  if (!showModeSwitch) return null;

  return (
    <div
      className={`mode-segmented-switch ${compact ? 'is-compact' : ''}`}
      role="group"
      aria-label={t('modeSwitchLabel')}
    >
      <button
        type="button"
        className={`mode-segmented-btn ${activeSection === 'khata' ? 'is-active' : ''}`}
        aria-pressed={activeSection === 'khata'}
        onClick={() => setActiveSection('khata', true)}
      >
        <BookOpen size={15} aria-hidden="true" />
        <span>{t('navKhata')}</span>
      </button>
      <button
        type="button"
        className={`mode-segmented-btn ${activeSection === 'expenses' ? 'is-active' : ''}`}
        aria-pressed={activeSection === 'expenses'}
        onClick={() => setActiveSection('expenses', true)}
      >
        <ReceiptText size={15} aria-hidden="true" />
        <span>{t('navExpenses')}</span>
      </button>
    </div>
  );
}
