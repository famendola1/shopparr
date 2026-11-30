# Client Components Guide (`client/src/components/AGENTS.md`)

Shared UI building blocks. Pages import them and add only page-specific markup and CSS.

| File | Responsibility |
| :--- | :--- |
| `AppShell.tsx` | Page frame: navigation, page header, centered content column. |
| `Sheet.tsx` | Bottom sheet on phones, centered dialog on wide screens. |
| `ConfirmDialog.tsx` | Small confirmation sheet with Cancel and Confirm. |
| `StoreChip.tsx` | The one way a store is shown anywhere. |
| `StorePicker.tsx` | Combobox to choose a store, or create one. |
| `Autocomplete.tsx` | Text input with a suggestion dropdown. `StorePicker` is built on it. |
| `ColorPicker.tsx` | Swatch grid over the 12 store colors. |
| `PriceInput.tsx` | Dollars in, cents out. |
| `QuantityStepper.tsx` | Minus, value, plus. |
| `Checkbox.tsx` | 44 px checkbox with a check mark that draws itself. |
| `Button.tsx` | `Button` and `IconButton`. |
| `Field.tsx` | `Field` (label, hint, error around any control) and `TextField`. |
| `EmptyState.tsx` | Placeholder for an empty page, an empty search or a failed load. |
| `Spinner.tsx` | `Spinner` and `ListSkeleton`. |
| `Icon.tsx` | Inline SVG icons. |
| `Toaster.tsx` | Renders the toast queue. Mounted once in `App.tsx`. |
| `popupContext.ts` | Tells dropdowns where to render when they are inside a `Sheet`. |
| `components.css` | Styles for the components in this folder. |

## Rules

- Every page uses these components. When one cannot do what a page needs, extend it here instead of copying it into the page, then check the other pages and update its section below.
- Every interactive component takes an `id`. Ids of the parts inside are derived from it, as listed below. Use ids that are unique on the page and say what the control is (`entry-sheet-price`).
- All inputs are controlled: pass `value` and `onChange`.
- Never write a hex color. Put a `.tone-<color>` class on an element and read `--tone-*` variables in CSS.
- Import paths below are written from a file in `src/pages/`.

## AppShell

```tsx
import { AppShell } from '../components/AppShell';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `title` | `string` | The page's only `<h1>`. |
| `subtitle` | `ReactNode` | Optional quiet line under the title. |
| `action` | `ReactNode` | Optional control on the right of the header. |
| `children` | `ReactNode` | Page content. Direct children are spaced 24 px apart. |

The navigation is a bottom tab bar under 768 px and a top bar above it. The List tab shows the number of unchecked entries. The content column is at most 720 px wide and already leaves room for the tab bar and the safe areas.

```tsx
<AppShell
  title="Stores"
  subtitle={`${stores.length} stores`}
  action={<Button id="stores-add" variant="primary" icon="plus" onClick={openAdd}>Add</Button>}
>
  <ul className="card list">...</ul>
</AppShell>
```

## Sheet

```tsx
import { Sheet } from '../components/Sheet';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | Also makes `<id>-title`, `<id>-close`, and `data-testid="<id>-backdrop"`. |
| `open` | `boolean` | Keep the sheet mounted and toggle this. |
| `onClose` | `() => void` | Escape, backdrop and close button call it. |
| `title` | `ReactNode` | Heading of the sheet. |
| `description` | `ReactNode` | Optional line under the title. |
| `children` | `ReactNode` | Body. It scrolls, and its children are spaced 16 px apart. |
| `footer` | `ReactNode` | Buttons pinned to the bottom edge. |
| `busy` | `boolean` | While true the sheet cannot be dismissed. |
| `size` | `'sm' \| 'md'` | `md` by default. `sm` is narrower on wide screens. |
| `role` | `'dialog' \| 'alertdialog'` | `dialog` by default. |
| `onSubmit` | `(event) => void` | Makes the sheet a form. See below. |
| `initialFocusRef` | `RefObject<HTMLElement \| null>` | Element to focus on open. |
| `headerAction` | `ReactNode` | Extra control left of the close button. |

How it behaves:

