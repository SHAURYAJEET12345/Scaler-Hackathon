import { formatINRNumber } from './money';
import { formatQty, unitSpeechLabel } from './units';
import type { BillLine, CatalogItem, ParsedStockUpdate, Unit } from './types';

/**
 * Joins phrases the way Hinglish speakers do: "a, b, aur c".
 * @param parts Phrases to join.
 * @returns One readable phrase.
 */
function joinHinglish(parts: string[]): string {
  if (parts.length <= 1) {
    return parts[0] ?? '';
  }
  return `${parts.slice(0, -1).join(', ')}, aur ${parts[parts.length - 1] ?? ''}`;
}

/**
 * Describes a bill line for speech, e.g. "2 kilo aloo".
 * @param line Bill or parsed line with qty, unit and name.
 * @returns Spoken description.
 */
function describeLine(line: { qty: number; unit: Unit; name: string }): string {
  return `${formatQty(line.qty)} ${unitSpeechLabel(line.unit)} ${line.name.toLowerCase()}`;
}

/**
 * Spoken reply after items were added to the draft bill.
 * @param lines Lines that were just added or increased.
 * @param totalPaise Current bill total.
 * @returns Sentence ending with a confirmation question.
 */
export function buildAddSentence(lines: BillLine[], totalPaise: number): string {
  const list = joinHinglish(lines.map(describeLine));
  return `${list}. Total ${formatINRNumber(totalPaise)} hua. Confirm karein ya aur item jodein?`;
}

/**
 * Spoken reply after quantities changed or lines were removed.
 * @param changes Phrases such as "aloo 3 kilo kar diya".
 * @param totalPaise Current bill total.
 * @returns Sentence with the new total.
 */
export function buildModifySentence(changes: string[], totalPaise: number): string {
  return `Theek hai, ${joinHinglish(changes)}. Naya total ${formatINRNumber(totalPaise)} hai.`;
}

/**
 * Spoken reply after stock was received.
 * @param updates Parsed stock updates.
 * @returns Sentence such as "20 kilo chawal stock mein jud gaya."
 */
export function buildStockAddedSentence(updates: ParsedStockUpdate[]): string {
  const list = joinHinglish(updates.map(describeLine));
  return `${list} stock mein jud gaya.`;
}

/**
 * Spoken answer to "kitna bacha hai?".
 * @param item Catalog item with current available stock.
 * @returns Sentence with the remaining quantity.
 */
export function buildStockQuerySentence(item: CatalogItem): string {
  return `${item.name} ka ${formatQty(item.stock)} ${unitSpeechLabel(item.unit)} stock baaki hai.`;
}

/**
 * Spoken reply after a bill is saved.
 * @param totalTodayPaise Today's turnover in paise including this sale.
 * @returns Sentence with today's total.
 */
export function buildSaleSentence(totalTodayPaise: number): string {
  return `Bill save ho gaya. Aaj ki kul bikri ${formatINRNumber(totalTodayPaise)} hai.`;
}

/**
 * Spoken reply when a word could not be matched at all.
 * @param raw The unclear words.
 * @returns Retry question.
 */
export function buildUnknownSentence(raw: string): string {
  return `Mujhe '${raw}' samajh nahi aaya. Kya aap dobara bolenge ya list se chunein?`;
}

/**
 * Spoken reply when a guess is only partly confident.
 * @param raw The unclear words.
 * @param guess Best matching item name, if any.
 * @returns Confirmation question naming the guess.
 */
export function buildAmbiguousSentence(raw: string, guess: string | null): string {
  if (!guess) {
    return buildUnknownSentence(raw);
  }
  return `'${raw}' se aapka matlab ${guess} hai? Confirm karein ya list se chunein.`;
}

/**
 * Warning shown when an addition would push stock negative.
 * @param name Item name.
 * @param available Available stock.
 * @param unit Item unit.
 * @param requested Requested quantity.
 * @returns Warning sentence; nothing is committed.
 */
export function buildStockWarningSentence(
  name: string,
  available: number,
  unit: Unit,
  requested: number,
): string {
  return `${name} ka sirf ${formatQty(available)} ${unitSpeechLabel(unit)} stock hai, ${formatQty(requested)} nahi jod sakta.`;
}

/**
 * Asks before clearing the whole bill.
 * @returns Confirmation question.
 */
export function buildClearConfirmSentence(): string {
  return 'Kya aap poora bill hata dena chahte hain? Haan ya na boliye.';
}

/**
 * Reply after the shopkeeper confirms clearing.
 * @returns Confirmation sentence.
 */
export function buildClearDoneSentence(): string {
  return 'Theek hai, poora bill hata diya.';
}

/**
 * Reply when the shopkeeper declines clearing.
 * @returns Confirmation sentence.
 */
export function buildKeepBillSentence(): string {
  return 'Theek hai, bill waise hi rehne diya.';
}

/**
 * Reply when asked to remove an item that is not on the bill.
 * @param name Item name.
 * @returns Explanation plus retry question.
 */
export function buildRemoveMissingSentence(name: string): string {
  return `${name} bill mein nahi hai. Kya aap dobara bolenge ya list se chunein?`;
}

/**
 * Asks which settlement mode was used.
 * @returns Payment question.
 */
export function buildPaymentQuestionSentence(): string {
  return 'Payment kaise mila — UPI ya cash?';
}

/**
 * Blocks finalising while amber rows are unconfirmed.
 * @returns Short instruction.
 */
export function buildPendingConfirmSentence(): string {
  return 'Pehle amber wala item confirm karein, phir bill pakka hoga.';
}

/**
 * Reply when asked to finalise an empty bill.
 * @returns Short instruction.
 */
export function buildEmptyBillSentence(): string {
  return 'Bill khali hai. Pehle kuch item jodiye.';
}

/**
 * Reply after an amber row was resolved to a known item.
 * @param name Resolved item name.
 * @param qty Quantity.
 * @param unit Item unit.
 * @param totalPaise Current bill total.
 * @returns Confirmation sentence with the new total.
 */
export function buildResolvedSentence(
  name: string,
  qty: number,
  unit: Unit,
  totalPaise: number,
): string {
  return `Theek hai, ${formatQty(qty)} ${unitSpeechLabel(unit)} ${name.toLowerCase()} jod diya. Naya total ${formatINRNumber(totalPaise)} hai.`;
}
