import { useEffect, useMemo, useRef, useState } from 'react';
import { ANYWHERE_LABEL, NAME_MAX_LENGTH, nameKey, normalizeName } from '../../../shared/types.js';
import type { Store } from '../../../shared/types.js';
import { createStore } from '../api';
import { cx } from '../lib/cx';
import { matchTier, rankSuggestions } from '../lib/suggest';
import { storeToneClass } from '../lib/tone';
import { useApp } from '../state';
import { Autocomplete } from './Autocomplete';
import { Icon } from './Icon';
import { Spinner } from './Spinner';
import { StoreChip } from './StoreChip';

export interface StorePickerProps {
  /** `id` of the input. Rows are `<id>-option-store-<storeId>`, `<id>-option-anywhere`, `<id>-option-create`. */
  id: string;
  /** Selected store id. Null means Anywhere when `allowAnywhere` is set, else nothing selected. */
  value: number | null;
  /** A store was picked or created (its id), or Anywhere was picked (null). */
  onChange: (storeId: number | null) => void;
  /** Stores to leave out of the list, for example ones an item already has. */
  excludeStoreIds?: readonly number[];
  /** Offer "Anywhere" as the first row. */
  allowAnywhere?: boolean;
  /** Offer "Create <typed name>" when no store has that name. Default true. */
  allowCreate?: boolean;
  /** Shown when nothing is selected. Defaults to "Choose a store". */
  placeholder?: string;
  /** Accessible name when there is no visible `<label htmlFor={id}>`. */
  ariaLabel?: string;
  /** Focus the field and open the list on mount. */
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
}

type PickerOption =
  | { kind: 'anywhere' }
  | { kind: 'store'; store: Store }
  | { kind: 'create'; name: string };

function optionKey(option: PickerOption): string {
  switch (option.kind) {
    case 'anywhere':
      return 'anywhere';
    case 'create':
      return 'create';
    case 'store':
      return `store-${option.store.id}`;
  }
}

/**
 * Combobox to choose a store. Type to filter. When no store has the typed
 * name it offers to create one, which calls `POST /api/stores` and then
 * selects the new store. Works on a page and inside a `Sheet`.
 */
export function StorePicker({
  id,
  value,
  onChange,
  excludeStoreIds,
  allowAnywhere = false,
  allowCreate = true,
  placeholder = 'Choose a store',
  ariaLabel,
  autoFocus,
  disabled,
  className,
}: StorePickerProps) {
  const { stores, storeById, mutate } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  // Null while the field is at rest and shows the selection.
  const [query, setQuery] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const selected = storeById(value) ?? null;
  const hasSelection = selected !== null || allowAnywhere;
  const selectedLabel = selected ? selected.name : allowAnywhere ? ANYWHERE_LABEL : '';
  const editing = query !== null;

  const options = useMemo<PickerOption[]>(() => {
    const excluded = new Set(excludeStoreIds ?? []);
    const available = stores.filter((store) => !excluded.has(store.id));
    const typed = normalizeName(query ?? '');
    if (typed === '') {
      const rows: PickerOption[] = available.map((store) => ({ kind: 'store', store }));
      return allowAnywhere ? [{ kind: 'anywhere' }, ...rows] : rows;
    }
    const rows: PickerOption[] = rankSuggestions(
      available,
      typed,
      (store) => store.name,
      Number.POSITIVE_INFINITY,
    ).map((store) => ({ kind: 'store', store }));
    if (allowAnywhere && matchTier(ANYWHERE_LABEL, typed) !== -1) {
      rows.push({ kind: 'anywhere' });
    }
    const key = nameKey(typed);
    const exists = stores.some((store) => nameKey(store.name) === key);
    if (
      allowCreate &&
      !exists &&
      key !== nameKey(ANYWHERE_LABEL) &&
      typed.length <= NAME_MAX_LENGTH
    ) {
      rows.push({ kind: 'create', name: typed });
    }
    return rows;
  }, [stores, excludeStoreIds, query, allowAnywhere, allowCreate]);

  // At rest but still focused (right after a pick): select the name so the
  // next keystroke replaces it.
  useEffect(() => {
    const input = inputRef.current;
    if (query === null && input && document.activeElement === input) {
      input.select();
    }
  }, [query, value]);

  const finish = (storeId: number | null) => {
    onChange(storeId);
    setQuery(null);
    // On touch screens, picking also puts the keyboard away.
    if (window.matchMedia('(pointer: coarse)').matches) {
      inputRef.current?.blur();
    }
  };

  const handleSelect = async (option: PickerOption) => {
    if (creating) {
      return;
    }
    if (option.kind === 'anywhere') {
      finish(null);
      return;
    }
    if (option.kind === 'store') {
      finish(option.store.id);
      return;
    }
    setCreating(true);
    const response = await mutate(() => createStore({ name: option.name }));
    setCreating(false);
    if (response) {
      finish(response.store.id);
    }
  };

  const typedKey = nameKey(query ?? '');
  const nothingTypedMessage =
    stores.length > 0
      ? allowCreate
        ? 'Every store is already added. Type a name to create one.'
        : 'Every store is already added.'
      : allowCreate
        ? 'No stores yet. Type a name to create one.'
        : 'No stores to choose from.';
  const emptyMessage =
    typedKey === ''
      ? nothingTypedMessage
      : stores.some((store) => nameKey(store.name) === typedKey)
        ? 'That store is already added.'
        : 'No store matches.';

  return (
    <Autocomplete<PickerOption>
      id={id}
      inputRef={inputRef}
      className={cx('store-picker', className)}
      value={query ?? selectedLabel}
      onValueChange={setQuery}
      options={options}
      getOptionKey={optionKey}
      onSelect={(option) => void handleSelect(option)}
      autoHighlight={typedKey !== ''}
      placeholder={editing && selectedLabel ? selectedLabel : placeholder}
      ariaLabel={ariaLabel}
      autoFocus={autoFocus}
      disabled={disabled}
      readOnly={creating}
      maxLength={NAME_MAX_LENGTH}
      enterKeyHint="done"
      emptyMessage={emptyMessage}
      onFocus={(event) => event.target.select()}
      onBlur={() => {
        if (!creating) {
          setQuery(null);
        }
      }}
      leading={
        hasSelection ? (
          <span
            className={cx('tone-dot', 'tone-dot-lg', storeToneClass(selected))}
            aria-hidden="true"
          />
        ) : (
          <Icon name="store" size={18} />
        )
      }
      trailing={
        <span className="input-affix store-picker-trailing">
          {creating ? <Spinner size={18} label="Creating store" /> : <Icon name="chevron-down" size={18} />}
        </span>
      }
      renderOption={(option) => {
        if (option.kind === 'create') {
          return (
            <span className="store-picker-create">
              <span className="store-picker-create-icon" aria-hidden="true">
                <Icon name="plus" size={16} strokeWidth={2.2} />
              </span>
              <span className="truncate">
                Create <strong>{option.name}</strong>
              </span>
            </span>
          );
        }
        const store = option.kind === 'store' ? option.store : null;
        const isSelected =
          option.kind === 'store' ? store?.id === value : allowAnywhere && value === null;
        return (
          <>
            <StoreChip store={store} />
            {isSelected ? (
              <Icon name="check" size={18} className="store-picker-check" label="Selected" />
            ) : null}
          </>
        );
      }}
    />
  );
}
