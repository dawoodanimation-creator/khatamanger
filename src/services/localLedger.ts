import type { Ledger } from '../models/ledger';
import { DEFAULT_SHOP_ID } from '../models/ledger';
import type {
  Account,
  AccountType,
  JournalEntry,
  JournalLine,
  PaymentChannel,
} from '../models/journal';
import { isBalanced } from '../models/journal';
import { taxShareOf } from '../models/sale';

const DEFAULT_ACCOUNT_DEFS: Array<{
  code: string;
  nameEn: string;
  nameUr: string;
  type: AccountType;
}> = [
  { code: '1001', nameEn: 'Cash in Hand', nameUr: 'نقد رقم', type: 'asset' },
  { code: '1010', nameEn: 'JazzCash Wallet', nameUr: 'جاز کیش', type: 'asset' },
  { code: '1020', nameEn: 'EasyPaisa Wallet', nameUr: 'ایزی پیسہ', type: 'asset' },
  { code: '1030', nameEn: 'Bank Account', nameUr: 'بینک اکاؤنٹ', type: 'asset' },
  { code: '1100', nameEn: 'Accounts Receivable (Udhaar)', nameUr: 'وصول طلب کھاتہ', type: 'asset' },
  { code: '1200', nameEn: 'Inventory', nameUr: 'اسٹاک', type: 'asset' },
  { code: '2000', nameEn: 'Accounts Payable', nameUr: 'واجب الادا', type: 'liability' },
  { code: '2100', nameEn: 'Sales Tax Payable', nameUr: 'سیلز ٹیکس واجب الادا', type: 'liability' },
  { code: '3000', nameEn: "Owner's Equity", nameUr: 'سرمایہ', type: 'equity' },
  { code: '4000', nameEn: 'Sales & Revenue', nameUr: 'فروخت اور آمدن', type: 'income' },
  { code: '5000', nameEn: 'Cost of Goods Sold', nameUr: 'لاگتِ فروخت', type: 'expense' },
  { code: '5100', nameEn: 'Operating Expenses', nameUr: 'اخراجات', type: 'expense' },
];

export function seedDefaultAccounts(shopId: string): Account[] {
  return DEFAULT_ACCOUNT_DEFS.map(def => ({
    id: `${shopId}_acc_${def.code}`,
    shopId,
    code: def.code,
    nameEn: def.nameEn,
    nameUr: def.nameUr,
    type: def.type,
    isSystem: true,
    isArchived: false,
  }));
}

function channelToAccountCode(method?: string): string {
  switch ((method ?? '').toLowerCase()) {
    case 'jazzcash':
      return '1010';
    case 'easypaisa':
      return '1020';
    case 'bank':
      return '1030';
    default:
      return '1001';
  }
}

function toPaymentChannel(method?: string): PaymentChannel {
  switch ((method ?? '').toLowerCase()) {
    case 'jazzcash':
      return 'jazzcash';
    case 'easypaisa':
      return 'easypaisa';
    case 'bank':
      return 'bank';
    case 'khata':
    case 'credit':
      return 'credit';
    default:
      return 'cash';
  }
}

/**
 * Converts existing local transactions, sales, and expenses into balanced
 * double-entry journalEntries + journalLines (idempotent by sourceType:sourceId).
 */
