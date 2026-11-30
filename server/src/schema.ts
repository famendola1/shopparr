import {
  STORE_COLORS,
  type CatalogItem,
  type ItemStoreLink,
  type ListEntry,
  type SizeUnit,
  type Store,
  type StoreColor,
} from '../../shared/types.js';

/**
 * `name_key` holds `nameKey(name)` and carries the UNIQUE index, so identity is
 * case-insensitive for every script (SQLite NOCASE only folds ASCII).
 *
 * Row ids use AUTOINCREMENT so they are never reused and always grow. That
 * makes "order by id" the same as "order by creation", which the default-store
 * rule (oldest association wins) and the entry sort order both rely on.
 *
 * `entries.price_custom` is the hidden "price is custom" flag. It never leaves
 * the server.
 */
export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS item_stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    price_cents INTEGER,
    size_value REAL,
    size_unit TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE (item_id, store_id)
  );

  CREATE INDEX IF NOT EXISTS idx_item_stores_store_id ON item_stores(store_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_item_stores_one_default
    ON item_stores(item_id) WHERE is_default = 1;

  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    quantity REAL NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    price_cents INTEGER,
    price_custom INTEGER NOT NULL DEFAULT 0,
    store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
    checked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_entries_store_id ON entries(store_id);
  CREATE INDEX IF NOT EXISTS idx_entries_item_id ON entries(item_id);
`;

export interface StoreRow {
  id: number;
  name: string;
  name_key: string;
  color: string;
  created_at: string;
}

export interface ItemRow {
  id: number;
  name: string;
  name_key: string;
  created_at: string;
}

export interface LinkRow {
  id: number;
  item_id: number;
  store_id: number;
  price_cents: number | null;
  size_value: number | null;
  size_unit: string | null;
  is_default: number;
}

export interface EntryRow {
  id: number;
  item_id: number | null;
  name: string;
  quantity: number;
  note: string;
  price_cents: number | null;
  price_custom: number;
  store_id: number | null;
  checked: number;
  created_at: string;
}

export function toStore(row: StoreRow): Store {
  return {
    id: row.id,
    name: row.name,
    color: row.color as StoreColor,
    createdAt: row.created_at,
  };
}

function toLink(row: LinkRow): ItemStoreLink {
  return {
    storeId: row.store_id,
    priceCents: row.price_cents,
    sizeValue: row.size_value,
    sizeUnit: (row.size_unit as SizeUnit | null) ?? null,
    isDefault: row.is_default === 1,
  };
}

/** Default store first, then the order the stores were associated. */
function compareLinks(a: LinkRow, b: LinkRow): number {
  return b.is_default - a.is_default || a.id - b.id;
}

export function toCatalogItem(row: ItemRow, links: LinkRow[]): CatalogItem {
  return {
    id: row.id,
    name: row.name,
    stores: [...links].sort(compareLinks).map(toLink),
    createdAt: row.created_at,
  };
}

/** Maps a row to the wire type. The custom-price flag is dropped on purpose. */
export function toListEntry(row: EntryRow): ListEntry {
  return {
    id: row.id,
    itemId: row.item_id,
    name: row.name,
    quantity: row.quantity,
    note: row.note,
    priceCents: row.price_cents,
    storeId: row.store_id,
    checked: row.checked === 1,
    createdAt: row.created_at,
  };
}

// A fixed locale keeps the order the same on every host. "accent" ignores case
// but still tells "e" from "é". "numeric" puts "Aisle 2" before "Aisle 10".
const nameCollator = new Intl.Collator('en', { sensitivity: 'accent', numeric: true });

/** Sorts rows by name the way a person would, with the id as a stable tie-break. */
export function compareByName<T extends { id: number; name: string }>(a: T, b: T): number {
  return nameCollator.compare(a.name, b.name) || a.id - b.id;
}

/**
 * Picks the color for a store created without one: the first token no store
 * uses yet, otherwise the least used token. Ties go to the earlier token in
 * `STORE_COLORS`.
 */
export function pickStoreColor(usedColors: readonly string[]): StoreColor {
  const counts = new Map<string, number>();
  for (const color of usedColors) {
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  let best: StoreColor = STORE_COLORS[0];
  for (const color of STORE_COLORS) {
    if ((counts.get(color) ?? 0) < (counts.get(best) ?? 0)) {
      best = color;
    }
  }
  return best;
}
