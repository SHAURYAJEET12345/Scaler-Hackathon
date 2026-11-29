/** Number words in Roman Hinglish and Devanagari, including the common fractions. */
const NUMBER_WORDS: Record<string, number> = {
  ek: 1,
  ik: 1,
  एक: 1,
  do: 2,
  दो: 2,
  teen: 3,
  तीन: 3,
  char: 4,
  chaar: 4,
  चार: 4,
  panch: 5,
  paanch: 5,
  पांच: 5,
  पाँच: 5,
  chhe: 6,
  che: 6,
  छह: 6,
  saat: 7,
  सात: 7,
  aath: 8,
  आठ: 8,
  nau: 9,
  नौ: 9,
  das: 10,
  दस: 10,
  bees: 20,
  बीस: 20,
  pachas: 50,
  पचास: 50,
  adhaa: 0.5,
  adha: 0.5,
  aadha: 0.5,
  आधा: 0.5,
  dedh: 1.5,
  डेढ़: 1.5,
  डेढ: 1.5,
  dhai: 2.5,
  ढाई: 2.5,
  sawa: 1.25,
  सवा: 1.25,
  pav: 0.25,
  पाव: 0.25,
};

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/**
 * Replaces Devanagari digits with ASCII digits so numbers parse uniformly.
 * @param text Any mixed-script sentence.
 * @returns Sentence with Devanagari digits converted.
 */
export function normalizeDigits(text: string): string {
  return text.replace(/[०-९]/g, (digit) => {
    const index = DEVANAGARI_DIGITS.indexOf(digit);
    return index >= 0 ? String(index) : digit;
  });
}

/**
 * Converts one number token (digit string or Hindi word) into a number.
 * @param token A single word or numeric token.
 * @returns The quantity, or null when the token is not a number.
 */
export function wordToNumber(token: string): number | null {
  const word = normalizeDigits(token.trim().toLowerCase());
  if (word.length === 0) {
    return null;
  }
  if (/^\d+(\.\d+)?$/.test(word)) {
    return Number.parseFloat(word);
  }
  return NUMBER_WORDS[word] ?? null;
}

/**
 * Tells whether a token is a number word, used to strip it from item names.
 * @param token Candidate token.
 * @returns True when the token parses as a number.
 */
export function isNumberToken(token: string): boolean {
  return wordToNumber(token) !== null;
}
