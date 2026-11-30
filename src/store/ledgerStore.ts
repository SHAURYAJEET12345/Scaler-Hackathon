import { RECEIPT_PREFIX, STORAGE_KEYS } from '../domain/constants';
import { sumPaise } from '../domain/money';
import type { BillLine, PaymentMode, Sale } from '../domain/types';
import { createPersistentStore, useStoreState } from './createStore';

/** Persisted ledger state. */
export interface LedgerState {
  sales: Sale[];
}

const store = createPersistentStore<LedgerState>(STORAGE_KEYS.ledger, () => ({ sales: [] }));
const salesWithoutSeedData = store
  .getState()
  .sales.filter((sale) => !sale.receiptId.startsWith('VV-SEED-'));
if (salesWithoutSeedData.length !== store.getState().sales.length) {
  store.setState({ sales: salesWithoutSeedData });
}

/**
 * React hook exposing today's (and earlier) sales.
 * @returns Sales array.
 */
export function useSales(): Sale[] {
  return useStoreState(store).sales;
}

/**
 * Compares two dates on the local calendar day.
 * @param iso ISO timestamp.
 * @param reference Day to compare against.
 * @returns True when both fall on the same local date.
 */
function isSameDay(iso: string, reference: Date): boolean {
  const date = new Date(iso);
  return (
    date.getFullYear() === reference.getFullYear() &&
    date.getMonth() === reference.getMonth() &&
    date.getDate() === reference.getDate()
  );
}

/**
 * Builds a short receipt id such as VV-20261127-004.
 * @param total Sequence number for the day.
 * @returns Receipt id.
 */
function buildReceiptId(total: number): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  return `${RECEIPT_PREFIX}-${stamp}-${String(total).padStart(3, '0')}`;
}

/**
 * Ledger store: saved sales, today's turnover and receipt numbering.
 */
export const ledgerStore = {
  subscribe: store.subscribe,
  getState: store.getState,

  /**
   * Returns every saved sale.
   * @returns Sales array.
   */
  getSales(): Sale[] {
    return store.getState().sales;
  },

  /**
   * Returns only today's sales, newest last.
   * @returns Today's sales.
   */
  todaySales(): Sale[] {
    const today = new Date();
    return store.getState().sales.filter((sale) => isSameDay(sale.timestamp, today));
  },

  /**
   * Today's turnover in paise.
   * @returns Total paise.
   */
  totalTodayPaise(): number {
    return sumPaise(ledgerStore.todaySales().map((sale) => sale.totalPaise));
  },

  /**
   * Saves a finalised bill with a fresh receipt id and timestamp.
   * @param lines Bill lines.
   * @param totalPaise Total in paise.
   * @param paymentMode UPI or CASH.
   * @returns The saved sale.
   */
  addSale(lines: BillLine[], totalPaise: number, paymentMode: PaymentMode): Sale {
    const sale: Sale = {
      receiptId: buildReceiptId(ledgerStore.todaySales().length + 1),
      timestamp: new Date().toISOString(),
      lines: lines.map((line) => ({ ...line })),
      totalPaise,
      paymentMode,
    };
    store.setState((state) => ({ sales: [...state.sales, sale] }));
    return sale;
  },

  /** Restores the seeded ledger. */
  reset(): void {
    store.reset();
  },
};
