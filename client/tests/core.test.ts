import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import {
  addListEntry,
  ApiRequestError,
  clearCheckedEntries,
  createItem,
  createStore,
  deleteItem,
  deleteItemStore,
  deleteListEntry,
  deleteStore,
  errorMessage,
  getHealth,
  getState,
  putItemStore,
  updateItem,
  updateListEntry,
  updateStore,
} from '../src/api.ts';
import { EMPTY_STATE, mergeStatePatch } from '../src/lib/statePatch.ts';
import type { AppState } from '../../shared/types.js';

interface CapturedCall {
  url: string;
  init: RequestInit;
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(status: number, body: unknown): CapturedCall[] {
  const calls: CapturedCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status });
  }) as typeof fetch;
  return calls;
}

function headersOf(call: CapturedCall): Record<string, string> {
  return call.init.headers as Record<string, string>;
}

test('every endpoint uses the method and path from the spec', async () => {
  const calls = mockFetch(200, { state: {} });
  await getHealth();
  await getState();
  await addListEntry({ name: 'Milk' });
  await updateListEntry(7, { checked: true });
  await deleteListEntry(7);
  await clearCheckedEntries();
  await createStore({ name: 'Costco' });
  await updateStore(3, { color: 'sky' });
  await deleteStore(3);
  await createItem({ name: 'Eggs' });
  await updateItem(5, { name: 'Large eggs' });
  await deleteItem(5);
  await putItemStore(5, 3, { priceCents: 349 });
  await deleteItemStore(5, 3);

  assert.deepEqual(
    calls.map((call) => `${call.init.method} ${call.url}`),
    [
      'GET /api/health',
      'GET /api/state',
      'POST /api/list',
      'PATCH /api/list/7',
      'DELETE /api/list/7',
      'POST /api/list/clear-checked',
      'POST /api/stores',
      'PATCH /api/stores/3',
      'DELETE /api/stores/3',
      'POST /api/items',
      'PATCH /api/items/5',
      'DELETE /api/items/5',
      'PUT /api/items/5/stores/3',
      'DELETE /api/items/5/stores/3',
    ],
  );
});

test('requests with a body send JSON, requests without one send no body', async () => {
  const calls = mockFetch(200, { state: {} });
  await addListEntry({ name: 'Milk', storeId: null, quantity: 2 });
  await deleteListEntry(1);
  await clearCheckedEntries();
  await putItemStore(1, 2);

  assert.equal(headersOf(calls[0])['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    name: 'Milk',
    storeId: null,
    quantity: 2,
  });
  assert.equal(calls[1].init.body, undefined);
  assert.equal(headersOf(calls[1])['Content-Type'], undefined);
  assert.equal(calls[2].init.body, undefined);
  assert.equal(calls[3].init.body, '{}', 'putItemStore defaults to an empty object');
});

test('a successful call resolves to the parsed body', async () => {
  const state: AppState = { stores: [], items: [], entries: [] };
  mockFetch(200, state);
  assert.deepEqual(await getState(), state);
});

test('a failed call throws ApiRequestError with the status and the server message', async () => {
  mockFetch(409, { error: 'A store named "Costco" already exists.' });
  await assert.rejects(updateStore(1, { name: 'Costco' }), (error: unknown) => {
    assert.ok(error instanceof ApiRequestError);
    assert.equal(error.status, 409);
    assert.equal(error.message, 'A store named "Costco" already exists.');
    return true;
  });
});

test('a failure without a JSON error body still gets a readable message', async () => {
  mockFetch(502, '<html>Bad gateway</html>');
  await assert.rejects(getState(), (error: unknown) => {
    assert.ok(error instanceof ApiRequestError);
    assert.equal(error.status, 502);
    assert.match(error.message, /not responding/);
    return true;
  });

  mockFetch(400, {});
  await assert.rejects(createItem({ name: '' }), (error: unknown) => {
    assert.ok(error instanceof ApiRequestError);
    assert.equal(error.message, 'Request failed (400).');
    return true;
  });
});

test('a network failure throws ApiRequestError with status 0', async () => {
  globalThis.fetch = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof fetch;
  await assert.rejects(getState(), (error: unknown) => {
    assert.ok(error instanceof ApiRequestError);
    assert.equal(error.status, 0);
    assert.match(error.message, /Could not reach the server/);
    return true;
  });
});

test('errorMessage always returns something to show', () => {
  assert.equal(errorMessage(new ApiRequestError(400, 'Name is required.')), 'Name is required.');
  assert.equal(errorMessage('boom'), 'Something went wrong. Try again.');
  assert.equal(errorMessage(new Error('')), 'Something went wrong. Try again.');
});

test('mergeStatePatch replaces only the collections in the patch', () => {
  const store = { id: 1, name: 'Costco', color: 'red' as const, createdAt: '2026-01-01T00:00:00Z' };
  const base: AppState = { stores: [store], items: [], entries: [] };

  assert.equal(mergeStatePatch(base, undefined), base);
  assert.equal(mergeStatePatch(base, {}), base);

  const next = mergeStatePatch(base, { stores: [] });
  assert.notEqual(next, base);
  assert.deepEqual(next.stores, []);
  assert.equal(next.items, base.items);
  assert.equal(next.entries, base.entries);

  assert.deepEqual(EMPTY_STATE, { stores: [], items: [], entries: [] });
});
