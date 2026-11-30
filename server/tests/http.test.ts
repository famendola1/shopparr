import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { AppState } from '../../shared/types.js';
import { ISO_TIMESTAMP, appTest, startApp } from './helpers.js';

appTest('GET /api/health answers 200 { ok: true }', async (app) => {
  const res = await app.call('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
});

appTest('GET /api/state on a new database returns three empty collections', async (app) => {
  const res = await app.call('GET', '/api/state');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { stores: [], items: [], entries: [] });
});

appTest('GET /api/state sorts stores and items by name and entries by creation', async (app) => {
  for (const name of ['banana Republic', 'Aldi', 'costco', 'Élan Market', 'Bakery 10', 'Bakery 2']) {
    await app.store(name);
  }
  // Entries are created in this order, which also creates the catalog items.
  const added = ['Zucchini', 'apple', 'Banana', 'cherry', 'apple'];
  for (const name of added) {
    await app.add(name);
  }

  const state = await app.state();
  assert.deepEqual(
    state.stores.map((s) => s.name),
    ['Aldi', 'Bakery 2', 'Bakery 10', 'banana Republic', 'costco', 'Élan Market'],
  );
  assert.deepEqual(
    state.items.map((i) => i.name),
    ['apple', 'Banana', 'cherry', 'Zucchini'],
  );
  assert.deepEqual(
    state.entries.map((e) => e.name),
    added,
  );
  const ids = state.entries.map((e) => e.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
});

appTest('wire values use ISO timestamps and real booleans', async (app) => {
  const store = await app.store('Aldi');
  const entry = await app.add('Milk', { storeId: store.id });
  await app.patchEntry(entry.id, { checked: true });

  const state: AppState = await app.state();
  assert.match(state.stores[0].createdAt, ISO_TIMESTAMP);
  assert.match(state.items[0].createdAt, ISO_TIMESTAMP);
  assert.match(state.entries[0].createdAt, ISO_TIMESTAMP);
  assert.strictEqual(state.entries[0].checked, true);
  assert.strictEqual(state.items[0].stores[0].isDefault, true);
});

appTest('unknown /api paths return 404 JSON for every method', async (app) => {
  for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] as const) {
    const message = await app.fail(method, '/api/nope', 404, method === 'GET' ? undefined : {});
    assert.equal(message, 'API endpoint not found.');
  }
  // Known path, wrong method.
  await app.fail('DELETE', '/api/state', 404);
  await app.fail('GET', '/api/list', 404);
});

appTest('without a client build, non-API paths are not served', async (app) => {
  const res = await fetch(`${app.base}/items`);
  assert.equal(res.status, 404);
});

test('serves the built client, falls back to index.html, and keeps /api 404s as JSON', async () => {
  const clientDist = fs.mkdtempSync(path.join(os.tmpdir(), 'shopparr-client-'));
  fs.writeFileSync(path.join(clientDist, 'index.html'), '<!doctype html><title>Shopparr</title>');
  fs.mkdirSync(path.join(clientDist, 'assets'));
  fs.writeFileSync(path.join(clientDist, 'assets', 'app.js'), 'console.log("shopparr");');

  const app = await startApp({ serveStatic: true, clientDist });
  try {
    for (const route of ['/', '/items', '/stores', '/some/deep/client/route?tab=1']) {
      const res = await fetch(`${app.base}${route}`);
      assert.equal(res.status, 200, route);
      assert.match(res.headers.get('content-type') ?? '', /text\/html/);
      assert.match(await res.text(), /<title>Shopparr<\/title>/);
    }

    const asset = await fetch(`${app.base}/assets/app.js`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') ?? '', /javascript/);
    assert.equal(await asset.text(), 'console.log("shopparr");');

    // The fallback must not swallow API calls.
    assert.equal(await app.fail('GET', '/api/nope', 404), 'API endpoint not found.');
    assert.equal(await app.fail('GET', '/api', 404), 'API endpoint not found.');
    assert.deepEqual((await app.call('GET', '/api/health')).body, { ok: true });
    assert.deepEqual((await app.call('GET', '/api/state')).body, {
      stores: [],
      items: [],
      entries: [],
    });
  } finally {
    await app.close();
    fs.rmSync(clientDist, { recursive: true, force: true });
  }
});

appTest('a malformed or non-object JSON body is a 400 with a JSON error', async (app) => {
  const res = await fetch(`${app.base}/api/list`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"name": "Broken',
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Invalid JSON request body.' });

  await app.fail('POST', '/api/list', 400, ['Milk']);
  await app.fail('POST', '/api/stores', 400, ['Aldi']);
  await app.fail('POST', '/api/items', 400, ['Milk']);
  // No body at all.
  await app.fail('POST', '/api/list', 400);
  assert.deepEqual((await app.state()).entries, []);
});

appTest('path ids that are not positive integers are 404', async (app) => {
  const store = await app.store('Aldi');
  const item = await app.item('Milk');
  const entry = await app.add('Milk');

  for (const bad of ['abc', '0', '-1', '1.5', '1e3', '01', '99999999999999999999']) {
    await app.fail('PATCH', `/api/list/${bad}`, 404, { checked: true });
    await app.fail('DELETE', `/api/list/${bad}`, 404);
    await app.fail('PATCH', `/api/stores/${bad}`, 404, { name: 'Lidl' });
    await app.fail('DELETE', `/api/stores/${bad}`, 404);
    await app.fail('PATCH', `/api/items/${bad}`, 404, { name: 'Oat milk' });
    await app.fail('DELETE', `/api/items/${bad}`, 404);
    await app.fail('PUT', `/api/items/${bad}/stores/${store.id}`, 404, {});
    await app.fail('PUT', `/api/items/${item.id}/stores/${bad}`, 404, {});
    await app.fail('DELETE', `/api/items/${bad}/stores/${store.id}`, 404);
    await app.fail('DELETE', `/api/items/${item.id}/stores/${bad}`, 404);
  }

  // Nothing above changed anything.
  const state = await app.state();
  assert.deepEqual(state.stores, [store]);
  assert.deepEqual(state.items, [item]);
  assert.deepEqual(state.entries, [entry]);
});
