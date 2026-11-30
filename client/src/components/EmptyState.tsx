import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import { Icon, type IconName } from './Icon';

export interface EmptyStateProps {
  id?: string;
  /** Defaults to `basket`. */
  icon?: IconName;
  title: string;
  message?: ReactNode;
  /** Usually one `Button`. */
  action?: ReactNode;
  /** `danger` tints the icon red, for load errors. */
  tone?: 'default' | 'danger';
  className?: string;
}

/** Friendly placeholder for an empty page, an empty search or a failed load. */
export function EmptyState({
  id,
  icon = 'basket',
  title,
  message,
  action,
  tone = 'default',
  className,
}: EmptyStateProps) {
  return (
    <div id={id} className={cx('empty', 'rise-in', className)}>
      <div className={cx('empty-icon', tone === 'danger' && 'is-danger')} aria-hidden="true">
        <Icon name={icon} size={34} strokeWidth={1.7} />
      </div>
      <h2 className="empty-title">{title}</h2>
      {message ? <p className="empty-message">{message}</p> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}
