import type { HTMLAttributes, KeyboardEvent, ReactNode, Ref } from 'react';
import { cx } from '../lib/cx';
import { Icon, type IconName } from './Icon';

export interface FieldProps {
  /** Visible label. */
  label: string;
  /** `id` of the control inside, so clicking the label focuses it. */
  htmlFor: string;
  /** Helper text under the control. */
  hint?: ReactNode;
  /** Error text under the control. Replaces the hint. */
  error?: ReactNode;
  /** Small control on the label row, right aligned (for example a ghost button). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Label, control and hint or error. Wrap any input component in it. */
export function Field({ label, htmlFor, hint, error, aside, children, className }: FieldProps) {
  return (
    <div className={cx('field', className)}>
      <div className="field-top">
        <label className="field-label" htmlFor={htmlFor}>
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p className="field-error" id={`${htmlFor}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint" id={`${htmlFor}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface TextFieldProps {
  /** `id` of the input. The clear button is `<id>-clear`. */
  id: string;
  value: string;
  onChange: (text: string) => void;
  /** Visible label. Omit it for a bare input and pass `ariaLabel`. */
  label?: string;
  ariaLabel?: string;
  placeholder?: string;
  /** Icon inside the box, before the text (for example `search`). */
  icon?: IconName;
  /** Show a clear button while the field has text. */
  clearable?: boolean;
  hint?: ReactNode;
  /** Error text. Also turns the border red. */
  error?: ReactNode;
  /** Defaults to `text`. */
  type?: 'text' | 'search';
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'search' | 'send';
  autoCapitalize?: 'off' | 'none' | 'sentences' | 'words';
  /** Enter was pressed. Not needed inside a `Sheet` with `onSubmit`. */
  onEnter?: () => void;
  /** Content after the text, inside the box. */
  trailing?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

/** A text input in the app's style, with optional label, icon, clear button and error. */
export function TextField({
  id,
  value,
  onChange,
  label,
  ariaLabel,
  placeholder,
  icon,
  clearable = false,
  hint,
  error,
  type = 'text',
  inputMode,
  maxLength,
  autoFocus,
  disabled,
  enterKeyHint,
  autoCapitalize = 'sentences',
  onEnter,
  trailing,
  inputRef,
  className,
}: TextFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && onEnter && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onEnter();
    }
  };

  const control = (
    <div
      className={cx(
        'input-wrap',
        'text-field',
        Boolean(error) && 'is-invalid',
        disabled && 'is-disabled',
        !label && className,
      )}
    >
      {icon ? (
        <span className="input-affix" aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
      ) : null}
      <input
        ref={inputRef}
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete="off"
        autoCapitalize={autoCapitalize}
        spellCheck={false}
        maxLength={maxLength}
        autoFocus={autoFocus}
        disabled={disabled}
        enterKeyHint={enterKeyHint}
        placeholder={placeholder}
        aria-label={label ? undefined : ariaLabel}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      {clearable && value !== '' && !disabled ? (
        <button
          type="button"
          id={`${id}-clear`}
          className="btn btn-icon btn-sm input-clear"
          aria-label="Clear"
          title="Clear"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChange('')}
        >
          <Icon name="close" size={16} />
        </button>
      ) : null}
      {trailing}
    </div>
  );

  if (!label) {
    if (!error && !hint) {
      return control;
    }
    return (
      <div className={cx('field', className)}>
        {control}
        {error ? (
          <p className="field-error" id={`${id}-error`} role="alert">
            {error}
          </p>
        ) : (
          <p className="field-hint" id={`${id}-hint`}>
            {hint}
          </p>
        )}
      </div>
    );
  }

  return (
    <Field label={label} htmlFor={id} hint={hint} error={error} className={className}>
      {control}
    </Field>
  );
}
