import { useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { ItemStoreLink, Store } from '../../../shared/types.js';
import { Button, IconButton } from '../components/Button';
import { Icon } from '../components/Icon';
import { PriceInput } from '../components/PriceInput';
import { StoreChip } from '../components/StoreChip';
import type { ItemsSaveStatus as SaveStatus } from '../lib/itemsDrafts';
import { itemsDismissKeyboard } from './ItemsKeyboard';
import { ItemsSaveStatus } from './ItemsSaveStatus';

export interface ItemsStoreLinkRowProps {
  itemId: number;
  store: Store;
  link: ItemStoreLink;
  /** Typed price that is not saved yet. Undefined while the field shows the saved price. */
  draft: number | null | undefined;
  status: SaveStatus | undefined;
  onPriceEdit: (cents: number | null) => void;
  /** Save this price. Null clears it. */
  onPriceSave: (cents: number | null) => void;
  onMakeDefault: () => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}

/**
 * One store the item is sold at, on two lines so it fits a phone: the store
 * with its default control and remove button, then the remembered price.
 * The price saves on Enter, when focus leaves the field, and when it is
 * cleared with the field's clear button.
 */
export function ItemsStoreLinkRow({
  itemId,
  store,
  link,
  draft,
  status,
  onPriceEdit,
  onPriceSave,
  onMakeDefault,
  onRemove,
}: ItemsStoreLinkRowProps) {
  const [working, setWorking] = useState<'default' | 'remove' | null>(null);
  const baseId = `items-link-${itemId}-${store.id}`;
  const priceId = `${baseId}-price`;
  const price = draft !== undefined ? draft : link.priceCents;

  const run = async (kind: 'default' | 'remove', action: () => Promise<boolean>) => {
    setWorking(kind);
    await action();
    setWorking(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'Enter' &&
      event.target instanceof HTMLInputElement &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      onPriceSave(price);
      itemsDismissKeyboard();
    }
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    // Focus only moved between the input and its clear button.
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    // A failed save is not repeated just because focus moved on.
    if (draft !== undefined && status !== 'failed') {
      onPriceSave(draft);
    }
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    // The clear button of PriceInput has just emptied the field. Save that at
    // once: clearing a price is one deliberate tap, like removing a store.
    if (event.target instanceof Element && event.target.closest(`#${priceId}-clear`)) {
      onPriceSave(null);
    }
  };

  return (
    <li className="items-link" data-testid={baseId}>
      <div className="items-link-head">
        <span className="items-link-store">
          <StoreChip store={store} />
        </span>
        {link.isDefault ? (
          <span className="badge badge-accent items-link-default" data-testid={`${baseId}-is-default`}>
            <Icon name="star" filled size={12} />
            Default
          </span>
        ) : (
          <Button
            id={`${baseId}-make-default`}
            size="sm"
            variant="ghost"
            icon="star"
            aria-label={`Make ${store.name} the default store`}
            busy={working === 'default'}
            disabled={working !== null}
            onClick={() => void run('default', onMakeDefault)}
          >
            Make default
          </Button>
        )}
        <IconButton
          id={`${baseId}-remove`}
          icon="trash"
          size="sm"
          label={`Remove ${store.name}`}
          busy={working === 'remove'}
          disabled={working !== null}
          onClick={() => void run('remove', onRemove)}
        />
      </div>
      <div className="items-link-price">
        <div
          className="items-link-price-field"
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          onClick={handleClick}
        >
          <PriceInput
            id={priceId}
            value={price}
            onChange={onPriceEdit}
            placeholder="Price"
            ariaLabel={`Price at ${store.name}`}
            disabled={working === 'remove'}
          />
        </div>
        <ItemsSaveStatus
          id={`${baseId}-status`}
          status={status}
          dirty={draft !== undefined && draft !== link.priceCents}
        />
      </div>
    </li>
  );
}
