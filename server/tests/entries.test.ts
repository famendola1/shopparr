import assert from 'node:assert/strict';
import type { ListEntryResponse } from '../../shared/types.js';
import { type TestApp, appTest, assertPatchKeys } from './helpers.js';

/** Two stores and one item sold at both: Aldi (default, $3.00) and Costco ($2.50). */
async function seed(app: TestApp) {
  const aldi = await app.store('Aldi');
  const costco = await app.store('Costco');
  const lidl = await app.store('Lidl');
  const item = await app.item('Milk');
  await app.link(item.id, aldi.id, { priceCents: 300 });
  await app.link(item.id, costco.id, { priceCents: 250 });
  return { aldi, costco, lidl, item };
}

appTest('editing name, quantity, price and checked changes only the entry', async (app) => {
  const { aldi, item } = await seed(app);
  const other = await app.add('Milk');
  const entry = await app.add('Milk');
  const catalogBefore = (await app.state()).items;

  const res = await app.call<ListEntryResponse>('PATCH', `/api/list/${entry.id}`, {
    name: '  Oat   milk ',
    quantity: 2.456,
    priceCents: 425,
    checked: true,
    somethingElse: 'ignored',
  });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['entry', 'state']);
  assertPatchKeys(res.body.state, ['entries', 'items']);
  assert.deepEqual(res.body.entry, {
    ...entry,
    name: 'Oat milk',
    quantity: 2.46,
    priceCents: 425,
    checked: true,
  });
  assert.equal(res.body.entry.storeId, aldi.id);
  assert.equal(res.body.entry.itemId, item.id);

  // The catalog and the other entry are untouched.
  assert.deepEqual(res.body.state.items, catalogBefore);
  assert.deepEqual(res.body.state.entries, [other, res.body.entry]);

  const unchecked = await app.patchEntry(entry.id, { checked: false });
  assert.strictEqual(unchecked.checked, false);
  assert.equal(unchecked.priceCents, 425);
});

