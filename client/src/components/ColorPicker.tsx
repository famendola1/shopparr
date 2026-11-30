import { useRef, type KeyboardEvent } from 'react';
import { STORE_COLORS } from '../../../shared/types.js';
import type { StoreColor } from '../../../shared/types.js';
import { cx } from '../lib/cx';
import { colorLabel, toneClass } from '../lib/tone';
import { Icon } from './Icon';

export interface ColorPickerProps {
  /** `id` of the group. Each swatch is `<id>-<color>`. */
  id: string;
  value: StoreColor;
  onChange: (color: StoreColor) => void;
  /** Accessible name of the group. Defaults to "Color". */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

const COLUMNS = 6;

/** Swatch grid over the 12 store colors. A radio group: arrow keys move and select. */
export function ColorPicker({
  id,
  value,
  onChange,
  ariaLabel = 'Color',
  disabled,
  className,
}: ColorPickerProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = STORE_COLORS.indexOf(value);
    const count = STORE_COLORS.length;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % count;
        break;
      case 'ArrowLeft':
        next = (index - 1 + count) % count;
        break;
      case 'ArrowDown':
        next = (index + COLUMNS) % count;
        break;
      case 'ArrowUp':
        next = (index - COLUMNS + count) % count;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const color = STORE_COLORS[next];
    onChange(color);
    groupRef.current?.querySelector<HTMLElement>(`[data-color="${color}"]`)?.focus();
  };

  return (
    <div
      ref={groupRef}
      id={id}
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx('color-picker', className)}
      onKeyDown={handleKeyDown}
    >
      {STORE_COLORS.map((color) => {
        const checked = color === value;
        return (
          <button
            key={color}
            type="button"
            id={`${id}-${color}`}
            data-color={color}
            role="radio"
            aria-checked={checked}
            aria-label={colorLabel(color)}
            title={colorLabel(color)}
            tabIndex={checked ? 0 : -1}
            disabled={disabled}
            className={cx('color-swatch', toneClass(color))}
            onClick={() => onChange(color)}
          >
            <span className="color-swatch-fill">
              <Icon name="check" size={18} strokeWidth={2.6} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
