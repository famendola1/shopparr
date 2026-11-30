# Client Pages Guide (`client/src/pages/AGENTS.md`)

The three pages of the app. Each page is one group of files that share the page's name as a prefix. `App.tsx` imports only `ListPage`, `ItemsPage` and `StoresPage`.

## List page (`/`)

| File | Responsibility |
| :--- | :--- |
| `ListPage.tsx` | The page: add bar, groups, summary line, "Clear checked", and which sheet is open. |
| `ListPage.css` | Styles for the add bar, groups and rows, the quick move sheet and the entry sheet. |
| `ListAddBar.tsx` | Sticky add bar: item name with suggestions, store control, Add button, and the "Goes to" line. |
| `ListGroup.tsx` | One store's section: header in the store's tone with open count and total, then its rows. |
| `ListEntryRow.tsx` | One entry: checkbox, name with quantity and price, and the quick move button. |
| `ListEntrySheet.tsx` | Entry editor: name, quantity, price, store, and "Remove from list". Save sends one `PATCH`. |
| `ListMoveSheet.tsx` | Quick move: Anywhere and every store as large rows, plus a field that can create a store. |
| `ListStoreFilter.tsx` | Horizontal store filter pills below the add bar so you can focus on one store plus Anywhere. |
| `ListChecks.ts` | `useOptimisticChecks`: shows a check mark at once and keeps it until its request settles. |
| `ListRowMotion.ts` | `useListRowMotion`: slides rows to their new places when a group reorders. |

## Items page (`/items`)

| File | Responsibility |
| :--- | :--- |
| `ItemsPage.tsx` | The page: search box, add form, letter groups, empty states, and the open item sheet. |
| `ItemsPage.css` | Styles for the search and add tools, the rows and the item sheet. |
| `ItemsAddForm.tsx` | One field and an Add button that find or create an item by name. |
| `ItemsRow.tsx` | One item: name, then a chip per store with its price and the default mark. |
| `ItemsItemSheet.tsx` | Item sheet shell: name field, stores section, Done, and delete with a confirmation. |
| `ItemsItemEditor.ts` | `useItemsItemEditor`: every request the item sheet sends, with drafts, save status and one queue. |
| `ItemsNameField.tsx` | Renames the item. Saves on Enter, on its Save button, and when focus leaves. |
| `ItemsStoreLinks.tsx` | "Stores" section of the sheet: one row per associated store, and a picker to add a store. |
| `ItemsStoreLinkRow.tsx` | One associated store: chip, default control, remove button, and the price field. |
| `ItemsSaveStatus.tsx` | Small status text for a self-saving field: not saved yet, saving, saved or not saved. |
| `ItemsKeyboard.ts` | `itemsDismissKeyboard`: puts the on-screen keyboard away after Enter on touch screens. |

## Stores page (`/stores`)

| File | Responsibility |
| :--- | :--- |
| `StoresPage.tsx` | The page: store rows with usage, the Anywhere row, and which sheet is open. |
| `StoresPage.css` | Styles for the store rows, the Anywhere row and the sheet preview. |
| `StoresRow.tsx` | One store: swatch, name and usage line. The whole row opens the store sheet. |
| `StoresAnywhere.tsx` | The built-in Anywhere row. It cannot be opened, and a note says why. |
| `StoresAddSheet.tsx` | Sheet that adds a store, with the color the server would pick preselected. |
| `StoresStoreSheet.tsx` | Sheet that renames, recolors or deletes a store. The delete confirmation states the effects. |
| `StoresFields.tsx` | Name field, color picker and live preview, shared by the two store sheets. |

## How each page saves

- **List.** The entry sheet has a Save button and sends one `PATCH` with only the fields that changed (`buildEntryPatch` in `lib/listEntry.ts`). An untouched price is left out, so a store change lets the server pick the price. Check marks and quick moves send their one field at once.
- **Items.** The item sheet has no Save button. Each field saves by itself, and all requests of one sheet run one at a time through `ItemsItemEditor.ts`. Closing the sheet first saves what is still waiting, and the sheet stays open if that fails.
- **Stores.** Both sheets have a Save button. `StoresPage.tsx` gives each sheet a new `key` every time it opens, so the fields start from the current store.

## Rules

- Prefix every file with its page name (`ListEntrySheet.tsx`) and add it to that page's table above.
- Keep the named exports `App.tsx` imports: `ListPage`, `ItemsPage` and `StoresPage`.
- Render exactly one `AppShell` at the top of a page. It provides the navigation and the page's only `<h1>`.
- A page renders only after the first load succeeded. `useApp()` always has real data, so pages need no loading or load-error state of their own.
- Read state with `useApp()` and send every change through `mutate`. Do not keep a copy of server data in page state. Keep ids, drafts and open flags only. See `../AGENTS.md`.
- An entry, item or store can disappear while its sheet is open, for example from another tab. Look it up by id on every render and close the sheet when it is gone.
- Put logic worth testing (request bodies, grouping, totals, validation) in `../lib/` with a test in `client/tests/`. A file that imports React or CSS cannot run in the tests.
- Build from the shared components and the classes in `../index.css` first. See `../components/AGENTS.md`. If a shared component falls short, extend it there.
- Put page-only styles in the page's own CSS file, with class names that start with the page name (`.list-add-bar`).
- Show a store only through `StoreChip`, and take its color only from a `.tone-<color>` class.
- Give every button, link and input a stable `id` or `data-testid` that starts with the page name.
- Keep the wording of rules in the UI in line with the server. The entry sheet, the item delete dialog and the store delete dialog each tell the user what will happen.
