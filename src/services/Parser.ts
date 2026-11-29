import type {
  CatalogItem,
  Intent,
  MatchStatus,
  ParsedAction,
  ParsedLine,
  ParsedStockUpdate,
  ParsedUtterance,
} from '../domain/types';
import { normalizeDigits } from '../domain/numberWords';
import { classifyScore, matchItem, suggestItems } from './Matcher';
import {
  CLEAR_PATTERN,
  FINALIZE_PATTERN,
  QUERY_PATTERN,
  REMOVE_PATTERN,
  STOCK_PATTERN,
  detectPaymentMode,
  extractQuantity,
  isSetQuantity,
  meaningfulTokens,
  splitClauses,
  tokenize,
} from './parserClauses';

/**
 * Converts a parsed line into a stock receipt update.
 * @param line Parsed quantity line.
 * @returns Stock update with the same trust status.
 */
function toStockUpdate(line: ParsedLine): ParsedStockUpdate {
  return {
    raw: line.raw,
    itemId: line.itemId,
    name: line.name,
    qty: line.qty,
    unit: line.unit,
    score: line.score,
    status: line.status,
  };
}

/**
 * Builds one action from one clause.
 * @param clause Clause text.
 * @param items Catalog.
 * @param stockMode True when the sentence is about receiving new stock.
 * @returns The action, or null when the clause carries no instruction.
 */
function classifyClause(
  clause: string,
  items: CatalogItem[],
  stockMode: boolean,
): ParsedAction | null {
  const tokens = tokenize(clause);
  const meaningful = meaningfulTokens(tokens);
  if (CLEAR_PATTERN.test(clause) && REMOVE_PATTERN.test(clause)) {
    return { kind: 'clear_all' };
  }
  if (FINALIZE_PATTERN.test(clause) && meaningful.length === 0) {
    return { kind: 'finalize' };
  }
  if (QUERY_PATTERN.test(clause)) {
    const name = meaningful.join(' ');
    const match = matchItem(name, items);
    return {
      kind: 'query_stock',
      itemId: match.item?.id ?? null,
      name: match.item?.name ?? name,
      score: match.score,
      status: (match.item ? classifyScore(match.score) : 'unknown') as MatchStatus,
    };
  }
  if (REMOVE_PATTERN.test(clause)) {
    const name = meaningful.join(' ');
    const match = matchItem(name, items);
    return {
      kind: 'remove_item',
      itemId: match.item?.id ?? null,
      name: match.item?.name ?? name,
      score: match.score,
      status: (match.item ? classifyScore(match.score) : 'unknown') as MatchStatus,
    };
  }
  const line = extractQuantity(tokens, items);
  if (line) {
    if (stockMode) {
      return { kind: 'add_stock', update: toStockUpdate(line) };
    }
    if (isSetQuantity(clause)) {
      return { kind: 'set_quantity', line };
    }
    return { kind: 'add', line };
  }
  if (meaningful.length === 0) {
    return null;
  }
  const raw = meaningful.join(' ');
  return { kind: 'unknown', raw, suggestions: suggestItems(raw, items) };
}

/**
 * Keeps one finalize / clear action when several clauses repeat it.
 * @param actions Parsed actions in order.
 * @returns Actions with duplicate finalize and clear_all entries removed.
 */
function dedupeActions(actions: ParsedAction[]): ParsedAction[] {
  const seen = new Set<string>();
  return actions.filter((action) => {
    if (action.kind !== 'finalize' && action.kind !== 'clear_all') {
      return true;
    }
    if (seen.has(action.kind)) {
      return false;
    }
    seen.add(action.kind);
    return true;
  });
}

/**
 * Picks the primary intent from the ordered actions.
 * @param actions Deduped actions.
 * @returns The intent of the first action, or "unknown".
 */
function primaryIntent(actions: ParsedAction[]): Intent {
  const first = actions[0];
  if (!first) {
    return 'unknown';
  }
  switch (first.kind) {
    case 'add':
      return 'add_items';
    case 'set_quantity':
      return 'set_quantity';
    case 'remove_item':
      return 'remove_item';
    case 'add_stock':
      return 'add_stock';
    case 'query_stock':
      return 'query_stock';
    case 'finalize':
      return 'finalize';
    case 'clear_all':
      return 'clear_all';
    default:
      return 'unknown';
  }
}

/**
 * Parses one spoken or typed sentence into ordered, pure actions.
 * Never guesses a price: unmatched names keep `unitPricePaise: null`.
 * @param raw What the shopkeeper said or typed.
 * @param items Current catalog.
 * @returns Ordered actions, payment mode and fix suggestions.
 */
export function parseUtterance(raw: string, items: CatalogItem[]): ParsedUtterance {
  const text = normalizeDigits(raw).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const paymentMode = detectPaymentMode(text);
  const stockMode = STOCK_PATTERN.test(text) && !QUERY_PATTERN.test(text);
  const actions: ParsedAction[] = [];
  for (const clause of splitClauses(text)) {
    const action = classifyClause(clause, items, stockMode);
    if (action) {
      actions.push(action);
    }
  }
  const merged = dedupeActions(actions);
  const suggestions = merged.flatMap((action) => {
    if (action.kind === 'unknown') {
      return action.suggestions;
    }
    if (action.kind === 'add' || action.kind === 'set_quantity') {
      return action.line.status === 'unknown' ? suggestItems(action.line.raw, items) : [];
    }
    if (action.kind === 'add_stock') {
      return action.update.status === 'unknown' ? suggestItems(action.update.raw, items) : [];
    }
    return [];
  });
  return { raw, intent: primaryIntent(merged), actions: merged, paymentMode, suggestions };
}
