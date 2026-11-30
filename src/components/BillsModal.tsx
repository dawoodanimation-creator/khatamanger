import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Edit2,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/numberFormat';
import { checkDuplicateBillExpense, getBillDueStatus } from '../utils/bills';
import { localDayString } from '../utils/backupHelper';
import { DEFAULT_EXPENSE_CATEGORIES } from '../utils/expenseCategories';
import type { BillReminder, BillRepeat } from '../models/ledger';

interface BillsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BillsModal({ isOpen, onClose }: BillsModalProps) {
  const { ledger, saveBill, deleteBill, markBillPaid } = useLedger();
  const { prefs } = useUiPrefs();
  const { t } = useI18n();

  const [isAdding, setIsAdding] = useState(false);
  const [editingBill, setEditingBill] = useState<BillReminder | null>(null);
  const [duplicateWarningBill, setDuplicateWarningBill] = useState<BillReminder | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [dueDayOrDate, setDueDayOrDate] = useState('1');
  const [repeat, setRepeat] = useState<BillRepeat>('monthly');
  const [categoryId, setCategoryId] = useState('bills');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [notifState, setNotifState] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  if (!isOpen) return null;

  const todayStr = localDayString();
  const bills = ledger.bills ?? [];
  const categories =
    ledger.expenseCategories && ledger.expenseCategories.length > 0
      ? ledger.expenseCategories
      : DEFAULT_EXPENSE_CATEGORIES;

  function resetForm() {
    setTitle('');
    setAmountStr('');
    setDueDayOrDate('1');
    setRepeat('monthly');
    setCategoryId('bills');
    setPaymentMethod('');
    setIsAdding(false);
    setEditingBill(null);
  }

  function handleStartEdit(bill: BillReminder) {
    setEditingBill(bill);
    setTitle(bill.title);
    setAmountStr(bill.amountPaisa ? (bill.amountPaisa / 100).toString() : '');
    setDueDayOrDate(bill.dueDayOrDate);
    setRepeat(bill.repeat);
    setCategoryId(bill.categoryId);
    setPaymentMethod(bill.paymentMethod || '');
    setIsAdding(true);
  }

  async function handleSaveBill(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const amountNum = parseFloat(amountStr);
    const amountPaisa =
      !isNaN(amountNum) && amountNum > 0 ? Math.round(amountNum * 100) : undefined;

    const billId =
      editingBill?.id ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `bill_${Date.now()}`);

    const newBill: BillReminder = {
      id: billId,
      title: trimmedTitle,
      dueDayOrDate: dueDayOrDate.trim(),
      repeat,
      categoryId,
      createdAt: editingBill?.createdAt || new Date().toISOString(),
      ...(amountPaisa ? { amountPaisa } : {}),
      ...(paymentMethod.trim() ? { paymentMethod: paymentMethod.trim() } : {}),
      ...(editingBill?.lastPaidDate ? { lastPaidDate: editingBill.lastPaidDate } : {}),
    };

