import {
  DEFAULT_QUANTITY,
  NAME_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  normalizeName,
} from '../../../shared/types.js';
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
 * The quiet second line of a list row: quantity/unit price (when quantity is
 * not 1) and the optional note/unit, joined by a dot. Null when neither exists.
 */
export function entryMetaText(
  entry: Pick<ListEntry, 'priceCents' | 'quantity' | 'note'>,
): string | null {
  const parts: string[] = [];
  if (entry.quantity !== DEFAULT_QUANTITY) {
    const quantity = formatQuantity(entry.quantity);
    parts.push(
      entry.priceCents === null ? `Qty ${quantity}` : `${quantity} × ${formatCents(entry.priceCents)}`,
    );
  }
  const note = normalizeName(entry.note);
  if (note !== '') {
    parts.push(note);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** What the entry sheet edits. `base` is the entry as it was when the sheet opened. */
export interface EntryDraft {
  base: ListEntry;
  name: string;
  quantity: number;
  note: string;
  priceCents: number | null;
  storeId: number | null;
}

export function draftFromEntry(entry: ListEntry): EntryDraft {
  return {
    base: entry,
    name: entry.name,
    quantity: entry.quantity,
    note: entry.note,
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

/** The message to show under the note field, or null when the note is fine. */
export function entryNoteError(rawNote: string): string | null {
  const note = normalizeName(rawNote);
  if ([...note].length > NOTE_MAX_LENGTH) {
    return `Note can be at most ${NOTE_MAX_LENGTH} characters.`;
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
  const note = normalizeName(draft.note);
  if (note !== base.note) {
    patch.note = note;
  }
  if (draft.priceCents !== base.priceCents) {
    patch.priceCents = draft.priceCents;
  }
  if (draft.storeId !== base.storeId) {
    patch.storeId = draft.storeId;
  }
  return patch;
}
