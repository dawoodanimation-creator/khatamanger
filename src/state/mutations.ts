import type { Customer } from '../models/customer';
import type { LedgerTransaction } from '../models/transaction';
import type { CategoryBudget, Expense, ExpenseCategory } from '../models/expense';
import type { Product } from '../models/product';
import type { Stocktake } from '../models/stocktake';
import type { PurchaseReturn } from '../models/purchaseReturn';
import { supplierPayable } from '../utils/supplierPayable';
import type { StockMovement } from '../models/stockMovement';
import { nextInvoiceNumber } from '../utils/invoiceNumber';
import { computeSaleLineTotal, computeTax, returnableQty, saleReturnedPaisa, saleReturnedTaxPaisa, taxShareOf, type Sale, type SaleLine, type SalePaymentMethod, type SaleReturnRecord } from '../models/sale';
import type { Purchase, PurchaseLine, PurchasePaymentMethod, SupplierPayment } from '../models/purchase';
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
import {
  createSaleMovements,
  createOpeningMovement,
  createStockMovement,
  syncProductsStock,
} from '../utils/stock';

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
  const txIdsToDelete = new Set(ledger.transactions.filter(t => t.customerId === id).map(t => t.id));
  const remainingMovements = (ledger.stockMovements ?? []).filter(
    m => !m.refId || !txIdsToDelete.has(m.refId)
  );
  const updatedProducts = syncProductsStock(ledger.products ?? [], remainingMovements);

  return {
    ...ledger,
    customers: ledger.customers.filter(c => c.id !== id),
    transactions: ledger.transactions.filter(t => t.customerId !== id),
    products: updatedProducts,
    stockMovements: remainingMovements,
  };
}
export function deleteTransaction(ledger: Ledger, id: string): Ledger {
  if (!ledger.transactions.some(t => t.id === id)) throw new Error('Transaction does not exist');
  const remainingMovements = (ledger.stockMovements ?? []).filter(m => m.refId !== id);
  const updatedProducts = syncProductsStock(ledger.products ?? [], remainingMovements);

  return ensureExactBalances({
    ...ledger,
    transactions: ledger.transactions.filter(t => t.id !== id),
    products: updatedProducts,
    stockMovements: remainingMovements,
  });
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

  let nextMovements = ledger.stockMovements ?? [];
  if (cleanTx.items && cleanTx.items.length > 0) {
    const saleMovements = createSaleMovements(cleanTx.id, defaultShop, cleanTx.items, cleanTx.date);
    nextMovements = [...nextMovements, ...saleMovements];
  }

  const updatedProducts = syncProductsStock(ledger.products ?? [], nextMovements);

  return ensureExactBalances({
    ...ledger,
    transactions: [...ledger.transactions, cleanTx],
    products: updatedProducts,
    stockMovements: nextMovements,
  });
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

export function saveProduct(ledger: Ledger, product: Product, initialStock?: number): Ledger {
  if (!product.name.trim()) throw new Error('Product name is required');
  const shopId = product.shopId || ledger.activeShopId || ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;

  // Validate barcode uniqueness within shop
  if (product.barcode?.trim()) {
    const existingWithBarcode = (ledger.products ?? []).find(
      p => p.id !== product.id && p.shopId === shopId && p.barcode === product.barcode?.trim()
    );
    if (existingWithBarcode) {
      throw new Error('Barcode already exists for another product in this shop');
    }
  }

  const now = new Date().toISOString();
  const products = ledger.products ?? [];
  let movements = ledger.stockMovements ?? [];
  const exists = products.some(p => p.id === product.id);

  const cleanProduct: Product = {
    ...product,
    shopId,
    name: product.name.trim(),
    barcode: product.barcode?.trim() || undefined,
    sku: product.sku?.trim() || undefined,
    category: product.category?.trim() || undefined,
    note: product.note?.trim() || undefined,
    costPricePaisa: Math.max(0, product.costPricePaisa || 0),
    salePricePaisa: Math.max(0, product.salePricePaisa || 0),
    lowStockLevel: Math.max(0, product.lowStockLevel ?? 5),
    stockQty: exists ? product.stockQty : initialStock || 0,
    createdAt: exists ? product.createdAt : now,
    updatedAt: now,
  };

  if (!exists && initialStock && initialStock !== 0) {
    const opMovement = createOpeningMovement(cleanProduct.id, shopId, initialStock, now.slice(0, 10));
    movements = [...movements, opMovement];
  }

  const nextProducts = exists
    ? products.map(p => (p.id === cleanProduct.id ? cleanProduct : p))
    : [...products, cleanProduct];

  const syncedProducts = syncProductsStock(nextProducts, movements);

  return {
    ...ledger,
    products: syncedProducts,
    stockMovements: movements,
  };
}

export function deleteProduct(ledger: Ledger, productId: string): Ledger {
  const products = ledger.products ?? [];
  if (!products.some(p => p.id === productId)) throw new Error('Product does not exist');

  const nextProducts = products.filter(p => p.id !== productId);
  const nextMovements = (ledger.stockMovements ?? []).filter(m => m.productId !== productId);

  return {
    ...ledger,
    products: nextProducts,
    stockMovements: nextMovements,
  };
}

export function adjustStock(
  ledger: Ledger,
  adjustment: Omit<StockMovement, 'id' | 'createdAt'>
): Ledger {
  const products = ledger.products ?? [];
  const product = products.find(p => p.id === adjustment.productId);
  if (!product) throw new Error('Product does not exist');

  const movement = createStockMovement(
    adjustment.productId,
    adjustment.shopId || product.shopId || ledger.activeShopId || DEFAULT_SHOP_ID,
    adjustment.qty,
    adjustment.reason,
    adjustment.refId,
    adjustment.note,
    adjustment.date
  );

  const nextMovements = [...(ledger.stockMovements ?? []), movement];
  const updatedProducts = syncProductsStock(products, nextMovements);

  return {
    ...ledger,
    products: updatedProducts,
    stockMovements: nextMovements,
  };
}

export function importProducts(
  ledger: Ledger,
  imported: {
    product: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'stockQty'>;
    initialStock: number;
    existingId?: string;
  }[]
): Ledger {
  let cur = ledger;
  for (const item of imported) {
    if (item.existingId) {
      const existing = (cur.products ?? []).find(p => p.id === item.existingId);
      if (existing) {
        cur = saveProduct(cur, {
          ...existing,
          ...item.product,
          id: existing.id,
          createdAt: existing.createdAt,
          updatedAt: new Date().toISOString(),
          stockQty: existing.stockQty,
        });
      }
    } else {
      const newId = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      cur = saveProduct(
        cur,
        {
          ...item.product,
          id: newId,
          stockQty: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        item.initialStock
      );
    }
  }
  return cur;
}

export interface CompleteSaleInput {
  id?: string;
  shopId?: string;
  date?: string;
  lines: Array<{
    id?: string;
    productId?: string;
    name: string;
    unit?: string;
    qty: number;
    unitPricePaisa: number;
    unitCostPaisa?: number;
    discountPaisa?: number;
  }>;
  discountPaisa?: number;
  paidPaisa?: number;
  paymentMethod: SalePaymentMethod;
  customerId?: string;
  note?: string;
}

export function completeSale(ledger: Ledger, input: CompleteSaleInput): Ledger {
  if (!input.lines || input.lines.length === 0) {
    throw new Error('Sale must have at least one line item');
  }
  const shopId =
    input.shopId || ledger.activeShopId || ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const now = new Date().toISOString();
  const saleDate = input.date || now.slice(0, 10);
  const saleId =
    input.id || `sale_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  // Same sale id twice (double tap, retry after a slow save) must never bill and deduct stock twice.
  if (input.id && (ledger.sales ?? []).some(s => s.id === input.id)) return ledger;

  const productMap = new Map((ledger.products ?? []).map(p => [p.id, p]));
  const normalizedLines: SaleLine[] = input.lines.map((l, idx) => {
    const prod = l.productId ? productMap.get(l.productId) : undefined;
    const qty = Number.isFinite(l.qty) && l.qty > 0 ? l.qty : 1;
    const unitPricePaisa = Math.max(0, Math.round(l.unitPricePaisa));
    const unitCostPaisa = Math.max(
      0,
      Math.round(l.unitCostPaisa ?? prod?.costPricePaisa ?? 0)
    );
    const discountPaisa = Math.max(0, Math.round(l.discountPaisa ?? 0));
    const lineTotalPaisa = computeSaleLineTotal(qty, unitPricePaisa, discountPaisa);
    return {
      id: l.id || `sl_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      ...(l.productId ? { productId: l.productId } : {}),
      name: l.name.trim() || prod?.name || 'Item',
      ...(l.unit || prod?.unit ? { unit: l.unit || prod?.unit } : {}),
      qty,
      unitPricePaisa,
      unitCostPaisa,
      discountPaisa,
      lineTotalPaisa,
    };
  });

  const subtotalPaisa = normalizedLines.reduce((acc, l) => acc + l.lineTotalPaisa, 0);
  const overallDiscount = Math.max(0, Math.round(input.discountPaisa ?? 0));
  const netPaisa = Math.max(0, subtotalPaisa - overallDiscount);
  const taxCfg = ledger.settings.tax;
  const taxOn = !!taxCfg?.enabled && taxCfg.ratePct > 0;
  const { totalPaisa, taxPaisa } = taxOn
    ? computeTax(netPaisa, taxCfg.ratePct, taxCfg.mode)
    : { totalPaisa: netPaisa, taxPaisa: 0 };
  if (totalPaisa > maxAmountPaisa) throw new Error('Invalid amount');

  let paidPaisa = totalPaisa;
  let khataPaisa = 0;

  if (input.paymentMethod === 'khata') {
    if (!input.customerId) throw new Error('Customer is required for khata sale');
    paidPaisa = 0;
    khataPaisa = totalPaisa;
  } else if (input.paymentMethod === 'partial') {
    if (!input.customerId) throw new Error('Customer is required for partial sale');
    paidPaisa = Math.max(0, Math.min(totalPaisa, Math.round(input.paidPaisa ?? 0)));
    khataPaisa = totalPaisa - paidPaisa;
  }

  let nextTransactions = ledger.transactions;
  let transactionId: string | undefined;

  if (khataPaisa > 0 && input.customerId) {
    if (!ledger.customers.some(c => c.id === input.customerId)) {
      throw new Error('Customer no longer exists');
    }
    transactionId = `tx_sale_${saleId}`;
    const creditTx: LedgerTransaction = {
      id: transactionId,
      customerId: input.customerId,
      shopId,
      kind: 'credit',
      amountPaisa: khataPaisa,
      date: saleDate,
      createdAt: now,
      note: input.note?.trim() || (paidPaisa > 0 ? `Sale (partial, paid Rs ${(paidPaisa / 100).toFixed(0)})` : 'POS Sale'),
      items: normalizedLines.map(l => ({
        id: l.id,
        name: l.name,
        qty: l.qty,
        pricePaisa: l.unitPricePaisa,
        ...(l.unit ? { unit: l.unit } : {}),
      })),
    };
    nextTransactions = [...nextTransactions, creditTx];
  }

  const saleMovements: StockMovement[] = normalizedLines
    .filter(l => Boolean(l.productId))
    .map((l, idx) => ({
      id: `sm_sale_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      productId: l.productId as string,
      shopId,
      qty: -Math.abs(l.qty),
      reason: 'sale',
      refId: saleId,
      date: saleDate,
      createdAt: now,
    }));

  const nextMovements = [...(ledger.stockMovements ?? []), ...saleMovements];
  const updatedProducts = syncProductsStock(ledger.products ?? [], nextMovements);

  const saleRecord: Sale = {
    id: saleId,
    invoiceNumber: nextInvoiceNumber(ledger.sales ?? [], shopId, saleDate),
    shopId,
    date: saleDate,
    createdAt: now,
    updatedAt: now,
    lines: normalizedLines,
    subtotalPaisa,
    discountPaisa: overallDiscount,
    totalPaisa,
    ...(taxPaisa > 0 ? { taxPaisa, taxRatePct: taxCfg!.ratePct, taxMode: taxCfg!.mode } : {}),
    paidPaisa,
    khataPaisa,
    paymentMethod: input.paymentMethod,
    ...(input.customerId ? { customerId: input.customerId } : {}),
    ...(transactionId ? { transactionId } : {}),
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };

  return ensureExactBalances({
    ...ledger,
    transactions: nextTransactions,
    products: updatedProducts,
    stockMovements: nextMovements,
    sales: [...(ledger.sales ?? []), saleRecord],
  });
}

export function voidSale(ledger: Ledger, saleId: string, voidReason?: string): Ledger {
  const sales = ledger.sales ?? [];
  const target = sales.find(s => s.id === saleId);
  if (!target) throw new Error('Sale does not exist');
  if (target.voidedAt) return ledger;
  // A returned sale already put its stock back and credited the customer; voiding it too would do both twice.
  if (target.returnedAt || (target.returns ?? []).length > 0) throw new Error('A returned sale cannot be voided');

  const now = new Date().toISOString();
  const nextSales = sales.map(s =>
    s.id === saleId
      ? {
          ...s,
          voidedAt: now,
          updatedAt: now,
          ...(voidReason?.trim() ? { voidReason: voidReason.trim() } : {}),
        }
      : s
  );

  // Reverse stock movements via compensating return movements (keeps full audit trail)
  const saleMoves = (ledger.stockMovements ?? []).filter(
    m => m.refId === saleId && m.reason === 'sale'
  );
  const reversals: StockMovement[] = saleMoves.map((m, idx) => ({
    id: `sm_void_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
    productId: m.productId,
    shopId: m.shopId,
    qty: Math.abs(m.qty),
    reason: 'return',
    refId: saleId,
    note: 'Void sale',
    date: now.slice(0, 10),
    createdAt: now,
  }));

  const nextMovements = [...(ledger.stockMovements ?? []), ...reversals];
  const updatedProducts = syncProductsStock(ledger.products ?? [], nextMovements);

  // Reverse linked khata transaction if present
  const nextTransactions = target.transactionId
    ? ledger.transactions.filter(t => t.id !== target.transactionId)
    : ledger.transactions;

  return ensureExactBalances({
    ...ledger,
    transactions: nextTransactions,
    products: updatedProducts,
    stockMovements: nextMovements,
    sales: nextSales,
  });
}

