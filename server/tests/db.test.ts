process.env.LOG_LEVEL ??= 'silent';

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ShopparrDatabase } from '../src/db.js';
import { compareByName, pickStoreColor } from '../src/schema.js';
import { STORE_COLORS } from '../../shared/types.js';

test('an in-memory database has foreign keys on and starts empty', () => {
  const db = new ShopparrDatabase(':memory:');
  try {
    assert.strictEqual(db.diagnostics().foreignKeys, true);
    assert.deepEqual(db.getState(), { stores: [], items: [], entries: [] });
  } finally {
    db.close();
  }
});

test('with no path the database lives at DATA_DIR/shopparr.db in WAL mode and persists', () => {
  const dataDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'shopparr-data-')), 'nested');
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = dataDir;
  try {
    const db = new ShopparrDatabase();
    assert.deepEqual(db.diagnostics(), {
      journalMode: 'wal',
      foreignKeys: true,
      synchronous: 'full',
    });
    const { store } = db.createStore({ name: 'Aldi' });
    const entry = db.addEntry({ name: 'Milk', storeId: store.id, quantity: 2, note: '2% organic' });
    const before = db.getState();
    db.close();

    assert.ok(fs.existsSync(path.join(dataDir, 'shopparr.db')));

    // Reopening keeps the data and the schema setup is safe to run twice.
    const reopened = new ShopparrDatabase(path.join(dataDir, 'shopparr.db'));
    try {
      assert.deepEqual(reopened.getState(), before);
      assert.deepEqual(reopened.getState().entries, [entry]);
      // Ids keep growing after a restart and are never reused.
      reopened.deleteEntry(entry.id);
      assert.ok(
        reopened.addEntry({ name: 'Milk', storeId: undefined, quantity: 1, note: '' }).id > entry.id,
      );
    } finally {
      reopened.close();
    }
  } finally {
    if (previous === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previous;
    fs.rmSync(path.dirname(dataDir), { recursive: true, force: true });
  }
});

test('a failed multi-step write rolls back every step', () => {
  const db = new ShopparrDatabase(':memory:');
  try {
    const { store } = db.createStore({ name: 'Aldi' });
    const entry = db.addEntry({ name: 'Milk', storeId: null, quantity: 1, note: '' });
    const before = db.getState();

    // The item would be created before the store lookup fails.
    assert.throws(() => db.addEntry({ name: 'Eggs', storeId: store.id + 1, quantity: 1, note: '' }), {
      name: 'HttpError',
      status: 404,
    });
    assert.throws(
      () => db.updateEntry(entry.id, { name: 'Changed', storeId: store.id + 1, priceCents: 5 }),
      { name: 'HttpError', status: 404 },
    );
    assert.deepEqual(db.getState(), before);

    // The connection is still usable after a rollback.
    assert.equal(
      db.addEntry({ name: 'Eggs', storeId: store.id, quantity: 1, note: '' }).storeId,
      store.id,
    );
  } finally {
    db.close();
  }
});

test('pickStoreColor takes the first unused token, then the least used', () => {
  assert.equal(pickStoreColor([]), STORE_COLORS[0]);
  assert.equal(pickStoreColor(['red', 'orange', 'lime']), 'amber');
  assert.equal(pickStoreColor([...STORE_COLORS]), 'red');
  assert.equal(pickStoreColor([...STORE_COLORS, 'red', 'orange']), 'amber');
  assert.equal(pickStoreColor([...STORE_COLORS, ...STORE_COLORS.slice(0, 11)]), 'brown');
  // Values outside the palette (from an older build, say) are ignored.
  assert.equal(pickStoreColor(['mauve']), 'red');
});

test('compareByName ignores case, orders digits as numbers, and falls back to id', () => {
  const names = ['banana', 'Apple', 'apple pie', 'Zest', 'aisle 10', 'Aisle 2', 'Éclair', 'eclair'];
  const sorted = names
    .map((name, index) => ({ id: index + 1, name }))
    .sort(compareByName)
    .map((row) => row.name);
  assert.deepEqual(sorted, [
    'Aisle 2',
    'aisle 10',
    'Apple',
    'apple pie',
    'banana',
    'eclair',
    'Éclair',
    'Zest',
  ]);
  assert.ok(compareByName({ id: 1, name: 'Milk' }, { id: 2, name: 'Milk' }) < 0);
});

test('opening an existing database without entries.note migrates it in place', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopparr-migrate-'));
  const dbPath = path.join(dir, 'shopparr.db');
  try {
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE stores (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, color TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
      CREATE TABLE item_stores (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, store_id INTEGER NOT NULL, price_cents INTEGER, is_default INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
      CREATE TABLE entries (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER, name TEXT NOT NULL, quantity REAL NOT NULL, price_cents INTEGER, price_custom INTEGER NOT NULL DEFAULT 0, store_id INTEGER, checked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
      INSERT INTO entries (item_id, name, quantity, price_cents, price_custom, store_id, checked, created_at)
      VALUES (NULL, 'Legacy milk', 1, 399, 0, NULL, 0, '2026-01-01T00:00:00.000Z');
    `);
    legacy.close();

    const db = new ShopparrDatabase(dbPath);
    try {
      const entries = db.listEntries();
      assert.equal(entries.length, 1);
      assert.equal(entries[0].name, 'Legacy milk');
      assert.equal(entries[0].note, '');
      const updated = db.updateEntry(entries[0].id, { note: '2% gallon' });
      assert.equal(updated.note, '2% gallon');
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
