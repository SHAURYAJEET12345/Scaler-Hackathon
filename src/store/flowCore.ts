import {
  buildEmptyBillSentence,
  buildPaymentQuestionSentence,
  buildPendingConfirmSentence,
  buildSaleSentence,
} from '../domain/messages';
import { sumPaise } from '../domain/money';
import type { Intent, ParsedStockUpdate, PaymentMode, PendingChoice } from '../domain/types';
import { billStore } from './billStore';
import { catalogStore } from './catalogStore';
import { ledgerStore } from './ledgerStore';

/** What the UI and the tests receive after one spoken turn. */
export interface FlowOutcome {
  reply: string;
  transcript: string;
  intent: Intent;
  committed: boolean;
  blocked: boolean;
  needsConfirmation: boolean;
  changedLineIds: string[];
  chips: string[];
  totalPaise: number;
  receiptId: string | null;
}

/** Internal result used by the flow modules. */
export interface FlowResult {
  reply: string;
  intent: Intent;
  committed: boolean;
  blocked: boolean;
  needsConfirmation: boolean;
  changedLineIds: string[];
  chips: string[];
  question: string | null;
  pending: PendingChoice | null;
  receiptId: string | null;
}

/**
 * Neutral result builder.
 * @param reply Spoken reply.
 * @param overrides Fields to replace.
 * @returns Complete flow result.
 */
export function makeResult(reply: string, overrides: Partial<FlowResult> = {}): FlowResult {
  return {
    reply,
    intent: 'unknown',
    committed: false,
    blocked: false,
    needsConfirmation: false,
    changedLineIds: [],
    chips: [],
    question: null,
    pending: null,
    receiptId: null,
    ...overrides,
  };
}

/**
 * Publishes a result into the bill store and converts it to a FlowOutcome.
 * @param result Flow result.
 * @returns Outcome for the UI.
 */
export function publish(result: FlowResult): FlowOutcome {
  billStore.setReply(result.reply);
  billStore.setChips(result.chips);
  billStore.setQuestion(result.question);
  billStore.setPending(result.pending);
  billStore.setChangedLineIds(result.changedLineIds);
  billStore.setVoiceState(result.needsConfirmation ? 'Confirming' : 'Idle');
  return {
    reply: result.reply,
    transcript: billStore.getState().transcript,
    intent: result.intent,
    committed: result.committed,
    blocked: result.blocked,
    needsConfirmation: result.needsConfirmation,
    changedLineIds: result.changedLineIds,
    chips: result.chips,
    totalPaise: billStore.totalPaise(),
    receiptId: result.receiptId,
  };
}

/**
 * Saves the current draft to today's ledger and clears it.
 * @param paymentMode UPI, CASH or null when the mode was not spoken.
 * @returns Flow result with the receipt id when saved.
 */
export function finalizeBill(paymentMode: PaymentMode | null): FlowResult {
  const lines = billStore.getLines();
  if (lines.length === 0) {
    return makeResult(buildEmptyBillSentence(), { intent: 'finalize' });
  }
  if (lines.some((line) => line.status !== 'accepted')) {
    return makeResult(buildPendingConfirmSentence(), {
      intent: 'finalize',
      needsConfirmation: true,
    });
  }
  if (!paymentMode) {
    return makeResult(buildPaymentQuestionSentence(), {
      intent: 'finalize',
      needsConfirmation: true,
      chips: ['UPI', 'CASH'],
      pending: {
        kind: 'choose_payment',
        raw: '',
        qty: 0,
        unit: 'kg',
        source: 'bill',
        lineId: null,
      },
    });
  }
  const total = sumPaise(lines.map((line) => line.totalPaise));
  const sale = ledgerStore.addSale(lines, total, paymentMode);
  billStore.clear();
  return makeResult(buildSaleSentence(ledgerStore.totalTodayPaise()), {
    intent: 'finalize',
    committed: true,
    receiptId: sale.receiptId,
  });
}

/**
 * Applies received stock for a parsed update, asking first when unsure.
 * @param update Parsed stock update.
 * @param onAsk Callback collecting an unclear name.
 * @returns True when stock was actually added.
 */
export function applyStockUpdate(
  update: ParsedStockUpdate,
  onAsk: (name: string) => void,
): boolean {
  const item = update.itemId ? catalogStore.findItem(update.itemId) : undefined;
  if (!item || update.status !== 'accepted') {
    onAsk(update.name);
    return false;
  }
  catalogStore.addStock(item.id, update.qty);
  return true;
}
