import { useState } from 'react';
import { AlertTriangle, Edit2, Pause, Play, RefreshCw, Trash2, X } from 'lucide-react';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/numberFormat';
import { DEFAULT_EXPENSE_CATEGORIES } from '../utils/expenseCategories';
import type { RecurringExpenseRule, RecurringFrequency } from '../models/ledger';

interface RecurringRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function RecurringRulesModal({ isOpen, onClose }: RecurringRulesModalProps) {
  const { ledger, saveRecurringRule, deleteRecurringRule } = useLedger();
  const { prefs } = useUiPrefs();
  const { t } = useI18n();

  const [editingRule, setEditingRule] = useState<RecurringExpenseRule | null>(null);
  const [deletingRule, setDeletingRule] = useState<RecurringExpenseRule | null>(null);

  // Edit form state
  const [amountStr, setAmountStr] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  const rules = ledger.recurringRules ?? [];
  const categories =
    ledger.expenseCategories && ledger.expenseCategories.length > 0
      ? ledger.expenseCategories
      : DEFAULT_EXPENSE_CATEGORIES;

  function handleStartEdit(rule: RecurringExpenseRule) {
    setEditingRule(rule);
    setAmountStr((rule.amountPaisa / 100).toString());
    setFrequency(rule.frequency);
    setEndDate(rule.endDate || '');
    setNote(rule.note || rule.title || '');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRule) return;

    const amountNum = parseFloat(amountStr);
    const amountPaisa =
      !isNaN(amountNum) && amountNum > 0 ? Math.round(amountNum * 100) : editingRule.amountPaisa;

    const updated: RecurringExpenseRule = {
      ...editingRule,
      amountPaisa,
      frequency,
      note: note.trim(),
      title: note.trim() || editingRule.title,
      endDate: endDate.trim() ? endDate.trim() : undefined,
    };

    await saveRecurringRule(updated);
    setEditingRule(null);
  }

  async function handleTogglePause(rule: RecurringExpenseRule) {
    await saveRecurringRule({
      ...rule,
      paused: !rule.paused,
    });
  }

  async function handleDeleteConfirm(deletePast: boolean) {
    if (!deletingRule) return;
    await deleteRecurringRule(deletingRule.id, deletePast);
    setDeletingRule(null);
  }

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="bottom-sheet v3-sheet-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recurring-rules-title"
        onClick={e => e.stopPropagation()}
        style={{ maxHeight: '85vh', overflowY: 'auto' }}
      >
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <RefreshCw size={20} className="text-primary" aria-hidden="true" />
            <h2 id="recurring-rules-title" className="text-lg font-semibold text-text">
              {t('recurringExpenses')}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t('cancel')}
            onClick={onClose}
            style={{ minHeight: '44px', minWidth: '44px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Delete Prompt dialog */}
        {deletingRule && (
          <div className="p-4 my-3 rounded-xl border border-danger/30 bg-danger/10 space-y-3">
            <div className="flex items-center gap-2 text-danger">
              <AlertTriangle size={20} />
              <span className="font-semibold">{t('deleteRecurringRule')}</span>
            </div>
            <p className="text-sm text-text">{t('deleteRecurringRulePrompt')}</p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                className="btn btn-secondary w-full"
                style={{ minHeight: '44px' }}
                onClick={() => handleDeleteConfirm(false)}
              >
                {t('keepPastExpenses')}
              </button>
              <button
                type="button"
                className="btn btn-danger w-full"
                style={{ minHeight: '44px' }}
                onClick={() => handleDeleteConfirm(true)}
              >
                {t('deletePastExpenses')}
              </button>
              <button
                type="button"
                className="btn btn-ghost w-full"
                style={{ minHeight: '44px' }}
                onClick={() => setDeletingRule(null)}
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        )}

        {/* Edit Form */}
        {editingRule ? (
          <form onSubmit={handleSaveEdit} className="py-3 space-y-3">
            <h3 className="font-semibold text-base text-text">{t('edit')}</h3>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">{t('amount')}</label>
              <input
                type="number"
                step="any"
                required
                value={amountStr}
                onChange={e => setAmountStr(e.target.value)}
                className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                style={{ minHeight: '44px' }}
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">{t('repeat')}</label>
                <select
                  value={frequency}
                  onChange={e => setFrequency(e.target.value as RecurringFrequency)}
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                >
                  <option value="daily">{t('repeatDaily')}</option>
                  <option value="weekly">{t('repeatWeekly')}</option>
                  <option value="monthly">{t('repeatMonthly')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">{t('endDate')}</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">{t('note')}</label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                style={{ minHeight: '44px' }}
              />
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '44px' }}
                onClick={() => setEditingRule(null)}
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ minHeight: '44px' }}
              >
                {t('save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="py-3 space-y-3">
            {rules.length === 0 ? (
              <div className="text-center py-8 text-muted">
                <RefreshCw size={32} className="mx-auto mb-2 opacity-40" />
                <p>{t('noRecurringRules')}</p>
              </div>
            ) : (
              rules.map(r => {
                const categoryObj = categories.find(c => c.id === r.categoryId);
                const freqLabel =
                  r.frequency === 'daily'
                    ? t('repeatDaily')
                    : r.frequency === 'weekly'
                    ? t('repeatWeekly')
                    : t('repeatMonthly');

                return (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-border bg-surface flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-text truncate">
                            {r.note || r.title || categoryObj?.nameEn || r.categoryId}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                              r.paused
                                ? 'bg-muted/10 text-muted border-muted/30'
                                : 'bg-primary/10 text-primary border-primary/30'
                            }`}
                          >
                            {r.paused ? t('paused') : t('active')}
                          </span>
                        </div>

                        <div className="text-xs text-muted flex items-center gap-2 mt-1">
                          <span>{freqLabel}</span>
                          <span>•</span>
                          <span>
                            {t('date')}: {r.startDate}
                          </span>
                          {r.endDate && (
                            <>
                              <span>-</span>
                              <span>{r.endDate}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-bold text-text tabular-nums">
                          {formatMoney(r.amountPaisa, t('currencyLabel'), prefs.numberFormat)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/50">
                      <button
                        type="button"
                        className="btn btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                        style={{ minHeight: '44px' }}
                        onClick={() => handleTogglePause(r)}
                      >
                        {r.paused ? (
                          <>
                            <Play size={14} />
                            <span>{t('resume')}</span>
                          </>
                        ) : (
                          <>
                            <Pause size={14} />
                            <span>{t('pause')}</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={t('edit')}
                          style={{ minHeight: '44px', minWidth: '44px' }}
                          onClick={() => handleStartEdit(r)}
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button text-danger"
                          aria-label={t('delete')}
                          style={{ minHeight: '44px', minWidth: '44px' }}
                          onClick={() => setDeletingRule(r)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
