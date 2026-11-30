import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countNoun,
  countStoreUsage,
  describeAnywhereUsage,
  describeStoreDeletion,
  describeStoreUsage,
  usageOf,
} from '../src/lib/storesUsage.ts';

const item = (...storeIds: number[]) => ({
  stores: storeIds.map((storeId, index) => ({ storeId, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: index === 0 })),
});
const entry = (storeId: number | null) => ({ storeId });

test('countStoreUsage counts associated items and list entries per store', () => {
  const index = countStoreUsage(
    [item(1, 2), item(1), item(), item(3)],
    [entry(1), entry(1), entry(2), entry(null)],
  );
  assert.deepEqual(usageOf(index, 1), { itemCount: 2, entryCount: 2 });
  assert.deepEqual(usageOf(index, 2), { itemCount: 1, entryCount: 1 });
  assert.deepEqual(usageOf(index, 3), { itemCount: 1, entryCount: 0 });
  assert.equal(index.anywhereEntryCount, 1);
});

test('countStoreUsage counts entries whose catalog item is gone', () => {
  const index = countStoreUsage([], [entry(7), entry(7)]);
  assert.deepEqual(usageOf(index, 7), { itemCount: 0, entryCount: 2 });
});

test('countStoreUsage handles empty collections', () => {
  const index = countStoreUsage([], []);
  assert.equal(index.byStore.size, 0);
  assert.equal(index.anywhereEntryCount, 0);
});

test('usageOf returns zeros for an unused store and for no store', () => {
  const index = countStoreUsage([item(1)], [entry(null)]);
  assert.deepEqual(usageOf(index, 99), { itemCount: 0, entryCount: 0 });
  assert.deepEqual(usageOf(index, null), { itemCount: 0, entryCount: 0 });
  assert.deepEqual(usageOf(index, undefined), { itemCount: 0, entryCount: 0 });
});

test('countNoun picks the singular only for one', () => {
  assert.equal(countNoun(0, 'store'), '0 stores');
  assert.equal(countNoun(1, 'store'), '1 store');
  assert.equal(countNoun(5, 'store'), '5 stores');
  assert.equal(countNoun(1, 'list entry', 'list entries'), '1 list entry');
  assert.equal(countNoun(2, 'list entry', 'list entries'), '2 list entries');
});

test('describeStoreUsage words zero, one and many', () => {
  assert.equal(describeStoreUsage({ itemCount: 12, entryCount: 3 }), '12 items · 3 on the list');
  assert.equal(describeStoreUsage({ itemCount: 1, entryCount: 1 }), '1 item · 1 on the list');
  assert.equal(describeStoreUsage({ itemCount: 4, entryCount: 0 }), '4 items · none on the list');
  assert.equal(describeStoreUsage({ itemCount: 0, entryCount: 2 }), 'No items · 2 on the list');
  assert.equal(describeStoreUsage({ itemCount: 0, entryCount: 0 }), 'No items yet');
});

test('describeAnywhereUsage words zero and more', () => {
  assert.equal(describeAnywhereUsage(0), 'Nothing on the list');
  assert.equal(describeAnywhereUsage(1), '1 on the list');
  assert.equal(describeAnywhereUsage(8), '8 on the list');
});

test('describeStoreDeletion states both consequences with the real counts', () => {
  assert.deepEqual(describeStoreDeletion({ itemCount: 12, entryCount: 3 }), [
    { key: 'items', emphasis: '12 items', text: 'will lose this store and any prices saved for it.' },
    {
      key: 'entries',
      emphasis: '3 list entries',
      text: 'will move to Anywhere and keep their prices.',
    },
  ]);
});

test('describeStoreDeletion uses the singular for one item and one entry', () => {
  assert.deepEqual(describeStoreDeletion({ itemCount: 1, entryCount: 1 }), [
    { key: 'items', emphasis: '1 item', text: 'will lose this store and any price saved for it.' },
    { key: 'entries', emphasis: '1 list entry', text: 'will move to Anywhere and keep its price.' },
  ]);
});

test('describeStoreDeletion says so when one side is not affected', () => {
  assert.deepEqual(describeStoreDeletion({ itemCount: 0, entryCount: 2 })[0], {
    key: 'items',
    emphasis: '',
    text: 'No items use this store.',
  });
  assert.deepEqual(describeStoreDeletion({ itemCount: 2, entryCount: 0 })[1], {
    key: 'entries',
    emphasis: '',
    text: 'Nothing on your list is at this store.',
  });
});

test('describeStoreDeletion uses one line when nothing is affected', () => {
  const lines = describeStoreDeletion({ itemCount: 0, entryCount: 0 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].key, 'unused');
  assert.equal(lines[0].emphasis, '');
  assert.match(lines[0].text, /nothing else changes/);
});
