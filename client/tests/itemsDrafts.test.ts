import assert from 'node:assert/strict';
import test from 'node:test';
import { createItemsDraftStore, createItemsQueue } from '../src/lib/itemsDrafts.ts';
import { KEY, manualSave, priceDrafts, settle } from './itemsDraftsHelpers.ts';

test('createItemsQueue runs tasks one at a time, in order', async () => {
  const enqueue = createItemsQueue();
  const log: string[] = [];
  let finishFirst = () => {};
  const first = enqueue(async () => {
    log.push('first starts');
    await new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    log.push('first ends');
    return 1;
  });
  const second = enqueue(async () => {
    log.push('second starts');
    return 2;
  });
  await settle();
  assert.deepEqual(log, ['first starts']);
  finishFirst();
  assert.deepEqual(await Promise.all([first, second]), [1, 2]);
  assert.deepEqual(log, ['first starts', 'first ends', 'second starts']);
});

test('createItemsQueue keeps going after a task throws', async () => {
  const enqueue = createItemsQueue();
  const failed = enqueue(async () => {
    throw new Error('boom');
  });
  const next = enqueue(async () => 'ok');
  await assert.rejects(failed, /boom/);
  assert.equal(await next, 'ok');
});

test('edit keeps the typed value and tells subscribers', () => {
  const { store, value, status } = priceDrafts();
  let changes = 0;
  const before = store.getSnapshot();
  const unsubscribe = store.subscribe(() => {
    changes += 1;
  });
  store.edit(KEY, 349);
  assert.equal(value(), 349);
  assert.equal(status(), undefined);
  assert.equal(changes, 1);
  assert.notEqual(store.getSnapshot(), before);
  unsubscribe();
  store.edit(KEY, 350);
  assert.equal(changes, 1);
});

test('the snapshot object is stable while nothing changes', () => {
  const { store } = priceDrafts();
  store.edit(KEY, 349);
  assert.equal(store.getSnapshot(), store.getSnapshot());
  const before = store.getSnapshot();
  store.discard(99);
  assert.equal(store.getSnapshot(), before);
});

test('commit saves a changed value, then drops the draft and marks it saved', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save, sent } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  assert.deepEqual(sent(), [349]);
  assert.equal(status(), 'saving');
  assert.equal(has(), true);
  calls[0].finish(true);
  assert.equal(await done, true);
  assert.equal(has(), false);
  assert.equal(status(), 'saved');
});

test('commit can save null, which clears a price', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save, sent } = manualSave<number | null>();
  store.edit(KEY, null);
  const done = store.commit(KEY, 349, null, save);
  await settle();
  assert.deepEqual(sent(), [null]);
  calls[0].finish(true);
  assert.equal(await done, true);
  assert.equal(has(), false);
  assert.equal(status(), 'saved');
});

test('commit does nothing when the value equals the saved one', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  assert.equal(await store.commit(KEY, 349, 349, save), true);
  assert.equal(calls.length, 0);
  assert.equal(has(), false);
  assert.equal(status(), undefined);
});

test('a commit with nothing to save keeps an earlier saved mark', async () => {
  const { store, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  calls[0].finish(true);
  await done;
  // The field blurs later with the same, now saved, value.
  assert.equal(await store.commit(KEY, 349, 349, save), true);
  assert.equal(calls.length, 1);
  assert.equal(status(), 'saved');
});

test('a failed save keeps the typed value and marks it failed', async () => {
  const { store, value, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  calls[0].finish(false);
  assert.equal(await done, false);
  assert.equal(value(), 349);
  assert.equal(status(), 'failed');
});

test('a save that throws counts as failed', async () => {
  const { store, value, status } = priceDrafts();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, () => Promise.reject(new Error('offline')));
  assert.equal(await done, false);
  assert.equal(value(), 349);
  assert.equal(status(), 'failed');
});

test('a failed value can be committed again', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const first = store.commit(KEY, null, 349, save);
  await settle();
  calls[0].finish(false);
  await first;
  const retry = store.commit(KEY, null, 349, save);
  await settle();
  assert.equal(calls.length, 2);
  calls[1].finish(true);
  assert.equal(await retry, true);
  assert.equal(has(), false);
  assert.equal(status(), 'saved');
});

test('going back to the saved value after a failure clears the failed mark', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const first = store.commit(KEY, null, 349, save);
  await settle();
  calls[0].finish(false);
  await first;
  assert.equal(await store.commit(KEY, null, null, save), true);
  assert.equal(calls.length, 1);
  assert.equal(has(), false);
  assert.equal(status(), undefined);
});

test('editing clears the saved mark', async () => {
  const { store, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  calls[0].finish(true);
  await done;
  assert.equal(status(), 'saved');
  store.edit(KEY, 350);
  assert.equal(status(), undefined);
});

test('commit stores the value it was given, so a tidied name replaces the raw text', async () => {
  const store = createItemsDraftStore<string>(createItemsQueue());
  const { calls, save } = manualSave<string>();
  store.edit(0, '  Oat   milk ');
  const done = store.commit(0, 'Milk', 'Oat milk', save);
  assert.equal(store.getSnapshot().values.get(0), 'Oat milk');
  await settle();
  calls[0].finish(true);
  assert.equal(await done, true);
  assert.equal(store.getSnapshot().values.has(0), false);
});

test('discard forgets the value and the status', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  calls[0].finish(false);
  await done;
  store.discard(KEY);
  assert.equal(has(), false);
  assert.equal(status(), undefined);
});
