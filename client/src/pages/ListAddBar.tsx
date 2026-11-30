import { useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { NAME_MAX_LENGTH } from '../../../shared/types.js';
import type { CatalogItem, ListEntry } from '../../../shared/types.js';
import { addListEntry } from '../api';
import { Autocomplete } from '../components/Autocomplete';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { StoreChip } from '../components/StoreChip';
import { StorePicker } from '../components/StorePicker';
import {
  AUTO_CHOICE,
  buildAddRequest,
  choiceAfterSuggestion,
  defaultStoreLink,
  landingStoreId,
  type StoreChoice,
} from '../lib/listAdd';
import { rankSuggestions } from '../lib/suggest';
import { useApp } from '../state';

export interface ListAddBarProps {
  /** Ref to the name input, so the page can send focus here. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** The server accepted a new entry. */
  onAdded: (entry: ListEntry) => void;
}

/** Keeps focus where it is when a control is pressed, so the phone keyboard stays open. */
function keepFocus(event: MouseEvent<HTMLElement>) {
  event.preventDefault();
}

/**
 * The sticky bar at the top of the list: item name with catalog suggestions,
 * a store control, and the Add button. One line under it always says where
 * the next entry will go.
 */
export function ListAddBar({ inputRef, onAdded }: ListAddBarProps) {
  const { items, storeById, itemByNameKey, mutate } = useApp();
  const [name, setName] = useState('');
  const [storedChoice, setChoice] = useState<StoreChoice>(AUTO_CHOICE);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  // Suggestions open as wide as the whole row, so a name and a priced chip both fit on a phone.
  const rowRef = useRef<HTMLDivElement>(null);

  // A chosen store that was deleted meanwhile no longer counts as a choice.
  const choice =
    storedChoice.kind === 'store' && !storeById(storedChoice.storeId) ? AUTO_CHOICE : storedChoice;
  const chosenStoreId = choice.kind === 'store' ? choice.storeId : null;

  const suggestions = useMemo(
    () => rankSuggestions(items, name, (item) => item.name),
    [items, name],
  );
  const landingStore = storeById(landingStoreId(choice, itemByNameKey(name))) ?? null;
  const isUsualStore = choice.kind === 'auto' && landingStore !== null;

  const submit = async () => {
    const body = buildAddRequest(name, choice);
    if (!body || busy) {
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    const response = await mutate(() => addListEntry(body));
    setBusy(false);
    if (response) {
      setName('');
      setChoice(AUTO_CHOICE);
      onAdded(response.entry);
    }
    inputRef.current?.focus();
  };

  const pickSuggestion = (item: CatalogItem) => {
    setName(item.name);
    setChoice((current) => choiceAfterSuggestion(current, item));
  };

  const chooseStore = (storeId: number | null) => {
    setChoice(storeId === null ? { kind: 'anywhere' } : { kind: 'store', storeId });
    setPicking(false);
    inputRef.current?.focus();
  };

  // Removing the chip means Anywhere, even for an item that has a usual store.
  const forceAnywhere = () => {
    setChoice({ kind: 'anywhere' });
    inputRef.current?.focus();
  };

  const storeButtonLabel = chosenStoreId === null ? 'Add store' : 'Change store';

  return (
    <section id="list-add" className="card list-add" aria-label="Add to the list">
      <div ref={rowRef} className="list-add-row">
        <Autocomplete<CatalogItem>
          id="list-add-input"
          className="list-add-name"
          inputRef={inputRef}
          popupWidthRef={rowRef}
          value={name}
          onValueChange={setName}
          options={suggestions}
          getOptionKey={(item) => item.id}
          onSelect={pickSuggestion}
          onSubmit={() => void submit()}
          openOnFocus={false}
          readOnly={busy}
          placeholder="Add an item"
          ariaLabel="Item to add"
          maxLength={NAME_MAX_LENGTH}
          enterKeyHint="done"
          leading={<Icon name="plus" size={18} />}
          renderOption={(item) => {
            const link = defaultStoreLink(item);
            const store = storeById(link?.storeId);
            return (
              <>
                <span className="list-suggest-name truncate">{item.name}</span>
                {link && store ? (
                  <span className="list-suggest-store">
                    <StoreChip size="sm" store={store} priceCents={link.priceCents} />
                  </span>
                ) : null}
              </>
            );
          }}
        />
        <Button
          id="list-add-store"
          className="list-add-store"
          icon="store"
          aria-label={storeButtonLabel}
          title={storeButtonLabel}
          aria-expanded={picking}
          onMouseDown={keepFocus}
          onClick={() => setPicking(true)}
        >
          {storeButtonLabel}
        </Button>
        <Button
          id="list-add-submit"
          variant="primary"
          busy={busy}
          onMouseDown={keepFocus}
          onClick={() => void submit()}
        >
          Add
        </Button>
      </div>

      {picking ? (
        <div
          className="list-add-picker"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setPicking(false);
            }
          }}
          onKeyDown={(event) => {
            // The picker takes the first Escape to close its list. The next one lands here.
            if (event.key === 'Escape') {
              setPicking(false);
              inputRef.current?.focus();
            }
          }}
        >
          <StorePicker
            id="list-add-store-picker"
            value={chosenStoreId}
            onChange={chooseStore}
            placeholder="Choose or create a store"
            ariaLabel="Store for the new item"
            autoFocus
          />
        </div>
      ) : (
        <div
          className="list-add-landing"
          data-testid="list-add-landing"
          aria-live="polite"
          onMouseDown={keepFocus}
        >
          <span>Goes to</span>
          <StoreChip
            id="list-add-store-chip"
            store={landingStore}
            onRemove={landingStore ? forceAnywhere : undefined}
          />
          {isUsualStore ? <span className="text-subtle">its usual store</span> : null}
        </div>
      )}
    </section>
  );
}
