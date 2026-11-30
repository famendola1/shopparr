/**
 * Wire contracts shared by `server/` and `client/`.
 *
 * Keep this file free of Node-only and DOM-only APIs so both sides can import
 * it unchanged.
 */

/** Color tokens a store can use. The client maps each one to `.tone-<color>`. */
export const STORE_COLORS = [
  'red',
  'orange',
  'amber',
  'lime',
  'green',
  'teal',
  'sky',
  'blue',
  'indigo',
  'purple',
  'pink',
  'brown',
] as const;

export type StoreColor = (typeof STORE_COLORS)[number];

/** Label of the built-in group for entries that have no store. Not a real store. */
export const ANYWHERE_LABEL = 'Anywhere';

export const NAME_MAX_LENGTH = 80;
export const NOTE_MAX_LENGTH = 120;
export const DEFAULT_QUANTITY = 1;
export const MAX_QUANTITY = 9999;
/** Upper bound for any price, in cents ($100,000.00). */
export const MAX_PRICE_CENTS = 10_000_000;
/** Upper bound for package size on a store association. */
export const MAX_SIZE_VALUE = 100_000;

/** Configurable size units for store associations. */
export const SIZE_UNITS = [
  'ea',
  'oz',
  'lb',
  'g',
  'kg',
  'fl oz',
  'ml',
  'L',
  'gal',
  'ct',
  'pack',
] as const;

export type SizeUnit = (typeof SIZE_UNITS)[number];

export interface Store {
  id: number;
  name: string;
  color: StoreColor;
  createdAt: string;
}

/** One store a catalog item is known to be sold at. */
export interface ItemStoreLink {
  storeId: number;
  /** Remembered unit price at this store, in cents. Null when unknown. */
  priceCents: number | null;
  /** Optional package size (for example 64 for "64 oz"). Null when unset. */
  sizeValue: number | null;
  /** Unit for `sizeValue` (for example "oz"). Null when unset. */
  sizeUnit: SizeUnit | null;
  /**
   * True for the store new list entries of this item go to by default. It
   * starts as the first store ever associated with the item.
   */
  isDefault: boolean;
}

/** A remembered item. Edited on the Items page; these edits persist. */
export interface CatalogItem {
  id: number;
  name: string;
  /** Default store first, then in the order the stores were associated. */
  stores: ItemStoreLink[];
  createdAt: string;
}

/**
 * One line on the current shopping list. Name, quantity and price are copies:
 * editing them never changes the catalog item.
 */
export interface ListEntry {
  id: number;
  /** Catalog item this entry came from. Null once that item is deleted. */
  itemId: number | null;
  name: string;
  quantity: number;
  /** Optional unit or short note (for example "2 lb" or "unsalted"). Empty string when none. */
  note: string;
  /** Unit price in cents. Null when unknown. */
  priceCents: number | null;
  /** Store to buy it at. Null means the "Anywhere" group. */
  storeId: number | null;
  checked: boolean;
  createdAt: string;
}

/** Everything the client renders. `GET /api/state` returns all three lists. */
export interface AppState {
  /** Sorted by name, case-insensitive. */
  stores: Store[];
  /** Sorted by name, case-insensitive. */
  items: CatalogItem[];
  /** Sorted by creation order, oldest first. */
  entries: ListEntry[];
}

/**
 * Every mutation returns the collections it may have changed, each one in
 * full. The client replaces those collections and keeps the rest.
 */
export type StatePatch = Partial<AppState>;

/** Payload broadcast over `GET /api/events` whenever data changes. */
export interface StateEvent {
  state: StatePatch;
  /** The `X-Client-Id` header of the tab that triggered the change, if sent. */
  sourceId?: string;
}

export interface ApiError {
  error: string;
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export interface AddListEntryRequest {
  name: string;
  /**
   * Omit to use the item's default store (or Anywhere when it has none).
   * Pass null to force Anywhere. Pass an id to use that store, which also
   * associates the store with the item.
   */
  storeId?: number | null;
  /** Defaults to 1. */
  quantity?: number;
  /** Optional unit or short note. Defaults to empty string. */
  note?: string;
}

export interface UpdateListEntryRequest {
  name?: string;
  quantity?: number;
  note?: string;
  priceCents?: number | null;
  /** Null moves the entry to Anywhere. */
  storeId?: number | null;
  checked?: boolean;
}

export interface CreateStoreRequest {
  name: string;
  /** Omit to let the server pick the least used color. */
  color?: StoreColor;
}

export interface UpdateStoreRequest {
  name?: string;
  color?: StoreColor;
}

export interface CreateItemRequest {
  name: string;
}

export interface UpdateItemRequest {
  name?: string;
}

export interface PutItemStoreRequest {
  /** Omit to leave the price as is. Null removes the price. */
  priceCents?: number | null;
  /** Omit to leave the size as is. Null removes the size. */
  sizeValue?: number | null;
  /** Omit to leave the unit as is. Null removes the unit. */
  sizeUnit?: SizeUnit | null;
  /** Pass true to make this store the item's default. */
  isDefault?: true;
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export interface StateResponse {
  state: StatePatch;
}

export interface ListEntryResponse extends StateResponse {
  entry: ListEntry;
}

export interface ClearCheckedResponse extends StateResponse {
  removed: number;
}

export interface StoreResponse extends StateResponse {
  store: Store;
}

/** `created` is false when a store with that name already existed. */
export interface CreateStoreResponse extends StoreResponse {
  created: boolean;
}

export interface ItemResponse extends StateResponse {
  item: CatalogItem;
}

/** `created` is false when an item with that name already existed. */
export interface CreateItemResponse extends ItemResponse {
  created: boolean;
}

// ---------------------------------------------------------------------------
// Helpers used by both sides
// ---------------------------------------------------------------------------

/** Trims and collapses inner whitespace. Use before storing or comparing names. */
export function normalizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** Case-insensitive identity of a name. Two names are the same if their keys match. */
export function nameKey(raw: string): string {
  return normalizeName(raw).toLowerCase();
}

export function isStoreColor(value: unknown): value is StoreColor {
  return typeof value === 'string' && (STORE_COLORS as readonly string[]).includes(value);
}

export function isSizeUnit(value: unknown): value is SizeUnit {
  return typeof value === 'string' && (SIZE_UNITS as readonly string[]).includes(value);
}
