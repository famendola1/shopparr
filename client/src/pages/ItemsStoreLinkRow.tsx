import { useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { SIZE_UNITS, type ItemStoreLink, type SizeUnit, type Store } from '../../../shared/types.js';
import { Button, IconButton } from '../components/Button';
import { Icon } from '../components/Icon';
import { PriceInput } from '../components/PriceInput';
import { StoreChip } from '../components/StoreChip';
import type { ItemsSaveStatus as SaveStatus } from '../lib/itemsDrafts';
import {
  formatUnitPrice,
  parseSizeInput,
  sanitizeSizeInput,
  sizeToInputValue,
} from '../lib/unitPrice';
import { itemsDismissKeyboard } from './ItemsKeyboard';
import { ItemsSaveStatus } from './ItemsSaveStatus';

export interface ItemsStoreLinkRowProps {
  itemId: number;
  store: Store;
  link: ItemStoreLink;
  /** Typed price that is not saved yet. Undefined while the field shows the saved price. */
  priceDraft: number | null | undefined;
  /** Typed size that is not saved yet. Undefined while the field shows the saved size. */
  sizeDraft: number | null | undefined;
  /** Chosen unit that is not saved yet. Undefined while the field shows the saved unit. */
  unitDraft: SizeUnit | null | undefined;
  priceStatus: SaveStatus | undefined;
  sizeStatus: SaveStatus | undefined;
  /** Combined save status for the row. */
  status: SaveStatus | undefined;
  onPriceEdit: (cents: number | null) => void;
  /** Save this price. Null clears it. */
  onPriceSave: (cents: number | null) => void;
  onSizeEdit: (size: number | null) => void;
  /** Save this size. Null clears it. */
  onSizeSave: (size: number | null) => void;
  /** Save this unit. Null clears it. */
  onUnitSave: (unit: SizeUnit | null) => void;
  onMakeDefault: () => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}

/**
 * One store the item is sold at, with its default control, remove button,
 * remembered price, optional package size and unit, and automatic price per unit.
 * Price and size save on Enter or blur; unit saves on change.
 */
export function ItemsStoreLinkRow({
  itemId,
  store,
  link,
  priceDraft,
  sizeDraft,
  unitDraft,
  priceStatus,
  sizeStatus,
  status,
  onPriceEdit,
  onPriceSave,
  onSizeEdit,
  onSizeSave,
  onUnitSave,
  onMakeDefault,
  onRemove,
}: ItemsStoreLinkRowProps) {
  const [working, setWorking] = useState<'default' | 'remove' | null>(null);
  // Holds raw typed size text while focused so trailing decimals (e.g. "1.") stay intact.
  const [sizeText, setSizeText] = useState<string | null>(null);
  const baseId = `items-link-${itemId}-${store.id}`;
  const priceId = `${baseId}-price`;
  const sizeId = `${baseId}-size`;
  const unitId = `${baseId}-unit`;

  const price = priceDraft !== undefined ? priceDraft : link.priceCents;
  const size = sizeDraft !== undefined ? sizeDraft : link.sizeValue;
  const unit = unitDraft !== undefined ? unitDraft : link.sizeUnit;
  const displayedSize = sizeText !== null ? sizeText : sizeToInputValue(size);
  const unitPriceText = formatUnitPrice(price, size, unit);

  const dirty =
    (priceDraft !== undefined && priceDraft !== link.priceCents) ||
    (sizeDraft !== undefined && sizeDraft !== link.sizeValue) ||
    (unitDraft !== undefined && unitDraft !== link.sizeUnit);

  const run = async (kind: 'default' | 'remove', action: () => Promise<boolean>) => {
    setWorking(kind);
    await action();
    setWorking(null);
  };

  const handlePriceKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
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

  const handlePriceBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    if (priceDraft !== undefined && priceStatus !== 'failed') {
      onPriceSave(priceDraft);
    }
  };

  const handlePriceClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest(`#${priceId}-clear`)) {
      onPriceSave(null);
    }
  };

  const handleSizeChange = (raw: string) => {
    const clean = sanitizeSizeInput(raw);
    const parsed = parseSizeInput(clean);
    if (clean !== '' && parsed === null && !clean.endsWith('.') && Number(clean) > 0) {
      return;
    }
    setSizeText(clean);
    onSizeEdit(parsed);
  };

  const handleSizeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      const next = parseSizeInput(sizeText ?? displayedSize);
      setSizeText(null);
      onSizeSave(next);
      itemsDismissKeyboard();
    }
  };

  const handleSizeBlur = () => {
    setSizeText(null);
    if (sizeDraft !== undefined && sizeStatus !== 'failed') {
      onSizeSave(sizeDraft);
    }
  };

  return (
    <li className="items-link" data-testid={baseId}>
      <div className="items-link-head">
        <span className="items-link-store">
          <StoreChip store={store} />
        </span>
        {link.isDefault ? (
          <span
            className="badge badge-accent items-link-default"
            data-testid={`${baseId}-is-default`}
          >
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

      <div className="items-link-inputs">
        <div
          className="items-link-price-field"
          onKeyDown={handlePriceKeyDown}
          onBlur={handlePriceBlur}
          onClick={handlePriceClick}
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

        <div className="input-wrap items-link-size-group">
          <input
            id={sizeId}
            className="input-control items-link-size-input num"
            type="text"
            inputMode="decimal"
            value={displayedSize}
            placeholder="Size"
            aria-label={`Size at ${store.name}`}
            disabled={working === 'remove'}
            onChange={(event) => handleSizeChange(event.target.value)}
            onKeyDown={handleSizeKeyDown}
            onBlur={handleSizeBlur}
          />
          <select
            id={unitId}
            className="items-link-unit-select"
            value={unit ?? ''}
            aria-label={`Size unit at ${store.name}`}
            disabled={working === 'remove'}
            onChange={(event) => {
              const val = event.target.value;
              onUnitSave(val === '' ? null : (val as SizeUnit));
            }}
          >
            <option value="">unit</option>
            {SIZE_UNITS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="items-link-meta">
        {unitPriceText ? (
          <span className="items-link-unit-price num" data-testid={`${baseId}-unit-price`}>
            {unitPriceText}
          </span>
        ) : (
          <span />
        )}
        <ItemsSaveStatus id={`${baseId}-status`} status={status} dirty={dirty} />
      </div>
    </li>
  );
}