export interface ReturnSaleItemsInput {
  saleId: string;
  returnId?: string;
  reason?: string;
  restock: boolean;
  refundMethod: 'cash' | 'khata';
  lines: Array<{ lineId: string; qty: number }>;
}

/**
 * Takes back some items of a sale. Money is worked out proportionally (line price after its discount and
 * its share of the bill discount). Khata still owed is cancelled first; the rest is cash back or store credit.
 * When every item has come back the sale becomes a fully returned sale.
 */
export function returnSaleItems(ledger: Ledger, input: ReturnSaleItemsInput): Ledger {
  const sales = ledger.sales ?? [];
  const target = sales.find(s => s.id === input.saleId);
  if (!target) throw new Error('Sale does not exist');
  if (target.voidedAt || target.returnedAt) throw new Error('This sale is already voided or fully returned');
  const returnId = input.returnId || `sr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if ((target.returns ?? []).some(r => r.id === returnId)) return ledger;

  const picked = input.lines.filter(l => l.qty > 0);
  if (!picked.length) throw new Error('Choose at least one item to return');
  const now = new Date().toISOString();
  const alreadyPaisa = saleReturnedPaisa(target);
  const retLines: SaleReturnRecord['lines'] = [];
  let amountPaisa = 0;
  for (const p of picked) {
    const line = target.lines.find(l => l.id === p.lineId);
    if (!line) throw new Error('Item is not part of this sale');
    const left = returnableQty(target, p.lineId);
    if (!Number.isFinite(p.qty) || p.qty > left + 1e-9) throw new Error(`Only ${left} of ${line.name} can still be returned`);
    const share = line.qty > 0 ? p.qty / line.qty : 0;
    const lineAmount = Math.round(line.lineTotalPaisa * share);
    const afterBillDiscount = target.subtotalPaisa > 0 ? Math.round((lineAmount * target.totalPaisa) / target.subtotalPaisa) : lineAmount;
    amountPaisa += afterBillDiscount;
    retLines.push({ lineId: line.id, productId: line.productId, name: line.name, qty: p.qty, unitCostPaisa: line.unitCostPaisa || 0, amountPaisa: afterBillDiscount });
  }
  // never hand back more than the bill was worth (rounding on the last items)
  amountPaisa = Math.min(amountPaisa, target.totalPaisa - alreadyPaisa);
  const fullyReturned = target.lines.every(l => {
    const left = returnableQty(target, l.id) - (picked.find(p => p.lineId === l.id)?.qty ?? 0);
    return left < 1e-9;
  });
  if (fullyReturned) amountPaisa = target.totalPaisa - alreadyPaisa; // settle rounding exactly

  // tax inside the returned amount; the last return takes whatever tax is left so the bill's tax adds up exactly
  const returnTaxPaisa = fullyReturned
    ? Math.max(0, (target.taxPaisa ?? 0) - saleReturnedTaxPaisa(target))
    : Math.min(taxShareOf(target, amountPaisa), Math.max(0, (target.taxPaisa ?? 0) - saleReturnedTaxPaisa(target)));
  const cnNumber = `CN-${target.invoiceNumber || target.id.slice(-6)}-${(target.returns?.length ?? 0) + 1}`;
  const khataLeft = Math.max(0, target.khataPaisa - (target.returns ?? []).reduce((s, r) => s + r.khataCancelledPaisa, 0));
  const hasCustomer = !!target.customerId && ledger.customers.some(c => c.id === target.customerId);
  const khataCancelledPaisa = hasCustomer ? Math.min(amountPaisa, khataLeft) : 0;
  const paidBack = amountPaisa - khataCancelledPaisa;

  const record: SaleReturnRecord = {
    id: returnId,
    date: now.slice(0, 10),
    createdAt: now,
    creditNoteNumber: cnNumber,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    restock: input.restock,
    refundMethod: input.refundMethod,
    amountPaisa,
    ...(returnTaxPaisa > 0 ? { taxPaisa: returnTaxPaisa } : {}),
    khataCancelledPaisa,
    lines: retLines,
  };

  let nextMovements = ledger.stockMovements ?? [];
  let updatedProducts = ledger.products ?? [];
  if (input.restock) {
    const moves: StockMovement[] = retLines
      .filter(l => l.productId)
      .map((l, idx) => ({
        id: `sm_${returnId}_${idx}`,
        productId: l.productId as string,
        shopId: target.shopId,
        qty: l.qty,
        reason: 'return',
        refId: input.saleId,
        note: `${cnNumber}${input.reason?.trim() ? `: ${input.reason.trim()}` : ''}`,
        date: now.slice(0, 10),
        createdAt: now,
      }));
    nextMovements = [...nextMovements, ...moves];
    updatedProducts = syncProductsStock(updatedProducts, nextMovements);
  }

  let nextTransactions = ledger.transactions;
  if (hasCustomer) {
    const notes = [
      { amount: khataCancelledPaisa, label: cnNumber },
      ...(input.refundMethod === 'khata' ? [{ amount: paidBack, label: `${cnNumber} (store credit)` }] : []),
    ].filter(c => c.amount > 0);
    notes.forEach((c, i) => {
      nextTransactions = [
        ...nextTransactions,
        {
          id: `tx_cn_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          customerId: target.customerId as string,
          kind: 'payment',
          amountPaisa: c.amount,
          date: now.slice(0, 10),
          note: `${c.label}${input.reason?.trim() ? ` - ${input.reason.trim()}` : ''}`,
          createdAt: now,
        },
      ];
    });
  }

  const nextSales = sales.map(s => {
    if (s.id !== input.saleId) return s;
    const returns = [...(s.returns ?? []), record];
    return {
      ...s,
      returns,
      updatedAt: now,
      ...(fullyReturned
        ? {
            returnedAt: now,
            returnRestock: input.restock,
            returnRefundMethod: input.refundMethod,
            returnCreditNoteNumber: cnNumber,
            returnAmountPaisa: s.totalPaisa,
            ...(input.reason?.trim() ? { returnReason: input.reason.trim() } : {}),
          }
        : {}),
    };
  });

  return ensureExactBalances({ ...ledger, transactions: nextTransactions, products: updatedProducts, stockMovements: nextMovements, sales: nextSales });
}

