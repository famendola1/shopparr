# Client Tests Guide (`client/tests/AGENTS.md`)

Unit tests for the pure modules in `client/src/`. They run in Node with no browser (`npm test` from `client/`).

| File | Responsibility |
| :--- | :--- |
| `money.test.ts` | Price formatting, parsing typed dollars to cents, rejecting bad input, line totals. |
| `quantity.test.ts` | Quantity parsing, formatting, limits and the plus and minus steps. |
| `suggest.test.ts` | Suggestion ranking: prefix, then word start, then substring, and the cap. |
| `storeColor.test.ts` | The color picked for a new store, and the tone class helpers. |
| `core.test.ts` | Every `src/api.ts` function, the typed error, and merging a state patch. |
| `appHooks.test.ts` | Route resolving, navigation metadata, the modal layer stack, the toast queue and `cx`. |
| `listAdd.test.ts` | Add bar logic: the default store link, the request body per store choice, and where an entry lands. |
| `listEntry.test.ts` | Entry row text and totals, name validation, and the `PATCH` body the entry sheet sends. |
| `listGroups.test.ts` | Grouping by store, group order, counts and totals, the summary line, store filtering, and pending check marks. |
| `listPrices.test.ts` | Per-store price lookup, cheapest-store detection, and savings hint formatting. |
| `offlineQueue.test.ts` | Offline check-off queue: coalescing, dequeue, pruning deleted entries, and `localStorage` persistence. |
| `itemsCatalog.test.ts` | Items page letter headings, the search filter, letter groups, the count label, name validation. |
| `itemsDrafts.test.ts` | The save queue and the draft store: edit, commit, failed saves, saved marks, discard. |
| `itemsDraftsInFlight.test.ts` | The draft store while a save is running: repeats, newer values, discards, shared queues. |
| `itemsDraftsHelpers.ts` | Shared helpers for the two `itemsDrafts` test files. Not a test file, so the runner skips it. |
| `storesForm.test.ts` | Store name validation, the store `PATCH` body, and the swatch initial. |
| `storesUsage.test.ts` | Per-store usage counts, the usage lines, and the wording of the delete confirmation. |
| `unitPrice.test.ts` | Size input sanitizing/parsing and automatic price-per-unit formatting (with and without size). |

## Rules

- Import the module under test with its `.ts` extension, for example `'../src/lib/money.ts'`.
- Test pure modules only. A file that imports CSS or renders React cannot run here.
- To test `src/api.ts`, replace `globalThis.fetch` and restore it in `afterEach`.
- Name a test file after the module it covers (`listGroups.test.ts` for `src/lib/listGroups.ts`). Small shared modules share a file: `cx` and `modalLayers` in `appHooks.test.ts`, `statePatch` in `core.test.ts`, `tone` in `storeColor.test.ts`.
- `npm test` runs `tests/*.test.ts` only. Name shared helpers without `.test`, as `itemsDraftsHelpers.ts` does, so the runner does not treat them as suites.
- `npm run typecheck` checks these files through `tsconfig.test.json`. `npm run build` does not.
