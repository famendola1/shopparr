import type { CatalogItem, ListEntry } from '../../../shared/types.js';

/** How much of the app's data points at one store. */
export interface StoreUsage {
  /** Catalog items associated with the store. */
  itemCount: number;
  /** Entries on the shopping list at the store, checked or not. */
  entryCount: number;
}

export interface StoreUsageIndex {
  /** Usage per store id. Stores nothing points at are missing: read with `usageOf`. */
  byStore: ReadonlyMap<number, StoreUsage>;
  /** Entries on the list with no store, the "Anywhere" group. */
  anywhereEntryCount: number;
}

const NO_USAGE: StoreUsage = Object.freeze({ itemCount: 0, entryCount: 0 });

/** Counts, in one pass over each collection, what every store is used by. */
export function countStoreUsage(
  items: readonly Pick<CatalogItem, 'stores'>[],
  entries: readonly Pick<ListEntry, 'storeId'>[],
): StoreUsageIndex {
  const byStore = new Map<number, StoreUsage>();
  const usageFor = (storeId: number): StoreUsage => {
    let usage = byStore.get(storeId);
    if (!usage) {
      usage = { itemCount: 0, entryCount: 0 };
      byStore.set(storeId, usage);
    }
    return usage;
  };

  for (const item of items) {
    for (const link of item.stores) {
      usageFor(link.storeId).itemCount += 1;
    }
  }

  let anywhereEntryCount = 0;
  for (const entry of entries) {
    if (entry.storeId === null) {
      anywhereEntryCount += 1;
    } else {
      usageFor(entry.storeId).entryCount += 1;
    }
  }

  return { byStore, anywhereEntryCount };
}

/** Usage of one store. Zeros for null (no store) and for a store nothing uses. */
export function usageOf(index: StoreUsageIndex, storeId: number | null | undefined): StoreUsage {
  return (storeId != null ? index.byStore.get(storeId) : undefined) ?? NO_USAGE;
}

/** `"1 store"`, `"5 stores"`, `"0 stores"`. The plural defaults to the singular plus "s". */
export function countNoun(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Meta line of a store row: `"12 items · 3 on the list"`. */
export function describeStoreUsage({ itemCount, entryCount }: StoreUsage): string {
  if (itemCount === 0 && entryCount === 0) {
    return 'No items yet';
  }
  const items = itemCount === 0 ? 'No items' : countNoun(itemCount, 'item');
  const onList = entryCount === 0 ? 'none on the list' : `${entryCount} on the list`;
  return `${items} · ${onList}`;
}

/** Meta line of the Anywhere row: how many list entries have no store. */
export function describeAnywhereUsage(entryCount: number): string {
  return entryCount === 0 ? 'Nothing on the list' : `${entryCount} on the list`;
}

/** One paragraph of the delete confirmation. `emphasis` is the count to make bold; it may be empty. */
export interface DeletionLine {
  key: 'items' | 'entries' | 'unused';
  emphasis: string;
  text: string;
}

/** What deleting a store does to the catalog and to the list, with the real counts. */
export function describeStoreDeletion({ itemCount, entryCount }: StoreUsage): DeletionLine[] {
  if (itemCount === 0 && entryCount === 0) {
    return [
      {
        key: 'unused',
        emphasis: '',
        text: 'No items use this store and nothing on your list is at it, so nothing else changes.',
      },
    ];
  }
  const items: DeletionLine =
    itemCount === 0
      ? { key: 'items', emphasis: '', text: 'No items use this store.' }
      : {
          key: 'items',
          emphasis: countNoun(itemCount, 'item'),
          text: `will lose this store and any ${itemCount === 1 ? 'price' : 'prices'} saved for it.`,
        };
  const entries: DeletionLine =
    entryCount === 0
      ? { key: 'entries', emphasis: '', text: 'Nothing on your list is at this store.' }
      : {
          key: 'entries',
          emphasis: countNoun(entryCount, 'list entry', 'list entries'),
          text:
            entryCount === 1
              ? 'will move to Anywhere and keep its price.'
              : 'will move to Anywhere and keep their prices.',
        };
  return [items, entries];
}