- Always render the `Sheet` and drive it with `open`, so it can animate out. Do not wrap it in `{open && ...}`.
- While it closes it keeps showing the last content it had when open. The body may depend on state you already cleared, as in the example.
- It locks page scroll, keeps Tab inside, and gives focus back to the element that opened it.
- Escape closes only the topmost sheet. An open dropdown inside the sheet takes Escape first.
- On open, focus goes to the sheet itself, so the phone keyboard stays closed. Pass `initialFocusRef` to focus a field instead.
- With `onSubmit`, Enter in a text field and any `type="submit"` button in the footer call it. The browser submit is already prevented. Do not put another `<form>` inside.
- Footer buttons share the width on phones. From 640 px they are right aligned, and a `danger-ghost` button placed first moves to the left.
- The sheet follows the on-screen keyboard: the body scrolls and the footer stays reachable.

```tsx
const [editingId, setEditingId] = useState<number | null>(null);
const entry = entries.find((e) => e.id === editingId) ?? null;

<Sheet
  id="entry-sheet"
  open={entry !== null}
  onClose={() => setEditingId(null)}
  title={entry?.name ?? ''}
  busy={saving}
  onSubmit={save}
  footer={
    <>
      <Button id="entry-sheet-cancel" onClick={() => setEditingId(null)}>Cancel</Button>
      <Button id="entry-sheet-save" variant="primary" type="submit" busy={saving}>Save</Button>
    </>
  }
>
  {entry && <EntryForm entry={entry} />}
</Sheet>
```

## ConfirmDialog

```tsx
import { ConfirmDialog } from '../components/ConfirmDialog';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | Also makes `<id>-confirm` and `<id>-cancel`. |
| `open` | `boolean` | Keep it mounted and toggle this. |
| `title` | `string` | A question, for example `Delete Costco?`. |
| `message` | `ReactNode` | What will happen. Text, or a few `<p>` elements. |
| `confirmLabel` | `string` | `Confirm` by default. |
| `cancelLabel` | `string` | `Cancel` by default. |
| `danger` | `boolean` | Red confirm button, for deletes. |
| `busy` | `boolean` | Spinner on Confirm. The dialog cannot be dismissed. |
| `onConfirm` | `() => void` | Confirm was pressed. |
| `onCancel` | `() => void` | Cancel, Escape, backdrop or close. |

It can be opened on top of another `Sheet`. `<strong>` inside `message` is styled for emphasis.

```tsx
<ConfirmDialog
  id="store-delete"
  open={confirming}
  title={`Delete ${store.name}?`}
  message={<><p>Its <strong>12 items</strong> lose this store and its prices.</p><p>The <strong>3 entries</strong> on your list move to Anywhere.</p></>}
  confirmLabel="Delete store"
  danger
  busy={deleting}
  onConfirm={remove}
  onCancel={() => setConfirming(false)}
/>
```

## StoreChip

```tsx
import { StoreChip } from '../components/StoreChip';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `store` | `Store \| null` | Null renders "Anywhere" in the neutral tone. |
| `size` | `'sm' \| 'md' \| 'lg'` | `md` by default. `sm` for dense rows, `lg` next to a form field. |
| `priceCents` | `number \| null` | Price shown after the name. Omit or null for none. |
| `isDefault` | `boolean` | Shows a star for the item's default store. |
| `onClick` | `() => void` | Makes the chip a button (`<id>-button`). |
| `onRemove` | `() => void` | Adds a remove button (`<id>-remove`). |
| `id` | `string` | Required when `onClick` or `onRemove` is set. |
| `className` | `string` | Extra class on the chip. |

```tsx
<StoreChip store={storeById(entry.storeId) ?? null} size="sm" />
<StoreChip store={store} priceCents={link.priceCents} isDefault={link.isDefault} />
<StoreChip id="add-store-chip" size="lg" store={picked} onRemove={() => setPickedId(undefined)} />
```

## StorePicker

```tsx
import { StorePicker } from '../components/StorePicker';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the input. |
| `value` | `number \| null` | Selected store id. Null is Anywhere, or nothing selected. |
| `onChange` | `(storeId: number \| null) => void` | A store was picked or created, or Anywhere was picked (null). |
| `excludeStoreIds` | `readonly number[]` | Stores to leave out of the list. |
| `allowAnywhere` | `boolean` | Offers "Anywhere" as the first row. Off by default. |
| `allowCreate` | `boolean` | Offers "Create <typed name>". On by default. |
| `placeholder` | `string` | Shown when nothing is selected. `Choose a store` by default. |
| `ariaLabel` | `string` | Name for screen readers when there is no visible label. |
| `autoFocus` | `boolean` | Focuses the field and opens the list on mount. |
| `disabled` | `boolean` | |
| `className` | `string` | Extra class on the box. |

How it behaves:

- Typing filters the stores. When no store has the typed name, the last row is "Create <name>". Choosing it calls `POST /api/stores` through `mutate`, then calls `onChange` with the new store's id. A failure shows the server's message in a toast and leaves the field as it was.
- With `allowAnywhere`, null means Anywhere and the field shows it. Without it, null means nothing is selected and the placeholder shows.
- To use it as an "add a store" control, keep `value={null}` and act in `onChange`. The field clears itself after each pick.
- It works on a page and inside a `Sheet`. The list is never clipped by the sheet, and opens upward when there is no room below.
- Row ids: `<id>-option-store-<storeId>`, `<id>-option-anywhere`, `<id>-option-create`. The list is `<id>-listbox`.

```tsx
<Field label="Store" htmlFor="entry-sheet-store">
  <StorePicker id="entry-sheet-store" value={storeId} onChange={setStoreId} allowAnywhere />
