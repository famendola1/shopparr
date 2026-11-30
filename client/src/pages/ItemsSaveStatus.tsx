import { Icon } from '../components/Icon';
import { cx } from '../lib/cx';
import type { ItemsSaveStatus as SaveStatus } from '../lib/itemsDrafts';

export interface ItemsSaveStatusProps {
  id: string;
  /** What the last save of the field did. */
  status: SaveStatus | undefined;
  /** The field holds a typed value that was not sent yet. */
  dirty: boolean;
  className?: string;
}

/**
 * Says whether a field that saves by itself is saved: "Not saved yet" while
 * typing, then "Saving", then "Saved" or "Not saved". Empty for a field that
 * was not touched. Screen readers hear each change.
 */
export function ItemsSaveStatus({ id, status, dirty, className }: ItemsSaveStatusProps) {
  let state: 'saving' | 'failed' | 'dirty' | 'saved' | null = null;
  if (status === 'saving' || status === 'failed') {
    state = status;
  } else if (dirty) {
    state = 'dirty';
  } else if (status === 'saved') {
    state = 'saved';
  }

  return (
    <span id={id} role="status" className={cx('items-save-status', className)}>
      {state === null ? null : (
        <span key={state} className={cx('items-save-status-text', 'fade-in', `is-${state}`)}>
          {state === 'saved' ? <Icon name="check" size={14} strokeWidth={2.6} /> : null}
          {state === 'saving' ? 'Saving' : null}
          {state === 'failed' ? 'Not saved' : null}
          {state === 'dirty' ? 'Not saved yet' : null}
          {state === 'saved' ? 'Saved' : null}
        </span>
      )}
    </span>
  );
}