export function convertLedgerToJournal(ledger: Ledger): {
  accounts: Account[];
  journalEntries: JournalEntry[];
  journalLines: JournalLine[];
} {
  const shopId = ledger.activeShopId || DEFAULT_SHOP_ID;
  const baseAccounts =
    ledger.accounts && ledger.accounts.length > 0
      ? ledger.accounts
      : seedDefaultAccounts(shopId);
  // ledgers saved before sales tax existed have no tax account yet
  const accounts = baseAccounts.some(a => a.code === '2100')
    ? baseAccounts
    : [...baseAccounts, ...seedDefaultAccounts(shopId).filter(a => a.code === '2100')];

  const accByCode = new Map(accounts.map(a => [a.code, a.id]));
  const getAcc = (code: string) => accByCode.get(code) ?? `${shopId}_acc_${code}`;

  const entries: JournalEntry[] = [];
  const lines: JournalLine[] = [];

  const saleTxIds = new Set(
    (ledger.sales ?? []).map(s => s.transactionId).filter((id): id is string => Boolean(id))
  );

  // 1. Khata transactions (skip Sale-linked ones to prevent double-counting)
  for (const tx of ledger.transactions) {
    // credit-note payments (tx_cn_) are posted by the sale-return entry below, not as cash receipts
    if (saleTxIds.has(tx.id) || tx.id.startsWith('tx_cn_') || tx.amountPaisa <= 0) continue;
    const entryId = `je_tx_${tx.id}`;
    const entryDate = tx.date.slice(0, 10);
    const channel = toPaymentChannel(tx.paymentMethod);
    const cashAcc = getAcc(channelToAccountCode(tx.paymentMethod));
    const arAcc = getAcc('1100');
    const salesAcc = getAcc('4000');

    const txLines: JournalLine[] =
      tx.kind === 'credit'
        ? [
            { id: `${entryId}_1`, entryId, accountId: arAcc, debitPaisa: tx.amountPaisa, creditPaisa: 0 },
            { id: `${entryId}_2`, entryId, accountId: salesAcc, debitPaisa: 0, creditPaisa: tx.amountPaisa },
          ]
        : [
            { id: `${entryId}_1`, entryId, accountId: cashAcc, debitPaisa: tx.amountPaisa, creditPaisa: 0 },
            { id: `${entryId}_2`, entryId, accountId: arAcc, debitPaisa: 0, creditPaisa: tx.amountPaisa },
          ];

    if (!isBalanced(txLines)) continue;
    entries.push({
      id: entryId,
      shopId: tx.shopId || shopId,
      entryDate,
      status: 'posted',
      sourceType: 'khata_tx',
      sourceId: tx.id,
      customerId: tx.customerId,
      paymentMethod: channel,
      memo: tx.note || '',
      createdAt: tx.createdAt,
      updatedAt: tx.createdAt,
    });
    lines.push(...txLines);
  }

  // 2. Sales (single entry with revenue + optional COGS lines)
  for (const sale of ledger.sales ?? []) {
    if (sale.voidedAt || sale.deletedAt || sale.totalPaisa <= 0) continue;
    const entryId = `je_sale_${sale.id}`;
    const saleLines: JournalLine[] = [];
    let idx = 1;

    if (sale.paidPaisa > 0) {
      saleLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc(channelToAccountCode(sale.paymentMethod)),
        debitPaisa: sale.paidPaisa,
        creditPaisa: 0,
      });
    }
    if (sale.khataPaisa > 0) {
      saleLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc('1100'),
        debitPaisa: sale.khataPaisa,
        creditPaisa: 0,
      });
    }
    saleLines.push({
      id: `${entryId}_${idx++}`,
      entryId,
      accountId: getAcc('4000'),
      debitPaisa: 0,
      creditPaisa: sale.totalPaisa - (sale.taxPaisa ?? 0),
    });
    if ((sale.taxPaisa ?? 0) > 0) {
      saleLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc('2100'),
        debitPaisa: 0,
        creditPaisa: sale.taxPaisa as number,
      });
    }

    const cogsPaisa = sale.lines.reduce(
      (sum, l) => sum + (l.unitCostPaisa > 0 ? Math.round(l.qty * l.unitCostPaisa) : 0),
      0
    );
    if (cogsPaisa > 0) {
      saleLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc('5000'),
        debitPaisa: cogsPaisa,
        creditPaisa: 0,
      });
      saleLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc('1200'),
        debitPaisa: 0,
        creditPaisa: cogsPaisa,
      });
    }

    if (!isBalanced(saleLines)) continue;
    entries.push({
      id: entryId,
      shopId: sale.shopId || shopId,
      entryDate: sale.date.slice(0, 10),
      status: 'posted',
      sourceType: 'sale',
      sourceId: sale.id,
      customerId: sale.customerId,
      paymentMethod: toPaymentChannel(sale.paymentMethod),
      memo: sale.note || 'Sale',
      createdAt: sale.createdAt,
      updatedAt: sale.updatedAt,
    });
    lines.push(...saleLines);
  }

  // 3. Expenses & Other Income
  for (const exp of ledger.expenses ?? []) {
    if (exp.amountPaisa <= 0) continue;
    const entryId = `je_exp_${exp.id}`;
    const cashAcc = getAcc(channelToAccountCode(exp.paymentMethod));
    const expLines: JournalLine[] =
      exp.kind === 'income'
        ? [
            { id: `${entryId}_1`, entryId, accountId: cashAcc, debitPaisa: exp.amountPaisa, creditPaisa: 0 },
            { id: `${entryId}_2`, entryId, accountId: getAcc('4000'), debitPaisa: 0, creditPaisa: exp.amountPaisa },
          ]
        : [
            { id: `${entryId}_1`, entryId, accountId: getAcc('5100'), debitPaisa: exp.amountPaisa, creditPaisa: 0 },
            { id: `${entryId}_2`, entryId, accountId: cashAcc, debitPaisa: 0, creditPaisa: exp.amountPaisa },
          ];

    if (!isBalanced(expLines)) continue;
    entries.push({
      id: entryId,
      shopId,
      entryDate: exp.date.slice(0, 10),
      status: 'posted',
      sourceType: 'expense',
      sourceId: exp.id,
      paymentMethod: toPaymentChannel(exp.paymentMethod),
      memo: exp.note || '',
      createdAt: exp.createdAt,
      updatedAt: exp.createdAt,
    });
    lines.push(...expLines);
  }

  // 4. Purchases (Dr Inventory 1200, Cr Cash/Bank + Accounts Payable 2000)
  for (const pur of ledger.purchases ?? []) {
    if (pur.deletedAt || pur.totalPaisa <= 0) continue;
    const entryId = `je_pur_${pur.id}`;
    const purLines: JournalLine[] = [
      { id: `${entryId}_1`, entryId, accountId: getAcc('1200'), debitPaisa: pur.totalPaisa, creditPaisa: 0 },
    ];
    let idx = 2;
    if (pur.paidPaisa > 0) {
      purLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc(channelToAccountCode(pur.paymentMethod)),
        debitPaisa: 0,
        creditPaisa: pur.paidPaisa,
      });
    }
    if (pur.payablePaisa > 0) {
      purLines.push({
        id: `${entryId}_${idx++}`,
        entryId,
        accountId: getAcc('2000'),
        debitPaisa: 0,
        creditPaisa: pur.payablePaisa,
      });
    }
    if (!isBalanced(purLines)) continue;
    entries.push({
      id: entryId,
      shopId: pur.shopId || shopId,
      entryDate: pur.date.slice(0, 10),
      status: 'posted',
      sourceType: 'purchase',
      sourceId: pur.id,
      paymentMethod: toPaymentChannel(pur.paymentMethod),
      memo: pur.supplierName || 'Purchase',
      createdAt: pur.createdAt,
      updatedAt: pur.updatedAt,
    });
    lines.push(...purLines);
  }

  // 5. Supplier Payments (Dr Accounts Payable 2000, Cr Cash 1001)
  for (const sp of ledger.supplierPayments ?? []) {
    if (sp.amountPaisa <= 0) continue;
    const entryId = `je_sp_${sp.id}`;
    const spLines: JournalLine[] = [
      { id: `${entryId}_1`, entryId, accountId: getAcc('2000'), debitPaisa: sp.amountPaisa, creditPaisa: 0 },
      { id: `${entryId}_2`, entryId, accountId: getAcc('1001'), debitPaisa: 0, creditPaisa: sp.amountPaisa },
    ];
    if (!isBalanced(spLines)) continue;
    entries.push({
      id: entryId,
      shopId: sp.shopId || shopId,
      entryDate: sp.date.slice(0, 10),
      status: 'posted',
      sourceType: 'supplier_payment',
      sourceId: sp.id,
      paymentMethod: 'cash',
      memo: sp.supplierName,
      createdAt: sp.createdAt,
      updatedAt: sp.createdAt,
    });
    lines.push(...spLines);
  }

  // 5b. Goods returned to suppliers (Dr Accounts Payable and/or Cash, Cr Inventory 1200)
  const returnIds = new Set((ledger.purchaseReturns ?? []).map(r => r.id));
  for (const r of ledger.purchaseReturns ?? []) {
    if (r.reversedAt || r.totalPaisa <= 0) continue;
    const entryId = `je_pret_${r.id}`;
    const rLines: JournalLine[] = [
      ...(r.appliedToPayablePaisa > 0 ? [{ id: `${entryId}_1`, entryId, accountId: getAcc('2000'), debitPaisa: r.appliedToPayablePaisa, creditPaisa: 0 }] : []),
      ...(r.cashRefundPaisa > 0 ? [{ id: `${entryId}_2`, entryId, accountId: getAcc('1001'), debitPaisa: r.cashRefundPaisa, creditPaisa: 0 }] : []),
      { id: `${entryId}_3`, entryId, accountId: getAcc('1200'), debitPaisa: 0, creditPaisa: r.totalPaisa },
    ];
    if (!isBalanced(rLines)) continue;
    entries.push({
      id: entryId,
      shopId: r.shopId || shopId,
      entryDate: r.date.slice(0, 10),
      status: 'posted',
      sourceType: 'purchase_return',
      sourceId: r.id,
      paymentMethod: 'cash',
      memo: `Return to ${r.supplierName}`,
      createdAt: r.createdAt,
      updatedAt: r.createdAt,
    });
    lines.push(...rLines);
  }

  // 6. Stock Entries & Adjustments (non-sale, non-purchase, non-return movements)
  const prodCostMap = new Map((ledger.products ?? []).map(p => [p.id, p.costPricePaisa]));
  for (const m of ledger.stockMovements ?? []) {
    if (m.reason === 'sale' || m.reason === 'purchase' || m.reason === 'return') continue;
    if (m.refId && (returnIds.has(m.refId) || (m.refId.startsWith('rev_') && returnIds.has(m.refId.slice(4))))) continue; // booked by the supplier-return entry
    const unitCost = prodCostMap.get(m.productId) ?? 0;
    const valPaisa = Math.round(Math.abs(m.qty) * unitCost);
    if (valPaisa <= 0) continue;
    const entryId = `je_sm_${m.id}`;
    const smLines: JournalLine[] =
      m.qty > 0
        ? [
            { id: `${entryId}_1`, entryId, accountId: getAcc('1200'), debitPaisa: valPaisa, creditPaisa: 0 },
            {
              id: `${entryId}_2`,
              entryId,
              accountId: getAcc(m.reason === 'opening' || m.reason === 'found' ? '3000' : '5000'),
              debitPaisa: 0,
              creditPaisa: valPaisa,
            },
          ]
        : [
            { id: `${entryId}_1`, entryId, accountId: getAcc('5000'), debitPaisa: valPaisa, creditPaisa: 0 },
            { id: `${entryId}_2`, entryId, accountId: getAcc('1200'), debitPaisa: 0, creditPaisa: valPaisa },
          ];
    if (!isBalanced(smLines)) continue;
    entries.push({
      id: entryId,
      shopId: m.shopId || shopId,
      entryDate: m.date.slice(0, 10),
      status: 'posted',
      sourceType: 'stock_adjustment',
      sourceId: m.id,
      paymentMethod: 'cash',
      memo: m.note || m.reason,
      createdAt: m.createdAt,
      updatedAt: m.createdAt,
    });
    lines.push(...smLines);
  }

  // 7. Sale Returns (Dr Sales Revenue 4000, Cr Cash 1001 or Udhaar 1100; optional restock)
  for (const sale of ledger.sales ?? []) {
    if (sale.deletedAt || sale.voidedAt || !sale.returnedAt || (sale.returns ?? []).length > 0) continue;
    const retAmount = sale.returnAmountPaisa ?? sale.totalPaisa;
    if (retAmount <= 0) continue;
    const entryId = `je_ret_${sale.id}`;
    const refundAcc = sale.returnRefundMethod === 'khata' ? getAcc('1100') : getAcc('1001');
    // the unpaid (khata) part of the bill is cancelled against the customer's receivable; only the paid part is refunded
    const owedBack = sale.customerId ? Math.min(retAmount, sale.khataPaisa ?? 0) : 0;
    const retTax = taxShareOf(sale, retAmount);
    const retLines: JournalLine[] = [
      { id: `${entryId}_1`, entryId, accountId: getAcc('4000'), debitPaisa: retAmount - retTax, creditPaisa: 0 },
      ...(retTax > 0 ? [{ id: `${entryId}_1t`, entryId, accountId: getAcc('2100'), debitPaisa: retTax, creditPaisa: 0 }] : []),
      ...(owedBack > 0
        ? [{ id: `${entryId}_2a`, entryId, accountId: getAcc('1100'), debitPaisa: 0, creditPaisa: owedBack }]
        : []),
      ...(retAmount - owedBack > 0
        ? [{ id: `${entryId}_2`, entryId, accountId: refundAcc, debitPaisa: 0, creditPaisa: retAmount - owedBack }]
        : []),
    ];
    if (sale.returnRestock) {
      const cogsPaisa = sale.lines.reduce(
        (sum, l) => sum + Math.round(l.qty * (l.unitCostPaisa || 0)),
        0
      );
      if (cogsPaisa > 0) {
        retLines.push(
          { id: `${entryId}_3`, entryId, accountId: getAcc('1200'), debitPaisa: cogsPaisa, creditPaisa: 0 },
          { id: `${entryId}_4`, entryId, accountId: getAcc('5000'), debitPaisa: 0, creditPaisa: cogsPaisa }
        );
      }
    }
    if (!isBalanced(retLines)) continue;
    entries.push({
      id: entryId,
      shopId: sale.shopId || shopId,
      entryDate: sale.returnedAt.slice(0, 10),
      status: 'posted',
      sourceType: 'sale_return',
      sourceId: sale.id,
      customerId: sale.customerId,
      paymentMethod: sale.returnRefundMethod === 'khata' ? 'credit' : 'cash',
      memo: sale.returnCreditNoteNumber || sale.returnReason || 'Sale Return',
      createdAt: sale.returnedAt,
      updatedAt: sale.returnedAt,
    });
    lines.push(...retLines);
  }

  // 7b. Item returns (each return record is its own entry)
  for (const sale of ledger.sales ?? []) {
    if (sale.deletedAt || sale.voidedAt) continue;
    for (const rec of sale.returns ?? []) {
      if (rec.amountPaisa <= 0) continue;
      const entryId = `je_sret_${sale.id}_${rec.id}`;
      const refundAcc = rec.refundMethod === 'khata' ? getAcc('1100') : getAcc('1001');
      const paid = rec.amountPaisa - rec.khataCancelledPaisa;
      const recTax = Math.min(rec.taxPaisa ?? 0, rec.amountPaisa);
      const rLines: JournalLine[] = [
        { id: `${entryId}_1`, entryId, accountId: getAcc('4000'), debitPaisa: rec.amountPaisa - recTax, creditPaisa: 0 },
        ...(recTax > 0 ? [{ id: `${entryId}_1t`, entryId, accountId: getAcc('2100'), debitPaisa: recTax, creditPaisa: 0 }] : []),
        ...(rec.khataCancelledPaisa > 0 ? [{ id: `${entryId}_2a`, entryId, accountId: getAcc('1100'), debitPaisa: 0, creditPaisa: rec.khataCancelledPaisa }] : []),
        ...(paid > 0 ? [{ id: `${entryId}_2`, entryId, accountId: refundAcc, debitPaisa: 0, creditPaisa: paid }] : []),
      ];
      if (rec.restock) {
        const cogs = rec.lines.reduce((s, l) => s + Math.round(l.qty * (l.unitCostPaisa || 0)), 0);
        if (cogs > 0) {
          rLines.push(
            { id: `${entryId}_3`, entryId, accountId: getAcc('1200'), debitPaisa: cogs, creditPaisa: 0 },
            { id: `${entryId}_4`, entryId, accountId: getAcc('5000'), debitPaisa: 0, creditPaisa: cogs }
          );
        }
      }
      if (!isBalanced(rLines)) continue;
      entries.push({
        id: entryId,
        shopId: sale.shopId || shopId,
        entryDate: rec.date,
        status: 'posted',
        sourceType: 'sale_return',
        sourceId: `${sale.id}:${rec.id}`,
        customerId: sale.customerId,
        paymentMethod: rec.refundMethod === 'khata' ? 'credit' : 'cash',
        memo: rec.creditNoteNumber,
        createdAt: rec.createdAt,
        updatedAt: rec.createdAt,
      });
      lines.push(...rLines);
    }
  }

  return { accounts, journalEntries: entries, journalLines: lines };
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  nameEn: string;
  nameUr: string;
  type: AccountType;
  totalDebitPaisa: number;
  totalCreditPaisa: number;
}

