import type { Store } from '../../../shared/types.js';
import { Icon } from '../components/Icon';
import { cx } from '../lib/cx';
import { storeInitial } from '../lib/storesForm';
import { describeStoreUsage, type StoreUsage } from '../lib/storesUsage';
import { storeToneClass } from '../lib/tone';

export interface StoresRowProps {
  store: Store;
  usage: StoreUsage;
  /** True right after the store was added: the row settles in once. */
  fresh: boolean;
  onOpen: (storeId: number) => void;
  /** The settle animation of a fresh row ended. */
  onSettled: () => void;
}

/** One store in the list: swatch, name and usage. The whole row opens the store sheet. */
export function StoresRow({ store, usage, fresh, onOpen, onSettled }: StoresRowProps) {
  const meta = describeStoreUsage(usage);
  return (
    <li>
      <button
        type="button"
        id={`stores-row-${store.id}`}
        className={cx('row', 'row-action', storeToneClass(store), fresh && 'settle')}
        aria-label={`Edit ${store.name}, ${meta}`}
        onClick={() => onOpen(store.id)}
        onAnimationEnd={fresh ? onSettled : undefined}
      >
        <span className="tone-swatch" aria-hidden="true">
          {storeInitial(store.name)}
        </span>
        <span className="row-main">
          <span className="row-title">{store.name}</span>
          <span className="row-meta num">{meta}</span>
        </span>
        <Icon name="chevron-right" size={18} className="row-chevron" />
      </button>
    </li>
  );
}
