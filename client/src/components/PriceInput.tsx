import { useState, type Ref } from 'react';
import { cx } from '../lib/cx';
import { centsToInputValue, parseDollars, sanitizeDollarInput } from '../lib/money';
import { Icon } from './Icon';

export interface PriceInputProps {
  /** `id` of the input. The clear button is `<id>-clear`. */
  id: string;
  /** Price in cents, or null for no price. */
  value: number | null;
  /** Called with whole cents on every valid edit, or null when the field is emptied. */
  onChange: (cents: number | null) => void;
  /** Defaults to "0.00". */
  placeholder?: string;
  /** Accessible name when there is no visible `<label htmlFor={id}>`. */
  ariaLabel?: string;
  /** Show a clear button while the field has text. Default true. */
  clearable?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

function toText(cents: number | null): string {
  return cents === null ? '' : centsToInputValue(cents);
}

/**
 * Dollars in, cents out. The field only accepts digits and one decimal point
 * with two decimals, so it never holds an invalid price. It tidies itself to
 * two decimals on blur.
 */
export function PriceInput({
  id,
  value,
  onChange,
  placeholder = '0.00',
  ariaLabel,
  clearable = true,
  disabled,
  autoFocus,
  inputRef,
  className,
}: PriceInputProps) {
  const [text, setText] = useState(() => toText(value));
  const [seenValue, setSeenValue] = useState(value);

  // Follow the prop when the parent changes it to something we are not showing.
  if (value !== seenValue) {
    setSeenValue(value);
    if (parseDollars(text) !== value) {
      setText(toText(value));
    }
  }

  const emit = (nextText: string, cents: number | null) => {
    setText(nextText);
    setSeenValue(cents);
    if (cents !== value) {
      onChange(cents);
    }
  };

  const handleChange = (raw: string) => {
    const clean = sanitizeDollarInput(raw);
    if (clean === '' || clean === '.') {
      emit(clean, null);
      return;
    }
    const cents = parseDollars(clean);
    // Null here means the amount is above the maximum: ignore the keystroke.
    if (cents !== null) {
      emit(clean, cents);
    }
  };

  return (
    <div className={cx('input-wrap', 'price-input', disabled && 'is-disabled', className)}>
      <span className="input-affix" aria-hidden="true">
        $
      </span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        className="num"
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        autoFocus={autoFocus}
        value={text}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={() => setText(toText(value))}
      />
      {clearable && text !== '' && !disabled ? (
        <button
          type="button"
          id={`${id}-clear`}
          className="btn btn-icon btn-sm input-clear"
          aria-label="Clear price"
          title="Clear price"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => emit('', null)}
        >
          <Icon name="close" size={16} />
        </button>
      ) : null}
    </div>
  );
}
