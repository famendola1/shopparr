import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import {
  nameKey,
  type AppState,
  type CatalogItem,
  type ListEntry,
  type Store,
} from '../../shared/types.js';
import { HttpError } from './httpHelpers.js';
import { logger } from './logger.js';
import {
  SCHEMA_SQL,
  compareByName,
  pickStoreColor,
  toCatalogItem,
  toListEntry,
  toStore,
  type EntryRow,
  type ItemRow,
  type LinkRow,
  type StoreRow,
} from './schema.js';
import type {
  AddEntryInput,
  CreateStoreInput,
  PutItemStoreInput,
  UpdateEntryInput,
  UpdateItemInput,
  UpdateStoreInput,
} from './validation.js';

type Param = string | number | null;

function now(): string {
  return new Date().toISOString();
}

/**
 * All persistence and every product rule that touches more than one row.
 * Callers pass validated input. Methods throw `HttpError` 404 for unknown ids
 * and 409 for rename collisions.
 */
export class ShopparrDatabase {
  private readonly db: DatabaseSync;
  private readonly statements = new Map<string, StatementSync>();

  /** Pass `:memory:` in tests. With no path, uses `${DATA_DIR}/shopparr.db`. */
  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ||
      path.join(process.env.DATA_DIR || path.resolve(process.cwd(), 'data'), 'shopparr.db');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    // Every commit is flushed to disk before the request is answered, so a
    // change the app confirmed survives a crash, a kill or a power cut.
    this.db.exec('PRAGMA synchronous = FULL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA_SQL);
    this.migrate();
    logger.info('db', 'SQLite database opened', { path: resolvedPath, ...this.diagnostics() });
  }

  /** Adds columns introduced after the initial release without touching existing rows. */
  private migrate(): void {
    const entryCols = this.all<{ name: string }>('PRAGMA table_info(entries)');
    if (!entryCols.some((col) => col.name === 'note')) {
      this.db.exec("ALTER TABLE entries ADD COLUMN note TEXT NOT NULL DEFAULT '';");
    }
    const linkCols = this.all<{ name: string }>('PRAGMA table_info(item_stores)');
    if (!linkCols.some((col) => col.name === 'size_value')) {
      this.db.exec('ALTER TABLE item_stores ADD COLUMN size_value REAL;');
    }
    if (!linkCols.some((col) => col.name === 'size_unit')) {
      this.db.exec('ALTER TABLE item_stores ADD COLUMN size_unit TEXT;');
    }
  }

  close(): void {
    this.statements.clear();
    this.db.close();
  }

  /** Connection settings, for the startup log line and for tests. */
  diagnostics(): { journalMode: string; foreignKeys: boolean; synchronous: 'full' | 'other' } {
    const mode = this.db.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
    const fk = this.db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
    const sync = this.db.prepare('PRAGMA synchronous').get() as { synchronous: number };
    return {
      journalMode: mode.journal_mode,
      foreignKeys: fk.foreign_keys === 1,
      // SQLite reports FULL as 2.
      synchronous: sync.synchronous === 2 ? 'full' : 'other',
    };
  }

  // ---- Reads --------------------------------------------------------------

  getState(): AppState {
    return { stores: this.listStores(), items: this.listItems(), entries: this.listEntries() };
  }

  listStores(): Store[] {
    return this.all<StoreRow>('SELECT * FROM stores').sort(compareByName).map(toStore);
  }

  listItems(): CatalogItem[] {
    const linksByItem = new Map<number, LinkRow[]>();
    for (const link of this.all<LinkRow>('SELECT * FROM item_stores')) {
      const list = linksByItem.get(link.item_id);
      if (list) list.push(link);
      else linksByItem.set(link.item_id, [link]);
    }
    return this.all<ItemRow>('SELECT * FROM items')
      .sort(compareByName)
      .map((row) => toCatalogItem(row, linksByItem.get(row.id) ?? []));
  }

  listEntries(): ListEntry[] {
    return this.all<EntryRow>('SELECT * FROM entries ORDER BY id').map(toListEntry);
  }

  // ---- List entries -------------------------------------------------------

  addEntry(input: AddEntryInput): ListEntry {
    return this.transaction(() => {
      if (typeof input.storeId === 'number') this.requireStore(input.storeId);
      const { row: item } = this.findOrCreateItem(input.name);

      // No storeId: the item's default store. Null: Anywhere. An id: that
      // store, associated with the item on the way.
      let link: LinkRow | undefined;
      if (input.storeId === undefined) {
        link = this.get<LinkRow>(
          'SELECT * FROM item_stores WHERE item_id = ? AND is_default = 1',
          item.id,
        );
      } else if (input.storeId !== null) {
        link = this.ensureLink(item.id, input.storeId);
      }

      const id = this.insert(
        `INSERT INTO entries
           (item_id, name, quantity, note, price_cents, price_custom, store_id, checked, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?)`,
        item.id,
        item.name,
        input.quantity,
        input.note,
        link?.price_cents ?? null,
        link?.store_id ?? null,
        now(),
      );
      return toListEntry(this.requireEntry(id));
    });
  }

