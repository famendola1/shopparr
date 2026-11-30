import { createItemsDraftStore, createItemsQueue } from '../src/lib/itemsDrafts.ts';

/** Shared by the `itemsDrafts*.test.ts` files. Not a test file itself. */

/** Field key the price tests use. */
export const KEY = 7;

/** A save function whose requests the test finishes by hand. */
export function manualSave<V>() {
  const calls: { value: V; finish: (ok: boolean) => void }[] = [];
  const save = (value: V) =>
    new Promise<boolean>((resolve) => {
      calls.push({ value, finish: resolve });
    });
  const sent = () => calls.map((call) => call.value);
  return { calls, save, sent };
}

/** Lets queued promise callbacks run. */
export const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A price draft store on its own queue, with readers for the `KEY` field. */
export function priceDrafts() {
  const store = createItemsDraftStore<number | null>(createItemsQueue());
  const value = () => store.getSnapshot().values.get(KEY);
  const has = () => store.getSnapshot().values.has(KEY);
  const status = () => store.getSnapshot().statuses.get(KEY);
  return { store, value, has, status };
}
