import assert from 'node:assert/strict';
import type {
  CreateItemResponse,
  ItemResponse,
  StateResponse,
} from '../../shared/types.js';
import { ISO_TIMESTAMP, appTest, assertPatchKeys } from './helpers.js';

appTest('POST /api/items creates an item and returns only items', async (app) => {
  const res = await app.call<CreateItemResponse>('POST', '/api/items', { name: '  Oat   Milk ' });
  assert.equal(res.status, 201);
  assert.deepEqual(Object.keys(res.body).sort(), ['created', 'item', 'state']);
  assert.strictEqual(res.body.created, true);
  assert.deepEqual(Object.keys(res.body.item).sort(), ['createdAt', 'id', 'name', 'stores']);
  assert.equal(res.body.item.name, 'Oat Milk');
  assert.deepEqual(res.body.item.stores, []);
  assert.match(res.body.item.createdAt, ISO_TIMESTAMP);
  assertPatchKeys(res.body.state, ['items']);
  assert.deepEqual(res.body.state.items, [res.body.item]);
  // Creating a catalog item does not put anything on the list.
  assert.deepEqual((await app.state()).entries, []);
});

appTest('POST /api/items is find-or-create, ignoring case', async (app) => {
  const store = await app.store('Aldi');
  const original = await app.item('Oat Milk');
  const linked = await app.link(original.id, store.id, { priceCents: 349 });

  const res = await app.call<CreateItemResponse>('POST', '/api/items', { name: 'oat  MILK' });
  assert.equal(res.status, 200);
  assert.strictEqual(res.body.created, false);
  // The existing row comes back with its spelling and its associations.
  assert.deepEqual(res.body.item, linked);
  assertPatchKeys(res.body.state, ['items']);
  assert.deepEqual(res.body.state.items, [linked]);
});

appTest('POST /api/items validates the name', async (app) => {
  for (const body of [{}, { name: '' }, { name: ' \t ' }, { name: 1 }, { name: 'x'.repeat(81) }]) {
    await app.fail('POST', '/api/items', 400, body);
  }
  assert.deepEqual((await app.state()).items, []);
  assert.equal((await app.item('i'.repeat(80))).name.length, 80);
  // "Anywhere" is only reserved for stores.
  assert.equal((await app.item('Anywhere')).name, 'Anywhere');
});

appTest('renaming an item does not rename entries already on the list', async (app) => {
  const entry = await app.add('Milk');
  const zebra = await app.item('Zebra cakes');
  const item = await app.catalogItem('Milk');

  const res = await app.call<ItemResponse>('PATCH', `/api/items/${item.id}`, {
    name: '  Whole   milk ',
    ignored: 1,
  });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['item', 'state']);
  assert.deepEqual(res.body.item, { ...item, name: 'Whole milk' });
  assertPatchKeys(res.body.state, ['items']);
  assert.deepEqual(res.body.state.items, [res.body.item, zebra]);

  assert.deepEqual((await app.state()).entries, [entry]);
  // New entries pick up the new name and still point at the same item.
  const fresh = await app.add('whole milk');
  assert.equal(fresh.name, 'Whole milk');
  assert.equal(fresh.itemId, item.id);
  // The old name is free for a new item.
  assert.notEqual((await app.add('Milk')).itemId, item.id);
});

appTest('renaming an item onto another item is a 409', async (app) => {
  const milk = await app.item('Milk');
  const eggs = await app.item('Eggs');

  const message = await app.fail('PATCH', `/api/items/${eggs.id}`, 409, { name: ' mILK ' });
  assert.match(message, /Milk/);
  assert.deepEqual((await app.state()).items, [eggs, milk]);

  // Changing only the case of its own name is fine.
  const recased = await app.ok<ItemResponse>('PATCH', `/api/items/${milk.id}`, { name: 'MILK' });
  assert.equal(recased.item.name, 'MILK');
});

appTest('PATCH /api/items/:id rejects bad input and unknown ids', async (app) => {
  const item = await app.item('Milk');
  for (const body of [{}, { unknown: 1 }, { stores: [] }, [], { name: '' }, { name: 3 }, { name: 'x'.repeat(81) }]) {
    await app.fail('PATCH', `/api/items/${item.id}`, 400, body);
  }
  assert.deepEqual((await app.state()).items, [item]);
  assert.equal(
    await app.fail('PATCH', `/api/items/${item.id + 50}`, 404, { name: 'Tea' }),
    'Item not found.',
  );
  await app.fail('DELETE', `/api/items/${item.id + 50}`, 404);
});

