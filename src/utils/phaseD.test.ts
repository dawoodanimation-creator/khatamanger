import { describe, expect, test } from 'vitest';
import type { Ledger } from '../models/ledger';
import { decodeLedger, encodeLedger } from './backup';
import { migrateLedgerToV3 } from './migrationV3';
import {
  createShop,
  deleteShop,
  getActiveShop,
  getShopCustomers,
  getShopTransactions,
  renameShop,
  switchActiveShop,
} from './shops';
import {
  deleteRecurringRule,
  generateMissedRecurringExpenses,
  getNextDate,
  togglePauseRecurringRule,
} from './recurringExpenses';
import { getBillDueStatus, summarizeBills, checkDuplicateBillExpense } from './bills';

describe('Phase D - Multi-business (Shops), Recurring Expenses, and Bill Reminders', () => {
  describe('v1 -> v3 and v2 -> v3 migrations', () => {
    test('v1 backup migrates to v3 with default shop and all data preserved', () => {
      const v1Json = JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        customers: [
          { id: 'c1', name: 'Zubair', phone: '03001234567', note: 'Customer 1' },
          { id: 'c2', name: 'Tariq', phone: '03007654321', note: 'Customer 2' },
        ],
        transactions: [
          {
            id: 't1',
            customerId: 'c1',
            kind: 'credit',
            amountPaisa: 500000,
            date: '2026-01-01T10:00:00.000',
            createdAt: '2026-01-01T10:00:00.000Z',
            note: 'Goods',
          },
        ],
        settings: {
          language: 'ur',
          darkMode: true,
          profile: { shopName: 'Al-Madina Store', phone: '03001112233' },
        },
      });

      const decoded = decodeLedger(v1Json);
      expect(decoded.customers).toHaveLength(2);
      expect(decoded.transactions).toHaveLength(1);
      expect(decoded.shops).toHaveLength(1);
      expect(decoded.shops?.[0].name).toBe('Al-Madina Store');
      expect(decoded.shops?.[0].profile?.phone).toBe('03001112233');
      expect(decoded.activeShopId).toBe(decoded.shops?.[0].id);

      const migrated = migrateLedgerToV3(decoded);
      expect(migrated.customers[0].shopId).toBe(migrated.shops?.[0].id);
      expect(migrated.transactions[0].shopId).toBe(migrated.shops?.[0].id);
      expect(migrated.recurringRules).toEqual([]);
      expect(migrated.bills).toEqual([]);
    });

    test('v2 backup migrates to v3 preserving expenses, categories, budgets, and profile with exact totals', () => {
      const v2Json = JSON.stringify({
        schemaVersion: 2,
        exportedAt: '2026-11-20T00:00:00.000Z',
        customers: [
          {
            id: 'c1',
            name: 'Ali Khan',
            phone: '03123456789',
            note: 'VIP',
            creditLimitPaisa: 2000000,
          },
        ],
        transactions: [
          {
            id: 't1',
            customerId: 'c1',
            kind: 'credit',
            amountPaisa: 1250000,
            date: '2026-11-20T10:00:00.000',
            createdAt: '2026-11-20T10:00:00.000Z',
            note: 'Fan, wiring',
          },
        ],
        settings: {
          language: 'en',
          darkMode: false,
          profile: {
            shopName: 'Imran Electronics',
            ownerName: 'Imran Hussain',
            phone: '03001234567',
          },
        },
        expenses: [
          {
            id: 'e1',
            kind: 'expense',
            amountPaisa: 4832000,
            categoryId: 'bills',
            date: '2026-11-26T00:00:00.000',
            createdAt: '2026-11-26T12:00:00.000Z',
            note: 'LESCO Electricity',
          },
        ],
        expenseCategories: [
          {
            id: 'bills',
            nameEn: 'Bills',
            nameUr: 'بلز',
            kind: 'expense',
            icon: 'zap',
            color: '#F59E0B',
            order: 1,
          },
        ],
        budgets: [{ categoryId: 'bills', limitPaisa: 5000000 }],
      });

      const decoded = decodeLedger(v2Json);
      expect(decoded.customers).toHaveLength(1);
      expect(decoded.transactions).toHaveLength(1);
      expect(decoded.expenses).toHaveLength(1);
      expect(decoded.expenses?.[0].amountPaisa).toBe(4832000);
      expect(decoded.expenseCategories).toHaveLength(1);
      expect(decoded.budgets).toHaveLength(1);
      expect(decoded.shops).toHaveLength(1);
      expect(decoded.shops?.[0].name).toBe('Imran Electronics');
      expect(decoded.shops?.[0].profile?.ownerName).toBe('Imran Hussain');
    });
  });

  describe('Backup round-trip with multiple shops', () => {
    test('ledger with 2 shops round-trips losslessly through encodeLedger and decodeLedger', () => {
      const ledger: Ledger = {
        customers: [
          { id: 'c1', name: 'Customer Shop 1', phone: '03001111111', note: '', shopId: 'shop_1' },
          { id: 'c2', name: 'Customer Shop 2', phone: '03002222222', note: '', shopId: 'shop_2' },
        ],
        transactions: [
          {
            id: 't1',
            customerId: 'c1',
            kind: 'credit',
            amountPaisa: 100000,
            date: '2026-11-01T00:00:00.000',
            createdAt: '2026-11-01T00:00:00.000Z',
            note: 'Credit shop 1',
            shopId: 'shop_1',
          },
          {
            id: 't2',
            customerId: 'c2',
            kind: 'credit',
            amountPaisa: 250000,
            date: '2026-11-02T00:00:00.000',
            createdAt: '2026-11-02T00:00:00.000Z',
            note: 'Credit shop 2',
            shopId: 'shop_2',
          },
        ],
        settings: { language: 'en', darkMode: false },
        shops: [
          {
            id: 'shop_1',
            name: 'Electronics Store',
            profile: { shopName: 'Electronics Store', phone: '03001111111' },
            createdAt: '2026-11-01T00:00:00.000Z',
          },
          {
            id: 'shop_2',
            name: 'Mobile Zone',
            profile: { shopName: 'Mobile Zone', paymentNumber: '03009999999' },
            createdAt: '2026-11-02T00:00:00.000Z',
          },
        ],
        activeShopId: 'shop_2',
        recurringRules: [
          {
            id: 'rec_1',
            title: 'Shop Internet',
            amountPaisa: 350000,
            categoryId: 'bills',
            kind: 'expense',
            frequency: 'monthly',
            startDate: '2026-11-01',
            createdAt: '2026-11-01T00:00:00.000Z',
          },
        ],
        bills: [
          {
            id: 'bill_1',
            title: 'LESCO',
            amountPaisa: 1500000,
            dueDayOrDate: '15',
            repeat: 'monthly',
            categoryId: 'bills',
            createdAt: '2026-11-01T00:00:00.000Z',
          },
        ],
      };

      const json = encodeLedger(ledger);
      const parsed = JSON.parse(json);
      expect(parsed.schemaVersion).toBe(3);

      const decoded = decodeLedger(json);
      expect(decoded.shops).toHaveLength(2);
      expect(decoded.shops?.[0].id).toBe('shop_1');
      expect(decoded.shops?.[1].id).toBe('shop_2');
      expect(decoded.activeShopId).toBe('shop_2');
      expect(decoded.recurringRules).toHaveLength(1);
      expect(decoded.recurringRules?.[0].frequency).toBe('monthly');
      expect(decoded.bills).toHaveLength(1);
      expect(decoded.bills?.[0].dueDayOrDate).toBe('15');
      expect(decoded.customers[0].shopId).toBe('shop_1');
      expect(decoded.customers[1].shopId).toBe('shop_2');
    });
  });

  describe('Shop isolation and management', () => {
    test('getShopCustomers and getShopTransactions keep data completely isolated per shop', () => {
      const ledger: Ledger = {
        customers: [
          { id: 'c1', name: 'Cust 1', phone: '03001111111', note: '', shopId: 'shop_a' },
          { id: 'c2', name: 'Cust 2', phone: '03002222222', note: '', shopId: 'shop_a' },
          { id: 'c3', name: 'Cust 3', phone: '03003333333', note: '', shopId: 'shop_b' },
        ],
        transactions: [
          {
            id: 't1',
            customerId: 'c1',
            kind: 'credit',
            amountPaisa: 1000,
            date: '2026-11-01T00:00:00.000',
            createdAt: '2026-11-01T00:00:00.000Z',
            note: '',
            shopId: 'shop_a',
          },
          {
            id: 't2',
            customerId: 'c3',
            kind: 'credit',
            amountPaisa: 2000,
            date: '2026-11-01T00:00:00.000',
            createdAt: '2026-11-01T00:00:00.000Z',
            note: '',
            shopId: 'shop_b',
          },
        ],
        settings: { language: 'en', darkMode: false },
        shops: [
          { id: 'shop_a', name: 'Shop A', createdAt: '2026-01-01T00:00:00.000Z' },
          { id: 'shop_b', name: 'Shop B', createdAt: '2026-01-01T00:00:00.000Z' },
        ],
        activeShopId: 'shop_a',
      };

      expect(getShopCustomers(ledger, 'shop_a')).toHaveLength(2);
      expect(getShopCustomers(ledger, 'shop_b')).toHaveLength(1);
      expect(getShopCustomers(ledger, 'shop_a').map(c => c.id)).toEqual(['c1', 'c2']);
      expect(getShopCustomers(ledger, 'shop_b')[0].id).toBe('c3');

      expect(getShopTransactions(ledger, 'shop_a')).toHaveLength(1);
      expect(getShopTransactions(ledger, 'shop_b')).toHaveLength(1);

      // Switch active shop
      const switched = switchActiveShop(ledger, 'shop_b');
      expect(getActiveShop(switched).id).toBe('shop_b');
      expect(getShopCustomers(switched)).toHaveLength(1);

      // Rename shop
      const renamed = renameShop(switched, 'shop_b', 'Renamed Shop B');
      expect(renamed.shops?.find(s => s.id === 'shop_b')?.name).toBe('Renamed Shop B');

      // Create new shop
      const { nextLedger, newShop } = createShop(renamed, 'Shop C');
      expect(nextLedger.shops).toHaveLength(3);
      expect(nextLedger.activeShopId).toBe(newShop.id);
      expect(getShopCustomers(nextLedger)).toHaveLength(0);

      // Delete shop B
      const afterDelete = deleteShop(switched, 'shop_b');
      expect(afterDelete.shops).toHaveLength(1);
      expect(afterDelete.shops?.[0].id).toBe('shop_a');
      expect(afterDelete.customers.some(c => c.shopId === 'shop_b')).toBe(false);
      expect(afterDelete.transactions.some(t => t.shopId === 'shop_b')).toBe(false);
    });
  });

  describe('Recurring expense generation and lifecycle', () => {
    test('getNextDate advances daily, weekly, and monthly with month-end clamping', () => {
      expect(getNextDate('2026-11-01', 'daily')).toBe('2026-11-02');
      expect(getNextDate('2026-11-01', 'weekly')).toBe('2026-11-08');
      expect(getNextDate('2026-11-15', 'monthly', 15)).toBe('2026-12-15');
      // Month-end clamping: Jan 31 -> Feb 28 (non-leap) -> Mar 31
      expect(getNextDate('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
    });

    test('generates missed occurrences idempotently without duplicates', () => {
      const rules = [
        {
          id: 'rule_tea',
          title: 'Daily Chai',
          amountPaisa: 20000,
          categoryId: 'tea',
          kind: 'expense' as const,
          frequency: 'daily' as const,
          startDate: '2026-11-25',
          createdAt: '2026-11-25T00:00:00.000Z',
        },
      ];

      // Simulated "now" is 2026-11-28 (should generate Nov 25, 26, 27, 28 = 4 entries)
      const now1 = '2026-11-28T12:00:00.000Z';
      const gen1 = generateMissedRecurringExpenses(rules, [], now1);
      expect(gen1).toHaveLength(4);
      expect(gen1[0].date).toBe('2026-11-25');
      expect(gen1[3].date).toBe('2026-11-28');

      // Second run with existing entries -> exactly 0 duplicates generated
      const gen2 = generateMissedRecurringExpenses(rules, gen1, now1);
      expect(gen2).toHaveLength(0);

      // Advancing time by 2 days (Nov 30) -> generates only Nov 29 and Nov 30 (2 entries)
      const now2 = '2026-11-30T12:00:00.000Z';
      const gen3 = generateMissedRecurringExpenses(rules, gen1, now2);
      expect(gen3).toHaveLength(2);
      expect(gen3[0].date).toBe('2026-11-29');
      expect(gen3[1].date).toBe('2026-11-30');
    });

    test('stops generating at endDate and ignores paused rules', () => {
      const rules = [
        {
          id: 'rule_rent',
          title: 'Rent',
          amountPaisa: 5000000,
          categoryId: 'rent',
          kind: 'expense' as const,
          frequency: 'monthly' as const,
          startDate: '2026-08-01',
          endDate: '2026-10-01',
          createdAt: '2026-08-01T00:00:00.000Z',
        },
        {
          id: 'rule_paused',
          title: 'Paused Gym',
          amountPaisa: 300000,
          categoryId: 'gym',
          kind: 'expense' as const,
          frequency: 'monthly' as const,
          startDate: '2026-08-01',
          paused: true,
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ];

      const now = '2026-11-30T12:00:00.000Z';
      const gen = generateMissedRecurringExpenses(rules, [], now);
      // Rent should generate Aug 1, Sep 1, Oct 1 (stops at endDate, does not generate Nov 1)
      expect(gen.map(g => g.date)).toEqual(['2026-08-01', '2026-09-01', '2026-10-01']);
      // Paused rule should generate nothing
      expect(gen.some(g => g.ruleId === 'rule_paused')).toBe(false);

      // Unpause using togglePauseRecurringRule
      const unpausedRules = togglePauseRecurringRule(rules, 'rule_paused');
      expect(unpausedRules.find(r => r.id === 'rule_paused')?.paused).toBe(false);
    });

    test('deleteRecurringRule can keep or remove past generated expenses', () => {
      const rules = [
        {
          id: 'r1',
          amountPaisa: 100,
          categoryId: 'c',
          kind: 'expense' as const,
          frequency: 'daily' as const,
          startDate: '2026-11-01',
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ];
      const expenses = [
        {
          id: 'e1',
          kind: 'expense' as const,
          amountPaisa: 100,
          categoryId: 'c',
          date: '2026-11-01',
          createdAt: '2026-11-01T00:00:00.000Z',
          note: '',
          ruleId: 'r1',
        },
        {
          id: 'e2',
          kind: 'expense' as const,
          amountPaisa: 500,
          categoryId: 'other',
          date: '2026-11-01',
          createdAt: '2026-11-01T00:00:00.000Z',
          note: '',
        },
      ];

      // Keep past
      const resKeep = deleteRecurringRule(rules, expenses, 'r1', false);
      expect(resKeep.rules).toHaveLength(0);
      expect(resKeep.expenses).toHaveLength(2);

      // Delete past
      const resDelete = deleteRecurringRule(rules, expenses, 'r1', true);
      expect(resDelete.rules).toHaveLength(0);
      expect(resDelete.expenses).toHaveLength(1);
      expect(resDelete.expenses[0].id).toBe('e2');
    });
  });

  describe('Bill reminder status and duplicate checks', () => {
    test('computes overdue, due soon, upcoming, and paid status accurately', () => {
      const today = '2026-11-20T00:00:00.000Z';

      // Overdue bill (due Nov 15)
      const overdueBill = {
        id: 'b1',
        title: 'Electricity',
        dueDayOrDate: '15',
        repeat: 'monthly' as const,
        categoryId: 'bills',
        createdAt: '2026-11-01T00:00:00.000Z',
      };
      const stOverdue = getBillDueStatus(overdueBill, today);
      expect(stOverdue.status).toBe('overdue');
      expect(stOverdue.daysDiff).toBe(5);

      // Due soon bill (due Nov 22, 2 days away)
      const dueSoonBill = {
        id: 'b2',
        title: 'Water',
        dueDayOrDate: '22',
        repeat: 'monthly' as const,
        categoryId: 'bills',
        createdAt: '2026-11-01T00:00:00.000Z',
      };
      const stDueSoon = getBillDueStatus(dueSoonBill, today);
      expect(stDueSoon.status).toBe('due_soon');
      expect(stDueSoon.daysDiff).toBe(2);

      // Upcoming bill (due Nov 28, 8 days away)
      const upcomingBill = {
        id: 'b3',
        title: 'Internet',
        dueDayOrDate: '28',
        repeat: 'monthly' as const,
        categoryId: 'bills',
        createdAt: '2026-11-01T00:00:00.000Z',
      };
      const stUpcoming = getBillDueStatus(upcomingBill, today);
      expect(stUpcoming.status).toBe('upcoming');
      expect(stUpcoming.daysDiff).toBe(8);

      // One-time paid bill
      const paidBill = {
        id: 'b4',
        title: 'License Fee',
        dueDayOrDate: '2026-11-18',
        repeat: 'once' as const,
        categoryId: 'bills',
        lastPaidDate: '2026-11-18',
        createdAt: '2026-11-01T00:00:00.000Z',
      };
      const stPaid = getBillDueStatus(paidBill, today);
      expect(stPaid.status).toBe('paid');

      // Monthly bill paid this month moves next due date to December
      const paidMonthly = {
        id: 'b5',
        title: 'Rent',
        dueDayOrDate: '01',
        repeat: 'monthly' as const,
        categoryId: 'rent',
        lastPaidDate: '2026-11-01',
        createdAt: '2026-10-01T00:00:00.000Z',
      };
      const stPaidMonthly = getBillDueStatus(paidMonthly, today);
      expect(stPaidMonthly.dueDate).toBe('2026-12-01');
      expect(stPaidMonthly.status).toBe('upcoming');

      // summarizeBills counts
      const summary = summarizeBills([overdueBill, dueSoonBill, upcomingBill, paidBill], today);
      expect(summary.overdue).toHaveLength(1);
      expect(summary.dueSoon).toHaveLength(1);
      expect(summary.totalAttentionCount).toBe(2);
    });

    test('checkDuplicateBillExpense spots existing matching expense on same date', () => {
      const bill = {
        id: 'b1',
        title: 'Electricity',
        amountPaisa: 620000,
        dueDayOrDate: '26',
        repeat: 'monthly' as const,
        categoryId: 'bills',
        createdAt: '2026-11-01T00:00:00.000Z',
      };
      const expenses = [
        {
          id: 'e1',
          kind: 'expense' as const,
          amountPaisa: 620000,
          categoryId: 'bills',
          date: '2026-11-26',
          createdAt: '2026-11-26T10:00:00.000Z',
          note: 'Electricity Bill',
        },
      ];

      const match = checkDuplicateBillExpense(expenses, bill, '2026-11-26');
      expect(match).toBeDefined();
      expect(match?.id).toBe('e1');

      const noMatch = checkDuplicateBillExpense(expenses, bill, '2026-11-27');
      expect(noMatch).toBeUndefined();
    });
  });
});
