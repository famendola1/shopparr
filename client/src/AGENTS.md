# Client Source Guide (`client/src/AGENTS.md`)

Top-level modules load the app, talk to the server, hold the state and define the design system. The three pages build on them.

| Path | Responsibility |
| :--- | :--- |
| `main.tsx` | Loads the font and the two shared stylesheets, then mounts `App`. |
| `App.tsx` | Wraps the app in the state provider, shows the first-load and load-error screens, picks the page for the route. |
| `api.ts` | One typed function per server endpoint, and the error class they throw. |
| `state.tsx` | `AppProvider` and `useApp()`: the app state, lookups, `mutate` and `toast`. |
| `toast.ts` | The toast queue. `components/Toaster.tsx` renders it. |
| `index.css` | Design tokens, store tones, base styles and the classes pages build from. |
| `vite-env.d.ts` | Vite's type declarations (CSS imports and so on). |
| `hooks/` | The History API router. |
| `components/` | Shared components. Its `AGENTS.md` is the manual. |
| `pages/` | The List, Items and Stores pages, one group of files per page. |
| `lib/` | Pure helpers with tests: money, quantity, suggestions, colors, and each page's logic. |

## Rules

- All three pages share `main.tsx`, `App.tsx`, `api.ts`, `state.tsx`, `toast.ts`, `index.css`, `hooks/` and `components/`. After changing one of them, check every page.
- When you add or change an endpoint, update `api.ts`, the table under "Server calls" below, and `tests/core.test.ts` together.
- Types come from `shared/types.ts`: `import type { Store } from '../../shared/types.js'` from this folder, one more `../` from a subfolder. Values such as `STORE_COLORS`, `NAME_MAX_LENGTH`, `ANYWHERE_LABEL`, `normalizeName` and `nameKey` come from the same file with a plain `import`.
- Prices are integer cents everywhere except in the text a user types. Format with `formatCents` from `lib/money`.

## App state: `useApp()`

```tsx
import { useApp } from '../state';

const { stores, items, entries, storeById, itemById, itemByNameKey, mutate, toast } = useApp();
```

| Field | Type | Notes |
| :--- | :--- | :--- |
| `state` | `AppState` | All three collections in one object. |
| `stores` | `Store[]` | Sorted by name. |
| `items` | `CatalogItem[]` | Sorted by name. |
| `entries` | `ListEntry[]` | Oldest first. |
| `storeById` | `(id: number \| null \| undefined) => Store \| undefined` | Undefined for null, so Anywhere needs no special case. |
| `itemById` | `(id: number \| null \| undefined) => CatalogItem \| undefined` | |
| `itemByNameKey` | `(name: string) => CatalogItem \| undefined` | Ignores case and extra spaces. |
| `mutate` | see below | The one way to change anything. |
| `toast` | `(message, options?) => number` | Shows a toast. |
| `reload` | `() => Promise<boolean>` | Fetches the whole state again. False when it failed. |
| `loading` | `boolean` | True until the first load settles. |
| `loadError` | `string \| null` | Message of a failed first load. |

How it behaves:

- The provider loads `GET /api/state` on start and again each time the tab becomes visible.
- `App.tsx` handles `loading` and `loadError` with a skeleton and a retry screen. A page renders only after the first load succeeded, so it can ignore both fields.
- The collections are replaced, never changed in place. Derive what you show with `useMemo` over them.

## Changing data: `mutate`

```ts
mutate<T extends { state?: StatePatch }>(
  call: () => Promise<T>,
  options?: { silent?: boolean; errorMessage?: string },
): Promise<T | null>
```

Pass it a function that calls one `api.ts` function. It then does four things:

1. On success it merges the response's `state` patch into the app state, so every page re-renders from the server's answer.
2. It resolves to the response, so you can read `response.entry`, `response.store`, `response.created` or `response.removed`.
3. On failure it shows the server's `error` message in a red toast and resolves to `null`. It never throws.
4. When the server answers 404, this tab is out of date, so it also fetches the whole state again.

Answers can arrive out of order, for example after two quick taps on one checkbox. `mutate` does not merge an answer that is older than the last one it merged. It fetches the whole state again instead, once nothing else is pending.

Options: `silent` skips the toast. `errorMessage` replaces the server's text.

```tsx
import { addListEntry, updateListEntry } from '../api';

const add = async () => {
  setBusy(true);
  const response = await mutate(() => addListEntry({ name, storeId }));
  setBusy(false);
  if (response) {
    setName('');
    inputRef.current?.focus();
  }
};

// A quick toggle needs no result handling: a failure toasts by itself.
void mutate(() => updateListEntry(entry.id, { checked: !entry.checked }));
```

