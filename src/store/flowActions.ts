import {
  buildAddSentence,
  buildAmbiguousSentence,
  buildClearConfirmSentence,
  buildModifySentence,
  buildStockQuerySentence,
  buildUnknownSentence,
} from '../domain/messages';
import type {
  BillLine,
  ParsedAction,
  ParsedStockUpdate,
  PaymentMode,
  PendingChoice,
} from '../domain/types';
import { suggestItems } from '../services/Matcher';
import { addToBill, removeFromBill, setQuantity } from './billMutations';
import { billStore } from './billStore';
import { catalogStore } from './catalogStore';
import { finalizeBill, makeResult } from './flowCore';
import type { FlowResult } from './flowCore';

export function runActions(actions: ParsedAction[], paymentMode: PaymentMode | null): FlowResult {
  const added: BillLine[] = [];
  const changes: string[] = [];
  const pendingStockUpdates: ParsedStockUpdate[] = [];
  const warnings: string[] = [];
  const unknownNames: string[] = [];
  const suggestions: string[] = [];
  const changedIds: string[] = [];
  let queryReply: string | null = null;
  let finalize = false;
  let clearAll = false;
  let needsConfirmation = false;
  let pending: PendingChoice | null = null;
  let ambiguous: { raw: string; guess: string } | null = null;

  const rememberUnknown = (name: string): void => {
    unknownNames.push(name);
    for (const suggestion of suggestItems(name, catalogStore.getItems())) {
      if (!suggestions.includes(suggestion)) {
        suggestions.push(suggestion);
      }
    }
  };

  for (const action of actions) {
    switch (action.kind) {
      case 'add': {
        const result = addToBill(action.line);
        if (result.line) {
          added.push(result.line);
          if (result.line.status !== 'accepted') {
            needsConfirmation = true;
            ambiguous = { raw: action.line.raw, guess: result.line.name };
            pending = {
              kind: 'choose_item',
              raw: action.line.raw,
              qty: action.line.qty,
              unit: action.line.unit,
              source: 'bill',
              lineId: result.line.id,
            };
          }
        }
        if (result.warning) warnings.push(result.warning);
        if (result.unknownName) {
          rememberUnknown(result.unknownName);
          pending = pending ?? {
            kind: 'choose_item',
            raw: result.unknownName,
            qty: action.line.qty,
            unit: action.line.unit,
            source: 'bill',
            lineId: null,
          };
        }
        changedIds.push(...result.changedIds);
        break;
      }
      case 'set_quantity': {
        const result = setQuantity(action.line);
        if (result.changePhrase) changes.push(result.changePhrase);
        if (result.warning) warnings.push(result.warning);
        if (result.unknownName) rememberUnknown(result.unknownName);
        if (result.needsConfirmation) needsConfirmation = true;
        changedIds.push(...result.changedIds);
        break;
      }
      case 'remove_item': {
        const result = removeFromBill(action.itemId, action.name);
        if (result.changePhrase) changes.push(result.changePhrase);
        if (result.warning) warnings.push(result.warning);
        if (result.unknownName) rememberUnknown(result.unknownName);
        if (result.needsConfirmation) needsConfirmation = true;
        changedIds.push(...result.changedIds);
        break;
      }
      case 'add_stock': {
        if (!action.update.itemId || action.update.status === 'unknown') {
          rememberUnknown(action.update.raw);
          pending = {
            kind: 'choose_item',
            raw: action.update.raw,
            qty: action.update.qty,
            unit: action.update.unit,
            source: 'stock',
            lineId: null,
          };
        } else {
          pendingStockUpdates.push(action.update);
        }
        break;
      }
      case 'query_stock': {
        const item = action.itemId ? catalogStore.findItem(action.itemId) : undefined;
        if (item) {
          queryReply = buildStockQuerySentence(item);
        } else {
          rememberUnknown(action.name);
        }
        break;
      }
      case 'finalize':
        finalize = true;
        break;
      case 'clear_all':
        clearAll = true;
        break;
      default: {
        rememberUnknown(action.raw);
        for (const suggestion of action.suggestions) {
          if (!suggestions.includes(suggestion)) {
            suggestions.push(suggestion);
          }
        }
        break;
      }
    }
  }

  if (clearAll) {
    return makeResult(buildClearConfirmSentence(), {
      intent: 'clear_all',
      needsConfirmation: true,
      question: buildClearConfirmSentence(),
      chips: ['Haan', 'Nahi'],
      pending: { kind: 'confirm_clear', raw: '', qty: 0, unit: 'kg', source: 'bill', lineId: null },
    });
  }
  if (finalize) {
    if (warnings.length > 0 || unknownNames.length > 0) {
      const unknownReply = unknownNames[0] ? buildUnknownSentence(unknownNames[0]) : '';
      return makeResult([...warnings, unknownReply].filter(Boolean).join(' '), {
        intent: 'finalize',
        needsConfirmation: true,
        chips: suggestions.slice(0, 3),
        pending,
      });
    }
    return { ...finalizeBill(paymentMode), changedLineIds: changedIds };
  }
  if (unknownNames.length > 0) {
    const first = unknownNames[0] ?? '';
    const isStock = actions[0]?.kind === 'add_stock';
    return makeResult(buildUnknownSentence(first), {
      intent: isStock ? 'add_stock' : actions[0]?.kind === 'query_stock' ? 'query_stock' : 'add_items',
      needsConfirmation: true,
      question: buildUnknownSentence(first),
      chips: suggestions.slice(0, 3),
      pending,
    });
  }
  // Ask for voice/tap confirmation before committing stock updates!
  if (pendingStockUpdates.length > 0) {
    const firstStock = pendingStockUpdates[0]!;
    const question = `Kya ${firstStock.qty} ${firstStock.unit} ${firstStock.name} stock mein add kar doon?`;
    return makeResult(question, {
      intent: 'add_stock',
      needsConfirmation: true,
      question,
      chips: ['Haan', 'Nahi'],
      pending: {
        kind: 'choose_item',
        raw: firstStock.name,
        qty: firstStock.qty,
        unit: firstStock.unit,
        source: 'stock',
        lineId: firstStock.itemId,
      },
    });
  }
  if (warnings.length > 0) {
    return makeResult(warnings.join(' '), {
      intent: 'add_items',
      needsConfirmation: true,
      changedLineIds: changedIds,
    });
  }
  if (ambiguous) {
    const reply = buildAmbiguousSentence(ambiguous.raw, ambiguous.guess);
    return makeResult(reply, {
      intent: 'add_items',
      needsConfirmation: true,
      question: reply,
      chips: suggestItems(ambiguous.raw, catalogStore.getItems()),
      pending,
    });
  }
  if (queryReply) {
    return makeResult(queryReply, { intent: 'query_stock', committed: false });
  }
  const parts: string[] = [];
  if (changes.length > 0) {
    parts.push(buildModifySentence(changes, billStore.totalPaise()));
  } else if (added.length > 0) {
    parts.push(buildAddSentence(added, billStore.totalPaise()));
  }
  if (parts.length === 0) {
    return makeResult(buildUnknownSentence('yeh'), { intent: 'unknown' });
  }
  return makeResult(parts.join(' '), {
    intent: added.length > 0 ? 'add_items' : 'set_quantity',
    committed: added.length > 0 || changes.length > 0,
    needsConfirmation,
    changedLineIds: changedIds,
  });
}