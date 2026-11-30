import type { ListEntry } from '../../../shared/types.js';
import { Field } from '../components/Field';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { StoreChip } from '../components/StoreChip';
import { StorePicker } from '../components/StorePicker';
import { cx } from '../lib/cx';
import {
  cheapestStoreHint,
  cheapestStoreIds,
  formatCheapestHint,
  itemStorePrices,
} from '../lib/listPrices';
import { useApp } from '../state';

export interface ListMoveSheetProps {
  /** The entry to move. Null keeps the sheet closed. */
  entry: ListEntry | null;
  onClose: () => void;
  /** A different place was chosen. Null is Anywhere. */
  onMove: (entry: ListEntry, storeId: number | null) => void;
}

/** Quick move: Anywhere and every store as large rows, plus a field that can create a store. */
export function ListMoveSheet({ entry, onClose, onMove }: ListMoveSheetProps) {
  const { stores, storeById, itemById } = useApp();
  const currentId = storeById(entry?.storeId)?.id ?? null;
  const item = itemById(entry?.itemId);
  const prices = itemStorePrices(item);
  const cheapestIds = cheapestStoreIds(item);
  const hint = cheapestStoreHint(item, stores, currentId);

  const choose = (storeId: number | null) => {
    if (!entry) {
      return;
    }
    if (storeId === currentId) {
      onClose();
    } else {
      onMove(entry, storeId);
    }
  };

  return (
    <Sheet
      id="list-move-sheet"
      open={entry !== null}
      onClose={onClose}
      title={entry?.name ?? ''}
      description={hint ? formatCheapestHint(hint) : 'Choose where to buy it.'}
      size="sm"
    >
      <ul className="list list-move-options" aria-label="Move to">
        {[null, ...stores].map((store) => {
          const key = store ? `store-${store.id}` : 'anywhere';
          const current = (store?.id ?? null) === currentId;
          const priceCents = store ? (prices.get(store.id) ?? null) : null;
          const isCheapest = store !== null && cheapestIds.has(store.id);
          return (
            <li key={key}>
              <button
                type="button"
                id={`list-move-option-${key}`}
                className={cx('list-move-option', current && 'is-current')}
                aria-current={current ? 'true' : undefined}
                onClick={() => choose(store?.id ?? null)}
              >
                <StoreChip store={store} size="lg" priceCents={priceCents} />
                <span className="list-move-badges">
                  {isCheapest ? (
                    <span className="badge badge-accent" data-testid="list-move-cheapest">
                      Cheapest
                    </span>
                  ) : null}
                  {current ? (
                    <span className="list-move-current">
                      <Icon name="check" size={18} />
                      Current
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Field
        label="Another store"
        htmlFor="list-move-new-store"
        hint="Type a name to find a store or create a new one."
      >
        <StorePicker
          id="list-move-new-store"
          value={null}
          onChange={choose}
          placeholder="Store name"
        />
      </Field>
    </Sheet>
  );
}
