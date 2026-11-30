import { useState } from 'react';
import { cx } from '../lib/cx';
import {
  formatQuantity,
  parseQuantity,
  sanitizeQuantityInput,
  stepQuantity,
} from '../lib/quantity';
import { Icon } from './Icon';

export interface QuantityStepperProps {
  /** `id` of the input. The buttons are `<id>-minus` and `<id>-plus`. */
  id: string;
  value: number;
  /** Called with a valid quantity: above 0, at most `MAX_QUANTITY`, two decimals. */
  onChange: (quantity: number) => void;
  /** Accessible name of the input. Defaults to "Quantity". */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Minus, value, plus. The buttons step by 1. The value can also be typed,
 * decimals included (`1.5`). Text that is not a valid quantity is not sent to
 * `onChange` and snaps back to the last valid value on blur.
 */
export function QuantityStepper({
  id,
  value,
  onChange,
  ariaLabel = 'Quantity',
  disabled,
  className,
}: QuantityStepperProps) {
  const [text, setText] = useState(() => formatQuantity(value));
  const [seenValue, setSeenValue] = useState(value);

  if (value !== seenValue) {
    setSeenValue(value);
    if (parseQuantity(text) !== value) {
      setText(formatQuantity(value));
    }
  }

  const emit = (next: number) => {
    setSeenValue(next);
    if (next !== value) {
      onChange(next);
    }
  };

  const step = (direction: 1 | -1) => {
    const next = stepQuantity(value, direction);
    setText(formatQuantity(next));
    emit(next);
  };

  const minus = stepQuantity(value, -1);
  const plus = stepQuantity(value, 1);

  return (
    <div className={cx('stepper', disabled && 'is-disabled', className)} role="group" aria-label={ariaLabel}>
      <button
        type="button"
        id={`${id}-minus`}
        className="stepper-button"
        aria-label="Decrease quantity"
        disabled={disabled || minus === value}
        onClick={() => step(-1)}
      >
        <Icon name="minus" size={18} strokeWidth={2.2} />
      </button>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        className="stepper-input num"
        aria-label={ariaLabel}
        aria-invalid={parseQuantity(text) === null || undefined}
        disabled={disabled}
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const clean = sanitizeQuantityInput(event.target.value);
          setText(clean);
          const parsed = parseQuantity(clean);
          if (parsed !== null) {
            emit(parsed);
          }
        }}
        onBlur={() => setText(formatQuantity(value))}
      />
      <button
        type="button"
        id={`${id}-plus`}
        className="stepper-button"
        aria-label="Increase quantity"
        disabled={disabled || plus === value}
        onClick={() => step(1)}
      >
        <Icon name="plus" size={18} strokeWidth={2.2} />
      </button>
    </div>
  );
}
