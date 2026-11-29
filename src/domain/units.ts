import type { Unit } from './types';

/** Spoken and typed unit words mapped onto canonical units. */
const UNIT_WORDS: Record<string, Unit> = {
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  किलो: 'kg',
  केजी: 'kg',
  l: 'L',
  lt: 'L',
  ltr: 'L',
  litre: 'L',
  litres: 'L',
  liter: 'L',
  liters: 'L',
  लीटर: 'L',
  pkt: 'pkt',
  pkts: 'pkt',
  packet: 'pkt',
  packets: 'pkt',
  pack: 'pkt',
  पैकेट: 'pkt',
  bottle: 'bottle',
  bottles: 'bottle',
  botl: 'bottle',
  बोतल: 'bottle',
};

/** Hindi-flavoured unit words used in spoken replies. */
const SPEECH_LABELS: Record<Unit, string> = {
  kg: 'kilo',
  L: 'litre',
  pkt: 'packet',
  bottle: 'bottle',
};

/** Short labels used in the UI and printed receipts. */
const SHORT_LABELS: Record<Unit, string> = {
  kg: 'kg',
  L: 'L',
  pkt: 'pkt',
  bottle: 'btl',
};

/**
 * Maps a spoken or typed unit token onto a canonical unit.
 * @param token Raw word, already lowercased.
 * @returns The unit, or null when the word is not a unit.
 */
export function normalizeUnitToken(token: string): Unit | null {
  return UNIT_WORDS[token] ?? null;
}

/**
 * Gives the Hinglish word for a unit, used when speaking totals.
 * @param unit Canonical unit.
 * @returns Spoken unit word such as "kilo" or "litre".
 */
export function unitSpeechLabel(unit: Unit): string {
  return SPEECH_LABELS[unit];
}

/**
 * Gives the compact unit label for tables and receipts.
 * @param unit Canonical unit.
 * @returns Short label such as "kg".
 */
export function unitShortLabel(unit: Unit): string {
  return SHORT_LABELS[unit];
}

/**
 * Removes trailing zeroes from a quantity without hiding meaningful decimals.
 * @param qty Quantity to display.
 * @returns Text such as "2", "2.5" or "0.25".
 */
export function formatQty(qty: number): string {
  return String(roundQty(qty));
}

/**
 * Rounds a quantity to two decimals so floating point noise never reaches the bill.
 * @param qty Raw quantity.
 * @returns Quantity rounded to hundredths.
 */
export function roundQty(qty: number): number {
  return Math.round(qty * 100) / 100;
}

/**
 * Tells whether a unit is sold loose (weight or volume) rather than counted.
 * @param unit Canonical unit.
 * @returns True for kg and litre.
 */
export function isLooseUnit(unit: Unit): boolean {
  return unit === 'kg' || unit === 'L';
}

/**
 * Formats a quantity and unit for display, e.g. "2.5 kg".
 * @param qty Quantity.
 * @param unit Canonical unit.
 * @returns Display string.
 */
export function formatQtyWithUnit(qty: number, unit: Unit): string {
  return `${formatQty(qty)} ${unitShortLabel(unit)}`;
}
