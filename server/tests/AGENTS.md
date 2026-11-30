# Server Tests Guide (`server/tests/AGENTS.md`)

HTTP tests for the backend live here. They drive the real Express app against an in-memory SQLite database and run with `npm test` (`node:test` through `tsx`).

| File | Responsibility |
| :--- | :--- |
| `helpers.ts` | `appTest` and `startApp` (fresh app and database per test), the `TestApp` request helpers, and shared assertions. Not a suite. |
| `http.test.ts` | Health, `GET /api/state` and its sort orders, wire value formats, `/api` 404 JSON, client assets and SPA fallback, malformed JSON, bad path ids. |
| `list.test.ts` | `POST /api/list` (find or create the item, the three `storeId` cases, price copy, quantity), entry delete, clear checked. |
| `entries.test.ts` | `PATCH /api/list/:id`: plain edits, moves that associate a store, every branch of the "price is custom" rule, validation. |
| `stores.test.ts` | Store find or create, the reserved name "Anywhere", automatic colors, rename and recolor, 409 collisions, store delete and its effects. |
| `items.test.ts` | Item find or create, rename, delete, associations (`PUT` and `DELETE`), default store rules, `CatalogItem.stores` order. |
| `events.test.ts` | Live sync over `GET /api/events`: SSE broadcasts with `sourceId`, silent no-ops, clean stream shutdown. |
| `db.test.ts` | Things HTTP cannot show: the file database (path, WAL, full sync, foreign keys, reopen), rollback, and the pure color and sort helpers. |

## Rules

1. Do not mock the database. Use `appTest`, which gives each test a new `ShopparrDatabase(':memory:')` and closes it afterwards.
2. Go through HTTP. Call `db` directly only in `db.test.ts`.
3. `appTest` listens on port 0. Never use a fixed port.
4. Expect errors with `app.fail(method, path, status, body)`. It also checks that the body is exactly `{ error: string }`.
5. For each mutation, assert the exact collections in `state` with `assertPatchKeys`. A missing or extra collection breaks the client.
6. When a request must fail, also assert that nothing changed (compare `GET /api/state` before and after).
7. Tests that need files (the client build folder, the on-disk database) create them under `os.tmpdir()` and remove them in `finally`.
8. Every product rule and every route listed in `../src/AGENTS.md` has a test here. Add or update the test in the same change as the rule.
9. `helpers.ts` sets `LOG_LEVEL=silent` unless you set it yourself. Run `LOG_LEVEL=debug npm test` to see request logs.
