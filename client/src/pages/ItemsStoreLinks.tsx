import { useMemo } from 'react';
import { ANYWHERE_LABEL } from '../../../shared/types.js';
import type { CatalogItem } from '../../../shared/types.js';
import { StorePicker } from '../components/StorePicker';
import { useApp } from '../state';
import type { ItemsItemEditor } from './ItemsItemEditor';
import { ItemsStoreLinkRow } from './ItemsStoreLinkRow';

export interface ItemsStoreLinksProps {
  item: CatalogItem;
  editor: ItemsItemEditor;
}

/**
 * The "Stores" part of the item sheet: one row per store the item is sold
 * at, and a picker that adds another store (and can create one).
 */
export function ItemsStoreLinks({ item, editor }: ItemsStoreLinksProps) {
  const { storeById } = useApp();
  const linkedStoreIds = useMemo(() => item.stores.map((link) => link.storeId), [item.stores]);

  return (
    <section className="items-links-section" aria-labelledby="items-sheet-stores-title">
      <div className="items-links-heading">
        <h3 id="items-sheet-stores-title" className="section-label">
          Stores
        </h3>
        <p id="items-sheet-default-note" className="field-hint">
          {item.stores.length > 0
            ? 'New list entries for this item go to its default store.'
            : `No store yet. New list entries for this item go to ${ANYWHERE_LABEL}.`}
        </p>
      </div>

      {item.stores.length > 0 ? (
        <ul id="items-sheet-links" className="list items-links">
          {item.stores.map((link) => {
            const store = storeById(link.storeId);
            return store ? (
              <ItemsStoreLinkRow
                key={link.storeId}
                itemId={item.id}
                store={store}
                link={link}
                priceDraft={editor.priceDraft(link.storeId)}
                sizeDraft={editor.sizeDraft(link.storeId)}
                unitDraft={editor.unitDraft(link.storeId)}
                priceStatus={editor.priceStatus(link.storeId)}
                sizeStatus={editor.sizeStatus(link.storeId)}
                status={editor.linkStatus(link.storeId)}
                onPriceEdit={(cents) => editor.editPrice(link.storeId, cents)}
                onPriceSave={(cents) => void editor.savePrice(link, cents)}
                onSizeEdit={(size) => editor.editSize(link.storeId, size)}
                onSizeSave={(size) => void editor.saveSize(link, size)}
                onUnitSave={(unit) => void editor.saveUnit(link, unit)}
                onMakeDefault={() => editor.makeDefault(link.storeId)}
                onRemove={() => editor.removeStore(link.storeId)}
              />
            ) : null;
          })}
        </ul>
      ) : null}

      <StorePicker
        id="items-sheet-add-store"
        value={null}
        onChange={(storeId) => {
          if (storeId !== null) {
            void editor.addStore(storeId);
          }
        }}
        excludeStoreIds={linkedStoreIds}
        placeholder="Add a store"
        ariaLabel="Add a store"
      />
    </section>
  );
}
