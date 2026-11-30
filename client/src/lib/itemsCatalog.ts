import { NAME_MAX_LENGTH, nameKey, normalizeName } from '../../../shared/types.js';
import type { CatalogItem, Store } from '../../../shared/types.js';

/** Heading for names that do not start with a letter. */
export const ITEMS_OTHER_LETTER = '#';

export interface ItemsLetterGroup {
  /** An uppercase letter, or `#`. */
  letter: string;
  /** In the order they were given. */
  items: CatalogItem[];
}

/** Lowercase, single spaces, no accents: `"Crème  Fraîche"` becomes `"creme fraiche"`. */
function searchKey(text: string): string {
  return nameKey(text).normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * Heading an item is listed under: its first letter, uppercase and without
 * its accent, or `#` when the name starts with a digit or a symbol.
 */
export function itemLetter(name: string): string {
  const first = Array.from(normalizeName(name).normalize('NFD'))[0] ?? '';
  return /\p{L}/u.test(first) ? first.toUpperCase() : ITEMS_OTHER_LETTER;
}

/**
 * Items that match what the user typed in the search box. Every typed word
 * must appear in the item name or in the name of a store the item is sold at,
 * so `costco` lists what Costco sells and `costco milk` narrows that down.
 * Case and accents are ignored. The order of `items` is kept.
 */
export function filterItems(
  items: readonly CatalogItem[],
  stores: readonly Store[],
  query: string,
): CatalogItem[] {
  const words = searchKey(query).split(' ').filter(Boolean);
  if (words.length === 0) {
    return [...items];
  }
  const storeKeys = new Map(stores.map((store) => [store.id, searchKey(store.name)]));
  return items.filter((item) => {
    const texts = [searchKey(item.name)];
    for (const link of item.stores) {
      const storeKey = storeKeys.get(link.storeId);
      if (storeKey !== undefined) {
        texts.push(storeKey);
      }
    }
    return words.every((word) => texts.some((text) => text.includes(word)));
  });
}

/**
 * Splits items into letter groups. Groups appear in the order their first
 * item does, and items keep their order inside a group, so a list the server
 * sorted A to Z stays A to Z.
 */
export function groupItemsByLetter(items: readonly CatalogItem[]): ItemsLetterGroup[] {
  const groups = new Map<string, CatalogItem[]>();
  for (const item of items) {
    const letter = itemLetter(item.name);
    const group = groups.get(letter);
    if (group) {
      group.push(item);
    } else {
      groups.set(letter, [item]);
    }
  }
  return Array.from(groups, ([letter, grouped]) => ({ letter, items: grouped }));
}

/** `"42 items"`, `"1 item"`, or `"3 of 42 items"` while a search hides some. */
export function itemsCountLabel(total: number, shown: number = total): string {
  const noun = total === 1 ? 'item' : 'items';
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
}

/** Why a typed item name cannot be saved, or null when it can. */
export function itemsNameError(raw: string): string | null {
  const name = normalizeName(raw);
  if (name === '') {
    return 'Enter a name.';
  }
  if (name.length > NAME_MAX_LENGTH) {
    return `Use ${NAME_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}