export interface ReturnSaleInput {
  saleId: string;
  reason?: string;
  restock: boolean;
  refundMethod: 'cash' | 'khata';
}

export function returnSale(ledger: Ledger, input: ReturnSaleInput): Ledger {
  const sales = ledger.sales ?? [];
  const target = sales.find(s => s.id === input.saleId);
  if (!target) throw new Error('Sale does not exist');
  if (target.voidedAt || target.returnedAt) return ledger;
  if ((target.returns ?? []).length > 0) throw new Error('Part of this sale was already returned; return the remaining items instead');

  const now = new Date().toISOString();
  const cnNumber = `CN-${target.invoiceNumber || target.id.slice(-6)}`;
  const returnAmountPaisa = target.totalPaisa;

  const nextSales = sales.map(s =>
    s.id === input.saleId
      ? {
          ...s,
          returnedAt: now,
          updatedAt: now,
          returnRestock: input.restock,
          returnRefundMethod: input.refundMethod,
          returnCreditNoteNumber: cnNumber,
          returnAmountPaisa,
          ...(input.reason?.trim() ? { returnReason: input.reason.trim() } : {}),
        }
      : s
  );

  let nextMovements = ledger.stockMovements ?? [];
  let updatedProducts = ledger.products ?? [];
  if (input.restock) {
    const saleMoves = nextMovements.filter(
      m => m.refId === input.saleId && m.reason === 'sale'
    );
    const restockMoves: StockMovement[] = saleMoves.map((m, idx) => ({
      id: `sm_ret_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      productId: m.productId,
      shopId: m.shopId,
      qty: Math.abs(m.qty),
      reason: 'return',
      refId: input.saleId,
      note: `${cnNumber}${input.reason?.trim() ? `: ${input.reason.trim()}` : ''}`,
      date: now.slice(0, 10),
      createdAt: now,
    }));
    nextMovements = [...nextMovements, ...restockMoves];
    updatedProducts = syncProductsStock(updatedProducts, nextMovements);
  }

  let nextTransactions = ledger.transactions;
  // The part of the bill still owed on khata is always cancelled (the customer must not pay for goods
  // they returned). The part already paid is handed back in cash, or kept as store credit if chosen.
  if (target.customerId && ledger.customers.some(c => c.id === target.customerId)) {
    const owedBack = Math.min(returnAmountPaisa, target.khataPaisa);
    const paidBack = returnAmountPaisa - owedBack;
    const creditNotes = [
      { amount: owedBack, label: cnNumber },
      ...(input.refundMethod === 'khata' ? [{ amount: paidBack, label: `${cnNumber} (store credit)` }] : []),
    ].filter(c => c.amount > 0);
    creditNotes.forEach((c, i) => {
      nextTransactions = [
        ...nextTransactions,
        {
          id: `tx_cn_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
          customerId: target.customerId as string,
          kind: 'payment',
          amountPaisa: c.amount,
          date: now.slice(0, 10),
          note: `${c.label}${input.reason?.trim() ? ` - ${input.reason.trim()}` : ''}`,
          createdAt: now,
        },
      ];
    });
  }

  return ensureExactBalances({
    ...ledger,
    transactions: nextTransactions,
    products: updatedProducts,
    stockMovements: nextMovements,
    sales: nextSales,
  });
}


