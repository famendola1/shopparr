/**
 * Drafts for fields that save by themselves (on Enter, on blur, on close)
 * instead of through one Save button. Plain TypeScript with no React, so the
 * rules can be tested: a field never saves the same value twice, requests go
 * out one at a time, and text typed while a save runs is never thrown away.
 */

/** What the last save of a field did. A field with no status was not saved since it was last edited. */
export type ItemsSaveStatus = 'saving' | 'saved' | 'failed';

export interface ItemsDraftSnapshot<V> {
  /** Typed values that are not saved yet, by field key. */
  readonly values: ReadonlyMap<number, V>;
  readonly statuses: ReadonlyMap<number, ItemsSaveStatus>;
}

/** Adds a task to a queue and resolves with its result. */
export type ItemsEnqueue = <T>(task: () => Promise<T>) => Promise<T>;

/** A queue that runs async tasks one at a time, in the order they were added. */
export function createItemsQueue(): ItemsEnqueue {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task);
    tail = run.catch(() => undefined);
    return run;
  };
}

export interface ItemsDraftStore<V> {
  /** For `useSyncExternalStore`. */
  subscribe: (listener: () => void) => () => void;
  /** For `useSyncExternalStore`. A new object after every change. */
  getSnapshot: () => ItemsDraftSnapshot<V>;
  /** The user typed `value` into the field. */
  edit: (key: number, value: V) => void;
  /** Forgets the typed value and the status, so the field shows the saved value again. */
  discard: (key: number) => void;
  /**
   * The field now holds `value`. Calls `save` unless that equals `saved`, the
   * value the server has, or the same value is already on its way. Resolves
   * to false when the save failed; the typed value then stays in the field
   * with the status `failed`.
   */
  commit: (
    key: number,
    saved: V,
    value: V,
    save: (value: V) => Promise<boolean>,
  ) => Promise<boolean>;
}

/** Drafts and save statuses for a set of fields, keyed by number. Saves run through `enqueue`. */
export function createItemsDraftStore<V>(enqueue: ItemsEnqueue): ItemsDraftStore<V> {
  const values = new Map<number, V>();
  const statuses = new Map<number, ItemsSaveStatus>();
  const inFlight = new Map<number, { value: V; done: Promise<boolean> }>();
  const listeners = new Set<() => void>();
  let snapshot: ItemsDraftSnapshot<V> = { values: new Map(), statuses: new Map() };

  const publish = () => {
    snapshot = { values: new Map(values), statuses: new Map(statuses) };
    for (const listener of listeners) {
      listener();
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getSnapshot: () => snapshot,

    edit(key, value) {
      values.set(key, value);
      statuses.delete(key);
      publish();
    },

    discard(key) {
      const hadValue = values.delete(key);
      const hadStatus = statuses.delete(key);
      if (hadValue || hadStatus) {
        publish();
      }
    },

    commit(key, saved, value, save) {
      const pending = inFlight.get(key);
      if (pending && Object.is(pending.value, value)) {
        return pending.done;
      }
      if (!pending && Object.is(saved, value)) {
        // Nothing to save: the field is back at the saved value.
        const failed = statuses.get(key) === 'failed';
        if (values.has(key) || failed) {
          values.delete(key);
          if (failed) {
            statuses.delete(key);
          }
          publish();
        }
        return Promise.resolve(true);
      }

      values.set(key, value);
      const done: Promise<boolean> = enqueue(async () => {
        statuses.set(key, 'saving');
        publish();
        const ok = await save(value).catch(() => false);
        if (inFlight.get(key)?.done === done) {
          inFlight.delete(key);
        }
        if (values.has(key) && Object.is(values.get(key), value)) {
          if (ok) {
            values.delete(key);
          }
          statuses.set(key, ok ? 'saved' : 'failed');
        } else {
          // The field was edited or discarded while this ran, so the result
          // no longer describes what it shows.
          statuses.delete(key);
        }
        publish();
        return ok;
      });
      inFlight.set(key, { value, done });
      publish();
      return done;
    },
  };
}
