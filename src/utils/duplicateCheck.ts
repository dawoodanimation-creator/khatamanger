import type { Customer } from '../models/customer';
import type { LedgerTransaction, TransactionKind } from '../models/transaction';
import { comparablePhone } from './phone';

const TWO_MINUTES_MS = 2 * 60 * 1000;

/** Matches existing customers with the same normalised phone OR same normalised name. */
export function findCustomerDuplicateMatches(
  customers: Customer[],
  candidate: Pick<Customer, 'id' | 'name' | 'phone'>
): Customer[] {
  const normName = candidate.name.trim().normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ');
  const normPhone = comparablePhone(candidate.phone);
  if (!normName && !normPhone) return [];
  return customers.filter(c => {
    if (c.id === candidate.id) return false;
    const cName = c.name.trim().normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ');
    const cPhone = comparablePhone(c.phone);
    return Boolean((normPhone && cPhone === normPhone) || (normName && cName === normName));
  });
}

export function findRecentDuplicateTransaction(
  transactions: LedgerTransaction[],
  customerId: string,
  kind: TransactionKind,
  amountPaisa: number,
  nowMs: number = Date.now()
): LedgerTransaction | null {
  for (let i = transactions.length - 1; i >= 0; i--) {
    const tx = transactions[i];
    if (tx.customerId !== customerId) continue;
    if (tx.kind !== kind || tx.amountPaisa !== amountPaisa) continue;
    const createdMs = Date.parse(tx.createdAt);
    if (!Number.isNaN(createdMs) && Math.abs(nowMs - createdMs) <= TWO_MINUTES_MS) {
      return tx;
    }
  }
  return null;
}
