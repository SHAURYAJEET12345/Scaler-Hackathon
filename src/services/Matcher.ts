import {
  AMBIGUITY_MARGIN,
  MATCH_ACCEPT_THRESHOLD,
  MATCH_AMBER_THRESHOLD,
  SUGGESTION_LIMIT,
} from '../domain/constants';
import type { CatalogItem, MatchStatus } from '../domain/types';

/** Result of matching one spoken name against the catalog. */
export interface MatchCandidate {
  item: CatalogItem | null;
  score: number;
}

/**
 * Normalises a word into a rough phonetic key so accents and spelling variants
 * ("chaval"/"chawal", "dudh"/"doodh") collapse onto one key.
 * @param text Raw spoken or typed text.
 * @returns Lowercase, de-duplicated phonetic key.
 */
export function phoneticKey(text: string): string {
  const cleaned = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ii/g, 'i')
    .replace(/uu/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/v/g, 'w')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/([a-z])\1+/g, '$1');
}

/**
 * Plain Levenshtein edit distance between two strings.
 * @param left First string.
 * @param right Second string.
 * @returns Minimum number of inserts, deletes or substitutions.
 */
export function levenshtein(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  if (left.length === 0) {
    return right.length;
  }
  if (right.length === 0) {
    return left.length;
  }
  let previous = Array.from({ length: right.length + 1 }, (_value, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      const insertion = (current[j - 1] ?? 0) + 1;
      const deletion = (previous[j] ?? 0) + 1;
      const substitution = (previous[j - 1] ?? 0) + cost;
      current[j] = Math.min(insertion, deletion, substitution);
    }
    previous = current;
  }
  return previous[right.length] ?? left.length;
}

/**
 * Turns an edit distance into a 0..1 similarity score.
 * @param left First string.
 * @param right Second string.
 * @returns 1 for identical strings, 0 for completely different ones.
 */
export function similarity(left: string, right: string): number {
  const longest = Math.max(left.length, right.length);
  if (longest === 0) {
    return 0;
  }
  return 1 - levenshtein(left, right) / longest;
}

/**
 * Scores one query against one catalog item, using its name and every alias.
 * @param query Spoken name, raw.
 * @param item Catalog item with aliases.
 * @returns Best similarity score between 0 and 1.
 */
export function scoreAgainstItem(query: string, item: CatalogItem): number {
  const queryKey = phoneticKey(query).replace(/\s/g, '');
  if (queryKey.length === 0) {
    return 0;
  }
  let best = 0;
  for (const candidate of [item.name, ...item.aliases]) {
    const candidateKey = phoneticKey(candidate).replace(/\s/g, '');
    if (candidateKey.length === 0) {
      continue;
    }
    if (candidateKey === queryKey) {
      return 1;
    }
    let score = similarity(queryKey, candidateKey);
    const shorter = Math.min(queryKey.length, candidateKey.length);
    if (shorter >= 4 && (candidateKey.startsWith(queryKey) || queryKey.startsWith(candidateKey))) {
      score = Math.max(score, 0.9);
    }
    best = Math.max(best, score);
  }
  return best;
}

/**
 * Maps a numeric score onto the three trust states of the app.
 * @param score Similarity score between 0 and 1.
 * @returns Accepted at 0.8+, needs confirmation at 0.5+, otherwise unknown.
 */
export function classifyScore(score: number): MatchStatus {
  if (score >= MATCH_ACCEPT_THRESHOLD) {
    return 'accepted';
  }
  if (score >= MATCH_AMBER_THRESHOLD) {
    return 'needs_confirmation';
  }
  return 'unknown';
}

/**
 * Finds the best catalog match for a spoken name, refusing to look confident
 * when two items score almost the same.
 * @param query Spoken name.
 * @param items Catalog to search.
 * @returns Best candidate and its score (never a price).
 */
export function matchItem(query: string, items: CatalogItem[]): MatchCandidate {
  const scored = items
    .map((item) => ({ item, score: scoreAgainstItem(query, item) }))
    .sort((left, right) => right.score - left.score);
  const top = scored[0];
  if (!top) {
    return { item: null, score: 0 };
  }
  if (classifyScore(top.score) === 'unknown') {
    return { item: null, score: top.score };
  }
  const runnerUp = scored[1];
  const looksExact = top.score > 0.99;
  if (!looksExact && runnerUp && runnerUp.score >= top.score - AMBIGUITY_MARGIN) {
    const cautionScore = (MATCH_ACCEPT_THRESHOLD + MATCH_AMBER_THRESHOLD) / 2;
    return { item: top.item, score: Math.min(top.score, cautionScore) };
  }
  return top;
}

/**
 * Offers the closest item names as fix chips for an unclear word.
 * @param query Spoken name that failed to match.
 * @param items Catalog to search.
 * @param limit Maximum number of suggestions.
 * @returns Item names ordered by score.
 */
export function suggestItems(
  query: string,
  items: CatalogItem[],
  limit: number = SUGGESTION_LIMIT,
): string[] {
  const ranked = items
    .map((item) => ({ name: item.name, score: scoreAgainstItem(query, item) }))
    .sort((left, right) => right.score - left.score);
  const positive = ranked.filter((entry) => entry.score > 0);
  return (positive.length > 0 ? positive : ranked).slice(0, limit).map((entry) => entry.name);
}
