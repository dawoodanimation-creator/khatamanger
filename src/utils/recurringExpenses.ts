import type { Expense } from '../models/expense';
import type { RecurringExpenseRule, RecurringFrequency } from '../models/ledger';

/**
 * Calculates the next occurrence date given a current date and frequency.
 * Handles month-end day clamping (e.g. Jan 31 -> Feb 28 -> Mar 31).
 */
export function getNextDate(
  currentDateStr: string,
  frequency: RecurringFrequency,
  originalDayOfMonth?: number
): string {
  const parts = currentDateStr.split('-').map(Number);
  const year = parts[0];
  const monthIndex = parts[1] - 1; // 0-based
  const day = parts[2];
  const origDay = originalDayOfMonth ?? day;

  if (frequency === 'daily') {
    const d = new Date(Date.UTC(year, monthIndex, day + 1));
    return d.toISOString().slice(0, 10);
  }

  if (frequency === 'weekly') {
    const d = new Date(Date.UTC(year, monthIndex, day + 7));
    return d.toISOString().slice(0, 10);
  }

  if (frequency === 'monthly') {
    const nextMonthIndex = monthIndex + 1;
    const nextYear = year + Math.floor(nextMonthIndex / 12);
    const normalizedMonth = ((nextMonthIndex % 12) + 12) % 12;
    // Days in target month
    const daysInTargetMonth = new Date(Date.UTC(nextYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(origDay, daysInTargetMonth);
    const mm = String(normalizedMonth + 1).padStart(2, '0');
    const dd = String(clampedDay).padStart(2, '0');
    return `${nextYear}-${mm}-${dd}`;
  }

  return currentDateStr;
}

/**
 * Generates missed recurring expense entries for all active rules up to today.
 * Capped at 366 generated entries per rule per open.
 * Completely idempotent: never creates a duplicate entry for the same (ruleId, date).
 */
export function generateMissedRecurringExpenses(
  rules: RecurringExpenseRule[],
  existingExpenses: Expense[],
  nowISO: string = new Date().toISOString()
): Expense[] {
  const today = nowISO.slice(0, 10);
  const newExpenses: Expense[] = [];

  // Index existing entries by "ruleId::date"
  const existingSet = new Set<string>();
  for (const exp of existingExpenses) {
    if (exp.ruleId) {
      existingSet.add(`${exp.ruleId}::${exp.date}`);
    }
  }

  for (const rule of rules) {
    if (rule.paused) continue;

    const startDate = rule.startDate;
    const cutoff = rule.endDate && rule.endDate < today ? rule.endDate : today;
    if (startDate > cutoff) continue;

    const origDay = parseInt(startDate.split('-')[2], 10) || 1;
    let currDate = startDate;
    let generatedCount = 0;
    const maxEntriesPerRule = 366;

    while (currDate <= cutoff && generatedCount < maxEntriesPerRule) {
      const key = `${rule.id}::${currDate}`;
      if (!existingSet.has(key)) {
        const id =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `exp_rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const generated: Expense = {
          id,
          kind: rule.kind,
          amountPaisa: rule.amountPaisa,
          categoryId: rule.categoryId,
          date: currDate,
          createdAt: nowISO,
          paymentMethod: rule.paymentMethod,
          note: rule.note || rule.title || '',
          ruleId: rule.id,
        };
        newExpenses.push(generated);
        existingSet.add(key);
        generatedCount++;
      }

      const next = getNextDate(currDate, rule.frequency, origDay);
      if (next <= currDate) break; // safeguard against infinite loops
      currDate = next;
    }
  }

  return newExpenses;
}

/**
 * Toggles pause/active state of a recurring rule.
 */
export function togglePauseRecurringRule(
  rules: RecurringExpenseRule[],
  ruleId: string
): RecurringExpenseRule[] {
  return rules.map(r => (r.id === ruleId ? { ...r, paused: !r.paused } : r));
}

/**
 * Updates a recurring rule.
 */
export function updateRecurringRule(
  rules: RecurringExpenseRule[],
  updated: RecurringExpenseRule
): RecurringExpenseRule[] {
  return rules.map(r => (r.id === updated.id ? updated : r));
}

/**
 * Deletes a recurring rule, optionally removing its past generated entries.
 */
export function deleteRecurringRule(
  rules: RecurringExpenseRule[],
  expenses: Expense[],
  ruleId: string,
  deletePastExpenses: boolean
): { rules: RecurringExpenseRule[]; expenses: Expense[] } {
  const nextRules = rules.filter(r => r.id !== ruleId);
  const nextExpenses = deletePastExpenses
    ? expenses.filter(e => e.ruleId !== ruleId)
    : expenses;
  return { rules: nextRules, expenses: nextExpenses };
}