appTest('moving an entry to a real store associates that store with the item', async (app) => {
  const { aldi, costco, lidl, item } = await seed(app);
  const entry = await app.add('Milk');

  const res = await app.call<ListEntryResponse>('PATCH', `/api/list/${entry.id}`, {
    storeId: lidl.id,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.entry.storeId, lidl.id);
  const links = res.body.state.items!.find((i) => i.id === item.id)!.stores;
  assert.deepEqual(links, [
    { storeId: aldi.id, priceCents: 300, sizeValue: null, sizeUnit: null, isDefault: true },
    { storeId: costco.id, priceCents: 250, sizeValue: null, sizeUnit: null, isDefault: false },
    { storeId: lidl.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: false },
  ]);

  // The first association an item ever gets through a move becomes its default.
  const tea = await app.add('Tea');
  await app.patchEntry(tea.id, { storeId: costco.id });
  assert.deepEqual((await app.catalogItem('Tea')).stores, [
    { storeId: costco.id, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: true },
  ]);

  // Moving to Anywhere never touches the catalog.
  const before = (await app.state()).items;
  await app.patchEntry(tea.id, { storeId: null });
  assert.deepEqual((await app.state()).items, before);
});

appTest('a price that was not typed follows the store when the entry moves', async (app) => {
  const { aldi, costco, lidl } = await seed(app);
  const entry = await app.add('Milk');
  assert.equal(entry.storeId, aldi.id);
  assert.equal(entry.priceCents, 300);

  // Existing association with a price.
  assert.equal((await app.patchEntry(entry.id, { storeId: costco.id })).priceCents, 250);
  // New association: no price yet, so null.
  assert.equal((await app.patchEntry(entry.id, { storeId: lidl.id })).priceCents, null);
  // Back to a priced store.
  assert.equal((await app.patchEntry(entry.id, { storeId: aldi.id })).priceCents, 300);
  // Anywhere is always null.
  assert.equal((await app.patchEntry(entry.id, { storeId: null })).priceCents, null);
  // And out of Anywhere again.
  assert.equal((await app.patchEntry(entry.id, { storeId: costco.id })).priceCents, 250);
});

appTest('a typed price is custom and survives store changes', async (app) => {
  const { costco, lidl } = await seed(app);
  const entry = await app.add('Milk');

  await app.patchEntry(entry.id, { priceCents: 199 });
  assert.equal((await app.patchEntry(entry.id, { storeId: costco.id })).priceCents, 199);
  assert.equal((await app.patchEntry(entry.id, { storeId: lidl.id })).priceCents, 199);
  assert.equal((await app.patchEntry(entry.id, { storeId: null })).priceCents, 199);

  // Typing the price the store already has still counts as custom.
  const second = await app.add('Milk');
  await app.patchEntry(second.id, { priceCents: 300 });
  assert.equal((await app.patchEntry(second.id, { storeId: costco.id })).priceCents, 300);

  // A typed zero is a price, not "no price".
  const third = await app.add('Milk');
  await app.patchEntry(third.id, { priceCents: 0 });
  assert.equal((await app.patchEntry(third.id, { storeId: costco.id })).priceCents, 0);
});

appTest('sending priceCents null clears the custom flag so the price follows again', async (app) => {
  const { aldi, costco } = await seed(app);
  const entry = await app.add('Milk');

  await app.patchEntry(entry.id, { priceCents: 199 });
  const cleared = await app.patchEntry(entry.id, { priceCents: null });
  assert.equal(cleared.priceCents, null);
  assert.equal(cleared.storeId, aldi.id);

  assert.equal((await app.patchEntry(entry.id, { storeId: costco.id })).priceCents, 250);
});

appTest('a request with both storeId and priceCents uses the price it sent', async (app) => {
  const { aldi, costco, lidl } = await seed(app);
  const entry = await app.add('Milk');

  // Non-null price: stored as custom, the store price is ignored.
  const typed = await app.patchEntry(entry.id, { storeId: costco.id, priceCents: 777 });
  assert.equal(typed.storeId, costco.id);
  assert.equal(typed.priceCents, 777);
  assert.equal((await app.patchEntry(entry.id, { storeId: aldi.id })).priceCents, 777);

  // Null price: stays null for this move, and the flag is cleared for the next one.
  const nulled = await app.patchEntry(entry.id, { storeId: costco.id, priceCents: null });
  assert.equal(nulled.storeId, costco.id);
  assert.equal(nulled.priceCents, null);
  assert.equal((await app.patchEntry(entry.id, { storeId: aldi.id })).priceCents, 300);

  // The move still associates the store, whatever the price says.
  await app.patchEntry(entry.id, { storeId: lidl.id, priceCents: 1 });
  assert.ok((await app.catalogItem('Milk')).stores.some((s) => s.storeId === lidl.id));
});

appTest('storeId equal to the current store is not a store change', async (app) => {
  const { aldi, item } = await seed(app);
  const entry = await app.add('Milk');
  assert.equal(entry.priceCents, 300);

  // The remembered price changes after the entry was added.
  await app.link(item.id, aldi.id, { priceCents: 999 });
  const same = await app.patchEntry(entry.id, { storeId: aldi.id, quantity: 3 });
  assert.equal(same.storeId, aldi.id);
  assert.equal(same.quantity, 3);
  assert.equal(same.priceCents, 300);

  // Same for Anywhere to Anywhere.
  const loose = await app.add('Milk', { storeId: null });
  assert.equal((await app.patchEntry(loose.id, { storeId: null })).priceCents, null);

  // A removed association is not re-created by a no-op "move".
  await app.ok('DELETE', `/api/items/${item.id}/stores/${aldi.id}`);
  await app.patchEntry(entry.id, { storeId: aldi.id });
  assert.ok(!(await app.catalogItem('Milk')).stores.some((s) => s.storeId === aldi.id));
});

appTest('an entry whose item was deleted moves without touching the catalog', async (app) => {
  const { costco, item } = await seed(app);
  const entry = await app.add('Milk');
  const custom = await app.add('Milk');
  await app.patchEntry(custom.id, { priceCents: 123 });
  await app.ok('DELETE', `/api/items/${item.id}`);

  const moved = await app.patchEntry(entry.id, { storeId: costco.id });
  assert.equal(moved.itemId, null);
  assert.equal(moved.storeId, costco.id);
  // No item means no association to read a price from.
  assert.equal(moved.priceCents, null);
  assert.equal((await app.patchEntry(custom.id, { storeId: costco.id })).priceCents, 123);
  assert.deepEqual((await app.state()).items, []);
});

appTest('moving to an unknown store is a 404 and changes nothing', async (app) => {
  await seed(app);
  const entry = await app.add('Milk');
  const before = await app.state();

  const message = await app.fail('PATCH', `/api/list/${entry.id}`, 404, {
    storeId: 4242,
    name: 'Renamed',
    checked: true,
  });
  assert.equal(message, 'Store not found.');
  assert.deepEqual(await app.state(), before);
});

appTest('PATCH and DELETE on an unknown entry are 404', async (app) => {
  const entry = await app.add('Milk');
  const missing = entry.id + 100;
  assert.equal(
    await app.fail('PATCH', `/api/list/${missing}`, 404, { checked: true }),
    'List entry not found.',
  );
  await app.fail('DELETE', `/api/list/${missing}`, 404);
  assert.deepEqual((await app.state()).entries, [entry]);
});

appTest('PATCH /api/list/:id validates its body', async (app) => {
  const { aldi } = await seed(app);
  const entry = await app.add('Milk');
  const bad: unknown[] = [
    {},
    { unknown: 1 },
    { id: 7, itemId: 9, createdAt: 'now' },
    [],
    { name: '' },
    { name: '  ' },
    { name: 5 },
    { name: 'x'.repeat(81) },
    { quantity: 0 },
    { quantity: -2 },
    { quantity: 10000 },
    { quantity: '1' },
    { quantity: null },
    { priceCents: 1.5 },
    { priceCents: -1 },
    { priceCents: 10_000_001 },
    { priceCents: '349' },
    { checked: 'yes' },
    { checked: 1 },
    { checked: null },
    { storeId: String(aldi.id) },
    { storeId: 2.5 },
    { storeId: 0 },
    // One bad field rejects the whole request.
    { name: 'Fine', quantity: 0 },
  ];
  for (const body of bad) {
    await app.fail('PATCH', `/api/list/${entry.id}`, 400, body);
  }
  assert.deepEqual((await app.state()).entries, [entry]);

  // The limits themselves are accepted.
  const edge = await app.patchEntry(entry.id, {
    name: 'z'.repeat(80),
    quantity: 9999,
    priceCents: 10_000_000,
  });
  assert.equal(edge.name.length, 80);
  assert.equal(edge.quantity, 9999);
  assert.equal(edge.priceCents, 10_000_000);
  assert.equal((await app.patchEntry(entry.id, { priceCents: 0 })).priceCents, 0);
});

appTest('entry notes can be added, edited, cleared, and validated without touching the catalog', async (app) => {
  const created = await app.ok<ListEntryResponse>(
    'POST',
    '/api/list',
    { name: 'Butter', note: '  unsalted   2 lb  ' },
    201,
  );
  assert.equal(created.entry.note, 'unsalted 2 lb');

  const edited = await app.patchEntry(created.entry.id, { note: 'organic, grass-fed' });
  assert.equal(edited.note, 'organic, grass-fed');

  const cleared = await app.patchEntry(created.entry.id, { note: '   ' });
  assert.equal(cleared.note, '');

  await app.fail('PATCH', `/api/list/${created.entry.id}`, 400, { note: 42 });
  await app.fail('PATCH', `/api/list/${created.entry.id}`, 400, { note: 'a'.repeat(121) });
  await app.fail('POST', '/api/list', 400, { name: 'Milk', note: 'a'.repeat(121) });
});
