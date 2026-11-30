import type { AppState, StatePatch } from '../../../shared/types.js';

export const EMPTY_STATE: AppState = { stores: [], items: [], entries: [] };

/**
 * Applies the `state` patch of a mutation response: every collection in the
 * patch replaces the current one, the rest are kept. Returns the same object
 * when the patch is empty so React can skip the update.
 */
export function mergeStatePatch(state: AppState, patch: StatePatch | null | undefined): AppState {
  if (!patch) {
    return state;
  }
  const { stores, items, entries } = patch;
  if (stores === undefined && items === undefined && entries === undefined) {
    return state;
  }
  return {
    stores: stores ?? state.stores,
    items: items ?? state.items,
    entries: entries ?? state.entries,
  };
}
