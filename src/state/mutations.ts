import type { Customer } from '../models/customer';
import type { LedgerTransaction } from '../models/transaction';
import type { CategoryBudget, Expense, ExpenseCategory } from '../models/expense';
import {
  DEFAULT_SHOP_ID,
  maxAmountPaisa,
  type BillReminder,
  type CustomerCategoryConfig,
  type Ledger,
  type RecurringExpenseRule,
  type Shop,
} from '../models/ledger';
import { ledgerIndex } from '../utils/balance';
import { validateCustomer } from '../utils/validation';
import { deleteShop as utilDeleteShop } from '../utils/shops';
import { deleteRecurringRule as utilDeleteRecurringRule } from '../utils/recurringExpenses';

export function ensureExactBalances(ledger: Ledger): Ledger {
  ledgerIndex(ledger);
  return ledger;
}
export function saveCustomer(ledger: Ledger, customer: Customer): Ledger {
  if (Object.keys(validateCustomer(customer)).length > 0) throw new Error('Invalid customer');
  const defaultShop = ledger.activeShopId || ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const clean: Customer = {
    id: customer.id,
    name: customer.name.trim(),
    phone: customer.phone.trim(),
    note: customer.note.trim(),
    shopId: customer.shopId || defaultShop,
    ...(customer.category?.trim() ? { category: customer.category.trim() } : {}),
    ...(customer.address?.trim() ? { address: customer.address.trim() } : {}),
    ...(customer.whatsappPhone?.trim() ? { whatsappPhone: customer.whatsappPhone.trim() } : {}),
    ...(customer.creditLimitPaisa !== undefined ? { creditLimitPaisa: customer.creditLimitPaisa } : {}),
    ...(customer.defaultDueDays !== undefined ? { defaultDueDays: customer.defaultDueDays } : {}),
  };
  const exists = ledger.customers.some(c => c.id === clean.id);
  return { ...ledger, customers: exists ? ledger.customers.map(c => c.id === clean.id ? clean : c) : [...ledger.customers, clean] };
}
export function deleteCustomer(ledger: Ledger, id: string): Ledger {
  return { ...ledger, customers: ledger.customers.filter(c => c.id !== id), transactions: ledger.transactions.filter(t => t.customerId !== id) };
}
export function deleteTransaction(ledger: Ledger, id: string): Ledger {
  if (!ledger.transactions.some(t => t.id === id)) throw new Error('Transaction does not exist');
  return ensureExactBalances({ ...ledger, transactions: ledger.transactions.filter(t => t.id !== id) });
}
export function addTransaction(ledger: Ledger, transaction: LedgerTransaction): Ledger {
  if (!ledger.customers.some(c => c.id === transaction.customerId)) throw new Error('Customer no longer exists');
  if (!Number.isInteger(transaction.amountPaisa) || transaction.amountPaisa <= 0 || transaction.amountPaisa > maxAmountPaisa) throw new Error('Invalid amount');
  if (ledger.transactions.some(t => t.id === transaction.id)) throw new Error('Duplicate transaction');
  const customer = ledger.customers.find(c => c.id === transaction.customerId);
  const defaultShop = transaction.shopId || customer?.shopId || ledger.activeShopId || ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const cleanTx: LedgerTransaction = {
    ...transaction,
    shopId: defaultShop,
  };
  return ensureExactBalances({ ...ledger, transactions: [...ledger.transactions, cleanTx] });
}
export function saveExpense(ledger: Ledger, expense: Expense): Ledger {
  if (!Number.isInteger(expense.amountPaisa) || expense.amountPaisa <= 0 || expense.amountPaisa > maxAmountPaisa) throw new Error('Invalid amount');
  const clean: Expense = {
    ...expense,
    note: expense.note.trim(),
    ...(expense.paymentMethod?.trim() ? { paymentMethod: expense.paymentMethod.trim() } : {}),
    ...(expense.ruleId ? { ruleId: expense.ruleId } : {}),
    ...(expense.billId ? { billId: expense.billId } : {}),
  };
  const list = ledger.expenses ?? [];
  const exists = list.some(e => e.id === clean.id);
  return {
    ...ledger,
    expenses: exists ? list.map(e => (e.id === clean.id ? clean : e)) : [...list, clean],
  };
}
export function deleteExpense(ledger: Ledger, id: string): Ledger {
  const list = ledger.expenses ?? [];
  if (!list.some(e => e.id === id)) throw new Error('Expense does not exist');
  return { ...ledger, expenses: list.filter(e => e.id !== id) };
}
export function saveExpenseCategories(ledger: Ledger, categories: ExpenseCategory[]): Ledger {
  return { ...ledger, expenseCategories: categories };
}
export function saveCustomerCategories(ledger: Ledger, categories: CustomerCategoryConfig[]): Ledger {
  return { ...ledger, customerCategories: categories };
}
export function saveBudgets(ledger: Ledger, budgets: CategoryBudget[]): Ledger {
  return { ...ledger, budgets };
}

