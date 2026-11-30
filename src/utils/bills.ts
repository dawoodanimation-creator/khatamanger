import type { Expense } from '../models/expense';
import type { BillReminder } from '../models/ledger';

export interface BillDueStatus {
  status: 'overdue' | 'due_soon' | 'upcoming' | 'paid';
  dueDate: string;
  daysDiff: number;
}

/**
 * Calculates calendar day difference between two YYYY-MM-DD date strings.
 */
function calendarDayDiff(dateA: string, dateB: string): number {
  const [yA, mA, dA] = dateA.split('-').map(Number);
  const [yB, mB, dB] = dateB.split('-').map(Number);
  const utcA = Date.UTC(yA, mA - 1, dA);
  const utcB = Date.UTC(yB, mB - 1, dB);
  return Math.round((utcA - utcB) / (1000 * 60 * 60 * 24));
}

/**
 * Computes due status, next target due date, and days difference for a bill.
 */
export function getBillDueStatus(bill: BillReminder, nowISO: string = new Date().toISOString()): BillDueStatus {
  const today = nowISO.slice(0, 10);

  if (bill.repeat === 'once') {
    const dueDate = bill.dueDayOrDate.length === 10 ? bill.dueDayOrDate : `${today.slice(0, 8)}${String(bill.dueDayOrDate).padStart(2, '0')}`;
    if (bill.lastPaidDate && bill.lastPaidDate >= dueDate) {
      return { status: 'paid', dueDate, daysDiff: 0 };
    }
    const diff = calendarDayDiff(dueDate, today);
    if (diff < 0) {
      return { status: 'overdue', dueDate, daysDiff: Math.abs(diff) };
    }
    if (diff <= 3) {
      return { status: 'due_soon', dueDate, daysDiff: diff };
    }
    return { status: 'upcoming', dueDate, daysDiff: diff };
  }

  // Monthly recurring bill
  const rawDay = parseInt(bill.dueDayOrDate.split('-').pop() || '1', 10);
  const dueDay = Math.max(1, Math.min(31, isNaN(rawDay) ? 1 : rawDay));

  const [currYear, currMonth] = today.split('-').map(Number); // currMonth is 1-based
  const daysInCurrentMonth = new Date(Date.UTC(currYear, currMonth, 0)).getUTCDate();
  const clampedCurrDay = Math.min(dueDay, daysInCurrentMonth);
  const currMonthDueDate = `${currYear}-${String(currMonth).padStart(2, '0')}-${String(clampedCurrDay).padStart(2, '0')}`;

  // Check if bill was already paid for current month
  if (bill.lastPaidDate && bill.lastPaidDate >= currMonthDueDate) {
    // Next due date is in next month
    const nextMonthIndex = currMonth; // currMonth is 1-based, so this is next month index (0-based)
    const nextYear = currYear + Math.floor(nextMonthIndex / 12);
    const normalizedMonth = ((nextMonthIndex % 12) + 12) % 12;
    const daysInNextMonth = new Date(Date.UTC(nextYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedNextDay = Math.min(dueDay, daysInNextMonth);
    const nextDueDate = `${nextYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedNextDay).padStart(2, '0')}`;
    const diff = calendarDayDiff(nextDueDate, today);
    if (diff < 0) {
      return { status: 'overdue', dueDate: nextDueDate, daysDiff: Math.abs(diff) };
    }
    if (diff <= 3) {
      return { status: 'due_soon', dueDate: nextDueDate, daysDiff: diff };
    }
    return { status: 'upcoming', dueDate: nextDueDate, daysDiff: diff };
  }

  // Not yet paid for current month
  const diff = calendarDayDiff(currMonthDueDate, today);
  if (diff < 0) {
    return { status: 'overdue', dueDate: currMonthDueDate, daysDiff: Math.abs(diff) };
  }
  if (diff <= 3) {
    return { status: 'due_soon', dueDate: currMonthDueDate, daysDiff: diff };
  }
  return { status: 'upcoming', dueDate: currMonthDueDate, daysDiff: diff };
}

/**
 * Summarizes bills into overdue and due-soon counts and lists.
 */
export function summarizeBills(bills: BillReminder[], nowISO: string = new Date().toISOString()) {
  const overdue: { bill: BillReminder; status: BillDueStatus }[] = [];
  const dueSoon: { bill: BillReminder; status: BillDueStatus }[] = [];
  const upcoming: { bill: BillReminder; status: BillDueStatus }[] = [];
  const paid: { bill: BillReminder; status: BillDueStatus }[] = [];

  for (const bill of bills) {
    const status = getBillDueStatus(bill, nowISO);
    if (status.status === 'overdue') overdue.push({ bill, status });
    else if (status.status === 'due_soon') dueSoon.push({ bill, status });
    else if (status.status === 'paid') paid.push({ bill, status });
    else upcoming.push({ bill, status });
  }

  return {
    overdue,
    dueSoon,
    upcoming,
    paid,
    totalAttentionCount: overdue.length + dueSoon.length,
  };
}

/**
 * Checks for a potential duplicate expense entry matching this bill on the given date.
 */
export function checkDuplicateBillExpense(
  expenses: Expense[],
  bill: BillReminder,
  date: string
): Expense | undefined {
  if (!bill.amountPaisa) return undefined;
  return expenses.find(
    e =>
      e.kind === 'expense' &&
      e.amountPaisa === bill.amountPaisa &&
      e.categoryId === bill.categoryId &&
      e.date === date
  );
}
