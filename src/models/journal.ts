export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type PaymentChannel = 'cash' | 'jazzcash' | 'easypaisa' | 'bank' | 'credit';
export type JournalSource =
  | 'khata_tx'
  | 'sale'
  | 'sale_return'
  | 'purchase'
  | 'supplier_payment'
  | 'purchase_return'
  | 'stock_adjustment'
  | 'expense'
  | 'manual'
  | 'opening_balance'
  | 'adjustment';
export type EntryStatus = 'draft' | 'posted';

export interface Account {
  id: string;
  shopId: string;
  code: string;
  nameEn: string;
  nameUr: string;
  type: AccountType;
  isSystem: boolean;
  isArchived: boolean;
}

export interface JournalLine {
  id: string;
  entryId: string;
  accountId: string;
  debitPaisa: number;
  creditPaisa: number;
}

export interface JournalEntry {
  id: string;
  shopId: string;
  entryDate: string; // YYYY-MM-DD
  status: EntryStatus;
  sourceType: JournalSource;
  sourceId?: string;
  customerId?: string;
  paymentMethod: PaymentChannel;
  memo: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface SyncOutboxItem {
  id: string;
  table: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface QuarantineItem {
  id: string;
  payload: Record<string, unknown>;
  reason: string;
  failedAt: string;
}

/** Returns true iff there are >= 2 valid lines and total debits === total credits > 0. */
export function isBalanced(lines: Pick<JournalLine, 'debitPaisa' | 'creditPaisa'>[]): boolean {
  if (lines.length < 2) return false;
  let dr = 0;
  let cr = 0;
  for (const l of lines) {
    if (!Number.isFinite(l.debitPaisa) || !Number.isFinite(l.creditPaisa)) return false;
    if (l.debitPaisa < 0 || l.creditPaisa < 0) return false;
    if ((l.debitPaisa > 0) === (l.creditPaisa > 0)) return false;
    dr += l.debitPaisa;
    cr += l.creditPaisa;
  }
  return dr > 0 && dr === cr;
}

/** Validates a journal entry and its lines; returns an error message or null if valid. */
export function validateJournalEntry(entry: JournalEntry, lines: JournalLine[]): string | null {
  if (!entry.shopId || !entry.entryDate) return 'Missing shop or date';
  if (!isBalanced(lines)) {
    return 'Entry must have >= 2 lines and total debits must equal total credits';
  }
  return null;
}
