import { lineTotalPaise } from '../domain/money';
import {
  buildPendingConfirmSentence,
  buildRemoveMissingSentence,
  buildStockWarningSentence,
} from '../domain/messages';
import { formatQty, unitSpeechLabel } from '../domain/units';
import type { BillLine, ParsedLine } from '../domain/types';
import { billStore } from './billStore';
import { catalogStore } from './catalogStore';

/** Outcome of one draft mutation, including anything that needs asking. */
export interface MutationResult {
  line: BillLine | null;
  warning: string | null;
  unknownName: string | null;
  changedIds: string[];
  needsConfirmation: boolean;
  changePhrase: string | null;
}

let lineSequence = 0;

/**
 * Creates a unique draft line id.
 * @returns Line id.
 */
function nextLineId(): string {
  lineSequence += 1;
  return `line-${Date.now().toString(36)}-${lineSequence}`;
}

/**
 * Empty result helper so every branch returns the same shape.
 * @returns Neutral mutation result.
 */
function emptyResult(): MutationResult {
  return {
    line: null,
    warning: null,
    unknownName: null,
    changedIds: [],
    needsConfirmation: false,
    changePhrase: null,
  };
}

/**
 * Builds the stock warning for a request that is larger than the shelf.
 * @param name Item name.
 * @param available Available stock.
 * @param unit Item unit.
 * @param requested Requested quantity.
 * @returns Warning sentence.
 */
function stockWarning(name: string, available: number, unit: BillLine['unit'], requested: number) {
  return buildStockWarningSentence(name, available, unit, requested);
}

/**
 * Adds a parsed line to the draft, merging with an existing line for the same
 * item, and reserves the stock. Never invents a price and never goes negative.
 * @param parsed Parsed line with qty, unit and trust status.
 * @returns Mutation result with the affected line.
 */
export function addToBill(parsed: ParsedLine): MutationResult {
  const item = parsed.itemId ? catalogStore.findItem(parsed.itemId) : undefined;
  if (!item || parsed.status === 'unknown') {
    const line: BillLine = {
      id: nextLineId(),
      itemId: `unknown:${parsed.raw}`,
      name: parsed.name,
      qty: parsed.qty,
      unit: parsed.unit,
      unitPricePaise: 0,
      totalPaise: 0,
      status: 'unknown',
      changed: false,
    };
    billStore.upsertLine(line);
    const unknown = emptyResult();
    unknown.line = line;
    unknown.unknownName = parsed.name;
    unknown.needsConfirmation = true;
    return unknown;
  }
  if (parsed.qty <= 0 || parsed.qty > item.stock + 1e-9) {
    const warning = emptyResult();
    warning.warning = stockWarning(item.name, item.stock, item.unit, parsed.qty);
    return warning;
  }
  const existing = billStore.getLines().find((line) => line.itemId === item.id);
  if (existing && parsed.status !== 'accepted' && existing.status === 'accepted') {
    const ask = emptyResult();
    ask.warning = buildPendingConfirmSentence();
    ask.needsConfirmation = true;
    return ask;
  }
  if (!catalogStore.reserve(item.id, parsed.qty)) {
    const warning = emptyResult();
    warning.warning = stockWarning(item.name, item.stock, item.unit, parsed.qty);
    return warning;
  }
  const qty = (existing?.qty ?? 0) + parsed.qty;
  const line: BillLine = {
    id: existing?.id ?? nextLineId(),
    itemId: item.id,
    name: item.name,
    qty,
    unit: item.unit,
    unitPricePaise: item.pricePaise,
    totalPaise: lineTotalPaise(item.pricePaise, qty),
    status: parsed.status === 'accepted' ? 'accepted' : 'needs_confirmation',
    changed: false,
  };
  billStore.upsertLine(line);
  const result = emptyResult();
  result.line = line;
  result.needsConfirmation = line.status !== 'accepted';
  return result;
}

/**
 * Changes the quantity of a line already on the bill, adjusting the reservation.
 * @param parsed Parsed line carrying the new quantity.
 * @returns Mutation result with the changed line.
 */
export function setQuantity(parsed: ParsedLine): MutationResult {
  const item = parsed.itemId ? catalogStore.findItem(parsed.itemId) : undefined;
  if (!item) {
    const unknown = emptyResult();
    unknown.unknownName = parsed.name;
    return unknown;
  }
  const existing = billStore.getLines().find((line) => line.itemId === item.id);
  if (!existing) {
    return addToBill(parsed);
  }
  if (parsed.qty <= 0) {
    const warning = emptyResult();
    warning.warning = buildStockWarningSentence(item.name, item.stock, item.unit, parsed.qty);
    return warning;
  }
  const delta = parsed.qty - existing.qty;
  if (delta > 0 && delta > item.stock + 1e-9) {
    const warning = emptyResult();
    warning.warning = buildStockWarningSentence(item.name, item.stock, item.unit, delta);
    return warning;
  }
  if (delta > 0) {
    catalogStore.reserve(item.id, delta);
  } else if (delta < 0) {
    catalogStore.release(item.id, Math.abs(delta));
  }
  const updated: BillLine = {
    ...existing,
    qty: parsed.qty,
    totalPaise: lineTotalPaise(existing.unitPricePaise, parsed.qty),
    status: 'accepted',
    changed: true,
  };
  billStore.upsertLine(updated);
  const result = emptyResult();
  result.line = updated;
  result.changedIds = [updated.id];
  result.changePhrase = `${item.name.toLowerCase()} ${formatQty(parsed.qty)} ${unitSpeechLabel(
    item.unit,
  )} kar diya`;
  return result;
}

/**
 * Removes one line from the bill and returns its reserved stock to the shelf.
 * @param itemId Resolved catalog id, or null when the name was unclear.
 * @param name Spoken name, used for the explanation.
 * @returns Mutation result; a missing line only asks, it never guesses.
 */
export function removeFromBill(itemId: string | null, name: string): MutationResult {
  const item = itemId ? catalogStore.findItem(itemId) : undefined;
  if (!item) {
    const unknown = emptyResult();
    unknown.unknownName = name;
    return unknown;
  }
  const line = billStore.getLines().find((entry) => entry.itemId === item.id);
  if (!line) {
    const ask = emptyResult();
    ask.warning = buildRemoveMissingSentence(item.name);
    ask.needsConfirmation = true;
    return ask;
  }
  catalogStore.release(item.id, line.qty);
  billStore.removeLine(line.id);
  const result = emptyResult();
  result.changedIds = [line.id];
  result.changePhrase = `${item.name.toLowerCase()} hata di`;
  return result;
}
