import type { ListEntry, Store } from '../../../shared/types.js';
import { formatCents, lineTotalCents } from './money';

/** One store's part of the list, or the Anywhere group when `store` is null. */
export interface ListGroup {
  /** `anywhere` or `store-<id>`. Stable, so it can be a React key and part of an element id. */
  key: string;
  /** Null for the Anywhere group. */
  store: Store | null;
  /** Entries to buy first, then checked ones. Each part keeps the list's order (oldest first). */
  entries: ListEntry[];
  /** Entries still to buy. */
  openCount: number;
  checkedCount: number;
  /** Price times quantity, summed over the entries to buy that have a price. */
  totalCents: number;
  /** How many entries `totalCents` covers. Zero means there is no total to show. */
  pricedCount: number;
}

/** Counts and the estimated total for a set of entries. */
export interface ListSummary {
  openCount: number;
  checkedCount: number;
  totalCents: number;
  pricedCount: number;
}

/** Counts the entries and adds up what is still to buy. Checked and unpriced entries add nothing. */
export function summarizeEntries(entries: readonly ListEntry[]): ListSummary {
  const summary: ListSummary = { openCount: 0, checkedCount: 0, totalCents: 0, pricedCount: 0 };
  for (const entry of entries) {
    if (entry.checked) {
      summary.checkedCount += 1;
      continue;
    }
    summary.openCount += 1;
    if (entry.priceCents !== null) {
      summary.totalCents += lineTotalCents(entry.priceCents, entry.quantity);
      summary.pricedCount += 1;
    }
  }
  return summary;
}

/**
 * The quiet line under the page title: `6 to buy · about $42.10`. The total
 * is left out when nothing to buy has a price. Null for an empty list.
 */
export function summaryLine(summary: ListSummary): string | null {
  if (summary.openCount + summary.checkedCount === 0) {
    return null;
  }
  if (summary.openCount === 0) {
    return 'Everything is checked off';
  }
  const count = `${summary.openCount} to buy`;
  return summary.pricedCount > 0 ? `${count} · about ${formatCents(summary.totalCents)}` : count;
}

function makeGroup(store: Store | null, entries: readonly ListEntry[]): ListGroup {
  return {
    key: store ? `store-${store.id}` : 'anywhere',
    store,
    entries: [...entries.filter((entry) => !entry.checked), ...entries.filter((entry) => entry.checked)],
    ...summarizeEntries(entries),
  };
}

function compareStores(a: Store, b: Store): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id - b.id;
}

/**
 * Splits the list into the groups the List page shows: Anywhere first, then
 * stores A to Z. A group exists only when it has entries. An entry whose
 * store is not in `stores` (it was just deleted) falls back to Anywhere.
 */
export function groupEntries(entries: readonly ListEntry[], stores: readonly Store[]): ListGroup[] {
  const known = new Set(stores.map((store) => store.id));
  const anywhere: ListEntry[] = [];
  const byStore = new Map<number, ListEntry[]>();
  for (const entry of entries) {
    if (entry.storeId === null || !known.has(entry.storeId)) {
      anywhere.push(entry);
      continue;
    }
    const bucket = byStore.get(entry.storeId);
    if (bucket) {
      bucket.push(entry);
    } else {
      byStore.set(entry.storeId, [entry]);
    }
  }

  const groups: ListGroup[] = [];
  if (anywhere.length > 0) {
    groups.push(makeGroup(null, anywhere));
  }
  for (const store of [...stores].sort(compareStores)) {
    const bucket = byStore.get(store.id);
    if (bucket) {
      groups.push(makeGroup(store, bucket));
    }
  }
  return groups;
}

/**
 * Shows check marks the server has not confirmed yet. `overrides` maps an
 * entry id to the checked state the user just chose. Returns the same array
 * when nothing differs.
 */
export function applyCheckedOverrides(
  entries: readonly ListEntry[],
  overrides: ReadonlyMap<number, boolean>,
): readonly ListEntry[] {
  if (overrides.size === 0) {
    return entries;
  }
  let changed = false;
  const next = entries.map((entry) => {
    const checked = overrides.get(entry.id);
    if (checked === undefined || checked === entry.checked) {
      return entry;
    }
    changed = true;
    return { ...entry, checked };
  });
  return changed ? next : entries;
}

/** Real stores currently present on the list, in the same A to Z order as the groups. */
export function filterableStores(groups: readonly ListGroup[]): Store[] {
  const result: Store[] = [];
  for (const group of groups) {
    if (group.store !== null) {
      result.push(group.store);
    }
  }
  return result;
}

/**
 * Filters list groups to a single store while keeping the Anywhere group visible,
 * since Anywhere items can be picked up at any store. Null returns all groups.
 */
export function filterGroupsByStore(
  groups: readonly ListGroup[],
  storeId: number | null,
): readonly ListGroup[] {
  if (storeId === null) {
    return groups;
  }
  return groups.filter((group) => group.store === null || group.store.id === storeId);
}

/** Entries belonging to `storeId` or Anywhere. Null returns all entries. */
export function filterEntriesByStore(
  entries: readonly ListEntry[],
  storeId: number | null,
): readonly ListEntry[] {
  if (storeId === null) {
    return entries;
  }
  return entries.filter((entry) => entry.storeId === null || entry.storeId === storeId);
}