Do not call `api.ts` functions without `mutate`, and do not keep your own copy of server data in page state.

## Toasts

```ts
toast('Cleared 3 items', { kind: 'success' });
toast('Name is required.', { kind: 'error' });
```

`kind` is `info` (default), `success` or `error`. `duration` is in milliseconds: 4000 by default, 6000 for errors. Repeating a message that is still on screen restarts it instead of stacking. `mutate` already toasts failures, so pages add toasts only for their own messages.

## Server calls: `api.ts`

Each function returns a promise of the response type in `shared/types.ts` and throws `ApiRequestError` (with `status` and the server's `message`) on failure. Call them through `mutate`.

| Function | Endpoint | Returns |
| :--- | :--- | :--- |
| `addListEntry(body)` | `POST /api/list` | `ListEntryResponse` |
| `updateListEntry(id, body)` | `PATCH /api/list/:id` | `ListEntryResponse` |
| `deleteListEntry(id)` | `DELETE /api/list/:id` | `StateResponse` |
| `clearCheckedEntries()` | `POST /api/list/clear-checked` | `ClearCheckedResponse` |
| `createStore(body)` | `POST /api/stores` | `CreateStoreResponse` |
| `updateStore(id, body)` | `PATCH /api/stores/:id` | `StoreResponse` |
| `deleteStore(id)` | `DELETE /api/stores/:id` | `StateResponse` |
| `createItem(body)` | `POST /api/items` | `CreateItemResponse` |
| `updateItem(id, body)` | `PATCH /api/items/:id` | `ItemResponse` |
| `deleteItem(id)` | `DELETE /api/items/:id` | `StateResponse` |
| `putItemStore(itemId, storeId, body?)` | `PUT /api/items/:id/stores/:storeId` | `ItemResponse` |
| `deleteItemStore(itemId, storeId)` | `DELETE /api/items/:id/stores/:storeId` | `ItemResponse` |
| `getState()` | `GET /api/state` | `AppState` |
| `getHealth()` | `GET /api/health` | `{ ok: true }` |

Notes for callers:

- `addListEntry`: omit `storeId` to use the item's default store, pass `null` to force Anywhere, pass an id to use that store.
- `updateListEntry`: send only the fields that changed. Sending a non-null `priceCents` marks the price as typed by the user; sending `null` clears that mark.
- `putItemStore`: `{}` only associates, `{ priceCents }` sets or clears the price, `{ isDefault: true }` makes the store the default.
- `createStore` and `createItem` are find-or-create. `created` is false when the name already existed.
- `errorMessage(error)` turns anything thrown into text to show. `requestJson` is the low-level call behind every function.

## Router

`hooks/useAppRouter.ts` exports `useAppRouter()`, `navigate(route)`, `resolveRoute(pathname)` and `NAV_ITEMS`. `AppShell` renders the navigation and `App.tsx` picks the page, so pages seldom need them. See `hooks/AGENTS.md`.

## CSS classes for pages

All of these are in `index.css`. Use them before writing page CSS.

| Purpose | Classes |
| :--- | :--- |
| Card | `.card` (white raised surface), `.card-pad` (16 px padding) |
| List rows | `.list` on the `<ul>`, `.row` on each item |
| Row parts | `.row-main`, `.row-title`, `.row-meta`, `.row-trailing`, `.row-chevron` |
| Tappable rows | `.row-action` (whole row is one button), `.row-hit` (tappable middle of a row) |
| Sections | `.section`, `.section-header`, `.section-title`, `.section-label`, `.section-count`, `.section-aside` |
| Store color | `.tone-<color>`, `.tone-neutral`, `.tone-dot`, `.tone-dot-lg`, `.tone-swatch` |
| Chips and badges | `.chip`, `.chip-sm`, `.chip-lg`, `.chip-dot`, `.chip-label`, `.badge`, `.badge-accent` |
| Buttons | `.btn` with `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger`, `.btn-danger-ghost`, `.btn-sm`, `.btn-block`, `.btn-icon` |
| Fields | `.field`, `.field-label`, `.field-hint`, `.field-error`, `.input`, `.input-wrap`, `.input-affix` |
| Empty state | `.empty`, `.empty-icon`, `.empty-title`, `.empty-message`, `.empty-action` |
| Layout | `.stack`, `.stack-sm`, `.stack-lg`, `.cluster`, `.split`, `.grow`, `.divider` |
| Text | `.text-muted`, `.text-subtle`, `.text-sm`, `.text-xs`, `.text-danger`, `.num`, `.truncate`, `.sr-only` |
| Motion | `.settle`, `.rise-in`, `.fade-in` |

Prefer the `Button`, `Field`, `StoreChip` and `EmptyState` components over writing their classes by hand.

How the main ones fit together:

```tsx
<section className="section">
  <div className={`section-header ${storeToneClass(store)}`}>
    <span className="tone-dot tone-dot-lg" />
    <h2 className="section-title">{store ? store.name : ANYWHERE_LABEL}</h2>
    <span className="section-count">{openCount}</span>
    <span className="section-aside">{formatCents(totalCents)}</span>
  </div>
  <ul className="card list">
    <li className="row">
      <button type="button" className="row-hit" id={`entry-${entry.id}-open`}>
        <span className="row-main">
          <span className="row-title">{entry.name}</span>
          <span className="row-meta num">2 × $3.99</span>
        </span>
        <span className="row-trailing num">$7.98</span>
      </button>
    </li>
  </ul>
</section>
```

- A row is at least 56 px tall with 16 px side padding. Rows after the first draw a hairline that starts at `--row-inset` (16 px by default). Set `--row-inset` on the list to move it.
- For a row that is one button, put `className="row row-action"` on the `<button>` inside a plain `<li>`.
- `.section-count` and `.chip` take the tone's colors when a `.tone-*` class is on them or on their parent.
- `.tone-swatch` is a 36 px rounded square in the tone's color, for store rows. Put the store's first letter inside it.
- `.num` gives digits equal width. Use it on every price and count.
- `.settle` plays a short drop-and-fade when an element mounts. To make a row settle when it moves groups, give it a `key` that includes its group (`${entry.id}-${entry.storeId}`) and the class `settle`.
- Section titles are `<h2>`. `AppShell` owns the `<h1>`.

## Tokens

Read these with `var(--name)` in page CSS. Light and dark values switch through `prefers-color-scheme`, so one rule serves both themes.

| Group | Tokens |
| :--- | :--- |
| Surfaces | `--bg`, `--surface`, `--surface-raised`, `--surface-pop`, `--surface-2`, `--surface-3`, `--surface-4`, `--field-bg` |
| Lines | `--hairline`, `--border`, `--border-strong` |
| Text | `--text`, `--text-2` (secondary), `--text-3` (quiet) |
| Accent | `--accent`, `--accent-hover`, `--accent-fg`, `--accent-text`, `--accent-soft`, `--accent-soft-hover` |
| Danger | `--danger`, `--danger-hover`, `--danger-fg`, `--danger-text`, `--danger-soft` |
| Spacing | `--space-1` to `--space-12` (4 px to 48 px) |
| Radii | `--radius-xs`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-full` |
| Type | `--text-xs`, `--text-sm`, `--text-md`, `--text-lg`, `--text-xl`, `--text-2xl`, `--font-sans` |
| Shadows | `--shadow-xs`, `--shadow-card`, `--shadow-raised`, `--shadow-pop`, `--shadow-sheet` |
| Motion | `--dur-fast`, `--dur`, `--dur-slow`, `--ease-out`, `--ease-in`, `--ease-spring` |
| Layout | `--tap` (44 px), `--column` (720 px), `--gutter`, `--nav-h`, `--safe-top`, `--safe-bottom`, `--safe-left`, `--safe-right` |
| Layers | `--z-header`, `--z-nav`, `--z-popover`, `--z-sheet`, `--z-toast` |

A `.tone-<color>` class sets six variables on the element and its children:

| Variable | Use |
| :--- | :--- |
| `--tone-dot` | Solid color for dots and swatches. |
| `--tone-on-dot` | Text or icon on top of `--tone-dot`. |
| `--tone-bg` | Chip background. |
| `--tone-fg` | Text on `--tone-bg`. Also readable on `--surface`. |
| `--tone-soft` | Very light wash for headers and fills. |
| `--tone-line` | Hairline in the tone's color. |

Design rules that page CSS must keep:

- Touch targets are at least 44 px. Inputs use a font size of at least 16 px so iOS does not zoom.
- Use `--accent-text` for accent-colored text and `--accent` only for fills. Put `--accent-fg` on top of `--accent`.
- Wrap hover styles in `@media (hover: hover)` so they do not stick on touch screens.
- Motion already respects `prefers-reduced-motion`. Use the duration and easing tokens.
- Do not use colored left-border accents, gradient text, glowing outlines, grid backgrounds or cards nested three deep.
