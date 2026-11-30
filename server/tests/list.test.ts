import assert from 'node:assert/strict';
import type { ListEntryResponse } from '../../shared/types.js';
import { ISO_TIMESTAMP, appTest, assertPatchKeys } from './helpers.js';

appTest('adding a new name creates the catalog item and an Anywhere entry', async (app) => {
  const res = await app.call<ListEntryResponse>('POST', '/api/list', { name: 'Milk' });
  assert.equal(res.status, 201);

  const { entry, state } = res.body;
  assertPatchKeys(state, ['entries', 'items']);
  assert.equal(state.items?.length, 1);
  const item = state.items![0];
  assert.equal(item.name, 'Milk');
  assert.deepEqual(item.stores, []);

  // Exactly the wire fields. The hidden "price is custom" flag stays server-side.
  assert.deepEqual(Object.keys(entry).sort(), [
    'checked',
    'createdAt',
    'id',
    'itemId',
    'name',
    'note',
    'priceCents',
    'quantity',
    'storeId',
  ]);
  assert.equal(entry.itemId, item.id);
  assert.equal(entry.name, 'Milk');
  assert.equal(entry.quantity, 1);
  assert.equal(entry.note, '');
  assert.equal(entry.priceCents, null);
  assert.equal(entry.storeId, null);
  assert.strictEqual(entry.checked, false);
  assert.match(entry.createdAt, ISO_TIMESTAMP);
  assert.deepEqual(state.entries, [entry]);
});

appTest('adding finds the catalog item by name, ignoring case and extra spaces', async (app) => {
  const item = await app.item('Whole Milk');

  const entry = await app.add('  whole   MILK ');
  assert.equal(entry.itemId, item.id);
  // The entry copies the catalog item's name, not the typed spelling.
  assert.equal(entry.name, 'Whole Milk');

  const unicode = await app.item('Crème Fraîche');
  assert.equal((await app.add('CRÈME FRAÎCHE')).itemId, unicode.id);

  const state = await app.state();
  assert.deepEqual(
    state.items.map((i) => i.name),
    ['Crème Fraîche', 'Whole Milk'],
  );
});

