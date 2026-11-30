import { useCallback, useMemo, useState } from 'react';
import { normalizeName } from '../../../shared/types.js';
import { createItem } from '../api';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { TextField } from '../components/Field';
import {
  ITEMS_OTHER_LETTER,
  filterItems,
  groupItemsByLetter,
  itemsCountLabel,
  itemsNameError,
} from '../lib/itemsCatalog';
import { useApp } from '../state';
import { ItemsAddForm } from './ItemsAddForm';
import { ItemsItemSheet } from './ItemsItemSheet';
import { ItemsRow } from './ItemsRow';
import './ItemsPage.css';

/** `/items`: the catalog, A to Z under letter headings, with search, add and the item sheet. */
export function ItemsPage() {
  const { items, stores, mutate, toast } = useApp();
  const [query, setQuery] = useState('');
  const [openItemId, setOpenItemId] = useState<number | null>(null);
  const [addingFromSearch, setAddingFromSearch] = useState(false);
  const closeSheet = useCallback(() => setOpenItemId(null), []);

  const shown = useMemo(() => filterItems(items, stores, query), [items, stores, query]);
  const groups = useMemo(() => groupItemsByLetter(shown), [shown]);
  const typed = normalizeName(query);

  // `POST /api/items` finds or creates. Either way the item's sheet opens, so
  // stores and prices can be added right away.
  const addItem = async (name: string): Promise<boolean> => {
    const response = await mutate(() => createItem({ name: normalizeName(name) }));
    if (!response) {
      return false;
    }
    if (!response.created) {
      toast(`${response.item.name} is already in your items`);
    }
    // A row may have been opened while the request ran. That sheet stays: swapping
    // it for the new item would throw away what was typed in it.
    setOpenItemId((current) => current ?? response.item.id);
    return true;
  };

  const addFromSearch = async () => {
    setAddingFromSearch(true);
    await addItem(typed);
    setAddingFromSearch(false);
  };

  let content;
  if (items.length === 0) {
    content = (
      <EmptyState
        id="items-empty"
        icon="tag"
        title="No items yet"
        message="Add one above, or add something to your list. Every item is remembered here with its stores and prices."
      />
    );
  } else if (shown.length === 0) {
    content = (
      <EmptyState
        id="items-empty-search"
        icon="search"
        title="No items match"
        message={`Nothing in your items matches "${typed}".`}
        action={
          itemsNameError(typed) === null ? (
            <Button
              id="items-empty-search-add"
              variant="primary"
              icon="plus"
              busy={addingFromSearch}
              onClick={() => void addFromSearch()}
            >
              Add it as a new item
            </Button>
          ) : undefined
        }
      />
    );
  } else {
    content = (
      <div id="items-groups" className="items-groups">
        {groups.map((group) => {
          const headingId = `items-letter-${group.letter === ITEMS_OTHER_LETTER ? 'other' : group.letter}`;
          return (
            <section key={group.letter} className="section" aria-labelledby={headingId}>
              <div className="section-header">
                <h2 id={headingId} className="section-label">
                  {group.letter}
                </h2>
              </div>
              <ul className="card list items-list">
                {group.items.map((item) => (
                  <ItemsRow key={item.id} item={item} onOpen={setOpenItemId} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <AppShell
      title="Items"
      subtitle={
        items.length > 0 ? (
          <span id="items-count" className="num" aria-live="polite">
            {itemsCountLabel(items.length, shown.length)}
          </span>
        ) : undefined
      }
    >
      <div className="items-tools">
        {items.length > 0 ? (
          <TextField
            id="items-search"
            type="search"
            icon="search"
            clearable
            value={query}
            onChange={setQuery}
            placeholder="Search items or stores"
            ariaLabel="Search items or stores"
            enterKeyHint="search"
            autoCapitalize="none"
          />
        ) : null}
        <ItemsAddForm onAdd={addItem} />
      </div>
      {content}
      <ItemsItemSheet itemId={openItemId} onClose={closeSheet} />
    </AppShell>
  );
}
