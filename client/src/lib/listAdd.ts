import { normalizeName } from '../../../shared/types.js';
import type { AddListEntryRequest, CatalogItem, ItemStoreLink } from '../../../shared/types.js';

/**
 * Where the add bar will put the next entry.
 * - `auto`: the user has not chosen. The server uses the item's default store.
 * - `store`: this store.
 * - `anywhere`: no store, even when the item has a default one.
 */
export type StoreChoice =
  | { kind: 'auto' }
  | { kind: 'store'; storeId: number }
  | { kind: 'anywhere' };

export const AUTO_CHOICE: StoreChoice = { kind: 'auto' };

/** The item's default store association, if it has one. */
export function defaultStoreLink(item: CatalogItem | undefined): ItemStoreLink | undefined {
  return item?.stores.find((link) => link.isDefault);
}

/**
 * The choice after the user picks a suggestion: its default store becomes the
 * visible choice. An item without a default store leaves the choice as it is.
 */
export function choiceAfterSuggestion(current: StoreChoice, item: CatalogItem): StoreChoice {
  const link = defaultStoreLink(item);
  return link ? { kind: 'store', storeId: link.storeId } : current;
}

/**
 * The store id the next entry will land in, or null for Anywhere. `item` is
 * the catalog item the typed name matches, if any.
 */
export function landingStoreId(choice: StoreChoice, item: CatalogItem | undefined): number | null {
  switch (choice.kind) {
    case 'store':
      return choice.storeId;
    case 'anywhere':
      return null;
    case 'auto':
      return defaultStoreLink(item)?.storeId ?? null;
  }
}

/**
 * The body for `POST /api/list`, or null when the name is empty. `auto` omits
 * `storeId`, a store sends its id and `anywhere` sends null.
 */
export function buildAddRequest(rawName: string, choice: StoreChoice): AddListEntryRequest | null {
  const name = normalizeName(rawName);
  if (name === '') {
    return null;
  }
  switch (choice.kind) {
    case 'store':
      return { name, storeId: choice.storeId };
    case 'anywhere':
      return { name, storeId: null };
    case 'auto':
      return { name };
  }
}
