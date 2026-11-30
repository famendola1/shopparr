import assert from 'node:assert/strict';
import test from 'node:test';
import { createItemsDraftStore, createItemsQueue } from '../src/lib/itemsDrafts.ts';
import { KEY, manualSave, priceDrafts, settle } from './itemsDraftsHelpers.ts';

// What the draft store does when the user keeps going while a save is running.

test('committing the same value twice sends one request', async () => {
  const { store } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const onEnter = store.commit(KEY, null, 349, save);
  const onBlur = store.commit(KEY, null, 349, save);
  assert.equal(onEnter, onBlur);
  await settle();
  assert.equal(calls.length, 1);
  calls[0].finish(true);
  assert.equal(await onBlur, true);
});

test('text typed while a save runs is kept and not marked saved', async () => {
  const { store, value, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  store.edit(KEY, 399);
  calls[0].finish(true);
  assert.equal(await done, true);
  assert.equal(value(), 399);
  assert.equal(status(), undefined);
});

test('a newer value committed while a save runs is sent after it', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save, sent } = manualSave<number | null>();
  store.edit(KEY, 349);
  const first = store.commit(KEY, null, 349, save);
  await settle();
  store.edit(KEY, 399);
  // The caller still sees null as the saved value: the first save is not back yet.
  const second = store.commit(KEY, null, 399, save);
  await settle();
  assert.equal(calls.length, 1);
  calls[0].finish(true);
  await first;
  await settle();
  assert.deepEqual(sent(), [349, 399]);
  calls[1].finish(true);
  assert.equal(await second, true);
  assert.equal(has(), false);
  assert.equal(status(), 'saved');
});

test('going back to the old value while a save runs sends that value too', async () => {
  const { store, has } = priceDrafts();
  const { calls, save, sent } = manualSave<number | null>();
  store.edit(KEY, 349);
  const first = store.commit(KEY, null, 349, save);
  await settle();
  store.edit(KEY, null);
  const second = store.commit(KEY, null, null, save);
  calls[0].finish(true);
  await first;
  await settle();
  assert.deepEqual(sent(), [349, null]);
  calls[1].finish(true);
  assert.equal(await second, true);
  assert.equal(has(), false);
});

test('a field discarded while its save runs ends with no draft and no status', async () => {
  const { store, has, status } = priceDrafts();
  const { calls, save } = manualSave<number | null>();
  store.edit(KEY, 349);
  const done = store.commit(KEY, null, 349, save);
  await settle();
  store.discard(KEY);
  calls[0].finish(false);
  assert.equal(await done, false);
  assert.equal(has(), false);
  assert.equal(status(), undefined);
});

test('fields are independent and share the queue', async () => {
  const store = createItemsDraftStore<number | null>(createItemsQueue());
  const { calls, save, sent } = manualSave<number | null>();
  store.edit(1, 100);
  store.edit(2, 200);
  const first = store.commit(1, null, 100, save);
  const second = store.commit(2, null, 200, save);
  await settle();
  assert.deepEqual(sent(), [100]);
  assert.equal(store.getSnapshot().statuses.get(1), 'saving');
  assert.equal(store.getSnapshot().statuses.get(2), undefined);
  calls[0].finish(true);
  await first;
  await settle();
  assert.deepEqual(sent(), [100, 200]);
  calls[1].finish(false);
  assert.equal(await second, false);
  assert.equal(store.getSnapshot().statuses.get(1), 'saved');
  assert.equal(store.getSnapshot().statuses.get(2), 'failed');
  assert.equal(store.getSnapshot().values.get(2), 200);
});

test('two stores on one queue never run their saves at the same time', async () => {
  const enqueue = createItemsQueue();
  const names = createItemsDraftStore<string>(enqueue);
  const prices = createItemsDraftStore<number | null>(enqueue);
  const nameSave = manualSave<string>();
  const priceSave = manualSave<number | null>();
  names.edit(0, 'Oat milk');
  prices.edit(KEY, 349);
  const renamed = names.commit(0, 'Milk', 'Oat milk', nameSave.save);
  const priced = prices.commit(KEY, null, 349, priceSave.save);
  await settle();
  assert.deepEqual(nameSave.sent(), ['Oat milk']);
  assert.deepEqual(priceSave.sent(), []);
  nameSave.calls[0].finish(true);
  await renamed;
  await settle();
  assert.deepEqual(priceSave.sent(), [349]);
  priceSave.calls[0].finish(true);
  assert.equal(await priced, true);
});
