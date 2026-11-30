import { useEffect, useRef } from 'react';
import type { ListEntry } from '../../../shared/types.js';
import { IconButton } from '../components/Button';
import { Checkbox } from '../components/Checkbox';
import { cx } from '../lib/cx';
import { entryLineTotalCents, entryMetaText } from '../lib/listEntry';
import { formatCents } from '../lib/money';

export interface ListEntryRowProps {
  entry: ListEntry;
  /** True for the row that was just added or moved: it settles in and scrolls into view. */
  fresh: boolean;
  onToggle: (entry: ListEntry, checked: boolean) => void;
  /** The row itself was tapped. */
  onOpen: (entry: ListEntry) => void;
  /** The quick move button was tapped. */
  onMove: (entry: ListEntry) => void;
}

/** One line of the list: checkbox, name with quantity and price, and the quick move button. */
export function ListEntryRow({ entry, fresh, onToggle, onOpen, onMove }: ListEntryRowProps) {
  const rowRef = useRef<HTMLLIElement>(null);
  const meta = entryMetaText(entry);
  const totalCents = entryLineTotalCents(entry);

  useEffect(() => {
    if (!fresh) {
      return;
    }
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rowRef.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  }, [fresh]);

  return (
    <li
      ref={rowRef}
      className={cx('row', 'list-row', entry.checked && 'is-checked', fresh && 'settle')}
      data-row-id={entry.id}
      data-testid={`list-entry-${entry.id}`}
    >
      <Checkbox
        id={`list-entry-${entry.id}-check`}
        checked={entry.checked}
        onChange={(checked) => onToggle(entry, checked)}
        label={`Mark ${entry.name} as bought`}
      />
      <button
        type="button"
        id={`list-entry-${entry.id}-open`}
        className="row-hit list-row-hit"
        aria-haspopup="dialog"
        onClick={() => onOpen(entry)}
      >
        <span className="row-main">
          <span className="row-title">{entry.name}</span>
          {meta ? <span className="row-meta num">{meta}</span> : null}
        </span>
        {totalCents !== null ? (
          <span className="row-trailing num">{formatCents(totalCents)}</span>
        ) : null}
      </button>
      <IconButton
        id={`list-entry-${entry.id}-move`}
        icon="move"
        label={`Move ${entry.name} to another store`}
        aria-haspopup="dialog"
        onClick={() => onMove(entry)}
      />
    </li>
  );
}
