import { useRef } from 'react';
import { ANYWHERE_LABEL } from '../../../shared/types.js';
import type { ListEntry } from '../../../shared/types.js';
import { cx } from '../lib/cx';
import type { ListGroup } from '../lib/listGroups';
import { formatCents } from '../lib/money';
import { storeToneClass } from '../lib/tone';
import { ListEntryRow } from './ListEntryRow';
import { useListRowMotion } from './ListRowMotion';

export interface ListGroupSectionProps {
  group: ListGroup;
  /** Id of the entry that was just added or moved, if any. */
  freshId: number | null;
  onToggle: (entry: ListEntry, checked: boolean) => void;
  onOpen: (entry: ListEntry) => void;
  onMove: (entry: ListEntry) => void;
}

/** One store's entries under a header in the store's tone: dot, name, open count and total. */
export function ListGroupSection({
  group,
  freshId,
  onToggle,
  onOpen,
  onMove,
}: ListGroupSectionProps) {
  const listRef = useRef<HTMLUListElement>(null);
  useListRowMotion(listRef);

  const titleId = `list-group-${group.key}-title`;
  const tone = storeToneClass(group.store);

  return (
    <section
      className="section list-group"
      aria-labelledby={titleId}
      data-testid={`list-group-${group.key}`}
    >
      <div className={cx('section-header', tone)}>
        <span className="tone-dot tone-dot-lg" aria-hidden="true" />
        <h2 id={titleId} className="section-title">
          {group.store ? group.store.name : ANYWHERE_LABEL}
        </h2>
        <span className="section-count" data-testid={`list-group-${group.key}-count`}>
          {group.openCount}
          <span className="sr-only"> to buy</span>
        </span>
        {group.pricedCount > 0 ? (
          <span className="section-aside" data-testid={`list-group-${group.key}-total`}>
            <span className="sr-only">Estimated total </span>
            {formatCents(group.totalCents)}
          </span>
        ) : null}
      </div>
      <ul ref={listRef} className={cx('card', 'list', 'list-group-rows', tone)}>
        {group.entries.map((entry) => (
          <ListEntryRow
            key={entry.id}
            entry={entry}
            fresh={entry.id === freshId}
            onToggle={onToggle}
            onOpen={onOpen}
            onMove={onMove}
          />
        ))}
      </ul>
    </section>
  );
}
