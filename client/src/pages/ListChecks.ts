import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ListEntry } from '../../../shared/types.js';
import { ApiRequestError, errorMessage, updateListEntry } from '../api';
import { applyCheckedOverrides } from '../lib/listGroups';
import {
  dequeueCheck,
  enqueueCheck,
  loadQueuedChecks,
  pruneQueuedChecks,
  queuedChecksMap,
  saveQueuedChecks,
  type QueuedCheck,
} from '../lib/offlineQueue';
import { useApp } from '../state';

export interface OptimisticChecks {
  /** The entries with the check marks the user sees, confirmed by the server or queued offline. */
  entries: readonly ListEntry[];
  /** Shows the new state at once, sends it, and queues it locally if the network is down. */
  toggle: (entryId: number, checked: boolean) => void;
  /** How many check-offs are waiting for a connection. */
  queuedCount: number;
  /** True when the browser reports no network connection. */
  offline: boolean;
  /** True while queued check-offs are being flushed to the server. */
  syncing: boolean;
  /** Manually retry sending queued check-offs. */
  flush: () => void;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isNetworkFailure(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 0;
}

/**
 * Makes the list's checkboxes feel instant and resilient to spotty store
 * reception. A toggle shows at once; if the server cannot be reached, it is
 * saved in `localStorage` and flushed automatically when the connection returns.
 */
export function useOptimisticChecks(entries: readonly ListEntry[]): OptimisticChecks {
  const { mutate, toast } = useApp();
  const [overrides, setOverrides] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  const [queued, setQueued] = useState<readonly QueuedCheck[]>(() => loadQueuedChecks());
  const [offline, setOffline] = useState<boolean>(isBrowserOffline);
  const [syncing, setSyncing] = useState(false);

  // The latest toggle of each entry. Only that one may clear its transient override.
  const latest = useRef(new Map<number, number>());
  // Tokens are never used twice, so a late answer to an old toggle cannot pass for a newer one.
  const lastToken = useRef(0);
  const queuedRef = useRef(queued);
  const flushingRef = useRef(false);

  const updateQueue = useCallback((updater: (prev: readonly QueuedCheck[]) => readonly QueuedCheck[]) => {
    setQueued((prev) => {
      const next = updater(prev);
      queuedRef.current = next;
      saveQueuedChecks(next);
      return next;
    });
  }, []);

  // Drop queued check-offs for entries that no longer exist on the server.
  useEffect(() => {
    if (queuedRef.current.length === 0) {
      return;
    }
    const ids = new Set(entries.map((entry) => entry.id));
    updateQueue((prev) => pruneQueuedChecks(prev, ids));
  }, [entries, updateQueue]);

  const flush = useCallback(() => {
    if (flushingRef.current || queuedRef.current.length === 0 || isBrowserOffline()) {
      return;
    }
    flushingRef.current = true;
    setSyncing(true);

    void (async () => {
      let synced = 0;
      let hitNetworkError = false;
      try {
        while (queuedRef.current.length > 0) {
          const item = queuedRef.current[0];
          let failedError: unknown = null;
          const res = await mutate(() => updateListEntry(item.entryId, { checked: item.checked }), {
            silent: true,
            onError: (err) => {
              failedError = err;
            },
          });

          if (res !== null) {
            synced += 1;
            updateQueue((prev) =>
              prev.filter((q) => !(q.entryId === item.entryId && q.checked === item.checked)),
            );
            continue;
          }

          if (isNetworkFailure(failedError)) {
            hitNetworkError = true;
            break;
          }

          // Entry was deleted (404) or rejected (400): drop it so it does not block the queue.
          updateQueue((prev) => dequeueCheck(prev, item.entryId));
          if (!(failedError instanceof ApiRequestError && failedError.status === 404)) {
            toast(errorMessage(failedError), { kind: 'error' });
          }
        }
      } finally {
        flushingRef.current = false;
        setSyncing(false);
        if (synced > 0 && !hitNetworkError && queuedRef.current.length === 0) {
          toast(`Synced ${synced} ${synced === 1 ? 'check-off' : 'check-offs'}`, {
            kind: 'success',
          });
        }
      }
    })();
  }, [mutate, toast, updateQueue]);

  useEffect(() => {
    const onOnline = () => {
      setOffline(false);
      flush();
    };
    const onOffline = () => {
      setOffline(true);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        flush();
      }
    };
    const onReconnected = () => {
      setOffline(false);
      flush();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('shopparr:reconnected', onReconnected);

    // Flush any check-offs left over from an earlier offline session.
    flush();

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('shopparr:reconnected', onReconnected);
    };
  }, [flush]);

  const toggle = useCallback(
    (entryId: number, checked: boolean) => {
      lastToken.current += 1;
      const token = lastToken.current;
      latest.current.set(entryId, token);

      if (isBrowserOffline()) {
        updateQueue((prev) => enqueueCheck(prev, entryId, checked));
        return;
      }

      setOverrides((prev) => new Map(prev).set(entryId, checked));
      let failedError: unknown = null;
      void mutate(() => updateListEntry(entryId, { checked }), {
        silent: true,
        onError: (err) => {
          failedError = err;
        },
      }).then((response) => {
        if (latest.current.get(entryId) !== token) {
          return;
        }
        latest.current.delete(entryId);
        setOverrides((prev) => {
          const next = new Map(prev);
          next.delete(entryId);
          return next;
        });

        if (response !== null) {
          updateQueue((prev) => dequeueCheck(prev, entryId));
          return;
        }

        if (isNetworkFailure(failedError)) {
          updateQueue((prev) => enqueueCheck(prev, entryId, checked));
        } else {
          updateQueue((prev) => dequeueCheck(prev, entryId));
          toast(errorMessage(failedError), { kind: 'error' });
        }
      });
    },
    [mutate, toast, updateQueue],
  );

  const combinedOverrides = useMemo(() => {
    if (queued.length === 0) {
      return overrides;
    }
    const merged = queuedChecksMap(queued);
    for (const [id, checked] of overrides) {
      merged.set(id, checked);
    }
    return merged;
  }, [queued, overrides]);

  const shown = useMemo(
    () => applyCheckedOverrides(entries, combinedOverrides),
    [entries, combinedOverrides],
  );

  return {
    entries: shown,
    toggle,
    queuedCount: queued.length,
    offline,
    syncing,
    flush,
  };
}
