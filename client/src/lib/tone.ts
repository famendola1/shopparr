import type { Store, StoreColor } from '../../../shared/types.js';

/** Class for a color token: `tone-red`, `tone-sky` and so on. */
export function toneClass(color: StoreColor): string {
  return `tone-${color}`;
}

/** Class for a store, or `tone-neutral` for Anywhere (null or undefined). */
export function storeToneClass(store: Pick<Store, 'color'> | null | undefined): string {
  return store ? toneClass(store.color) : 'tone-neutral';
}

/** Human name of a color token: `"Red"`, `"Sky"`. */
export function colorLabel(color: StoreColor): string {
  return color.charAt(0).toUpperCase() + color.slice(1);
}
