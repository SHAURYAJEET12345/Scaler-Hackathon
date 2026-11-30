import { NOISE_SPEECH_TEXT } from '../domain/constants';
import {
  buildClearDoneSentence,
  buildKeepBillSentence,
  buildResolvedSentence,
  buildStockAddedSentence,
  buildStockQuerySentence,
  buildUnknownSentence,
} from '../domain/messages';
import type { PaymentMode } from '../domain/types';
import { assessConfidence } from '../services/NoiseGate';
import { parseUtterance } from '../services/Parser';
import { classifyScore, matchItem, suggestItems } from '../services/Matcher';
import { addToBill } from './billMutations';
import { billStore } from './billStore';
import { catalogStore } from './catalogStore';
import { finalizeBill, makeResult, publish } from './flowCore';
import type { FlowOutcome } from './flowCore';
import { runActions } from './flowActions';

export type { FlowOutcome } from './flowCore';

export function handleUtterance(text: string, confidence = 1): FlowOutcome {
  const utterance = text.trim();
  billStore.setTranscript(utterance);
  billStore.setChangedLineIds([]);
  billStore.setVoiceState('Processing');

  // If a confirmation question is active (like "Kya 10 kg Pyaaz stock mein add kar doon?"),
  // route yes/no/chip answers to resolvePending first!
  if (billStore.getState().pending) {
    return resolvePending(utterance);
  }

  const assessment = assessConfidence(confidence);
  if (!assessment.allowed) {
    billStore.setNoiseBlocked(true);
    return publish(
      makeResult(assessment.speech || NOISE_SPEECH_TEXT, { blocked: true, intent: 'unknown' }),
    );
  }
  billStore.setNoiseBlocked(false);
  if (utterance.length === 0) {
    return publish(makeResult('Kuch sunai nahi diya, dobara boliye.', { intent: 'unknown' }));
  }
  const parsed = parseUtterance(utterance, catalogStore.getItems());
  return publish({ ...runActions(parsed.actions, parsed.paymentMode), intent: parsed.intent });
}

export function payBill(paymentMode: PaymentMode): FlowOutcome {
  return publish(finalizeBill(paymentMode));
}

export function removeDraftLine(lineId: string): void {
  const line = billStore.getLines().find((entry) => entry.id === lineId);
  if (!line) {
    return;
  }
  catalogStore.release(line.itemId, line.qty);
  billStore.removeLine(lineId);
  billStore.setChangedLineIds([]);
}

export function resolvePending(value: string): FlowOutcome {
  const pending = billStore.getState().pending;
  if (!pending) {
    return handleUtterance(value);
  }
  const clean = value.trim().toLowerCase();
  const isYes = /\b(haan|ha|yes|ok|okay|theek|sahi|kar do|kardo|confirm|done)\b/i.test(clean);
  const isNo = /\b(nahi|no|cancel|mat|ruko|rehne do)\b/i.test(clean);

  if (pending.kind === 'confirm_clear') {
    if (isYes) {
      for (const line of billStore.getLines()) {
        catalogStore.release(line.itemId, line.qty);
      }
      billStore.clear();
      return publish(
        makeResult(buildClearDoneSentence(), { intent: 'clear_all', committed: true }),
      );
    }
    billStore.setPending(null);
    billStore.setChips([]);
    return publish(makeResult(buildKeepBillSentence(), { intent: 'clear_all' }));
  }

  if (pending.kind === 'choose_payment') {
    const mode: PaymentMode | null = /upi|gpay|online|phonepe/i.test(value)
      ? 'UPI'
      : /cash|nakad/i.test(value)
        ? 'CASH'
        : null;
    return publish(finalizeBill(mode));
  }

  // Handle Yes / No confirmation when pending is a confirmed stock update
  if (pending.source === 'stock' && pending.lineId) {
    if (isNo) {
      billStore.setPending(null);
      billStore.setChips([]);
      return publish(
        makeResult('Theek hai, stock update cancel kar diya.', { intent: 'add_stock' }),
      );
    }
    if (isYes) {
      const existingItem = catalogStore.findItem(pending.lineId);
      if (existingItem) {
        catalogStore.addStock(existingItem.id, pending.qty);
        billStore.setPending(null);
        billStore.setChips([]);
        return publish(
          makeResult(
            buildStockAddedSentence([
              {
                raw: pending.raw,
                itemId: existingItem.id,
                name: existingItem.name,
                qty: pending.qty,
                unit: existingItem.unit,
                score: 1,
                status: 'accepted',
              },
            ]),
            { intent: 'add_stock', committed: true },
          ),
        );
      }
    }
  }

  const match = matchItem(value, catalogStore.getItems());
  const item = match.item;
  if (!item || classifyScore(match.score) !== 'accepted') {
    billStore.setPending(null);
    billStore.setChips([]);
    return publish(
      makeResult(buildUnknownSentence(value), {
        intent: 'unknown',
        needsConfirmation: true,
        chips: suggestItems(value, catalogStore.getItems()),
      }),
    );
  }
  if (pending.lineId && pending.source === 'bill') {
    const amber = billStore.getLines().find((line) => line.id === pending.lineId);
    if (amber) {
      catalogStore.release(amber.itemId, amber.qty);
      billStore.removeLine(amber.id);
    }
  }
  if (pending.source === 'stock') {
    catalogStore.addStock(item.id, pending.qty);
    billStore.setPending(null);
    billStore.setChips([]);
    return publish(
      makeResult(
        buildStockAddedSentence([
          {
            raw: pending.raw,
            itemId: item.id,
            name: item.name,
            qty: pending.qty,
            unit: item.unit,
            score: match.score,
            status: 'accepted',
          },
        ]),
        { intent: 'add_stock', committed: true },
      ),
    );
  }
  const added = addToBill({
    raw: value,
    itemId: item.id,
    name: item.name,
    qty: pending.qty,
    unit: pending.unit,
    unitPricePaise: item.pricePaise,
    score: match.score,
    status: 'accepted',
  });
  billStore.setPending(null);
  billStore.setChips([]);
  if (!added.line) {
    return publish(
      makeResult(added.warning ?? buildStockQuerySentence(item), {
        intent: 'add_items',
        needsConfirmation: true,
      }),
    );
  }
  return publish(
    makeResult(
      buildResolvedSentence(item.name, added.line.qty, item.unit, billStore.totalPaise()),
      {
        intent: 'add_items',
        committed: true,
        changedLineIds: [added.line.id],
      },
    ),
  );
}