appTest('adding with a store id uses that store and associates it with the item', async (app) => {
  const aldi = await app.store('Aldi');
  const costco = await app.store('Costco');

  // New item: the association is created without a price and becomes the default.
  const first = await app.call<ListEntryResponse>('POST', '/api/list', {
    name: 'Eggs',
    storeId: aldi.id,
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.entry.storeId, aldi.id);
  assert.equal(first.body.entry.priceCents, null);
  assert.deepEqual(first.body.state.items![0].stores, [
    { storeId: aldi.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);

  // Known item, new store: a second association, the default does not move.
  const second = await app.add('eggs', { storeId: costco.id });
  assert.equal(second.storeId, costco.id);
  assert.equal(second.priceCents, null);
  assert.deepEqual((await app.catalogItem('Eggs')).stores, [
    { storeId: aldi.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: costco.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);

  // Existing association: nothing new, and the entry copies its price.
  const eggs = await app.catalogItem('Eggs');
  await app.link(eggs.id, costco.id, { priceCents: 599 });
  const third = await app.add('Eggs', { storeId: costco.id });
  assert.equal(third.storeId, costco.id);
  assert.equal(third.priceCents, 599);
  assert.equal((await app.catalogItem('Eggs')).stores.length, 2);
});

appTest('adding with storeId null goes to Anywhere even when a default exists', async (app) => {
  const aldi = await app.store('Aldi');
  const item = await app.item('Bread');
  await app.link(item.id, aldi.id, { priceCents: 249 });

  const entry = await app.add('Bread', { storeId: null });
  assert.equal(entry.storeId, null);
  assert.equal(entry.priceCents, null);
  // Anywhere never creates or changes associations.
  assert.deepEqual((await app.catalogItem('Bread')).stores, [
    { storeId: aldi.id, priceCents: 249, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);
});

appTest('adding without storeId uses the default store and its price', async (app) => {
  const aldi = await app.store('Aldi');
  const costco = await app.store('Costco');
  const item = await app.item('Butter');

  // No association yet: Anywhere.
  const anywhere = await app.add('Butter');
  assert.equal(anywhere.storeId, null);
  assert.equal(anywhere.priceCents, null);

  await app.link(item.id, aldi.id, { priceCents: 399 });
  await app.link(item.id, costco.id, { priceCents: 350 });
  const atDefault = await app.add('butter');
  assert.equal(atDefault.storeId, aldi.id);
  assert.equal(atDefault.priceCents, 399);

  // The default moves, and so do new entries.
  await app.link(item.id, costco.id, { isDefault: true });
  const atNewDefault = await app.add('Butter');
  assert.equal(atNewDefault.storeId, costco.id);
  assert.equal(atNewDefault.priceCents, 350);

  // A default with no price gives a null price.
  await app.link(item.id, costco.id, { priceCents: null });
  assert.equal((await app.add('Butter')).priceCents, null);
});

appTest('adding the same item twice makes two entries, and quantity defaults to 1', async (app) => {
  const a = await app.add('Lemons');
  const b = await app.add('Lemons', { quantity: 2.5 });
  const c = await app.add('Lemons', { quantity: 1.005 });
  const d = await app.add('Lemons', { quantity: 0.333 });

  assert.notEqual(a.id, b.id);
  assert.equal(a.quantity, 1);
  assert.equal(b.quantity, 2.5);
  assert.equal(c.quantity, 1.01);
  assert.equal(d.quantity, 0.33);

  const state = await app.state();
  assert.equal(state.items.length, 1);
  assert.deepEqual(
    state.entries.map((e) => e.id),
    [a.id, b.id, c.id, d.id],
  );
});

appTest('adding with an unknown store id is a 404 and creates nothing', async (app) => {
  const message = await app.fail('POST', '/api/list', 404, { name: 'Ghost', storeId: 4242 });
  assert.equal(message, 'Store not found.');
  assert.deepEqual(await app.state(), { stores: [], items: [], entries: [] });
});

appTest('adding validates name, quantity and storeId', async (app) => {
  const store = await app.store('Aldi');
  const bad: unknown[] = [
    {},
    { name: '' },
    { name: '   ' },
    { name: 42 },
    { name: null },
    { name: 'x'.repeat(81) },
    { name: 'Milk', quantity: 0 },
    { name: 'Milk', quantity: -1 },
    { name: 'Milk', quantity: 0.004 },
    { name: 'Milk', quantity: 9999.01 },
    { name: 'Milk', quantity: '2' },
    { name: 'Milk', quantity: null },
    { name: 'Milk', storeId: String(store.id) },
    { name: 'Milk', storeId: 1.5 },
    { name: 'Milk', storeId: 0 },
    { name: 'Milk', storeId: -3 },
    { name: 'Milk', storeId: true },
  ];
  for (const body of bad) {
    await app.fail('POST', '/api/list', 400, body);
  }
  const state = await app.state();
  assert.deepEqual(state.items, []);
  assert.deepEqual(state.entries, []);

  // The limits themselves are accepted.
  const longest = await app.add('y'.repeat(80), { quantity: 9999 });
  assert.equal(longest.name.length, 80);
  assert.equal(longest.quantity, 9999);
  assert.equal((await app.add('Saffron', { quantity: 0.01 })).quantity, 0.01);
});

appTest('DELETE /api/list/:id removes one entry and returns only entries', async (app) => {
  const keep = await app.add('Milk');
  const drop = await app.add('Eggs');

  const res = await app.call<ListEntryResponse>('DELETE', `/api/list/${drop.id}`);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['state']);
  assertPatchKeys(res.body.state, ['entries']);
  assert.deepEqual(res.body.state.entries, [keep]);

  // The catalog remembers the item.
  assert.equal((await app.state()).items.length, 2);

  assert.equal(await app.fail('DELETE', `/api/list/${drop.id}`, 404), 'List entry not found.');
});

appTest('clear-checked removes only checked entries and reports how many', async (app) => {
  const milk = await app.add('Milk');
  const eggs = await app.add('Eggs');
  const tea = await app.add('Tea');
  await app.patchEntry(milk.id, { checked: true });
  await app.patchEntry(tea.id, { checked: true });

  const res = await app.call<{ removed: number; state: object }>(
    'POST',
    '/api/list/clear-checked',
  );
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['removed', 'state']);
  assert.equal(res.body.removed, 2);
  assertPatchKeys(res.body.state, ['entries']);
  assert.deepEqual(res.body.state, { entries: [eggs] });

  // Nothing checked: still 200, with zero removed.
  const again = await app.call<{ removed: number; state: object }>(
    'POST',
    '/api/list/clear-checked',
  );
  assert.equal(again.status, 200);
  assert.equal(again.body.removed, 0);
  assert.deepEqual(again.body.state, { entries: [eggs] });
  assert.equal((await app.state()).items.length, 3);
});
