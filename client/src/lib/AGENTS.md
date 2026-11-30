# Client Helpers Guide (`client/src/lib/AGENTS.md`)

Small pure functions with no React and no CSS, so `client/tests/` can run them in Node. Shared helpers have plain names. Helpers that hold one page's logic start with that page's name (`list`, `items`, `stores`).

| File | Responsibility |
| :--- | :--- |
| `money.ts` | `formatCents`, `parseDollars`, `centsToInputValue`, `sanitizeDollarInput`, `lineTotalCents`. |
| `quantity.ts` | `parseQuantity`, `formatQuantity`, `stepQuantity`, `isValidQuantity`, `roundQuantity`, `sanitizeQuantityInput`. |
| `suggest.ts` | `rankSuggestions` and `matchTier` for typed-text matching. |
| `storeColor.ts` | `pickStoreColor`: the color the server gives a new store. |
| `tone.ts` | `toneClass`, `storeToneClass`, `colorLabel`. |
| `statePatch.ts` | `mergeStatePatch` and `EMPTY_STATE`, used by the state provider. |
| `modalLayers.ts` | Scroll lock and Escape routing shared by every open `Sheet`. |
| `offlineQueue.ts` | Persists pending check-off taps in `localStorage` when offline and coalesces repeated taps per entry. |
| `cx.ts` | `cx(...)` joins class names and skips false values. |
| `listAdd.ts` | Add bar logic: the store choice, where the next entry will land, and the `POST /api/list` body. |
| `listEntry.ts` | Entry row text and line total, the entry sheet's draft, and the `PATCH` body with only changed fields. |
| `listGroups.ts` | Groups entries by store (Anywhere first), counts and totals, the summary line, store filtering, and pending check marks. |
| `listPrices.ts` | Remembered per-store price lookup and cheapest-store hint for the quick move sheet. |
| `itemsCatalog.ts` | Items page search filter, letter headings, the count label and item name validation. |
| `itemsDrafts.ts` | Draft store and one-at-a-time queue for item sheet fields that save by themselves. |
| `storesForm.ts` | Store name validation, the store `PATCH` body with only changed fields, and the swatch initial. |
| `storesUsage.ts` | Counts items and list entries per store, and words the usage lines and the delete confirmation. |
| `unitPrice.ts` | Size input parsing and automatic price-per-unit formatting for store associations. |

## What pages should use

```ts
import { formatCents, lineTotalCents, parseDollars } from '../lib/money';
import { formatQuantity } from '../lib/quantity';
import { rankSuggestions } from '../lib/suggest';
import { pickStoreColor } from '../lib/storeColor';
import { storeToneClass, toneClass } from '../lib/tone';

formatCents(349);                      // "$3.49"
parseDollars('3.49');                  // 349. Null for empty or invalid text.
lineTotalCents(349, 2);                // 698. Use it for every price times quantity.
formatQuantity(1.5);                   // "1.5"
rankSuggestions(items, text, (item) => item.name);  // best 8 matches, none for empty text
pickStoreColor(stores);                // preselect this in the ColorPicker
storeToneClass(store);                 // "tone-red", or "tone-neutral" for null (Anywhere)
```

## How the page helpers are used

- `listAdd.ts`: a `StoreChoice` is `auto` (the user chose nothing), `store` or `anywhere`. `buildAddRequest` omits `storeId` for `auto`, so the server uses the item's default store. It sends `null` for `anywhere`.
- `listEntry.ts`: `buildEntryPatch` leaves an untouched price out of the body. A store change then lets the server apply the new store's price. A cleared price is sent as `null`.
- `listGroups.ts`: `groupEntries` returns only groups that have entries, and puts checked entries last in each group. Totals skip checked entries and entries with no price.
- `itemsDrafts.ts`: `createItemsDraftStore` never saves the same value twice and keeps text typed while a save runs. `createItemsQueue` runs the saves of one sheet in order.
- `storesUsage.ts`: `describeStoreDeletion` words what a delete will do, with the real counts. Keep it in line with the server's delete rule.

## Rules

- Keep every file here free of React, DOM-only code at import time and CSS imports.
- Give each new helper a test in `client/tests/`, and add its file to the table above.
- Put logic a page needs to get right (request bodies, grouping, totals, validation) here, where it can be tested, and keep the page file to markup and wiring.
- Name a helper for one page after the page (`listAdd.ts`). Move it to a plain name only when a second page needs it.
- Validation here mirrors the server so the user gets an answer before a request. The server stays the authority. Take limits from `shared/types.ts`, never from a copied number.