export interface StockEntryBatchLine {
  productId: string;
  qty: number;
  unitCostPaisa?: number;
  /** Optional new sale price (Stock In only). Applied only when it differs. */
  salePricePaisa?: number;
  /** Stock In only: expiry date of this lot (YYYY-MM-DD). Product keeps the nearest one. */
  expiryDate?: string;
}

/**
 * Atomically applies a multi-line Stock In / Stock Out / Adjustment batch in a single ledger write.
 * For Stock In with unitCostPaisa > 0, updates product costPricePaisa using weighted average.
 */
export interface StockEntryBatchInput {
  batchId?: string;
  shopId?: string;
  entryType: 'in' | 'out' | 'adjust';
  reason: import('../models/stockMovement').StockMovementReason;
  date?: string;
  reference?: string;
  note?: string;
  lines: StockEntryBatchLine[];
}

/** Product keeps the nearest expiry date of what is on the shelf (a later lot does not hide an earlier one). */
function withNearestExpiry(p: Product, expiry: string, now: string): Product {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return p;
  if (p.expiryDate && p.expiryDate <= expiry && (p.stockQty ?? 0) > 0) return p;
  return { ...p, expiryDate: expiry, updatedAt: now };
}

export function applyStockEntryBatch(
  ledger: Ledger,
  input: StockEntryBatchInput
): Ledger {
  if (!input.lines || input.lines.length === 0) {
    throw new Error('Stock entry must have at least one line');
  }
  const shopId = input.shopId || ledger.activeShopId || ledger.shops?.[0]?.id || DEFAULT_SHOP_ID;
  const now = new Date().toISOString();
  const entryDate = input.date || now.slice(0, 10);
  const batchId = input.batchId || `se_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const products = [...(ledger.products ?? [])];
  const newMovements: StockMovement[] = [];

  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i];
    const pIdx = products.findIndex(p => p.id === line.productId);
    if (pIdx < 0) continue;
    const prod = products[pIdx];
    const currentQty = prod.stockQty ?? 0;

    let delta = 0;
    if (input.entryType === 'in') {
      delta = Math.abs(line.qty);
    } else if (input.entryType === 'out') {
      delta = -Math.abs(line.qty);
    } else {
      delta = line.qty - currentQty;
    }
    if (delta === 0) continue;

    const costBefore = prod.costPricePaisa;
    const priceBefore = prod.salePricePaisa;
    // Weighted-average cost update on Stock In
    if (input.entryType === 'in' && line.unitCostPaisa && line.unitCostPaisa > 0) {
      const existingQty = Math.max(0, currentQty);
      const totalQty = existingQty + delta;
      const weighted =
        totalQty > 0
          ? Math.round((existingQty * prod.costPricePaisa + delta * line.unitCostPaisa) / totalQty)
          : line.unitCostPaisa;
      products[pIdx] = { ...prod, costPricePaisa: weighted, updatedAt: now };
    }
    if (
      input.entryType === 'in' &&
      line.salePricePaisa !== undefined &&
      line.salePricePaisa > 0 &&
      line.salePricePaisa !== products[pIdx].salePricePaisa
    ) {
      products[pIdx] = { ...products[pIdx], salePricePaisa: line.salePricePaisa, updatedAt: now };
    }

    if (input.entryType === 'in' && line.expiryDate) products[pIdx] = withNearestExpiry(products[pIdx], line.expiryDate, now);
    newMovements.push({
      id: `sm_${batchId}_${i}`,
      productId: prod.id,
      shopId,
      qty: delta,
      reason: input.reason,
      refId: batchId,
      ...(line.unitCostPaisa !== undefined ? { unitCostPaisa: line.unitCostPaisa } : {}),
      ...(input.entryType === 'in' && products[pIdx].costPricePaisa !== costBefore
        ? { costBeforePaisa: costBefore, costAfterPaisa: products[pIdx].costPricePaisa }
        : {}),
      ...(input.entryType === 'in' && products[pIdx].salePricePaisa !== priceBefore
        ? { priceBeforePaisa: priceBefore, priceAfterPaisa: products[pIdx].salePricePaisa }
        : {}),
      note: [input.reference, input.note].filter(Boolean).join(' · ') || undefined,
      date: entryDate,
      createdAt: now,
    });
  }

  const nextMovements = [...(ledger.stockMovements ?? []), ...newMovements];
  const updatedProducts = syncProductsStock(products, nextMovements);

  return {
    ...ledger,
    products: updatedProducts,
    stockMovements: nextMovements,
  };
}

/**
 * Reverses all StockMovements belonging to a batch refId by creating opposite movements.
 */
export function reverseStockBatch(ledger: Ledger, refId: string): Ledger {
  const existing = ledger.stockMovements ?? [];
  const targets = existing.filter(m => m.refId === refId);
  if (targets.length === 0) return ledger;

  const alreadyReversed = existing.some(m => m.refId === `rev_${refId}`);
  if (alreadyReversed) return ledger;

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const reversals: StockMovement[] = targets.map((m, i) => ({
    id: `sm_rev_${refId}_${i}`,
    productId: m.productId,
    shopId: m.shopId,
    qty: -m.qty,
    reason: 'adjustment',
    refId: `rev_${refId}`,
    note: `Reversal of ${refId}`,
    date: today,
    createdAt: now,
  }));

  const nextMovements = [...existing, ...reversals];
  let updatedProducts = syncProductsStock(ledger.products ?? [], nextMovements);
  // Undoing a Stock In puts back the cost / sale price it changed, but only if nobody changed them since.
  for (const mv of [...targets].reverse()) {
    const p = updatedProducts.find(x => x.id === mv.productId);
    if (!p) continue;
    const patch: Partial<typeof p> = {};
    if (mv.costBeforePaisa !== undefined && p.costPricePaisa === mv.costAfterPaisa) patch.costPricePaisa = mv.costBeforePaisa;
    if (mv.priceBeforePaisa !== undefined && p.salePricePaisa === mv.priceAfterPaisa) patch.salePricePaisa = mv.priceBeforePaisa;
    if (Object.keys(patch).length > 0) {
      updatedProducts = updatedProducts.map(x => (x.id === p.id ? { ...x, ...patch, updatedAt: now } : x));
    }
  }
  // A purchase uses its own id as the movement refId: undoing the stock also voids the purchase
  // (and its supplier payable) so books and stock stay consistent.
  const nextPurchases = (ledger.purchases ?? []).map(pu =>
    pu.id === refId && !pu.deletedAt ? { ...pu, deletedAt: now, updatedAt: now } : pu
  );
  return {
    ...ledger,
    products: updatedProducts,
    stockMovements: nextMovements,
    purchases: nextPurchases,
    stocktakes: (ledger.stocktakes ?? []).map(st => (st.id === refId && !st.reversedAt ? { ...st, reversedAt: now } : st)),
    purchaseReturns: (ledger.purchaseReturns ?? []).map(r => (r.id === refId && !r.reversedAt ? { ...r, reversedAt: now } : r)),
  };
}

export interface CompleteStocktakeInput {
  id?: string;
  shopId?: string;
  date?: string;
  note?: string;
  /** only products that were actually counted */
  lines: Array<{ productId: string; countedQty: number }>;
}

/**
 * Saves a physical count: records what was expected vs counted per product and corrects the stock by
 * the difference (as one undoable adjustment batch). Products that were not counted are left alone.
 */
export function completeStocktake(ledger: Ledger, input: CompleteStocktakeInput): Ledger {
  const id = input.id || `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if ((ledger.stocktakes ?? []).some(s => s.id === id)) return ledger; // double tap / retry
  if (!input.lines.length) throw new Error('Count at least one product');
  const shopId = input.shopId || ledger.activeShopId || DEFAULT_SHOP_ID;
  const now = new Date().toISOString();
  const date = input.date || now.slice(0, 10);
  const byId = new Map((ledger.products ?? []).map(p => [p.id, p]));
  const lines: Stocktake['lines'] = [];
  for (const l of input.lines) {
    const p = byId.get(l.productId);
    if (!p) continue;
    if (!Number.isFinite(l.countedQty) || l.countedQty < 0) throw new Error('Counted quantity must be zero or more');
    lines.push({
      productId: p.id,
      name: p.name,
      unit: p.unit,
      systemQty: p.stockQty ?? 0,
      countedQty: l.countedQty,
      unitCostPaisa: p.costPricePaisa ?? 0,
    });
  }
  if (!lines.length) throw new Error('Count at least one product');
  const adjusted = applyStockEntryBatch(ledger, {
    batchId: id,
    shopId,
    entryType: 'adjust',
    reason: 'adjustment',
    date,
    note: input.note?.trim() ? `Stocktake · ${input.note.trim()}` : 'Stocktake',
    lines: lines.map(l => ({ productId: l.productId, qty: l.countedQty })),
  });
  const stocktake: Stocktake = { id, shopId, date, createdAt: now, ...(input.note?.trim() ? { note: input.note.trim() } : {}), lines };
  return { ...adjusted, stocktakes: [stocktake, ...(adjusted.stocktakes ?? [])] };
}

