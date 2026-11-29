import { DEFAULT_QTY } from '../domain/constants';
import type { CatalogItem, ParsedLine, PaymentMode, Unit } from '../domain/types';
import { isNumberToken, wordToNumber } from '../domain/numberWords';
import { normalizeUnitToken } from '../domain/units';
import { classifyScore, matchItem } from './Matcher';

/** Words that never belong in an item name. */
const STOPWORDS = new Set([
  'ka',
  'ki',
  'ke',
  'ko',
  'mein',
  'me',
  'se',
  'hai',
  'hain',
  'ho',
  'hua',
  'aur',
  'and',
  'the',
  'a',
  'an',
  'add',
  'karo',
  'kar',
  'kardo',
  'karna',
  'kijiye',
  'do',
  'dedo',
  'de',
  'dena',
  'dijiye',
  'jodo',
  'jod',
  'jodna',
  'daalo',
  'dalo',
  'dala',
  'dal',
  'banao',
  'bana',
  'banado',
  'bill',
  'hisaab',
  'list',
  'naya',
  'nayi',
  'stock',
  'aaya',
  'aaye',
  'aana',
  'aane',
  'wala',
  'wali',
  'chahiye',
  'mujhe',
  'zara',
  'kripya',
  'please',
  'batao',
  'bolo',
  'boliye',
  'kitna',
  'kitne',
  'bacha',
  'bachaa',
  'baaki',
  'baki',
  'balance',
  'update',
  'badha',
  'badhao',
  'badh',
  'increase',
  'hata',
  'hatao',
  'hataa',
  'nikaal',
  'nikal',
  'remove',
  'delete',
  'pakka',
  'final',
  'finalize',
  'save',
  'settle',
  'payment',
  'mila',
  'mili',
  'aayi',
  'cash',
  'upi',
  'nakad',
  'jama',
  'bhugtan',
  'sab',
  'sabhi',
  'poora',
  'pura',
  'all',
  'clear',
  'kya',
  'kuch',
  'thoda',
  'bhi',
  'abhi',
]);

/** Verbs that mean "delete this line". */
export const REMOVE_PATTERN = /\b(hata|hatao|hataa|nikaal|nikal|remove|delete)\b/;
/** Words that mean "everything". */
export const CLEAR_PATTERN = /\b(sab|sabhi|poora|pura|all)\b/;
/** Words that mean "close the bill". */
export const FINALIZE_PATTERN = /(pakka|final|finalize|save|settle|payment|bhugtan|jama)/;
/** Words that ask for a stock count. */
export const QUERY_PATTERN = /(kitna|kitne|bacha|bachaa|baaki|baki|balance|how much|stock hai)/;
/** The word that switches a sentence into stock-receipt mode. */
export const STOCK_PATTERN = /\bstock\b/;

/**
 * Splits one spoken sentence into clauses on commas, colons and "aur".
 * @param text Normalised sentence.
 * @returns Non-empty clauses in spoken order.
 */
export function splitClauses(text: string): string[] {
  return text
    .replace(/[?:;,+]/g, ' | ')
    .split(/\s*\|\s*|\s+aur\s+|\s+and\s+|\s+तथा\s+|\s+और\s+/)
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);
}

/**
 * Splits a clause into clean word tokens while keeping decimals, Devanagari
 * letters and Devanagari vowel marks.
 * @param clause One clause of the sentence.
 * @returns Tokens with punctuation stripped.
 */
export function tokenize(clause: string): string[] {
  return clause
    .replace(/(\p{N})(?=\p{L})/gu, '$1 ')
    .replace(/[^\p{L}\p{M}\p{N}.\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

/**
 * Keeps only the tokens that could be an item name.
 * @param tokens Tokenised clause.
 * @returns Tokens without stopwords, units and numbers.
 */
export function meaningfulTokens(tokens: string[]): string[] {
  return tokens.filter(
    (token) => !STOPWORDS.has(token) && normalizeUnitToken(token) === null && !isNumberToken(token),
  );
}

/**
 * Detects the settlement mode mentioned in a sentence.
 * @param text Normalised sentence.
 * @returns UPI, CASH or null when no mode was spoken.
 */
export function detectPaymentMode(text: string): PaymentMode | null {
  if (/\b(upi|gpay|google pay|phonepe|paytm|online)\b/.test(text)) {
    return 'UPI';
  }
  if (/\b(cash|nakad|नकद)\b/.test(text)) {
    return 'CASH';
  }
  return null;
}

/**
 * Extracts quantity, unit and item name from a clause.
 * @param tokens Tokenised clause.
 * @param items Catalog used to resolve the name.
 * @returns Parsed line, or null when the clause has no quantity + name.
 */
export function extractQuantity(tokens: string[], items: CatalogItem[]): ParsedLine | null {
  let qtyIndex = -1;
  let qty: number | null = null;
  for (let index = 0; index < tokens.length; index += 1) {
    const value = wordToNumber(tokens[index] ?? '');
    if (value !== null) {
      qtyIndex = index;
      qty = value;
      break;
    }
  }
  if (qty === null || qtyIndex < 0) {
    return null;
  }
  let unitIndex = -1;
  let unit: Unit | null = null;
  for (let index = qtyIndex + 1; index < tokens.length && index <= qtyIndex + 2; index += 1) {
    const parsedUnit = normalizeUnitToken(tokens[index] ?? '');
    if (parsedUnit) {
      unitIndex = index;
      unit = parsedUnit;
      break;
    }
  }
  const name = tokens
    .filter((token, index) => {
      if (index === qtyIndex || index === unitIndex) {
        return false;
      }
      return !STOPWORDS.has(token) && normalizeUnitToken(token) === null && !isNumberToken(token);
    })
    .join(' ')
    .trim();
  if (name.length === 0) {
    return null;
  }
  const match = matchItem(name, items);
  return {
    raw: name,
    itemId: match.item?.id ?? null,
    name: match.item?.name ?? name,
    qty: qty > 0 ? qty : DEFAULT_QTY,
    unit: unit ?? match.item?.unit ?? 'kg',
    unitPricePaise: match.item?.pricePaise ?? null,
    score: match.score,
    status: match.item ? classifyScore(match.score) : 'unknown',
  };
}

/**
 * Tells whether a clause changes the quantity of an existing bill line.
 * @param clause Clause text.
 * @returns True for "aloo ko teen kilo kar do".
 */
export function isSetQuantity(clause: string): boolean {
  return (
    /(^|\s)ko(\s|$)/.test(clause) &&
    /\b(kar|karo|kardo|badal|badlo|change|set|badla)\b/.test(clause)
  );
}
