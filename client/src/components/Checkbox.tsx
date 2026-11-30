import { cx } from '../lib/cx';

export interface CheckboxProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name, for example `Mark Milk as bought`. */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** A 44 px checkbox with a check mark that draws itself. Uses a native input. */
export function Checkbox({ id, checked, onChange, label, disabled, className }: CheckboxProps) {
  return (
    <label className={cx('check', className)} htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        className="check-input"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="check-box" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" focusable="false">
          <path className="check-mark" d="M5.5 12.6l4.2 4.2 8.8-9.3" pathLength={1} />
        </svg>
      </span>
    </label>
  );
}
