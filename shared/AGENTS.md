# Shared Domain Guide (`shared/AGENTS.md`)

Pure TypeScript wire types, limits and name helpers shared between `server/` and `client/`.

| File | Responsibility |
| :--- | :--- |
| `package.json` | Marks `shared/` as an ES module package (`"type": "module"`) for Node 22 and `tsx`. |
| `types.ts` | Entities, request and response types, store colors, limits, and the name helpers. |

## What `types.ts` holds

- Entities: `Store`, `CatalogItem` with its `ItemStoreLink` list, `ListEntry`, and `AppState`, which holds all three collections.
- `StatePatch`: the collections a mutation changed, each one in full. Every mutating response carries one in `state`.
- One request type and one response type per endpoint, and `ApiError` for failures.
- Constants: `STORE_COLORS` (the 12 color tokens), `ANYWHERE_LABEL`, `NAME_MAX_LENGTH`, `DEFAULT_QUANTITY`, `MAX_QUANTITY`, `MAX_PRICE_CENTS`.
- Helpers: `normalizeName` trims and collapses spaces, `nameKey` is the case-insensitive identity of a name, and `isStoreColor` checks a color token.

## Rules

1. Keep `shared/` free of Node-only APIs (`node:*`, `process`, `Buffer`) and DOM-only APIs (`window`, `document`), so Node 22 and the browser both run it unchanged.
2. Keep it free of dependencies. `package.json` has none and needs no install step.
3. This file is the contract between the server and the client. When you change a type, change `server/src`, `client/src` and their tests in the same commit.
4. Prices are whole cents (`priceCents`). `null` means no price. Do not add a dollar or float price field.
5. `storeId: null` on a list entry means the Anywhere group. Anywhere is not a `Store` and never appears in `stores`.
6. Compare and deduplicate names with `nameKey()` on both sides. Clean names with `normalizeName()` before storing or sending them.
7. Each color in `STORE_COLORS` needs a matching `.tone-<color>` class in `client/src/index.css`. Add or remove them together.
8. Other folders import this file with the `.js` extension (`'../../shared/types.js'`) and use `import type` for types, so the server (`NodeNext`) and the client (`bundler` with `verbatimModuleSyntax`) both typecheck. A new file in `shared/` must import its siblings the same way.
