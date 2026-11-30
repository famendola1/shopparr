import { ANYWHERE_LABEL } from '../../../shared/types.js';
import type { Store } from '../../../shared/types.js';
import { cx } from '../lib/cx';
import { formatCents } from '../lib/money';
import { storeToneClass } from '../lib/tone';
import { Icon } from './Icon';

export interface StoreChipProps {
  /** The store to show. Null renders "Anywhere" in the neutral tone. */
  store: Store | null;
  /** `sm` for dense rows, `md` (default), `lg` for a chosen store next to a form field. */
  size?: 'sm' | 'md' | 'lg';
  /** Price at this store in cents, shown after the name. Null or undefined shows no price. */
  priceCents?: number | null;
  /** Show a star that marks the item's default store. */
  isDefault?: boolean;
  /** Makes the chip a button. */
  onClick?: () => void;
  /** Adds a remove button after the name. */
  onRemove?: () => void;
  /**
   * `id` of the chip. Required when the chip has `onClick` or `onRemove`: the
   * button is `<id>-button` and the remove button `<id>-remove`.
   */
  id?: string;
  className?: string;
}

/** The one way a store is shown anywhere in the app. */
export function StoreChip({
  store,
  size = 'md',
  priceCents,
  isDefault = false,
  onClick,
  onRemove,
  id,
  className,
}: StoreChipProps) {
  const name = store ? store.name : ANYWHERE_LABEL;
  const body = (
    <>
      <span className="chip-dot" aria-hidden="true" />
      <span className="chip-label">{name}</span>
      {isDefault ? (
        <span className="chip-default" title="Default store">
          <Icon name="star" filled size={size === 'sm' ? 10 : 12} />
          <span className="sr-only">(default store)</span>
        </span>
      ) : null}
      {priceCents != null ? <span className="chip-price num">{formatCents(priceCents)}</span> : null}
    </>
  );

  return (
    <span
      id={id}
      className={cx(
        'chip',
        'store-chip',
        storeToneClass(store),
        size !== 'md' && `chip-${size}`,
        onClick && 'is-clickable',
        onRemove && 'has-remove',
        className,
      )}
    >
      {onClick ? (
        <button
          type="button"
          id={id ? `${id}-button` : undefined}
          className="chip-main"
          onClick={onClick}
        >
          {body}
        </button>
      ) : (
        <span className="chip-main">{body}</span>
      )}
      {onRemove ? (
        <button
          type="button"
          id={id ? `${id}-remove` : undefined}
          className="chip-remove"
          aria-label={`Remove ${name}`}
          title={`Remove ${name}`}
          onClick={onRemove}
        >
          <Icon name="close" size={size === 'lg' ? 16 : 14} strokeWidth={2.2} />
        </button>
      ) : null}
    </span>
  );
}
