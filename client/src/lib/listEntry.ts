import { DEFAULT_QUANTITY, NAME_MAX_LENGTH, normalizeName } from '../../../shared/types.js';
import type { ListEntry, UpdateListEntryRequest } from '../../../shared/types.js';
import { formatCents, lineTotalCents } from './money';
import { formatQuantity } from './quantity';

/** Price times quantity for one entry, or null when it has no price. */
export function entryLineTotalCents(
  entry: Pick<ListEntry, 'priceCents' | 'quantity'>,
): number | null {
  return entry.priceCents === null ? null : lineTotalCents(entry.priceCents, entry.quantity);
}

/**
 * The quiet second line of a list row: `2 × $3.99`, or `Qty 2` without a
 * price. Null when the quantity is 1, because the line total already says it
 * all.
 */
export function entryMetaText(entry: Pick<ListEntry, 'priceCents' | 'quantity'>): string | null {
  if (entry.quantity === DEFAULT_QUANTITY) {
    return null;
  }
  const quantity = formatQuantity(entry.quantity);
  return entry.priceCents === null
    ? `Qty ${quantity}`
    : `${quantity} × ${formatCents(entry.priceCents)}`;
}

/** What the entry sheet edits. `base` is the entry as it was when the sheet opened. */
export interface EntryDraft {
  base: ListEntry;
  name: string;
  quantity: number;
  priceCents: number | null;
  storeId: number | null;
}

export function draftFromEntry(entry: ListEntry): EntryDraft {
  return {
    base: entry,
    name: entry.name,
    quantity: entry.quantity,
    priceCents: entry.priceCents,
    storeId: entry.storeId,
  };
}

/** The message to show under the name field, or null when the name is fine. */
export function entryNameError(rawName: string): string | null {
  const name = normalizeName(rawName);
  if (name === '') {
    return 'Name is required.';
  }
  if (name.length > NAME_MAX_LENGTH) {
    return `Name can be at most ${NAME_MAX_LENGTH} characters.`;
  }
  return null;
}

/** True when the store changed and the price was left alone, so the server picks the price. */
export function priceFollowsStore(draft: EntryDraft): boolean {
  return draft.storeId !== draft.base.storeId && draft.priceCents === draft.base.priceCents;
}

/**
 * The body for `PATCH /api/list/:id`: only the fields that differ from
 * `draft.base`. An untouched price is left out, so a store change lets the
 * server apply the new store's price. A cleared price is sent as null.
 */
export function buildEntryPatch(draft: EntryDraft): UpdateListEntryRequest {
  const { base } = draft;
  const patch: UpdateListEntryRequest = {};
  const name = normalizeName(draft.name);
  if (name !== base.name) {
    patch.name = name;
  }
  if (draft.quantity !== base.quantity) {
    patch.quantity = draft.quantity;
  }
  if (draft.priceCents !== base.priceCents) {
    patch.priceCents = draft.priceCents;
  }
  if (draft.storeId !== base.storeId) {
    patch.storeId = draft.storeId;
  }
  return patch;
}
