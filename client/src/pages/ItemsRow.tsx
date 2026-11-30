import type { CatalogItem } from '../../../shared/types.js';
import { Icon } from '../components/Icon';
import { StoreChip } from '../components/StoreChip';
import { useApp } from '../state';

export interface ItemsRowProps {
  item: CatalogItem;
  onOpen: (itemId: number) => void;
}

/**
 * One catalog item: its name, then a chip per store it is sold at, default
 * store first, each with its remembered price. The whole row opens the item
 * sheet. Chips wrap onto more lines on a narrow screen.
 */
export function ItemsRow({ item, onOpen }: ItemsRowProps) {
  const { storeById } = useApp();
  const chips = item.stores.flatMap((link) => {
    const store = storeById(link.storeId);
    return store ? [{ link, store }] : [];
  });

  return (
    <li>
      <button
        type="button"
        id={`items-row-${item.id}`}
        className="row row-action items-row"
        onClick={() => onOpen(item.id)}
      >
        <span className="row-main">
          <span className="row-title">{item.name}</span>
          {chips.length > 0 ? (
            <span className="items-row-chips">
              {chips.map(({ link, store }) => (
                <StoreChip
                  key={store.id}
                  size="sm"
                  store={store}
                  priceCents={link.priceCents}
                  isDefault={link.isDefault}
                />
              ))}
            </span>
          ) : (
            <span className="row-meta text-subtle">No store yet</span>
          )}
        </span>
        <Icon name="chevron-right" size={18} className="row-chevron" />
      </button>
    </li>
  );
}
