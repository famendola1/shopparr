// Keep request and startup logs out of the test output. The logger reads
// LOG_LEVEL on every call, so setting it here is early enough.
process.env.LOG_LEVEL ??= 'silent';

import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import type {
  CatalogItem,
  CreateItemResponse,
  CreateStoreResponse,
  ItemResponse,
  ListEntry,
  ListEntryResponse,
  PutItemStoreRequest,
  StatePatch,
  Store,
  StoreColor,
  UpdateListEntryRequest,
} from '../../shared/types.js';
import { EventHub, ShopparrDatabase, createApp, type CreateAppOptions } from '../src/index.js';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** The real Express app on an ephemeral port, backed by an in-memory database. */
export class TestApp {
  constructor(
    readonly db: ShopparrDatabase,
    readonly base: string,
    private readonly stop: () => Promise<void>,
  ) {}

  close(): Promise<void> {
    return this.stop();
  }

  /** Sends a request and returns the status and the parsed JSON body. */
  async call<T = unknown>(
    method: Method,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: T }> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as T };
  }

  /** Expects `status` (200 by default) and returns the body. */
  async ok<T>(method: Method, path: string, body?: unknown, status = 200): Promise<T> {
    const res = await this.call<T>(method, path, body);
    assert.equal(res.status, status, `${method} ${path} -> ${JSON.stringify(res.body)}`);
    return res.body;
  }

  /**
   * Expects an error with `status` and the `{ error: string }` shape, with no
   * other keys. Returns the message.
   */
  async fail(method: Method, path: string, status: number, body?: unknown): Promise<string> {
    const res = await this.call<{ error: string }>(method, path, body);
    assert.equal(res.status, status, `${method} ${path} -> ${JSON.stringify(res.body)}`);
    assert.deepEqual(Object.keys(res.body), ['error']);
    assert.equal(typeof res.body.error, 'string');
    assert.ok(res.body.error.length > 0);
    return res.body.error;
  }

  // ---- Shortcuts for the calls most tests need as setup -------------------

  async store(name: string, color?: StoreColor): Promise<Store> {
    const res = await this.ok<CreateStoreResponse>('POST', '/api/stores', { name, color }, 201);
    return res.store;
  }

  async item(name: string): Promise<CatalogItem> {
    const res = await this.ok<CreateItemResponse>('POST', '/api/items', { name }, 201);
    return res.item;
  }

  /** Associates a store with an item (or updates the association). */
  async link(itemId: number, storeId: number, body: PutItemStoreRequest = {}): Promise<CatalogItem> {
    const res = await this.ok<ItemResponse>('PUT', `/api/items/${itemId}/stores/${storeId}`, body);
    return res.item;
  }

  async add(name: string, extra: { storeId?: number | null; quantity?: number } = {}): Promise<ListEntry> {
    const res = await this.ok<ListEntryResponse>('POST', '/api/list', { name, ...extra }, 201);
    return res.entry;
  }

  async patchEntry(id: number, body: UpdateListEntryRequest): Promise<ListEntry> {
    const res = await this.ok<ListEntryResponse>('PATCH', `/api/list/${id}`, body);
    return res.entry;
  }

  async state(): Promise<Required<StatePatch>> {
    return this.ok<Required<StatePatch>>('GET', '/api/state');
  }

  /** The catalog item with this exact name, read fresh from `/api/state`. */
  async catalogItem(name: string): Promise<CatalogItem> {
    const found = (await this.state()).items.find((item) => item.name === name);
    assert.ok(found, `catalog item "${name}" should exist`);
    return found;
  }
}

export async function startApp(options?: CreateAppOptions): Promise<TestApp> {
  const db = new ShopparrDatabase(':memory:');
  const events = options?.events ?? new EventHub();
  const app = createApp(db, { serveStatic: false, events, ...options });
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  return new TestApp(db, `http://127.0.0.1:${port}`, async () => {
    events.close();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });
}

/** Registers a test that gets a fresh app and database, closed afterwards. */
export function appTest(
  name: string,
  fn: (app: TestApp) => Promise<void>,
  options?: CreateAppOptions,
): void {
  test(name, async () => {
    const app = await startApp(options);
    try {
      await fn(app);
    } finally {
      await app.close();
    }
  });
}

/** Asserts which collections a `state` patch carries, in any order. */
export function assertPatchKeys(state: StatePatch, expected: Array<keyof StatePatch>): void {
  assert.deepEqual(Object.keys(state).sort(), [...expected].sort());
}

export const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
