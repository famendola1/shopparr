/** One check-off tap waiting to be sent when the connection returns. */
export interface QueuedCheck {
  entryId: number;
  checked: boolean;
  queuedAt: number;
}

export const OFFLINE_CHECKS_KEY = 'shopparr.offlineChecks.v1';

type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'setItem' | 'removeItem'>;

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Reads queued check-offs from storage. Ignores corrupt data or blocked storage. */
export function loadQueuedChecks(storage: StorageReader | null = defaultStorage()): QueuedCheck[] {
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(OFFLINE_CHECKS_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set<number>();
    const valid: QueuedCheck[] = [];
    for (const item of parsed) {
      if (
        item !== null &&
        typeof item === 'object' &&
        typeof (item as QueuedCheck).entryId === 'number' &&
        Number.isSafeInteger((item as QueuedCheck).entryId) &&
        (item as QueuedCheck).entryId > 0 &&
        typeof (item as QueuedCheck).checked === 'boolean' &&
        typeof (item as QueuedCheck).queuedAt === 'number'
      ) {
        const entry = item as QueuedCheck;
        if (!seen.has(entry.entryId)) {
          seen.add(entry.entryId);
          valid.push({ entryId: entry.entryId, checked: entry.checked, queuedAt: entry.queuedAt });
        }
      }
    }
    return valid;
  } catch {
    return [];
  }
}

/** Saves the queue to storage, removing the key when empty. */
export function saveQueuedChecks(
  queue: readonly QueuedCheck[],
  storage: StorageWriter | null = defaultStorage(),
): void {
  if (!storage) {
    return;
  }
  try {
    if (queue.length === 0) {
      storage.removeItem(OFFLINE_CHECKS_KEY);
    } else {
      storage.setItem(OFFLINE_CHECKS_KEY, JSON.stringify(queue));
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * Adds or replaces the pending check-off for `entryId`. Coalescing keeps only
 * the user's latest tap per entry.
 */
export function enqueueCheck(
  queue: readonly QueuedCheck[],
  entryId: number,
  checked: boolean,
  now = Date.now(),
): QueuedCheck[] {
  const next = queue.filter((item) => item.entryId !== entryId);
  next.push({ entryId, checked, queuedAt: now });
  return next;
}

/** Removes `entryId` from the queue. Returns the same array when absent. */
export function dequeueCheck(
  queue: readonly QueuedCheck[],
  entryId: number,
): readonly QueuedCheck[] {
  if (!queue.some((item) => item.entryId === entryId)) {
    return queue;
  }
  return queue.filter((item) => item.entryId !== entryId);
}

/** Drops queued entries whose id is no longer on the list. */
export function pruneQueuedChecks(
  queue: readonly QueuedCheck[],
  validEntryIds: ReadonlySet<number>,
): readonly QueuedCheck[] {
  if (queue.every((item) => validEntryIds.has(item.entryId))) {
    return queue;
  }
  return queue.filter((item) => validEntryIds.has(item.entryId));
}

/** Converts the queue into a map for `applyCheckedOverrides`. */
export function queuedChecksMap(queue: readonly QueuedCheck[]): Map<number, boolean> {
  return new Map(queue.map((item) => [item.entryId, item.checked]));
}