appTest('deleting an item keeps its entries and sets their itemId to null', async (app) => {
  const store = await app.store('Aldi');
  const milk = await app.item('Milk');
  await app.link(milk.id, store.id, { priceCents: 300 });
  const first = await app.add('Milk');
  const second = await app.add('Milk', { storeId: null, quantity: 2 });
  const other = await app.add('Eggs');

  const res = await app.call<StateResponse>('DELETE', `/api/items/${milk.id}`);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['state']);
  assertPatchKeys(res.body.state, ['items', 'entries']);
  assert.deepEqual(
    res.body.state.items!.map((i) => i.name),
    ['Eggs'],
  );
  // Name, store, quantity and price all stay.
  assert.deepEqual(res.body.state.entries, [
    { ...first, itemId: null },
    { ...second, itemId: null },
    other,
  ]);
  assert.equal(res.body.state.entries![0].storeId, store.id);
  assert.equal(res.body.state.entries![0].priceCents, 300);

  // The store survives, and the name starts over as a new item with no stores.
  assert.deepEqual((await app.state()).stores, [store]);
  const again = await app.add('Milk');
  assert.notEqual(again.itemId, milk.id);
  assert.equal(again.storeId, null);
  assert.deepEqual((await app.catalogItem('Milk')).stores, []);
});