export interface RecordPurchaseInput {
  id: string;
  shopId: string;
  date: string;
  supplierName: string;
  supplierPhone?: string;
  billNumber?: string;
  lines: Array<{
    id: string;
    productId?: string;
    name: string;
    unit?: string;
    qty: number;
    unitCostPaisa: number;
    /** Optional new sale price to apply to the product. */
    salePricePaisa?: number;
    expiryDate?: string;
  }>;
  paidPaisa: number;
  paymentMethod: PurchasePaymentMethod;
  note?: string;
  billPhotoDataUrl?: string;
}

export function recordPurchase(ledger: Ledger, input: RecordPurchaseInput): Ledger {
  const now = new Date().toISOString();
  const shopId = input.shopId || ledger.activeShopId || DEFAULT_SHOP_ID;
  const products = [...(ledger.products ?? [])];
  const newMovements: StockMovement[] = [];
  const purchaseLines: PurchaseLine[] = [];

  for (let i = 0; i < input.lines.length; i++) {
    const l = input.lines[i];
    const qty = Math.max(0, Number(l.qty));
    const unitCostPaisa = Math.max(0, Math.round(l.unitCostPaisa));
    const lineTotalPaisa = Math.round(qty * unitCostPaisa);
    purchaseLines.push({
      id: l.id,
      productId: l.productId,
      name: l.name,
      unit: l.unit,
      qty,
      unitCostPaisa,
      lineTotalPaisa,
    });

    let costBefore: number | undefined;
    let priceBefore: number | undefined;
    if (l.productId && qty > 0) {
      const pIdx = products.findIndex(p => p.id === l.productId);
      if (pIdx >= 0) {
        const prod = products[pIdx];
        costBefore = prod.costPricePaisa;
        priceBefore = prod.salePricePaisa;
        const existingQty = Math.max(0, prod.stockQty);
        const totalQty = existingQty + qty;
        const weighted =
          unitCostPaisa > 0 && totalQty > 0
            ? Math.round((existingQty * prod.costPricePaisa + qty * unitCostPaisa) / totalQty)
            : prod.costPricePaisa;
        products[pIdx] = { ...prod, costPricePaisa: weighted, updatedAt: now };
        if (l.salePricePaisa && l.salePricePaisa > 0 && l.salePricePaisa !== prod.salePricePaisa) {
          products[pIdx] = { ...products[pIdx], salePricePaisa: l.salePricePaisa };
        }
        if (l.expiryDate) products[pIdx] = withNearestExpiry(products[pIdx], l.expiryDate, now);
      }
      const after = products.find(p => p.id === l.productId);
      newMovements.push({
        id: `sm_pur_${input.id}_${i}`,
        productId: l.productId,
        shopId,
        qty,
        reason: 'purchase',
        refId: input.id,
        unitCostPaisa,
        ...(after && costBefore !== undefined && after.costPricePaisa !== costBefore
          ? { costBeforePaisa: costBefore, costAfterPaisa: after.costPricePaisa }
          : {}),
        ...(after && priceBefore !== undefined && after.salePricePaisa !== priceBefore
          ? { priceBeforePaisa: priceBefore, priceAfterPaisa: after.salePricePaisa }
          : {}),
        note: [input.supplierName, input.billNumber].filter(Boolean).join(' · ') || undefined,
        date: input.date,
        createdAt: now,
      });
    }
  }

  const totalPaisa = purchaseLines.reduce((s, l) => s + l.lineTotalPaisa, 0);
  const paidPaisa =
    input.paymentMethod === 'credit'
      ? 0
      : input.paymentMethod === 'partial'
      ? Math.max(0, Math.min(totalPaisa, Math.round(input.paidPaisa)))
      : totalPaisa;
  const payablePaisa = Math.max(0, totalPaisa - paidPaisa);

  const purchase: Purchase = {
    id: input.id,
    shopId,
    date: input.date,
    createdAt: now,
    updatedAt: now,
    supplierName: input.supplierName.trim(),
    supplierPhone: input.supplierPhone?.trim() || undefined,
    billNumber: input.billNumber?.trim() || undefined,
    lines: purchaseLines,
    totalPaisa,
    paidPaisa,
    payablePaisa,
    paymentMethod: input.paymentMethod,
    note: input.note?.trim() || undefined,
    billPhotoDataUrl: input.billPhotoDataUrl || undefined,
  };

  const nextMovements = [...(ledger.stockMovements ?? []), ...newMovements];
  const updatedProducts = syncProductsStock(products, nextMovements);

  return {
    ...ledger,
    products: updatedProducts,
    stockMovements: nextMovements,
    purchases: [purchase, ...(ledger.purchases ?? [])],
  };
}

