import { STORE_COLORS } from '../../../shared/types.js';
import type { Store, StoreColor } from '../../../shared/types.js';

/**
 * The color the server gives a new store when the client sends none: the
 * first token in `STORE_COLORS` that no store uses, or else the least used
 * token (the earliest one on a tie). Use it to preselect the color picker.
 */
export function pickStoreColor(stores: readonly Pick<Store, 'color'>[]): StoreColor {
  const counts = new Map<StoreColor, number>();
  for (const color of STORE_COLORS) {
    counts.set(color, 0);
  }
  for (const store of stores) {
    counts.set(store.color, (counts.get(store.color) ?? 0) + 1);
  }
  let best: StoreColor = STORE_COLORS[0];
  let bestCount = Number.POSITIVE_INFINITY;
  for (const color of STORE_COLORS) {
    const count = counts.get(color) ?? 0;
    if (count === 0) {
      return color;
    }
    if (count < bestCount) {
      best = color;
      bestCount = count;
    }
  }
  return best;
}
