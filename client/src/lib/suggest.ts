import { nameKey } from '../../../shared/types.js';

/** 0: the text starts with the query. 1: a later word starts with it. 2: it appears anywhere. -1: no match. */
export type MatchTier = 0 | 1 | 2 | -1;

function isWordChar(char: string): boolean {
  return /[\p{L}\p{N}]/u.test(char);
}

/** How well `text` matches `query`. Case-insensitive; both are whitespace-normalized. */
export function matchTier(text: string, query: string): MatchTier {
  const needle = nameKey(query);
  if (needle === '') {
    return -1;
  }
  const haystack = nameKey(text);
  let index = haystack.indexOf(needle);
  if (index === -1) {
    return -1;
  }
  if (index === 0) {
    return 0;
  }
  while (index !== -1) {
    if (!isWordChar(haystack[index - 1])) {
      return 1;
    }
    index = haystack.indexOf(needle, index + 1);
  }
  return 2;
}

/**
 * Ranks options for a typed query: prefix matches first, then matches at the
 * start of a later word, then matches anywhere. Options keep their input
 * order inside each group. Returns at most `limit` options, and none for an
 * empty query.
 */
export function rankSuggestions<T>(
  options: readonly T[],
  query: string,
  getText: (option: T) => string,
  limit = 8,
): T[] {
  if (nameKey(query) === '' || limit <= 0) {
    return [];
  }
  const tiers: [T[], T[], T[]] = [[], [], []];
  for (const option of options) {
    const tier = matchTier(getText(option), query);
    if (tier !== -1) {
      tiers[tier].push(option);
    }
  }
  return [...tiers[0], ...tiers[1], ...tiers[2]].slice(0, limit);
}
