import { DEFAULT_QTY } from '../domain/constants';
import type { CatalogItem, ParsedLine, PaymentMode, Unit } from '../domain/types';
import { isNumberToken, wordToNumber } from '../domain/numberWords';
import { normalizeUnitToken } from '../domain/units';
import { classifyScore, matchItem } from './Matcher';

const STOPWORDS = new Set([
  'ka', 'ki', 'ke', 'ko', 'mein', 'me', 'mai', 'se', 'hai', 'hain', 'ho', 'hua',
  'aur', 'and', 'the', 'a', 'an', 'add', 'karo', 'kar', 'kardo', 'karna', 'kijiye',
  'do', 'dedo', 'de', 'dena', 'dijiye', 'jodo', 'jod', 'jodna', 'daalo', 'dalo',
  'dala', 'dal', 'banao', 'bana', 'banado', 'bill', 'hisaab', 'list', 'naya', 'nayi',
  'stock', 'inventory', 'godown', 'maal', 'aaya', 'aaye', 'aana', 'aane', 'wala', 'wali',
  'chahiye', 'mujhe', 'zara', 'kripya', 'please', 'batao', 'bolo', 'boliye',
  'kitna', 'kitne', 'bacha', 'bachaa', 'baaki', 'baki', 'balance', 'update',
  'badha', 'badhao', 'badh', 'increase', 'hata', 'hatao', 'hataa', 'nikaal', 'nikal',
  'remove', 'delete', 'pakka', 'final', 'finalize', 'save', 'settle', 'payment',
  'mila', 'mili', 'aayi', 'cash', 'upi', 'nakad', 'jama', 'bhugtan',
  'sab', 'sabhi', 'poora', 'pura', 'all', 'clear', 'kya', 'kuch', 'thoda', 'bhi', 'abhi',
]);

/** Common Hinglish STT phonetic fixes */
const PHONETIC_FIXES: Record<string, string> = {
  oyaaz: 'pyaaz',
  oyaz: 'pyaaz',
  piyaz: 'pyaaz',
  pyaz: 'pyaaz',
  piaz: 'pyaaz',
  aalu: 'aloo',
  alu: 'aloo',
  tamatar: 'tamatar',
  cheeni: 'chini',
  aata: 'atta',
  ata: 'atta',
  chawal: 'chawal',
  chaawal: 'chawal',
  daal: 'dal',
  namak: 'namak',
  tel: 'oil',
};

function normalizeItemName(rawName: string): string {
  return rawName
    .split(/\s+/)
    .map((word) => PHONETIC_FIXES[word] ?? word)
    .join(' ');
}

export const REMOVE_PATTERN = /\b(hata|hatao|hataa|nikaal|nikal|remove|delete)\b/;
export const CLEAR_PATTERN = /\b(sab|sabhi|poora|pura|all)\b/;
export const FINALIZE_PATTERN = /\b(pakka|final|finalize|save|settle|payment|bhugtan)\b/;
export const QUERY_PATTERN = /(kitna|kitne|bacha|bachaa|baaki|baki|balance|how much|stock hai)/;
export const STOCK_PATTERN = /(\bstock\b|\binventory\b|\bgodown\b|\bmaal\b|\bjama\b|स्टॉक)/;

export function splitClauses(text: string): string[] {
  return text
    .replace(/[?:;,+]/g, ' | ')
    .split(/\s*\|\s*|\s+aur\s+|\s+and\s+|\s+तथा\s+|\s+और\s+/)
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);
}

export function tokenize(clause: string): string[] {
  return clause
    .replace(/(\p{N})(?=\p{L})/gu, '$1 ')
    .replace(/[^\p{L}\p{M}\p{N}.\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

export function meaningfulTokens(tokens: string[]): string[] {
  return tokens.filter(
    (token) => !STOPWORDS.has(token) && normalizeUnitToken(token) === null && !isNumberToken(token),
  );
}

export function detectPaymentMode(text: string): PaymentMode | null {
  if (/\b(upi|gpay|google pay|phonepe|paytm|online)\b/.test(text)) {
    return 'UPI';
  }
  if (/\b(cash|nakad|नकद)\b/.test(text)) {
    return 'CASH';
  }
  return null;
}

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
  const rawName = tokens
    .filter((token, index) => {
      if (index === qtyIndex || index === unitIndex) {
        return false;
      }
      return !STOPWORDS.has(token) && normalizeUnitToken(token) === null && !isNumberToken(token);
    })
    .join(' ')
    .trim();
  if (rawName.length === 0) {
    return null;
  }
  const normalizedName = normalizeItemName(rawName);
  const match = matchItem(normalizedName, items);
  return {
    raw: normalizedName,
    itemId: match.item?.id ?? null,
    name: match.item?.name ?? normalizedName,
    qty: qty > 0 ? qty : DEFAULT_QTY,
    unit: unit ?? match.item?.unit ?? 'kg',
    unitPricePaise: match.item?.pricePaise ?? null,
    score: match.score,
    status: match.item ? classifyScore(match.score) : 'unknown',
  };
}

export function isSetQuantity(clause: string): boolean {
  return (
    /(^|\s)ko(\s|$)/.test(clause) &&
    /\b(kar|karo|kardo|badal|badlo|change|set|badla)\b/.test(clause)
  );
}