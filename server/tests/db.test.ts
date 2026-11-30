process.env.LOG_LEVEL ??= 'silent';

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
    const entry = db.addEntry({ name: 'Milk', storeId: store.id, quantity: 2 });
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
      assert.ok(reopened.addEntry({ name: 'Milk', storeId: undefined, quantity: 1 }).id > entry.id);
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
    const entry = db.addEntry({ name: 'Milk', storeId: null, quantity: 1 });
    const before = db.getState();

    // The item would be created before the store lookup fails.
    assert.throws(() => db.addEntry({ name: 'Eggs', storeId: store.id + 1, quantity: 1 }), {
      name: 'HttpError',
      status: 404,
    });
    assert.throws(
      () => db.updateEntry(entry.id, { name: 'Changed', storeId: store.id + 1, priceCents: 5 }),
      { name: 'HttpError', status: 404 },
    );
    assert.deepEqual(db.getState(), before);

    // The connection is still usable after a rollback.
    assert.equal(db.addEntry({ name: 'Eggs', storeId: store.id, quantity: 1 }).storeId, store.id);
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
