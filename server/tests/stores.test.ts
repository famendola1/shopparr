import assert from 'node:assert/strict';
import {
  STORE_COLORS,
  type CreateStoreResponse,
  type StateResponse,
  type StoreResponse,
} from '../../shared/types.js';
import { ISO_TIMESTAMP, appTest, assertPatchKeys } from './helpers.js';

appTest('POST /api/stores creates a store and returns only stores', async (app) => {
  const res = await app.call<CreateStoreResponse>('POST', '/api/stores', {
    name: '  Trader   Joe\'s ',
    color: 'teal',
  });
  assert.equal(res.status, 201);
  assert.deepEqual(Object.keys(res.body).sort(), ['created', 'state', 'store']);
  assert.strictEqual(res.body.created, true);
  assert.deepEqual(Object.keys(res.body.store).sort(), ['color', 'createdAt', 'id', 'name']);
  assert.equal(res.body.store.name, "Trader Joe's");
  assert.equal(res.body.store.color, 'teal');
  assert.match(res.body.store.createdAt, ISO_TIMESTAMP);
  assertPatchKeys(res.body.state, ['stores']);
  assert.deepEqual(res.body.state.stores, [res.body.store]);
});

appTest('POST /api/stores is find-or-create, ignoring case', async (app) => {
  const original = await app.store('Aldi', 'green');

  const res = await app.call<CreateStoreResponse>('POST', '/api/stores', {
    name: ' ALDI ',
    color: 'pink',
  });
  assert.equal(res.status, 200);
  assert.strictEqual(res.body.created, false);
  // The existing row comes back as is: the new spelling and color are ignored.
  assert.deepEqual(res.body.store, original);
  assertPatchKeys(res.body.state, ['stores']);
  assert.deepEqual(res.body.state.stores, [original]);

  // Case folding is not limited to ASCII.
  const cafe = await app.store('Épicerie');
  const again = await app.ok<CreateStoreResponse>('POST', '/api/stores', { name: 'éPICERIE' });
  assert.strictEqual(again.created, false);
  assert.equal(again.store.id, cafe.id);
  assert.equal((await app.state()).stores.length, 2);
});

appTest('"Anywhere" is reserved for the built-in group', async (app) => {
  for (const name of ['Anywhere', 'anywhere', '  ANYWHERE  ']) {
    const message = await app.fail('POST', '/api/stores', 400, { name });
    assert.match(message, /Anywhere/);
  }
  const store = await app.store('Aldi');
  await app.fail('PATCH', `/api/stores/${store.id}`, 400, { name: 'anyWhere' });
  assert.deepEqual((await app.state()).stores, [store]);

  // Only the exact name is reserved.
  assert.equal((await app.store('Anywhere Else')).name, 'Anywhere Else');
});

appTest('a store created without a color gets the first unused token', async (app) => {
  const picked: string[] = [];
  for (let i = 0; i < STORE_COLORS.length; i++) {
    picked.push((await app.store(`Store ${i}`)).color);
  }
  assert.deepEqual(picked, [...STORE_COLORS]);
});

appTest('automatic colors skip tokens in use and then take the least used', async (app) => {
  // Colors chosen by hand count as used.
  await app.store('A', 'red');
  await app.store('B', 'amber');
  assert.equal((await app.store('C')).color, 'orange');
  assert.equal((await app.store('D')).color, 'lime');

  // Use every token at least once, and some twice.
  for (const color of STORE_COLORS) {
    await app.store(`Fill ${color}`, color);
  }
  // Now red, orange, amber and lime are used twice and the rest once.
  assert.equal((await app.store('E')).color, 'green');
  assert.equal((await app.store('F')).color, 'teal');

  // Deleting a store frees its color.
  const state = await app.state();
  const reds = state.stores.filter((s) => s.color === 'red');
  assert.equal(reds.length, 2);
  for (const store of state.stores.filter((s) => s.color === 'brown')) {
    await app.ok('DELETE', `/api/stores/${store.id}`);
  }
  assert.equal((await app.store('G')).color, 'brown');
});

appTest('POST /api/stores validates name and color', async (app) => {
  const bad: unknown[] = [
    {},
    { name: '' },
    { name: '   ' },
    { name: 7 },
    { name: 'x'.repeat(81) },
    { name: 'Aldi', color: 'magenta' },
    { name: 'Aldi', color: 3 },
    { name: 'Aldi', color: null },
    { color: 'red' },
  ];
  for (const body of bad) {
    await app.fail('POST', '/api/stores', 400, body);
  }
  assert.deepEqual((await app.state()).stores, []);
  assert.equal((await app.store('s'.repeat(80))).name.length, 80);
});