export function computeTrialBalance(
  accounts: Account[],
  entries: JournalEntry[],
  lines: JournalLine[],
  fromDate = '1970-01-01',
  toDate = '9999-12-31'
): TrialBalanceRow[] {
  const validEntryIds = new Set(
    entries
      .filter(
        e =>
          e.status === 'posted' &&
          !e.deletedAt &&
          e.entryDate >= fromDate &&
          e.entryDate <= toDate
      )
      .map(e => e.id)
  );

  const totals = new Map<string, { dr: number; cr: number }>();
  for (const l of lines) {
    if (!validEntryIds.has(l.entryId)) continue;
    const prev = totals.get(l.accountId) ?? { dr: 0, cr: 0 };
    prev.dr += l.debitPaisa;
    prev.cr += l.creditPaisa;
    totals.set(l.accountId, prev);
  }

  return accounts
    .map(a => {
      const t = totals.get(a.id) ?? { dr: 0, cr: 0 };
      return {
        accountId: a.id,
        code: a.code,
        nameEn: a.nameEn,
        nameUr: a.nameUr,
        type: a.type,
        totalDebitPaisa: t.dr,
        totalCreditPaisa: t.cr,
      };
    })
    .filter(r => r.totalDebitPaisa > 0 || r.totalCreditPaisa > 0)
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function computeProfitAndLoss(
  accounts: Account[],
  entries: JournalEntry[],
  lines: JournalLine[],
  fromDate = '1970-01-01',
  toDate = '9999-12-31'
) {
  const tb = computeTrialBalance(accounts, entries, lines, fromDate, toDate);
  const incomeRows = tb
    .filter(r => r.type === 'income')
    .map(r => ({ ...r, netPaisa: r.totalCreditPaisa - r.totalDebitPaisa }));
  const expenseRows = tb
    .filter(r => r.type === 'expense')
    .map(r => ({ ...r, netPaisa: r.totalDebitPaisa - r.totalCreditPaisa }));

  const totalIncomePaisa = incomeRows.reduce((s, r) => s + r.netPaisa, 0);
  const totalExpensePaisa = expenseRows.reduce((s, r) => s + r.netPaisa, 0);
  return {
    incomeRows,
    expenseRows,
    totalIncomePaisa,
    totalExpensePaisa,
    netProfitPaisa: totalIncomePaisa - totalExpensePaisa,
  };
}

export function computeBalanceSheet(
  accounts: Account[],
  entries: JournalEntry[],
  lines: JournalLine[],
  asOfDate = '9999-12-31'
) {
  const tb = computeTrialBalance(accounts, entries, lines, '1970-01-01', asOfDate);
  const pnl = computeProfitAndLoss(accounts, entries, lines, '1970-01-01', asOfDate);

  const assetRows = tb
    .filter(r => r.type === 'asset')
    .map(r => ({ ...r, balancePaisa: r.totalDebitPaisa - r.totalCreditPaisa }));
  const liabilityRows = tb
    .filter(r => r.type === 'liability')
    .map(r => ({ ...r, balancePaisa: r.totalCreditPaisa - r.totalDebitPaisa }));
  const equityRows = tb
    .filter(r => r.type === 'equity')
    .map(r => ({ ...r, balancePaisa: r.totalCreditPaisa - r.totalDebitPaisa }));

  const totalAssetsPaisa = assetRows.reduce((s, r) => s + r.balancePaisa, 0);
  const totalLiabilitiesPaisa = liabilityRows.reduce((s, r) => s + r.balancePaisa, 0);
  const totalEquityPaisa = equityRows.reduce((s, r) => s + r.balancePaisa, 0) + pnl.netProfitPaisa;

  return {
    assetRows,
    liabilityRows,
    equityRows,
    netProfitPaisa: pnl.netProfitPaisa,
    totalAssetsPaisa,
    totalLiabilitiesPaisa,
    totalEquityPaisa,
  };
}