appTest('PUT /api/items/:id/stores/:storeId creates the association, then updates it', async (app) => {
  const aldi = await app.store('Aldi');
  const item = await app.item('Milk');
  const url = `/api/items/${item.id}/stores/${aldi.id}`;

  // No body at all: the association is created without a price.
  const created = await app.call<ItemResponse>('PUT', url);
  assert.equal(created.status, 200);
  assert.deepEqual(Object.keys(created.body).sort(), ['item', 'state']);
  assertPatchKeys(created.body.state, ['items']);
  assert.deepEqual(created.body.item.stores, [
    { storeId: aldi.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);
  assert.deepEqual(created.body.state.items, [created.body.item]);

  const price = async (body: object) =>
    (await app.ok<ItemResponse>('PUT', url, body)).item.stores[0].priceCents;
  assert.equal(await price({ priceCents: 349 }), 349);
  // Omitting the price leaves it as is.
  assert.equal(await price({}), 349);
  assert.equal(await price({ isDefault: true }), 349);
  assert.equal(await price({ priceCents: 0 }), 0);
  assert.equal(await price({ priceCents: 10_000_000 }), 10_000_000);
  // Null removes it.
  assert.equal(await price({ priceCents: null }), null);

  // Creating with a price in the same call.
  const costco = await app.store('Costco');
  const both = await app.link(item.id, costco.id, { priceCents: 299 });
  assert.deepEqual(both.stores, [
    { storeId: aldi.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: costco.id, priceCents: 299, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);
  assert.equal((await app.state()).entries.length, 0);
});

appTest('association prices are copied to entries when added, not kept in sync', async (app) => {
  const aldi = await app.store('Aldi');
  const item = await app.item('Milk');
  await app.link(item.id, aldi.id, { priceCents: 300 });
  const entry = await app.add('Milk');

  await app.link(item.id, aldi.id, { priceCents: 325 });
  assert.deepEqual((await app.state()).entries, [entry]);
  assert.equal((await app.add('Milk')).priceCents, 325);
});

appTest('PUT association rejects bad input and unknown ids', async (app) => {
  const aldi = await app.store('Aldi');
  const item = await app.item('Milk');
  const url = `/api/items/${item.id}/stores/${aldi.id}`;

  const bad: unknown[] = [
    { priceCents: 1.5 },
    { priceCents: -1 },
    { priceCents: 10_000_001 },
    { priceCents: '3.49' },
    { isDefault: false },
    { isDefault: 'yes' },
    { isDefault: null },
    [],
  ];
  for (const body of bad) {
    await app.fail('PUT', url, 400, body);
  }
  // A rejected request does not create the association.
  assert.deepEqual((await app.catalogItem('Milk')).stores, []);

  assert.equal(
    await app.fail('PUT', `/api/items/${item.id + 50}/stores/${aldi.id}`, 404, {}),
    'Item not found.',
  );
  assert.equal(
    await app.fail('PUT', `/api/items/${item.id}/stores/${aldi.id + 50}`, 404, {}),
    'Store not found.',
  );
  assert.deepEqual((await app.catalogItem('Milk')).stores, []);
});

appTest('the default store is the first association and can be changed', async (app) => {
  const a = await app.store('A');
  const b = await app.store('B');
  const c = await app.store('C');
  const item = await app.item('Milk');

  // Associated in the order B, A, C: B is the default.
  await app.link(item.id, b.id);
  await app.link(item.id, a.id, { priceCents: 100 });
  let stores = (await app.link(item.id, c.id)).stores;
  assert.deepEqual(
    stores.map((s) => [s.storeId, s.isDefault]),
    [
      [b.id, true],
      [a.id, false],
      [c.id, false],
    ],
  );

  // Change the default to C. It sorts first; the rest keep association order.
  const res = await app.call<ItemResponse>('PUT', `/api/items/${item.id}/stores/${c.id}`, {
    isDefault: true,
  });
  assert.equal(res.status, 200);
  assertPatchKeys(res.body.state, ['items']);
  stores = res.body.item.stores;
  assert.deepEqual(stores, [
    { storeId: c.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: b.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: false },
    { storeId: a.id, priceCents: 100, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);
  assert.deepEqual(res.body.state.items![0].stores, stores);
  assert.deepEqual((await app.state()).items[0].stores, stores);

  // Marking the current default again changes nothing.
  assert.deepEqual((await app.link(item.id, c.id, { isDefault: true })).stores, stores);

  // A new association can be made the default in the same call.
  const d = await app.store('D');
  stores = (await app.link(item.id, d.id, { isDefault: true, priceCents: 5 })).stores;
  assert.deepEqual(
    stores.map((s) => [s.storeId, s.isDefault]),
    [
      [d.id, true],
      [b.id, false],
      [a.id, false],
      [c.id, false],
    ],
  );
  assert.equal(stores.filter((s) => s.isDefault).length, 1);
});

appTest('removing the default association promotes the oldest one left', async (app) => {
  const a = await app.store('A');
  const b = await app.store('B');
  const c = await app.store('C');
  const item = await app.item('Milk');
  await app.link(item.id, a.id);
  await app.link(item.id, b.id, { priceCents: 200 });
  await app.link(item.id, c.id);
  const other = await app.item('Eggs');
  await app.link(other.id, a.id);

  const remove = (storeId: number) =>
    app.call<ItemResponse>('DELETE', `/api/items/${item.id}/stores/${storeId}`);

  // Removing a non-default association leaves the default alone.
  let res = await remove(c.id);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['item', 'state']);
  assertPatchKeys(res.body.state, ['items']);
  assert.deepEqual(res.body.item.stores, [
    { storeId: a.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: b.id, priceCents: 200, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);

  // Put C back (now the newest), make it the default, then remove it:
  // the oldest remaining association (A) takes over, not the most recent default.
  await app.link(item.id, c.id, { isDefault: true });
  res = await remove(c.id);
  assert.deepEqual(res.body.item.stores, [
    { storeId: a.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: b.id, priceCents: 200, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);

  // Remove the default A: B is all that is left.
  res = await remove(a.id);
  assert.deepEqual(res.body.item.stores, [{ storeId: b.id, priceCents: 200, sizeValue: null, sizeUnit: null, isDefault: true }]);
  assert.equal((await app.add('Milk')).storeId, b.id);

  // Remove the last one: no default at all.
  res = await remove(b.id);
  assert.deepEqual(res.body.item.stores, []);
  assert.equal((await app.add('Milk')).storeId, null);

  // Other items and the stores themselves were never touched.
  const state = await app.state();
  assert.deepEqual(state.items.find((i) => i.id === other.id)!.stores, [
    { storeId: a.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);
  assert.equal(state.stores.length, 3);

  // Associating again starts over: the first one is the default.
  assert.deepEqual((await app.link(item.id, c.id)).stores, [
    { storeId: c.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);
});

appTest('removing an association leaves entries at that store alone', async (app) => {
  const aldi = await app.store('Aldi');
  const item = await app.item('Milk');
  await app.link(item.id, aldi.id, { priceCents: 300 });
  const entry = await app.add('Milk');

  await app.ok('DELETE', `/api/items/${item.id}/stores/${aldi.id}`);
  assert.deepEqual((await app.state()).entries, [entry]);
});

appTest('DELETE association is a 404 for unknown ids and missing associations', async (app) => {
  const aldi = await app.store('Aldi');
  const costco = await app.store('Costco');
  const item = await app.item('Milk');
  await app.link(item.id, aldi.id);

  assert.equal(
    await app.fail('DELETE', `/api/items/${item.id + 50}/stores/${aldi.id}`, 404),
    'Item not found.',
  );
  assert.equal(
    await app.fail('DELETE', `/api/items/${item.id}/stores/${costco.id + 50}`, 404),
    'Store not found.',
  );
  // Both exist, but they are not associated.
  await app.fail('DELETE', `/api/items/${item.id}/stores/${costco.id}`, 404);
  assert.deepEqual((await app.catalogItem('Milk')).stores, [
    { storeId: aldi.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);
});

appTest('store association sizeValue and sizeUnit can be set, updated, cleared, and validated', async (app) => {
  const costco = await app.store('Costco');
  const item = await app.item('Oat milk');

  let updated = await app.link(item.id, costco.id, {
    priceCents: 899,
    sizeValue: 64,
    sizeUnit: 'fl oz',
  });
  assert.deepEqual(updated.stores, [
    { storeId: costco.id, priceCents: 899, sizeValue: 64, sizeUnit: 'fl oz', isDefault: true },
  ]);

  // Omitting sizeValue/sizeUnit leaves them untouched.
  updated = await app.link(item.id, costco.id, { priceCents: 949 });
  assert.deepEqual(updated.stores, [
    { storeId: costco.id, priceCents: 949, sizeValue: 64, sizeUnit: 'fl oz', isDefault: true },
  ]);

  // Clearing with null.
  updated = await app.link(item.id, costco.id, { sizeValue: null, sizeUnit: null });
  assert.deepEqual(updated.stores, [
    { storeId: costco.id, priceCents: 949, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);

  // Validation errors.
  for (const bad of [
    { sizeValue: 0 },
    { sizeValue: -5 },
    { sizeValue: 100_001 },
    { sizeValue: '64' },
    { sizeUnit: 'bushels' },
    { sizeUnit: 12 },
  ]) {
    await app.fail('PUT', `/api/items/${item.id}/stores/${costco.id}`, 400, bad);
  }
});