</Field>

<StorePicker
  id="item-sheet-add-store"
  value={null}
  onChange={(id) => id !== null && void addStore(id)}
  excludeStoreIds={item.stores.map((link) => link.storeId)}
  placeholder="Add a store"
  ariaLabel="Add a store"
/>
```

## Autocomplete

```tsx
import { Autocomplete } from '../components/Autocomplete';
```

A generic component: `Autocomplete<T>` where `T` is your option type.

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the input. |
| `value` | `string` | Text in the input. |
| `onValueChange` | `(text: string) => void` | The user typed. |
| `options` | `readonly T[]` | Rows to offer, already filtered and ordered by you. |
| `getOptionKey` | `(option: T) => string \| number` | Stable key. Row id is `<id>-option-<key>`. |
| `renderOption` | `(option: T, state: { active: boolean }) => ReactNode` | Content of a row. |
| `onSelect` | `(option: T) => void` | A row was chosen. The list closes. |
| `onSubmit` | `(text: string) => void` | Enter with no row highlighted. |
| `placeholder` | `string` | |
| `ariaLabel` | `string` | Name for screen readers when there is no visible label. |
| `autoFocus` | `boolean` | |
| `disabled` | `boolean` | |
| `readOnly` | `boolean` | Text cannot be edited but focus stays. Use while saving. |
| `autoHighlight` | `boolean` | Highlight the first row so Enter picks it. Off by default. |
| `openOnFocus` | `boolean` | Open the list on focus. On by default. |
| `leading` | `ReactNode` | Content before the text, inside the box. |
| `trailing` | `ReactNode` | Content after the text, inside the box. |
| `emptyMessage` | `ReactNode` | Shown when open with no rows. Omit to hide the list. |
| `invalid` | `boolean` | Red border. |
| `maxLength` | `number` | |
| `enterKeyHint` | `'enter' \| 'done' \| 'go' \| 'next' \| 'search' \| 'send'` | Label of the phone keyboard's Enter key. |
| `inputRef` | `Ref<HTMLInputElement>` | Use it to focus the input again after an add. |
| `popupWidthRef` | `RefObject<HTMLElement \| null>` | Element that sets the dropdown's left edge and width. Defaults to the input box. Pass a wider parent when rows need more room. |
| `onFocus`, `onBlur` | `(event) => void` | |
| `className` | `string` | Extra class on the box. |

Free text is always allowed. Arrow keys move the highlight, Enter picks the highlighted row or else calls `onSubmit`, Escape closes the list. A row is a flex row with a 10 px gap, so put the name first with `className="grow truncate"` and a chip after it.

```tsx
const suggestions = rankSuggestions(items, name, (item) => item.name);

<Autocomplete
  id="list-add-input"
  inputRef={inputRef}
  value={name}
  onValueChange={setName}
  options={suggestions}
  getOptionKey={(item) => item.id}
  onSelect={pickItem}
  onSubmit={add}
  placeholder="Add an item"
  ariaLabel="Add an item"
  maxLength={NAME_MAX_LENGTH}
  enterKeyHint="done"
  renderOption={(item) => {
    const link = item.stores.find((s) => s.isDefault);
    return (
      <>
        <span className="grow truncate">{item.name}</span>
        {link && <StoreChip size="sm" store={storeById(link.storeId) ?? null} priceCents={link.priceCents} />}
      </>
    );
  }}
/>
```

## ColorPicker

```tsx
import { ColorPicker } from '../components/ColorPicker';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the group. Each swatch is `<id>-<color>`. |
| `value` | `StoreColor` | Selected color. |
| `onChange` | `(color: StoreColor) => void` | |
| `ariaLabel` | `string` | `Color` by default. |
| `disabled` | `boolean` | |
| `className` | `string` | |

