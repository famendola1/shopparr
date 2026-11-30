import assert from 'node:assert/strict';
import test from 'node:test';
import type { ListEntry, Store } from '../../shared/types.js';
import {
  applyCheckedOverrides,
  filterEntriesByStore,
  filterGroupsByStore,
  filterableStores,
  groupEntries,
  summarizeEntries,
  summaryLine,
} from '../src/lib/listGroups.ts';

const CREATED = '2026-01-01T00:00:00.000Z';

function store(id: number, name: string): Store {
  return { id, name, color: 'red', createdAt: CREATED };
}

function entry(id: number, fields: Partial<ListEntry> = {}): ListEntry {
  return {
    id,
    itemId: id,
    name: `Entry ${id}`,
    quantity: 1,
    note: '',
    priceCents: null,
    storeId: null,
    checked: false,
    createdAt: CREATED,
    ...fields,
  };
}

const ids = (entries: readonly ListEntry[]) => entries.map((item) => item.id);

test('groupEntries puts Anywhere first, then stores A to Z ignoring case', () => {
  const stores = [store(1, 'whole Foods'), store(2, 'Costco'), store(3, 'aldi')];
  const groups = groupEntries(
    [
      entry(1, { storeId: 1 }),
      entry(2, { storeId: 2 }),
      entry(3),
      entry(4, { storeId: 3 }),
      entry(5, { storeId: 2 }),
    ],
    stores,
  );
  assert.deepEqual(
    groups.map((group) => group.key),
    ['anywhere', 'store-3', 'store-2', 'store-1'],
  );
  assert.deepEqual(
    groups.map((group) => group.store?.name ?? null),
    [null, 'aldi', 'Costco', 'whole Foods'],
  );
  assert.deepEqual(ids(groups[2].entries), [2, 5]);
});

test('groupEntries leaves out Anywhere and stores that have no entries', () => {
  const stores = [store(1, 'Aldi'), store(2, 'Costco')];
  const groups = groupEntries([entry(1, { storeId: 2 })], stores);
  assert.deepEqual(
    groups.map((group) => group.key),
    ['store-2'],
  );
  assert.deepEqual(groupEntries([], stores), []);
});

test('groupEntries moves checked entries to the end and keeps list order in each part', () => {
  const [group] = groupEntries(
    [
      entry(1, { checked: true }),
      entry(2),
      entry(3, { checked: true }),
      entry(4),
    ],
    [],
  );
  assert.deepEqual(ids(group.entries), [2, 4, 1, 3]);
  assert.equal(group.openCount, 2);
  assert.equal(group.checkedCount, 2);
});

test('group totals multiply price by quantity and skip checked and unpriced entries', () => {
  const [group] = groupEntries(
    [
      entry(1, { storeId: 1, priceCents: 399, quantity: 2 }),
      entry(2, { storeId: 1, priceCents: 250, quantity: 1.5 }),
      entry(3, { storeId: 1, priceCents: 1000, checked: true }),
      entry(4, { storeId: 1 }),
    ],
    [store(1, 'Costco')],
  );
  assert.equal(group.totalCents, 798 + 375);
  assert.equal(group.pricedCount, 2);
  assert.equal(group.openCount, 3);
});

test('a group with no priced entries to buy has nothing to total', () => {
  const [group] = groupEntries([entry(1), entry(2, { priceCents: 500, checked: true })], []);
  assert.equal(group.totalCents, 0);
  assert.equal(group.pricedCount, 0);
});

test('an entry whose store is gone from the state falls back to Anywhere', () => {
  const groups = groupEntries(
    [entry(1, { storeId: 9, priceCents: 200 }), entry(2), entry(3, { storeId: 1 })],
    [store(1, 'Costco')],
  );
  assert.deepEqual(
    groups.map((group) => group.key),
    ['anywhere', 'store-1'],
  );
  assert.deepEqual(ids(groups[0].entries), [1, 2]);
  assert.equal(groups[0].store, null);
  assert.equal(groups[0].totalCents, 200);
});

test('summarizeEntries counts the whole list', () => {
  assert.deepEqual(
    summarizeEntries([
      entry(1, { priceCents: 349, quantity: 2 }),
      entry(2, { storeId: 4 }),
      entry(3, { priceCents: 999, checked: true }),
    ]),
    { openCount: 2, checkedCount: 1, totalCents: 698, pricedCount: 1 },
  );
  assert.deepEqual(summarizeEntries([]), {
    openCount: 0,
    checkedCount: 0,
    totalCents: 0,
    pricedCount: 0,
  });
});

test('summaryLine words the line under the page title', () => {
  const base = { openCount: 0, checkedCount: 0, totalCents: 0, pricedCount: 0 };
  assert.equal(summaryLine(base), null);
  assert.equal(summaryLine({ ...base, checkedCount: 3 }), 'Everything is checked off');
  assert.equal(summaryLine({ ...base, openCount: 6, checkedCount: 1 }), '6 to buy');
  assert.equal(
    summaryLine({ ...base, openCount: 6, totalCents: 4210, pricedCount: 2 }),
    '6 to buy · about $42.10',
  );
});

test('applyCheckedOverrides shows pending check marks without touching the input', () => {
  const entries = [entry(1), entry(2, { checked: true }), entry(3)];
  const shown = applyCheckedOverrides(
    entries,
    new Map([
      [1, true],
      [2, false],
      [8, true],
    ]),
  );
  assert.deepEqual(
    shown.map((item) => item.checked),
    [true, false, false],
  );
  assert.equal(entries[0].checked, false);
  assert.equal(shown[2], entries[2]);
});

test('applyCheckedOverrides returns the same array when nothing differs', () => {
  const entries = [entry(1), entry(2, { checked: true })];
  assert.equal(applyCheckedOverrides(entries, new Map()), entries);
  assert.equal(applyCheckedOverrides(entries, new Map([[2, true]])), entries);
});

test('filterableStores returns real stores in group order without Anywhere', () => {
  const stores = [store(1, 'Whole Foods'), store(2, 'Costco')];
  const groups = groupEntries(
    [entry(1), entry(2, { storeId: 1 }), entry(3, { storeId: 2 })],
    stores,
  );
  assert.deepEqual(
    filterableStores(groups).map((s) => s.name),
    ['Costco', 'Whole Foods'],
  );
});

test('filterGroupsByStore keeps Anywhere plus the chosen store', () => {
  const stores = [store(1, 'Costco'), store(2, 'Target')];
  const groups = groupEntries(
    [entry(1), entry(2, { storeId: 1 }), entry(3, { storeId: 2 })],
    stores,
  );
  assert.equal(filterGroupsByStore(groups, null), groups);
  assert.deepEqual(
    filterGroupsByStore(groups, 2).map((g) => g.key),
    ['anywhere', 'store-2'],
  );
  assert.deepEqual(
    filterGroupsByStore(groups, 99).map((g) => g.key),
    ['anywhere'],
  );
});

test('filterEntriesByStore keeps Anywhere plus the chosen store', () => {
  const entries = [entry(1), entry(2, { storeId: 1 }), entry(3, { storeId: 2 })];
  assert.equal(filterEntriesByStore(entries, null), entries);
  assert.deepEqual(ids(filterEntriesByStore(entries, 1)), [1, 2]);
});