  updateEntry(id: number, patch: UpdateEntryInput): ListEntry {
    return this.transaction(() => {
      const row = this.requireEntry(id);
      const next = { ...row };

      if (patch.name !== undefined) next.name = patch.name;
      if (patch.quantity !== undefined) next.quantity = patch.quantity;
      if (patch.note !== undefined) next.note = patch.note;
      if (patch.checked !== undefined) next.checked = patch.checked ? 1 : 0;

      // A typed price is "custom" and survives store changes. Sending null
      // hands the price back to the store.
      const sentPrice = patch.priceCents !== undefined;
      if (patch.priceCents !== undefined) {
        next.price_cents = patch.priceCents;
        next.price_custom = patch.priceCents === null ? 0 : 1;
      }

      if (patch.storeId !== undefined && patch.storeId !== row.store_id) {
        let link: LinkRow | undefined;
        if (patch.storeId !== null) {
          this.requireStore(patch.storeId);
          // The only entry edit that touches the catalog.
          if (row.item_id !== null) link = this.ensureLink(row.item_id, patch.storeId);
        }
        next.store_id = patch.storeId;
        if (!sentPrice && next.price_custom === 0) {
          next.price_cents = link?.price_cents ?? null;
        }
      }

      this.run(
        `UPDATE entries
            SET name = ?, quantity = ?, note = ?, price_cents = ?, price_custom = ?, store_id = ?, checked = ?
          WHERE id = ?`,
        next.name,
        next.quantity,
        next.note,
        next.price_cents,
        next.price_custom,
        next.store_id,
        next.checked,
        id,
      );
      return toListEntry(this.requireEntry(id));
    });
  }

  deleteEntry(id: number): void {
    this.transaction(() => {
      this.requireEntry(id);
      this.run('DELETE FROM entries WHERE id = ?', id);
    });
  }

  /** Removes every checked entry and returns how many were removed. */
  clearChecked(): number {
    return this.transaction(() => this.run('DELETE FROM entries WHERE checked = 1'));
  }

  // ---- Stores -------------------------------------------------------------

  createStore(input: CreateStoreInput): { store: Store; created: boolean } {
    return this.transaction(() => {
      const key = nameKey(input.name);
      const existing = this.get<StoreRow>('SELECT * FROM stores WHERE name_key = ?', key);
      if (existing) return { store: toStore(existing), created: false };

      const color =
        input.color ??
        pickStoreColor(this.all<{ color: string }>('SELECT color FROM stores').map((r) => r.color));
      const id = this.insert(
        'INSERT INTO stores (name, name_key, color, created_at) VALUES (?, ?, ?, ?)',
        input.name,
        key,
        color,
        now(),
      );
      return { store: toStore(this.requireStore(id)), created: true };
    });
  }

  updateStore(id: number, patch: UpdateStoreInput): Store {
    return this.transaction(() => {
      const row = this.requireStore(id);
      const name = patch.name ?? row.name;
      const key = nameKey(name);
      const clash = this.get<StoreRow>(
        'SELECT * FROM stores WHERE name_key = ? AND id <> ?',
        key,
        id,
      );
      if (clash) throw new HttpError(409, `A store named "${clash.name}" already exists.`);

      this.run(
        'UPDATE stores SET name = ?, name_key = ?, color = ? WHERE id = ?',
        name,
        key,
        patch.color ?? row.color,
        id,
      );
      return toStore(this.requireStore(id));
    });
  }

  /**
   * Entries of the store move to Anywhere and keep their price. Items lose the
   * association, and any item whose default it was gets a new default.
   */
  deleteStore(id: number): void {
    this.transaction(() => {
      this.requireStore(id);
      this.run('UPDATE entries SET store_id = NULL WHERE store_id = ?', id);
      this.run('DELETE FROM item_stores WHERE store_id = ?', id);
      this.repickDefaults();
      this.run('DELETE FROM stores WHERE id = ?', id);
    });
  }

  // ---- Catalog items ------------------------------------------------------

  createItem(name: string): { item: CatalogItem; created: boolean } {
    return this.transaction(() => {
      const { row, created } = this.findOrCreateItem(name);
      return { item: this.loadItem(row), created };
    });
  }

  updateItem(id: number, patch: UpdateItemInput): CatalogItem {
    return this.transaction(() => {
      const row = this.requireItem(id);
      const name = patch.name ?? row.name;
      const key = nameKey(name);
      const clash = this.get<ItemRow>('SELECT * FROM items WHERE name_key = ? AND id <> ?', key, id);
      if (clash) throw new HttpError(409, `An item named "${clash.name}" already exists.`);

      // Entries already on the list keep the name they were added with.
      this.run('UPDATE items SET name = ?, name_key = ? WHERE id = ?', name, key, id);
      return this.loadItem(this.requireItem(id));
    });
  }

  /** Entries that came from the item stay on the list with `itemId` null. */
  deleteItem(id: number): void {
    this.transaction(() => {
      this.requireItem(id);
      this.run('UPDATE entries SET item_id = NULL WHERE item_id = ?', id);
      this.run('DELETE FROM item_stores WHERE item_id = ?', id);
      this.run('DELETE FROM items WHERE id = ?', id);
    });
  }

