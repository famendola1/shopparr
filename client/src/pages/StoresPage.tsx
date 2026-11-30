import { useCallback, useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { countNoun, countStoreUsage, usageOf } from '../lib/storesUsage';
import { useApp } from '../state';
import { StoresAddSheet } from './StoresAddSheet';
import { StoresAnywhere } from './StoresAnywhere';
import { StoresRow } from './StoresRow';
import { StoresStoreSheet } from './StoresStoreSheet';
import './StoresPage.css';

/**
 * Which sheet is showing. Each `key` goes up by one when its sheet opens, so
 * the sheet mounts again with fresh fields. It stays the same on close, so the
 * sheet can animate out.
 */
interface SheetState {
  addOpen: boolean;
  addKey: number;
  storeId: number | null;
  storeKey: number;
}

const CLOSED: SheetState = { addOpen: false, addKey: 0, storeId: null, storeKey: 0 };

/** `/stores`: every store with its color and usage. Add, edit and delete happen in sheets. */
export function StoresPage() {
  const { stores, items, entries } = useApp();
  const usage = useMemo(() => countStoreUsage(items, entries), [items, entries]);
  const [sheets, setSheets] = useState(CLOSED);
  const [freshStoreId, setFreshStoreId] = useState<number | null>(null);

  const openAdd = useCallback(() => {
    setSheets((prev) => ({ ...prev, addOpen: true, addKey: prev.addKey + 1 }));
  }, []);
  const closeAdd = useCallback(() => {
    setSheets((prev) => ({ ...prev, addOpen: false }));
  }, []);
  const openStore = useCallback((storeId: number) => {
    setSheets((prev) => ({ ...prev, storeId, storeKey: prev.storeKey + 1 }));
  }, []);
  const closeStore = useCallback(() => {
    setSheets((prev) => ({ ...prev, storeId: null }));
  }, []);
  const clearFresh = useCallback(() => setFreshStoreId(null), []);

  return (
    <AppShell
      title="Stores"
      subtitle={
        stores.length > 0 ? (
          <span className="num" data-testid="stores-count">
            {countNoun(stores.length, 'store')}
          </span>
        ) : undefined
      }
      action={
        // With no stores yet, the empty state below has the only add button.
        stores.length > 0 ? (
          <Button
            id="stores-add"
            className="stores-add"
            variant="primary"
            icon="plus"
            onClick={openAdd}
          >
            Add store
          </Button>
        ) : undefined
      }
    >
      {stores.length === 0 ? (
        <EmptyState
          id="stores-empty"
          icon="store"
          title="No stores yet"
          message="Stores are the places you shop. Your list is grouped by store, and each item remembers its price at each one."
          action={
            <Button id="stores-empty-add" variant="primary" icon="plus" onClick={openAdd}>
              Add your first store
            </Button>
          }
        />
      ) : (
        <ul id="stores-list" className="card list stores-list" aria-label="Stores">
          {stores.map((store) => (
            <StoresRow
              key={store.id}
              store={store}
              usage={usageOf(usage, store.id)}
              fresh={store.id === freshStoreId}
              onOpen={openStore}
              onSettled={clearFresh}
            />
          ))}
        </ul>
      )}

      <StoresAnywhere entryCount={usage.anywhereEntryCount} />

      <StoresAddSheet
        key={`add-${sheets.addKey}`}
        open={sheets.addOpen}
        onClose={closeAdd}
        onCreated={setFreshStoreId}
      />
      <StoresStoreSheet
        key={`store-${sheets.storeKey}`}
        storeId={sheets.storeId}
        usage={usageOf(usage, sheets.storeId)}
        onClose={closeStore}
      />
    </AppShell>
  );
}
