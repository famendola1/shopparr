import type { CatalogItem, Store } from '../../../shared/types.js';
import { formatCents } from './money';

/** Map from `storeId` to remembered `priceCents` for a catalog item. */
export function itemStorePrices(item: CatalogItem | undefined): Map<number, number> {
  const prices = new Map<number, number>();
  if (!item) {
    return prices;
  }
  for (const link of item.stores) {
    if (link.priceCents !== null) {
      prices.set(link.storeId, link.priceCents);
    }
  }
  return prices;
}

/**
 * Store ids that have the lowest remembered price for `item`.
 *
 * Returns an empty set when fewer than two stores have a price, or when every
 * priced store has the exact same price (nothing is cheaper than anything else).
 */
export function cheapestStoreIds(item: CatalogItem | undefined): Set<number> {
  const prices = itemStorePrices(item);
  if (prices.size < 2) {
    return new Set();
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const price of prices.values()) {
    if (price < min) min = price;
    if (price > max) max = price;
  }
  if (min === max) {
    return new Set();
  }
  const best = new Set<number>();
  for (const [storeId, price] of prices) {
    if (price === min) {
      best.add(storeId);
    }
  }
  return best;
}

export interface CheapestHint {
  store: Store;
  priceCents: number;
  /** Positive cents saved compared to the current store, or null when current price is unknown. */
  savingsCents: number | null;
}

/**
 * Suggests the cheapest known store for `item` when the entry is not already
 * at one of the cheapest stores. Null when there is nothing useful to suggest.
 */
export function cheapestStoreHint(
  item: CatalogItem | undefined,
  stores: readonly Store[],
  currentStoreId: number | null,
): CheapestHint | null {
  const bestIds = cheapestStoreIds(item);
  if (bestIds.size === 0 || (currentStoreId !== null && bestIds.has(currentStoreId))) {
    return null;
  }
  const store = stores.find((candidate) => bestIds.has(candidate.id));
  if (!store) {
    return null;
  }
  const prices = itemStorePrices(item);
  const priceCents = prices.get(store.id);
  if (priceCents === undefined) {
    return null;
  }
  const currentPrice = currentStoreId !== null ? prices.get(currentStoreId) : undefined;
  const savingsCents =
    currentPrice !== undefined && currentPrice > priceCents ? currentPrice - priceCents : null;
  return { store, priceCents, savingsCents };
}

/** Plain-English hint for the move sheet header. */
export function formatCheapestHint(hint: CheapestHint): string {
  const price = formatCents(hint.priceCents);
  if (hint.savingsCents !== null) {
    return `Cheapest at ${hint.store.name} (${price}, saves ${formatCents(hint.savingsCents)}).`;
  }
  return `Cheapest at ${hint.store.name} (${price}).`;
}