    await saveBill(newBill);
    resetForm();
  }

  async function handleMarkPaid(bill: BillReminder, force = false) {
    if (!force && bill.amountPaisa) {
      const duplicate = checkDuplicateBillExpense(ledger.expenses ?? [], bill, todayStr);
      if (duplicate) {
        setDuplicateWarningBill(bill);
        return;
      }
    }
    await markBillPaid(bill.id);
    setDuplicateWarningBill(null);
  }

  async function requestNotificationPermission() {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const res = await Notification.requestPermission();
      setNotifState(res);
    }
  }

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="bottom-sheet v3-sheet-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bills-modal-title"
        onClick={e => e.stopPropagation()}
        style={{ maxHeight: '85vh', overflowY: 'auto' }}
      >
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Receipt size={20} className="text-primary" aria-hidden="true" />
            <h2 id="bills-modal-title" className="text-lg font-semibold text-text">
              {t('billsTitle')}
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

        {/* Duplicate Warning Prompt */}
        {duplicateWarningBill && (
          <div className="p-4 my-3 rounded-xl border border-warning bg-warning/10 space-y-3">
            <div className="flex items-center gap-2 text-warning">
              <AlertTriangle size={20} />
              <span className="font-semibold">{t('duplicateTxWarning')}</span>
            </div>
            <p className="text-sm text-text">
              {t('duplicateBillWarning', {
                amount: formatMoney(duplicateWarningBill.amountPaisa || 0, t('currencyLabel'), prefs.numberFormat),
              })}
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '44px' }}
                onClick={() => setDuplicateWarningBill(null)}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '44px' }}
                onClick={() => handleMarkPaid(duplicateWarningBill, true)}
              >
                {t('addAnyway')}
              </button>
            </div>
          </div>
        )}

        {/* Add/Edit Bill Form */}
        {isAdding ? (
          <form onSubmit={handleSaveBill} className="py-3 space-y-3">
            <h3 className="font-semibold text-base text-text">
              {editingBill ? t('editBill') : t('addBill')}
            </h3>

            <div>
              <label htmlFor="bill-title" className="block text-xs font-medium text-muted mb-1">{t('billTitle')}</label>
              <input
                id="bill-title"
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. LESCO Electricity, Shop Rent, PTCL"
                className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                style={{ minHeight: '44px' }}
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="bill-amount" className="block text-xs font-medium text-muted mb-1">{t('amount')}</label>
                <input
                  id="bill-amount"
                  type="number"
                  step="any"
                  value={amountStr}
                  onChange={e => setAmountStr(e.target.value)}
                  placeholder="Rs (optional)"
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                />
              </div>

              <div>
                <label htmlFor="bill-due-date" className="block text-xs font-medium text-muted mb-1">{t('dueDayOrDate')}</label>
                <input
                  id="bill-due-date"
                  type="text"
                  required
                  value={dueDayOrDate}
                  onChange={e => setDueDayOrDate(e.target.value)}
                  placeholder="1-31 or YYYY-MM-DD"
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">{t('repeat')}</label>
                <select
                  value={repeat}
                  onChange={e => setRepeat(e.target.value as BillRepeat)}
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                >
                  <option value="monthly">{t('repeatMonthlyBill')}</option>
                  <option value="once">{t('repeatOnceBill')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">{t('category')}</label>
                <select
                  value={categoryId}
                  onChange={e => setCategoryId(e.target.value)}
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '44px' }}
                onClick={resetForm}
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ minHeight: '44px' }}
                disabled={!title.trim() || !dueDayOrDate.trim()}
              >
                {t('save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="py-3 space-y-3">
            {/* Browser notification helper */}
            {notifState !== 'granted' && typeof window !== 'undefined' && 'Notification' in window && (
              <div className="flex items-center justify-between p-3 rounded-xl bg-surface border border-border">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Bell size={16} />
                  <span>{t('enableNotifications')}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary px-3 py-1.5 text-xs"
                  style={{ minHeight: '44px' }}
                  onClick={requestNotificationPermission}
                >
                  {t('onLabel')}
                </button>
              </div>
            )}

            {/* Bills List */}
            {bills.length === 0 ? (
              <div className="text-center py-8 text-muted">
                <Receipt size={32} className="mx-auto mb-2 opacity-40" />
                <p>{t('noBills')}</p>
              </div>
            ) : (
              bills.map(b => {
                const status = getBillDueStatus(b, todayStr);
                const categoryObj = categories.find(c => c.id === b.categoryId);

                let badgeClass = 'bg-surface text-muted border-border';
                let badgeLabel = t('billDueToday');
                if (status.status === 'overdue') {
                  badgeClass = 'bg-danger/10 text-danger border-danger/30';
                  badgeLabel = t('billOverdue', { days: String(status.daysDiff) });
                } else if (status.status === 'due_soon') {
                  badgeClass = 'bg-warning/10 text-warning border-warning/30';
                  badgeLabel =
                    status.daysDiff === 0
                      ? t('billDueToday')
                      : t('billDueInDays', { days: String(status.daysDiff) });
                } else if (status.status === 'paid') {
                  badgeClass = 'bg-success/10 text-success border-success/30';
                  badgeLabel = t('billPaid');
                } else {
                  badgeLabel = t('billDueInDays', { days: String(status.daysDiff) });
                }

                return (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl border border-border bg-surface flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-text truncate">{b.title}</span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${badgeClass}`}
                          >
                            {badgeLabel}
                          </span>
                        </div>
                        <div className="text-xs text-muted flex items-center gap-2 mt-1">
                          <span>{categoryObj?.nameEn || b.categoryId}</span>
                          <span>•</span>
                          <span>
                            {b.repeat === 'monthly' ? t('repeatMonthlyBill') : t('repeatOnceBill')}
                          </span>
                        </div>
                      </div>

                      {b.amountPaisa && (
                        <div className="text-right shrink-0">
                          <span className="font-bold text-text tabular-nums">
                            {formatMoney(b.amountPaisa, t('currencyLabel'), prefs.numberFormat)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/50">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={t('editBill')}
                          style={{ minHeight: '44px', minWidth: '44px' }}
                          onClick={() => handleStartEdit(b)}
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button text-danger"
                          aria-label={t('deleteBill')}
                          style={{ minHeight: '44px', minWidth: '44px' }}
                          onClick={() => deleteBill(b.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      {status.status !== 'paid' && (
                        <button
                          type="button"
                          className="btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
                          style={{ minHeight: '44px' }}
                          onClick={() => handleMarkPaid(b)}
                        >
                          <CheckCircle2 size={16} />
                          <span>{t('markPaid')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Add Bill Button */}
            <div className="pt-2">
              <button
                type="button"
                className="w-full flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-border hover:border-primary text-text hover:text-primary transition-colors"
                style={{ minHeight: '44px' }}
                onClick={() => setIsAdding(true)}
              >
                <Plus size={18} />
                <span>{t('addBill')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