A radio group in a 6 by 2 grid. Arrow keys move and select.

```tsx
const [color, setColor] = useState<StoreColor>(() => pickStoreColor(stores));

<Field label="Color" htmlFor="store-sheet-color">
  <ColorPicker id="store-sheet-color" value={color} onChange={setColor} />
</Field>
```

## PriceInput

```tsx
import { PriceInput } from '../components/PriceInput';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the input. The clear button is `<id>-clear`. |
| `value` | `number \| null` | Cents, or null for no price. |
| `onChange` | `(cents: number \| null) => void` | Whole cents, or null when the field is emptied. |
| `placeholder` | `string` | `0.00` by default. |
| `ariaLabel` | `string` | Name for screen readers when there is no visible label. |
| `clearable` | `boolean` | Clear button while there is text. On by default. |
| `disabled` | `boolean` | |
| `autoFocus` | `boolean` | |
| `inputRef` | `Ref<HTMLInputElement>` | |
| `className` | `string` | |

The field accepts only digits and one decimal point with two decimals, and refuses amounts above `MAX_PRICE_CENTS`. `onChange` therefore never receives an invalid price, and the value can go straight into a request.

```tsx
<Field label="Price" htmlFor="entry-sheet-price">
  <PriceInput id="entry-sheet-price" value={priceCents} onChange={setPriceCents} />
</Field>
```

## QuantityStepper

```tsx
import { QuantityStepper } from '../components/QuantityStepper';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the input. Buttons are `<id>-minus` and `<id>-plus`. |
| `value` | `number` | Current quantity. |
| `onChange` | `(quantity: number) => void` | Always a valid quantity. |
| `ariaLabel` | `string` | `Quantity` by default. |
| `disabled` | `boolean` | |
| `className` | `string` | |

The buttons step by 1 and never reach zero or pass `MAX_QUANTITY`. Decimals can be typed (`1.5`). Text that is not a valid quantity is not sent to `onChange` and snaps back on blur.

```tsx
<Field label="Quantity" htmlFor="entry-sheet-qty">
  <QuantityStepper id="entry-sheet-qty" value={quantity} onChange={setQuantity} />
</Field>
```

## Checkbox

```tsx
import { Checkbox } from '../components/Checkbox';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the native input. |
| `checked` | `boolean` | |
| `onChange` | `(checked: boolean) => void` | |
| `label` | `string` | Name for screen readers, for example `Mark Milk as bought`. |
| `disabled` | `boolean` | |
| `className` | `string` | |

It is a 44 by 44 px box with a 24 px square in the middle. In a list row, give the row `padding-left: 6px` and set `--row-inset: 54px` on the list, so the square lines up with the card padding and the dividers start at the text.

```tsx
<Checkbox
  id={`entry-${entry.id}-check`}
  checked={entry.checked}
  onChange={(checked) => void toggle(entry, checked)}
  label={`Mark ${entry.name} as bought`}
