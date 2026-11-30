import { useEffect, useMemo, useRef, useState } from 'react';
import type { ListEntry } from '../../../shared/types.js';
import { clearCheckedEntries, updateListEntry } from '../api';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import {
  filterEntriesByStore,
  filterGroupsByStore,
  filterableStores,
  groupEntries,
  summarizeEntries,
  summaryLine,
} from '../lib/listGroups';
import { useApp } from '../state';
import { ListAddBar } from './ListAddBar';
import { useOptimisticChecks } from './ListChecks';
import { ListEntrySheet } from './ListEntrySheet';
import { ListGroupSection } from './ListGroup';
import { ListMoveSheet } from './ListMoveSheet';
import { ListStoreFilter } from './ListStoreFilter';
import './ListPage.css';

/** A little longer than the `settle` animation in `index.css` (620 ms). */
const FRESH_MS = 800;

function itemWord(count: number): string {
  return count === 1 ? 'item' : 'items';
}

/** `/`: the shopping list. Add bar on top, then the entries grouped by store. */
export function ListPage() {
  const { entries: savedEntries, stores, storeById, mutate, toast } = useApp();
  const { entries, toggle, queuedCount, offline, syncing, flush } =
    useOptimisticChecks(savedEntries);
  const addInputRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [movingId, setMovingId] = useState<number | null>(null);
  const [filterStoreId, setFilterStoreId] = useState<number | null>(null);
  // The entry that was just added or moved. Its row settles in and scrolls into view.
  const [freshId, setFreshId] = useState<number | null>(null);
  // Set while the "Clear checked" confirmation is open. The count is kept so the title holds still.
  const [clearing, setClearing] = useState<{ count: number; busy: boolean } | null>(null);

  const activeFilterStore = storeById(filterStoreId) ?? null;
  if (filterStoreId !== null && !activeFilterStore) {
    setFilterStoreId(null);
  }
  const effectiveFilterId = activeFilterStore?.id ?? null;

  const groups = useMemo(() => groupEntries(entries, stores), [entries, stores]);
  const filterStores = useMemo(() => {
    const present = filterableStores(groups);
    if (activeFilterStore && !present.some((store) => store.id === activeFilterStore.id)) {
      return [...present, activeFilterStore].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id - b.id,
      );
    }
    return present;
  }, [groups, activeFilterStore]);
  const showFilter = (groups.length >= 2 && filterStores.length >= 1) || activeFilterStore !== null;
  const visibleGroups = useMemo(
    () => filterGroupsByStore(groups, effectiveFilterId),
    [groups, effectiveFilterId],
  );
  const summary = useMemo(() => summarizeEntries(entries), [entries]);
  const visibleSummary = useMemo(
    () =>
      effectiveFilterId === null
        ? summary
        : summarizeEntries(filterEntriesByStore(entries, effectiveFilterId)),
    [entries, effectiveFilterId, summary],
  );
  const subtitle = summaryLine(visibleSummary);
  const editing = savedEntries.find((entry) => entry.id === editingId) ?? null;
  const moving = savedEntries.find((entry) => entry.id === movingId) ?? null;

  // The row stops being fresh once it has settled. Its `settle` class would
  // otherwise stay for good, and the animation would play again every time a
  // later reorder makes React move the row's element.
  useEffect(() => {
    if (freshId === null) {
      return;
    }
    const timer = window.setTimeout(() => setFreshId(null), FRESH_MS);
    return () => window.clearTimeout(timer);
  }, [freshId]);

  // An entry that left the list, here or in another tab, closes its sheet for good.
  if (editingId !== null && !editing) {
    setEditingId(null);
  }
  if (movingId !== null && !moving) {
    setMovingId(null);
  }

  const moveEntry = async (entry: ListEntry, storeId: number | null) => {
    setMovingId(null);
    const response = await mutate(() => updateListEntry(entry.id, { storeId }));
    if (response) {
      setFreshId(entry.id);
    }
  };

  const clearChecked = async () => {
    setClearing((current) => current && { ...current, busy: true });
    const response = await mutate(() => clearCheckedEntries());
    if (response) {
      setClearing(null);
      toast(`Cleared ${response.removed} ${itemWord(response.removed)}`, { kind: 'success' });
    } else {
      setClearing((current) => current && { ...current, busy: false });
    }
  };

  return (
    <AppShell
      title="List"
      subtitle={subtitle ? <span data-testid="list-summary">{subtitle}</span> : undefined}
      action={
        summary.checkedCount > 0 ? (
          <Button
            id="list-clear-checked"
            variant="ghost"
            size="sm"
            icon="check-all"
            onClick={() => setClearing({ count: summary.checkedCount, busy: false })}
          >
            Clear checked ({summary.checkedCount})
          </Button>
        ) : undefined
      }
    >
      <ListAddBar inputRef={addInputRef} onAdded={(entry) => setFreshId(entry.id)} />

      {offline || queuedCount > 0 ? (
        <div id="list-sync-banner" className="list-sync-banner" role="status" aria-live="polite">
          <span className="list-sync-text">
            {queuedCount > 0
              ? `${offline ? 'Offline. ' : ''}${queuedCount} ${queuedCount === 1 ? 'check-off' : 'check-offs'} waiting to sync.`
              : 'Offline. Check-offs will sync when you reconnect.'}
          </span>
          {queuedCount > 0 && !offline ? (
            <Button
              id="list-sync-retry"
              size="sm"
              variant="ghost"
              busy={syncing}
              onClick={flush}
            >
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}

      {showFilter ? (
        <ListStoreFilter
          groups={groups}
          stores={filterStores}
          activeStoreId={effectiveFilterId}
          onChange={setFilterStoreId}
        />
      ) : null}

      {groups.length === 0 ? (
        <EmptyState
          id="list-empty"
          icon="basket"
          title="Your list is empty"
          message="Type what you need in the box above. Pick a store for it, or leave it under Anywhere."
          action={
            <Button id="list-empty-add" icon="plus" onClick={() => addInputRef.current?.focus()}>
              Add an item
            </Button>
          }
        />
      ) : visibleGroups.length === 0 && activeFilterStore ? (
        <EmptyState
          id="list-filter-empty"
          icon="store"
          title={`Nothing left at ${activeFilterStore.name}`}
          message="Items for this store and Anywhere will appear here."
          action={
            <Button id="list-filter-show-all" onClick={() => setFilterStoreId(null)}>
              Show all stores
            </Button>
          }
        />
      ) : (
        <div className="list-groups">
          {visibleGroups.map((group) => (
            <ListGroupSection
              key={group.key}
              group={group}
              freshId={freshId}
              onToggle={(entry, checked) => toggle(entry.id, checked)}
              onOpen={(entry) => setEditingId(entry.id)}
              onMove={(entry) => setMovingId(entry.id)}
            />
          ))}
        </div>
      )}

      <ListEntrySheet
        entry={editing}
        onClose={() => setEditingId(null)}
        onMoved={(entry) => setFreshId(entry.id)}
      />
      <ListMoveSheet
        entry={moving}
        onClose={() => setMovingId(null)}
        onMove={(entry, storeId) => void moveEntry(entry, storeId)}
      />
      <ConfirmDialog
        id="list-clear-confirm"
        open={clearing !== null}
        title={`Clear ${clearing?.count ?? 0} checked ${itemWord(clearing?.count ?? 0)}?`}
        message="They come off the list. Your saved items, stores and prices stay as they are."
        confirmLabel="Clear"
        danger
        busy={clearing?.busy ?? false}
        onConfirm={() => void clearChecked()}
        onCancel={() => setClearing(null)}
      />
    </AppShell>
  );
}
