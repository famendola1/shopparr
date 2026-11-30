import { useCallback, useMemo, useRef, useState } from 'react';
import type { ListEntry } from '../../../shared/types.js';
import { updateListEntry } from '../api';
import { applyCheckedOverrides } from '../lib/listGroups';
import { useApp } from '../state';

export interface OptimisticChecks {
  /** The entries with the check marks the user sees, confirmed by the server or not. */
  entries: readonly ListEntry[];
  /** Shows the new state at once, then sends it. A failed request falls back to the server's state. */
  toggle: (entryId: number, checked: boolean) => void;
}

/**
 * Makes the list's checkboxes feel instant. A toggle is shown right away and
 * kept on top of the server state until its request settles.
 */
export function useOptimisticChecks(entries: readonly ListEntry[]): OptimisticChecks {
  const { mutate } = useApp();
  const [overrides, setOverrides] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  // The latest toggle of each entry. Only that one may clear the override.
  const latest = useRef(new Map<number, number>());
  // Tokens are never used twice, so a late answer to an old toggle cannot pass for a newer one.
  const lastToken = useRef(0);

  const toggle = useCallback(
    (entryId: number, checked: boolean) => {
      lastToken.current += 1;
      const token = lastToken.current;
      latest.current.set(entryId, token);
      setOverrides((prev) => new Map(prev).set(entryId, checked));
      void mutate(() => updateListEntry(entryId, { checked })).then(() => {
        if (latest.current.get(entryId) !== token) {
          return;
        }
        latest.current.delete(entryId);
        setOverrides((prev) => {
          const next = new Map(prev);
          next.delete(entryId);
          return next;
        });
      });
    },
    [mutate],
  );

  const shown = useMemo(() => applyCheckedOverrides(entries, overrides), [entries, overrides]);
  return { entries: shown, toggle };
}