export function saveShop(ledger: Ledger, shop: Shop): Ledger {
  const shops = ledger.shops ?? [];
  const exists = shops.some(s => s.id === shop.id);
  const nextShops = exists ? shops.map(s => (s.id === shop.id ? shop : s)) : [...shops, shop];
  return {
    ...ledger,
    shops: nextShops,
    activeShopId: ledger.activeShopId || shop.id,
  };
}

export function deleteShop(ledger: Ledger, shopId: string): Ledger {
  return utilDeleteShop(ledger, shopId);
}

export function switchActiveShop(ledger: Ledger, shopId: string): Ledger {
  const shops = ledger.shops ?? [];
  if (!shops.some(s => s.id === shopId)) throw new Error('Shop not found');
  return {
    ...ledger,
    activeShopId: shopId,
  };
}

export function saveRecurringRule(ledger: Ledger, rule: RecurringExpenseRule): Ledger {
  const rules = ledger.recurringRules ?? [];
  const exists = rules.some(r => r.id === rule.id);
  const nextRules = exists ? rules.map(r => (r.id === rule.id ? rule : r)) : [...rules, rule];
  return {
    ...ledger,
    recurringRules: nextRules,
  };
}

export function deleteRecurringRule(
  ledger: Ledger,
  ruleId: string,
  deletePastExpenses: boolean
): Ledger {
  const rules = ledger.recurringRules ?? [];
  const expenses = ledger.expenses ?? [];
  const res = utilDeleteRecurringRule(rules, expenses, ruleId, deletePastExpenses);
  return {
    ...ledger,
    recurringRules: res.rules,
    expenses: res.expenses,
  };
}

export function saveBill(ledger: Ledger, bill: BillReminder): Ledger {
  const bills = ledger.bills ?? [];
  const exists = bills.some(b => b.id === bill.id);
  const nextBills = exists ? bills.map(b => (b.id === bill.id ? bill : b)) : [...bills, bill];
  return {
    ...ledger,
    bills: nextBills,
  };
}

export function deleteBill(ledger: Ledger, billId: string): Ledger {
  const bills = ledger.bills ?? [];
  return {
    ...ledger,
    bills: bills.filter(b => b.id !== billId),
  };
}

export function markBillPaid(
  ledger: Ledger,
  billId: string,
  paymentMethod?: string,
  nowISO: string = new Date().toISOString()
): Ledger {
  const bills = ledger.bills ?? [];
  const targetBill = bills.find(b => b.id === billId);
  if (!targetBill) throw new Error('Bill not found');

  const today = nowISO.slice(0, 10);
  const updatedBill: BillReminder = {
    ...targetBill,
    lastPaidDate: today,
    ...(paymentMethod ? { paymentMethod } : {}),
  };

  let nextLedger: Ledger = {
    ...ledger,
    bills: bills.map(b => (b.id === billId ? updatedBill : b)),
  };

  // Create corresponding expense if amountPaisa is present
  if (targetBill.amountPaisa && targetBill.amountPaisa > 0) {
    const expenseId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `bill_exp_${Date.now()}`;
    const newExpense: Expense = {
      id: expenseId,
      kind: 'expense',
      amountPaisa: targetBill.amountPaisa,
      categoryId: targetBill.categoryId,
      date: today,
      createdAt: nowISO,
      paymentMethod: paymentMethod || targetBill.paymentMethod,
      note: targetBill.title,
      billId: targetBill.id,
    };
    nextLedger = saveExpense(nextLedger, newExpense);
  }

  return nextLedger;
}

