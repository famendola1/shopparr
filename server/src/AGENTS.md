# Server Source Guide (`server/src/AGENTS.md`)

The backend modules live here. Each file has one job: routing, validation, product rules and SQL, or plumbing.

| File | Responsibility |
| :--- | :--- |
| `index.ts` | `createApp(db, options)`: request log, JSON parsing, API mount, client assets and SPA fallback. Listens only when run directly. |
| `routes.ts` | Every `/api` route. Parses input, calls the database, and builds the `state` patch for the response. |
| `validation.ts` | Turns raw request bodies and path ids into typed input. Throws `HttpError` 400, or 404 for bad path ids. |
| `db.ts` | `ShopparrDatabase`, the one class that wraps `DatabaseSync`. Holds all SQL and every product rule that touches more than one row. |
| `events.ts` | `EventHub`, manages live Server-Sent Events streams (`GET /api/events`) and broadcasts state patches after mutations. |
| `schema.ts` | Table definitions, row types, row to wire mappers, the name sort, and the automatic store color pick. |
| `httpHelpers.ts` | `HttpError`, `asyncHandler`, and the JSON 404 and error middleware for `/api`. |
| `logger.ts` | Small stdout and stderr logger driven by `LOG_LEVEL`. |

## Routes

All bodies are JSON, typed in `shared/types.ts`. Every mutation answers with `state`, which holds each listed collection in full.

| Method and path | Success | `state` holds |
| :--- | :--- | :--- |
| `GET /api/health` | `200 { ok: true }` | |
| `GET /api/events` | `200 text/event-stream` | live `StateEvent` stream |
| `GET /api/state` | `200 AppState` | |
| `POST /api/list` | `201 ListEntryResponse` | `entries`, `items` |
| `PATCH /api/list/:id` | `200 ListEntryResponse` | `entries`, `items` |
| `DELETE /api/list/:id` | `200 StateResponse` | `entries` |
| `POST /api/list/clear-checked` | `200 ClearCheckedResponse` | `entries` |
| `POST /api/stores` | `201` if created, `200` if it existed | `stores` |
| `PATCH /api/stores/:id` | `200 StoreResponse` | `stores` |
| `DELETE /api/stores/:id` | `200 StateResponse` | `stores`, `items`, `entries` |
| `POST /api/items` | `201` if created, `200` if it existed | `items` |
| `PATCH /api/items/:id` | `200 ItemResponse` | `items` |
| `DELETE /api/items/:id` | `200 StateResponse` | `items`, `entries` |
| `PUT /api/items/:id/stores/:storeId` | `200 ItemResponse` | `items` |
| `DELETE /api/items/:id/stores/:storeId` | `200 ItemResponse` | `items` |

- `POST /api/stores` and `POST /api/items` find or create by name. When the name exists they return the existing row with `created: false` and ignore the other fields.
- `PUT /api/items/:id/stores/:storeId` creates the association if it is missing, then applies `priceCents` and `isDefault`. An empty body only associates.
- Any other `/api` path answers 404 as JSON. When a client build is found, any other GET gets its `index.html`, so client routes survive a reload.

## Product rules

`db.ts` implements these and `tests/` covers each one. The root `README.md` states them for users under "How It Works".

- Adding to the list finds the catalog item by name, ignoring case, or creates it. A store id in the request uses that store and associates it with the item. `storeId: null` means Anywhere. No `storeId` means the item's default store, or Anywhere when it has none.
- A new entry copies the item's name and the price of the association for its store, or no price. Quantity defaults to 1. Adding the same item twice makes two entries.
- The first store associated with an item is its default. When the default association goes away, the oldest one left becomes the default.
- Editing an entry changes only the entry. One exception: moving it to a real store associates that store with its catalog item, if the entry still has one.
- When an entry changes store and the same request sends no `priceCents`, a custom price is kept. A price that is not custom becomes the new store's association price, or null. It is always null for Anywhere.
- Deleting a store removes its associations, re-picks defaults, and moves its entries to Anywhere with their prices unchanged.
- Deleting an item keeps its entries and sets their `itemId` to null. Renaming an item does not rename entries.
- Store and item names are unique, ignoring case. "Anywhere" is reserved and cannot be a store name.
- A store created without a color gets the first token in `STORE_COLORS` that no store uses, else the least used one.

Limits enforced in `validation.ts`:

- Names: `normalizeName()`, then 1 to 80 characters.
- Quantity: a number above 0 and at most 9999, rounded to 2 decimals.
- Price: whole cents from 0 to 10,000,000, or null.
- A `PATCH` body must carry at least one field the endpoint knows.

## Rules

1. Every write method in `db.ts` runs inside `transaction()`, even single statements. A thrown error must leave the database exactly as it was.
2. Product rules belong in `db.ts`, not in `routes.ts`. Routes only parse, call one database method, and shape the response.
3. Each mutation returns the full collections listed for it in the route table above, and no others. The client replaces exactly those collections, and `tests/` asserts the exact keys.
4. Names are compared through `nameKey()` from `shared/types.ts` and stored in a `name_key` column with a UNIQUE index. Do not use SQLite `NOCASE`, which only folds ASCII.
5. Row ids use `AUTOINCREMENT` and are never reused. "Oldest association" and "entries oldest first" both mean "lowest id". Do not sort by `created_at`.
6. An item has at most one default association (a partial unique index enforces it). When changing the default, clear the old one before setting the new one. After removing associations, call `repickDefaults()`.
7. The `price_custom` column is the hidden "price is custom" flag. It is set by a non-null `priceCents`, cleared by `priceCents: null`, and never sent to the client.
8. Errors that reach the client are `{ "error": "..." }` with a message a user can read. Use 400 for bad input, 404 for unknown ids, 409 for a rename onto an existing name. Unknown failures are logged and answered with a generic 500 message.
9. Sort names in JavaScript with `compareByName`, not in SQL, so the order is the same on every host.
10. Keep files under about 400 lines. If `db.ts` grows, move pure helpers to `schema.ts` before splitting the class.
