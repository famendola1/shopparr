import { useLayoutEffect, useRef, type RefObject } from 'react';

const DURATION_MS = 260;
/** Same curve as `--ease-out`. */
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Slides the rows of one list to their new places when they reorder, for
 * example when an entry is checked and drops to the end of its group. Rows
 * are the list's children that carry `data-row-id`. The list must be
 * positioned, so `offsetTop` is measured from it.
 */
export function useListRowMotion(listRef: RefObject<HTMLElement | null>): void {
  const tops = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const previous = tops.current;
    const next = new Map<string, number>();
    const animate =
      previous.size > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (const row of list.children) {
      const id = row instanceof HTMLElement ? row.dataset.rowId : undefined;
      if (!(row instanceof HTMLElement) || id === undefined) {
        continue;
      }
      const top = row.offsetTop;
      next.set(id, top);
      const before = previous.get(id);
      if (animate && before !== undefined && before !== top) {
        row.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: DURATION_MS,
          easing: EASING,
        });
      }
    }
    tops.current = next;
  });
}