/>
```

## Button and IconButton

```tsx
import { Button, IconButton } from '../components/Button';
```

`Button` takes every native `<button>` attribute plus:

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `variant` | `'primary' \| 'secondary' \| 'ghost' \| 'danger' \| 'danger-ghost'` | `secondary` by default. |
| `size` | `'md' \| 'sm'` | `md` is 44 px tall. `sm` is 36 px with a 44 px hit area. |
| `block` | `boolean` | Full width. |
| `busy` | `boolean` | Spinner, and clicks are blocked. |
| `icon` | `IconName` | Icon before the label. |

`type` defaults to `button`. Set `type="submit"` for the save button of a `Sheet` with `onSubmit`. Pass an `id`.

`IconButton` takes every native `<button>` attribute plus:

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | Required. |
| `icon` | `IconName` | Required. |
| `label` | `string` | Required. Name for screen readers and the tooltip. |
| `variant` | `'plain' \| 'primary' \| 'secondary' \| 'danger-ghost'` | `plain` by default. |
| `size` | `'md' \| 'sm'` | Same sizes as `Button`. |
| `busy` | `boolean` | |

```tsx
<Button id="list-clear-checked" variant="ghost" size="sm" icon="check-all" onClick={clear}>Clear checked</Button>
<IconButton id={`entry-${entry.id}-move`} icon="move" label="Move to another store" onClick={openMove} />
```

## Field and TextField

```tsx
import { Field, TextField } from '../components/Field';
```

`Field` puts a label, and a hint or error, around any control.

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `label` | `string` | Visible label. |
| `htmlFor` | `string` | `id` of the control inside. |
| `hint` | `ReactNode` | Helper text under the control. |
| `error` | `ReactNode` | Error text. Replaces the hint. |
| `aside` | `ReactNode` | Small control on the label row, right aligned. |
| `children` | `ReactNode` | The control. |
| `className` | `string` | |

`TextField` is a text input in the app's style.

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | `id` of the input. The clear button is `<id>-clear`. |
| `value` | `string` | |
| `onChange` | `(text: string) => void` | |
| `label` | `string` | Visible label. Omit it for a bare input and pass `ariaLabel`. |
| `ariaLabel` | `string` | |
| `placeholder` | `string` | |
| `icon` | `IconName` | Icon inside the box, for example `search`. |
| `clearable` | `boolean` | Clear button while there is text. Off by default. |
| `hint` | `ReactNode` | |
| `error` | `ReactNode` | Error text. Also turns the border red. |
| `type` | `'text' \| 'search'` | `text` by default. |
| `inputMode` | native `inputMode` | |
| `maxLength` | `number` | Use `NAME_MAX_LENGTH` for names. |
| `autoFocus` | `boolean` | |
| `disabled` | `boolean` | |
| `enterKeyHint` | `'enter' \| 'done' \| 'go' \| 'next' \| 'search' \| 'send'` | |
| `autoCapitalize` | `'off' \| 'none' \| 'sentences' \| 'words'` | `sentences` by default. |
| `onEnter` | `() => void` | Enter was pressed. Not needed inside a `Sheet` with `onSubmit`. |
| `trailing` | `ReactNode` | Content after the text, inside the box. |
| `inputRef` | `Ref<HTMLInputElement>` | |
| `className` | `string` | |

```tsx
<TextField id="items-search" type="search" icon="search" clearable value={query} onChange={setQuery} placeholder="Search items" ariaLabel="Search items" />
<TextField id="store-sheet-name" label="Name" value={name} onChange={setName} maxLength={NAME_MAX_LENGTH} error={nameError} />
```

## EmptyState

```tsx
import { EmptyState } from '../components/EmptyState';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `id` | `string` | Optional. |
| `icon` | `IconName` | `basket` by default. |
| `title` | `string` | Rendered as an `<h2>`. |
| `message` | `ReactNode` | One or two short sentences. |
| `action` | `ReactNode` | Usually one `Button`. |
| `tone` | `'default' \| 'danger'` | `danger` tints the icon red. |
| `className` | `string` | |

```tsx
<EmptyState id="items-empty-search" icon="search" title="No items match" message={`Nothing in your items contains "${query}".`} />
```

## Spinner and ListSkeleton

```tsx
import { ListSkeleton, Spinner } from '../components/Spinner';
```

| Component | Prop | Type | Notes |
| :--- | :--- | :--- | :--- |
| `Spinner` | `size` | `number` | Diameter in px. 20 by default. |
| `Spinner` | `label` | `string` | `Loading` by default. Pass `''` for a decorative spinner. |
| `Spinner` | `className` | `string` | |
| `ListSkeleton` | `id` | `string` | Optional. |
| `ListSkeleton` | `rows` | `number` | 5 by default. |

`App.tsx` already shows a `ListSkeleton` during the first load, so pages rarely need one. The spinner takes the current text color.

## Icon

```tsx
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
```

| Prop | Type | Notes |
| :--- | :--- | :--- |
| `name` | `IconName` | See the list below. |
| `size` | `number` | Width and height in px. 20 by default. |
| `filled` | `boolean` | Fills the shape. Used for the default-store star. |
| `label` | `string` | Name for screen readers. Without it the icon is hidden from them. |

It also takes native SVG attributes such as `className` and `strokeWidth`, and inherits the text color.

Names: `list`, `tag`, `store`, `basket`, `plus`, `minus`, `check`, `check-all`, `close`, `chevron-right`, `chevron-down`, `search`, `trash`, `edit`, `star`, `move`, `more`, `alert`, `info`, `pin`.

```tsx
<Icon name="chevron-right" size={18} className="row-chevron" />
```

## Toaster

Pages do not render it. `App.tsx` mounts it once. Show a toast with `useApp().toast(...)`, described in `../AGENTS.md`. Toasts appear at the top of the screen, so they never cover a sheet's footer or the tab bar.