  /** Creates the association if it is missing, then applies price and default. */
  putItemStore(itemId: number, storeId: number, input: PutItemStoreInput): CatalogItem {
    return this.transaction(() => {
      const item = this.requireItem(itemId);
      this.requireStore(storeId);
      const link = this.ensureLink(itemId, storeId);

      if (input.priceCents !== undefined) {
        this.run('UPDATE item_stores SET price_cents = ? WHERE id = ?', input.priceCents, link.id);
      }
      if (input.sizeValue !== undefined) {
        this.run('UPDATE item_stores SET size_value = ? WHERE id = ?', input.sizeValue, link.id);
      }
      if (input.sizeUnit !== undefined) {
        this.run('UPDATE item_stores SET size_unit = ? WHERE id = ?', input.sizeUnit, link.id);
      }
      if (input.isDefault && link.is_default !== 1) {
        // Clear first: the partial unique index allows one default per item.
        this.run('UPDATE item_stores SET is_default = 0 WHERE item_id = ?', itemId);
        this.run('UPDATE item_stores SET is_default = 1 WHERE id = ?', link.id);
      }
      return this.loadItem(item);
    });
  }

  deleteItemStore(itemId: number, storeId: number): CatalogItem {
    return this.transaction(() => {
      const item = this.requireItem(itemId);
      this.requireStore(storeId);
      const link = this.findLink(itemId, storeId);
      if (!link) throw new HttpError(404, 'This item is not linked to that store.');

      this.run('DELETE FROM item_stores WHERE id = ?', link.id);
      this.repickDefaults();
      return this.loadItem(item);
    });
  }

  // ---- Shared rules -------------------------------------------------------

  private findOrCreateItem(name: string): { row: ItemRow; created: boolean } {
    const key = nameKey(name);
    const existing = this.get<ItemRow>('SELECT * FROM items WHERE name_key = ?', key);
    if (existing) return { row: existing, created: false };
    const id = this.insert(
      'INSERT INTO items (name, name_key, created_at) VALUES (?, ?, ?)',
      name,
      key,
      now(),
    );
    return { row: this.requireItem(id), created: true };
  }

  private findLink(itemId: number, storeId: number): LinkRow | undefined {
    return this.get<LinkRow>(
      'SELECT * FROM item_stores WHERE item_id = ? AND store_id = ?',
      itemId,
      storeId,
    );
  }

  /** Returns the association, creating it without a price when it is missing. */
  private ensureLink(itemId: number, storeId: number): LinkRow {
    const existing = this.findLink(itemId, storeId);
    if (existing) return existing;
    // The first store ever associated with an item becomes its default.
    const hasOther = this.get('SELECT 1 FROM item_stores WHERE item_id = ? LIMIT 1', itemId);
    this.run(
      `INSERT INTO item_stores (item_id, store_id, price_cents, is_default, created_at)
       VALUES (?, ?, NULL, ?, ?)`,
      itemId,
      storeId,
      hasOther ? 0 : 1,
      now(),
    );
    return this.findLink(itemId, storeId)!;
  }

  /** Gives every item that lost its default the oldest association it has left. */
  private repickDefaults(): void {
    this.run(
      `UPDATE item_stores SET is_default = 1
        WHERE id IN (
          SELECT MIN(id) FROM item_stores GROUP BY item_id HAVING SUM(is_default) = 0
        )`,
    );
  }

  private loadItem(row: ItemRow): CatalogItem {
    const links = this.all<LinkRow>('SELECT * FROM item_stores WHERE item_id = ?', row.id);
    return toCatalogItem(row, links);
  }

  private requireStore(id: number): StoreRow {
    const row = this.get<StoreRow>('SELECT * FROM stores WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Store not found.');
    return row;
  }

  private requireItem(id: number): ItemRow {
    const row = this.get<ItemRow>('SELECT * FROM items WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Item not found.');
    return row;
  }

  private requireEntry(id: number): EntryRow {
    const row = this.get<EntryRow>('SELECT * FROM entries WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'List entry not found.');
    return row;
  }

  // ---- SQLite plumbing ----------------------------------------------------

  /** Runs `fn` atomically. Any throw rolls back everything `fn` wrote. */
  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private statement(sql: string): StatementSync {
    let stmt = this.statements.get(sql);
    if (!stmt) {
      stmt = this.db.prepare(sql);
      this.statements.set(sql, stmt);
    }
    return stmt;
  }

  private all<T>(sql: string, ...params: Param[]): T[] {
    return this.statement(sql).all(...params) as unknown as T[];
  }

  private get<T = unknown>(sql: string, ...params: Param[]): T | undefined {
    return this.statement(sql).get(...params) as unknown as T | undefined;
  }

  /** Returns the number of rows changed. */
  private run(sql: string, ...params: Param[]): number {
    return Number(this.statement(sql).run(...params).changes);
  }

  /** Returns the id of the inserted row. */
  private insert(sql: string, ...params: Param[]): number {
    return Number(this.statement(sql).run(...params).lastInsertRowid);
  }
}
