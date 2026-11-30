import type { ButtonHTMLAttributes, Ref } from 'react';
import { cx } from '../lib/cx';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Defaults to `secondary`. */
  variant?: ButtonVariant;
  /** `md` is 44 px tall. `sm` is 36 px tall with a 44 px hit area. */
  size?: 'md' | 'sm';
  /** Stretch to the full width of the container. */
  block?: boolean;
  /** Show a spinner and block clicks while a request is running. */
  busy?: boolean;
  /** Icon before the label. */
  icon?: IconName;
  ref?: Ref<HTMLButtonElement>;
}

/** A text button. `type` defaults to `button`, so set `type="submit"` in forms. */
export function Button({
  variant = 'secondary',
  size = 'md',
  block = false,
  busy = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'btn',
        `btn-${variant}`,
        size === 'sm' && 'btn-sm',
        block && 'btn-block',
        busy && 'is-busy',
        className,
      )}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} /> : null}
      <span>{children}</span>
      {busy ? (
        <span className="btn-spinner">
          <Spinner size={18} label="" />
        </span>
      ) : null}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  id: string;
  icon: IconName;
  /** Accessible name, also shown as the tooltip. */
  label: string;
  /** Defaults to a plain round button. */
  variant?: 'plain' | 'primary' | 'secondary' | 'danger-ghost';
  /** `md` is 44 px. `sm` is 36 px with a 44 px hit area. */
  size?: 'md' | 'sm';
  busy?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** A square or round button that shows only an icon. */
export function IconButton({
  icon,
  label,
  variant = 'plain',
  size = 'md',
  busy = false,
  className,
  disabled,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'btn',
        'btn-icon',
        variant !== 'plain' && `btn-${variant}`,
        size === 'sm' && 'btn-sm',
        busy && 'is-busy',
        className,
      )}
      aria-label={label}
      title={label}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      <Icon name={icon} size={size === 'sm' ? 18 : 20} />
      {busy ? (
        <span className="btn-spinner">
          <Spinner size={18} label="" />
        </span>
      ) : null}
    </button>
  );
}