export interface RecordPurchaseReturnInput {
  id?: string;
  shopId?: string;
  date?: string;
  supplierName: string;
  note?: string;
  /** 'credit' = supplier owes us / we owe less; 'cash' = supplier paid the money back */
  settlement: 'credit' | 'cash';
  lines: Array<{ productId: string; qty: number; unitCostPaisa: number }>;
}

/**
 * Goods sent back to a supplier: stock goes out (undoable as one batch), and the value either cuts what we
 * owe that supplier (never below zero; any excess is treated as a cash refund) or comes back as cash.
 */
export function recordPurchaseReturn(ledger: Ledger, input: RecordPurchaseReturnInput): Ledger {
  const id = input.id || `pret_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if ((ledger.purchaseReturns ?? []).some(r => r.id === id)) return ledger;
  const supplierName = input.supplierName.trim();
  if (!supplierName) throw new Error('Supplier name is required');
  const shopId = input.shopId || ledger.activeShopId || DEFAULT_SHOP_ID;
  const now = new Date().toISOString();
  const date = input.date || now.slice(0, 10);
  const byId = new Map((ledger.products ?? []).map(p => [p.id, p]));
  const lines: PurchaseReturn['lines'] = [];
  for (const l of input.lines) {
    const p = byId.get(l.productId);
    if (!p) continue;
    if (!(l.qty > 0) || !Number.isFinite(l.qty)) throw new Error('Quantity must be more than zero');
    if (l.qty > (p.stockQty ?? 0)) throw new Error(`Not enough stock of ${p.name} to send back`);
    const unitCostPaisa = Math.max(0, Math.round(l.unitCostPaisa));
    lines.push({ productId: p.id, name: p.name, unit: p.unit, qty: l.qty, unitCostPaisa, lineTotalPaisa: Math.round(l.qty * unitCostPaisa) });
  }
  if (!lines.length) throw new Error('Add at least one product');
  const totalPaisa = lines.reduce((s, l) => s + l.lineTotalPaisa, 0);
  const owed = input.settlement === 'credit' ? supplierPayable(ledger, shopId, supplierName) : 0;
  const appliedToPayablePaisa = Math.min(totalPaisa, owed);
  const stockOut = applyStockEntryBatch(ledger, {
    batchId: id,
    shopId,
    entryType: 'out',
    reason: 'returned_to_supplier',
    date,
    note: `Returned to ${supplierName}${input.note?.trim() ? ` · ${input.note.trim()}` : ''}`,
    lines: lines.map(l => ({ productId: l.productId, qty: l.qty })),
  });
  const ret: PurchaseReturn = {
    id, shopId, date, createdAt: now, supplierName, lines, totalPaisa,
    appliedToPayablePaisa,
    cashRefundPaisa: totalPaisa - appliedToPayablePaisa,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };
  return { ...stockOut, purchaseReturns: [ret, ...(stockOut.purchaseReturns ?? [])] };
}

export interface RecordSupplierPaymentInput {
  id: string;
  shopId: string;
  supplierName: string;
  amountPaisa: number;
  date: string;
  note?: string;
}

export function recordSupplierPayment(
  ledger: Ledger,
  input: RecordSupplierPaymentInput
): Ledger {
  const payment: SupplierPayment = {
    id: input.id,
    shopId: input.shopId || ledger.activeShopId || DEFAULT_SHOP_ID,
    supplierName: input.supplierName.trim(),
    amountPaisa: Math.max(0, Math.round(input.amountPaisa)),
    date: input.date,
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  return {
    ...ledger,
    supplierPayments: [payment, ...(ledger.supplierPayments ?? [])],
  };
}
