import { Router, type Request } from 'express';
import type {
  AppState,
  ClearCheckedResponse,
  CreateItemResponse,
  CreateStoreResponse,
  ItemResponse,
  ListEntryResponse,
  StateResponse,
  StoreResponse,
} from '../../shared/types.js';
import type { ShopparrDatabase } from './db.js';
import type { EventHub } from './events.js';
import { asyncHandler } from './httpHelpers.js';
import {
  parseAddEntry,
  parseCreateItem,
  parseCreateStore,
  parseIdParam,
  parsePutItemStore,
  parseUpdateEntry,
  parseUpdateItem,
  parseUpdateStore,
} from './validation.js';

const entryId = (req: Request) => parseIdParam(req.params.id, 'List entry not found.');
const storeId = (req: Request) => parseIdParam(req.params.id, 'Store not found.');
const itemId = (req: Request) => parseIdParam(req.params.id, 'Item not found.');
const linkedStoreId = (req: Request) => parseIdParam(req.params.storeId, 'Store not found.');
const clientId = (req: Request) => {
  const raw = req.get('x-client-id');
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : undefined;
};

/**
 * Every `/api` route. Each mutation answers with `state`: the full, fresh copy
 * of every collection that call may have changed. Which collections a route
 * returns is part of the contract with the client, so change both together.
 */
export function createApiRouter(db: ShopparrDatabase, events?: EventHub): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  router.get('/events', (req, res) => {
    if (!events) {
      res.status(503).json({ error: 'Live sync is not enabled.' });
      return;
    }
    events.subscribe(req, res);
  });

  router.get(
    '/state',
    asyncHandler((_req, res) => {
      const body: AppState = db.getState();
      res.json(body);
    }),
  );

  // ---- List entries -------------------------------------------------------

  router.post(
    '/list',
    asyncHandler((req, res) => {
      const entry = db.addEntry(parseAddEntry(req.body));
      const body: ListEntryResponse = {
        entry,
        state: { entries: db.listEntries(), items: db.listItems() },
      };
      res.status(201).json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  router.post(
    '/list/clear-checked',
    asyncHandler((req, res) => {
      const removed = db.clearChecked();
      const body: ClearCheckedResponse = { removed, state: { entries: db.listEntries() } };
      res.json(body);
      if (removed > 0) {
        events?.broadcast(body.state, clientId(req));
      }
    }),
  );

  router.patch(
    '/list/:id',
    asyncHandler((req, res) => {
      const entry = db.updateEntry(entryId(req), parseUpdateEntry(req.body));
      const body: ListEntryResponse = {
        entry,
        state: { entries: db.listEntries(), items: db.listItems() },
      };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  router.delete(
    '/list/:id',
    asyncHandler((req, res) => {
      db.deleteEntry(entryId(req));
      const body: StateResponse = { state: { entries: db.listEntries() } };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  // ---- Stores -------------------------------------------------------------

  router.post(
    '/stores',
    asyncHandler((req, res) => {
      const { store, created } = db.createStore(parseCreateStore(req.body));
      const body: CreateStoreResponse = { store, created, state: { stores: db.listStores() } };
      res.status(created ? 201 : 200).json(body);
      if (created) {
        events?.broadcast(body.state, clientId(req));
      }
    }),
  );

  router.patch(
    '/stores/:id',
    asyncHandler((req, res) => {
      const store = db.updateStore(storeId(req), parseUpdateStore(req.body));
      const body: StoreResponse = { store, state: { stores: db.listStores() } };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  router.delete(
    '/stores/:id',
    asyncHandler((req, res) => {
      db.deleteStore(storeId(req));
      const body: StateResponse = { state: db.getState() };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  // ---- Catalog items ------------------------------------------------------

  router.post(
    '/items',
    asyncHandler((req, res) => {
      const { item, created } = db.createItem(parseCreateItem(req.body).name);
      const body: CreateItemResponse = { item, created, state: { items: db.listItems() } };
      res.status(created ? 201 : 200).json(body);
      if (created) {
        events?.broadcast(body.state, clientId(req));
      }
    }),
  );

  router.patch(
    '/items/:id',
    asyncHandler((req, res) => {
      const item = db.updateItem(itemId(req), parseUpdateItem(req.body));
      const body: ItemResponse = { item, state: { items: db.listItems() } };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  router.delete(
    '/items/:id',
    asyncHandler((req, res) => {
      db.deleteItem(itemId(req));
      const body: StateResponse = {
        state: { items: db.listItems(), entries: db.listEntries() },
      };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  router.put(
    '/items/:id/stores/:storeId',
    asyncHandler((req, res) => {
      const item = db.putItemStore(itemId(req), linkedStoreId(req), parsePutItemStore(req.body));
      const body: ItemResponse = { item, state: { items: db.listItems() } };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  router.delete(
    '/items/:id/stores/:storeId',
    asyncHandler((req, res) => {
      const item = db.deleteItemStore(itemId(req), linkedStoreId(req));
      const body: ItemResponse = { item, state: { items: db.listItems() } };
      res.json(body);
      events?.broadcast(body.state, clientId(req));
    }),
  );

  return router;
}
