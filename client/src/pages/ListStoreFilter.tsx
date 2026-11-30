import type { Store } from '../../../shared/types.js';
import { cx } from '../lib/cx';
import type { ListGroup } from '../lib/listGroups';
import { toneClass } from '../lib/tone';

export interface ListStoreFilterProps {
  /** All groups on the list (unfiltered), used to show per-store open counts. */
  groups: readonly ListGroup[];
  /** Stores to offer as filter pills, in A to Z order. */
  stores: readonly Store[];
  /** Currently active store id, or null for All. */
  activeStoreId: number | null;
  onChange: (storeId: number | null) => void;
}

/**
 * Horizontal pill bar to focus the List page on a single store (plus Anywhere)
 * while shopping.
 */
export function ListStoreFilter({
  groups,
  stores,
  activeStoreId,
  onChange,
}: ListStoreFilterProps) {
  const openByStore = new Map<number, number>();
  for (const group of groups) {
    if (group.store !== null) {
      openByStore.set(group.store.id, group.openCount);
    }
  }

  return (
    <div id="list-filter" className="list-filter" role="group" aria-label="Filter by store">
      <button
        type="button"
        id="list-filter-all"
        className={cx('list-filter-pill', activeStoreId === null && 'is-active')}
        aria-pressed={activeStoreId === null}
        onClick={() => onChange(null)}
      >
        All
      </button>
      {stores.map((store) => {
        const active = activeStoreId === store.id;
        const openCount = openByStore.get(store.id) ?? 0;
        return (
          <button
            key={store.id}
            type="button"
            id={`list-filter-store-${store.id}`}
            className={cx('list-filter-pill', toneClass(store.color), active && 'is-active')}
            aria-pressed={active}
            onClick={() => onChange(active ? null : store.id)}
          >
            <span className="chip-dot" aria-hidden="true" />
            <span className="list-filter-name">{store.name}</span>
            {openCount > 0 ? <span className="list-filter-count num">{openCount}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