appTest('PATCH /api/stores/:id renames and recolors', async (app) => {
  const aldi = await app.store('Aldi', 'green');
  const zed = await app.store('Zed', 'red');

  const renamed = await app.call<StoreResponse>('PATCH', `/api/stores/${zed.id}`, {
    name: '  aaa   Market ',
    ignored: true,
  });
  assert.equal(renamed.status, 200);
  assert.deepEqual(Object.keys(renamed.body).sort(), ['state', 'store']);
  assert.deepEqual(renamed.body.store, { ...zed, name: 'aaa Market' });
  assertPatchKeys(renamed.body.state, ['stores']);
  // The patch is re-sorted by name.
  assert.deepEqual(
    renamed.body.state.stores!.map((s) => s.name),
    ['aaa Market', 'Aldi'],
  );

  const recolored = await app.ok<StoreResponse>('PATCH', `/api/stores/${aldi.id}`, {
    color: 'blue',
  });
  assert.deepEqual(recolored.store, { ...aldi, color: 'blue' });

  // Changing only the case of its own name is not a collision.
  const recased = await app.ok<StoreResponse>('PATCH', `/api/stores/${aldi.id}`, {
    name: 'ALDI',
    color: 'pink',
  });
  assert.deepEqual(recased.store, { ...aldi, name: 'ALDI', color: 'pink' });
});

appTest('renaming a store onto another store is a 409', async (app) => {
  const aldi = await app.store('Aldi');
  const costco = await app.store('Costco');

  const message = await app.fail('PATCH', `/api/stores/${costco.id}`, 409, {
    name: ' aLDI ',
    color: 'pink',
  });
  assert.match(message, /Aldi/);
  // The color in the rejected request was not applied either.
  assert.deepEqual((await app.state()).stores, [aldi, costco]);
});

appTest('PATCH /api/stores/:id rejects bad input and unknown ids', async (app) => {
  const store = await app.store('Aldi');
  const bad: unknown[] = [
    {},
    { unknown: 'x' },
    { id: 9 },
    [],
    { name: '' },
    { name: 12 },
    { name: 'x'.repeat(81) },
    { color: 'chartreuse' },
    { name: 'Fine', color: 'nope' },
  ];
  for (const body of bad) {
    await app.fail('PATCH', `/api/stores/${store.id}`, 400, body);
  }
  assert.deepEqual((await app.state()).stores, [store]);

  assert.equal(
    await app.fail('PATCH', `/api/stores/${store.id + 50}`, 404, { name: 'Lidl' }),
    'Store not found.',
  );
  await app.fail('DELETE', `/api/stores/${store.id + 50}`, 404);
});

appTest('deleting a store removes associations, re-picks defaults and frees entries', async (app) => {
  const aldi = await app.store('Aldi');
  const costco = await app.store('Costco');
  const lidl = await app.store('Lidl');

  // Milk: Aldi (default), then Costco, then Lidl.
  const milk = await app.item('Milk');
  await app.link(milk.id, aldi.id, { priceCents: 300 });
  await app.link(milk.id, costco.id, { priceCents: 250 });
  await app.link(milk.id, lidl.id, { priceCents: 275 });
  // Eggs: only Aldi.
  const eggs = await app.item('Eggs');
  await app.link(eggs.id, aldi.id, { priceCents: 450 });
  // Tea: Costco (default), then Aldi. Its default is not the store being deleted.
  const tea = await app.item('Tea');
  await app.link(tea.id, costco.id);
  await app.link(tea.id, aldi.id, { priceCents: 500 });

  const milkAtAldi = await app.add('Milk');
  const eggsCustom = await app.add('Eggs');
  await app.patchEntry(eggsCustom.id, { priceCents: 111, checked: true, quantity: 12 });
  const milkAtCostco = await app.add('Milk', { storeId: costco.id });
  const loose = await app.add('Tea', { storeId: null });

  const res = await app.call<StateResponse>('DELETE', `/api/stores/${aldi.id}`);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['state']);
  assertPatchKeys(res.body.state, ['stores', 'items', 'entries']);
  const state = res.body.state;

  assert.deepEqual(state.stores, [costco, lidl]);

  // Associations with Aldi are gone. The oldest one left becomes the default.
  const byName = new Map(state.items!.map((i) => [i.name, i.stores]));
  assert.deepEqual(byName.get('Milk'), [
    { storeId: costco.id, priceCents: 250, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: lidl.id, priceCents: 275, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);
  assert.deepEqual(byName.get('Eggs'), []);
  assert.deepEqual(byName.get('Tea'), [{ storeId: costco.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true }]);

  // Aldi's entries move to Anywhere and keep price, quantity and checked state.
  assert.deepEqual(state.entries, [
    { ...milkAtAldi, storeId: null },
    { ...eggsCustom, storeId: null, priceCents: 111, checked: true, quantity: 12 },
    milkAtCostco,
    loose,
  ]);
  assert.equal(state.entries![0].priceCents, 300);

  assert.deepEqual(await app.state(), state);

  // New entries use the re-picked default, or Anywhere when none is left.
  assert.equal((await app.add('Milk')).storeId, costco.id);
  assert.equal((await app.add('Eggs')).storeId, null);

  // The kept price was never typed, so it follows the next store the entry moves to.
  assert.equal((await app.patchEntry(milkAtAldi.id, { storeId: lidl.id })).priceCents, 275);
  // The typed one stays.
  assert.equal((await app.patchEntry(eggsCustom.id, { storeId: lidl.id })).priceCents, 111);

  // The name is free again.
  const reborn = await app.ok<CreateStoreResponse>('POST', '/api/stores', { name: 'aldi' }, 201);
  assert.strictEqual(reborn.created, true);
  assert.notEqual(reborn.store.id, aldi.id);
});
