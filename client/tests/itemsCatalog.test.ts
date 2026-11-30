import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogItem, Store } from '../../shared/types.js';
import {
  filterItems,
  groupItemsByLetter,
  itemLetter,
  itemsCountLabel,
  itemsNameError,
} from '../src/lib/itemsCatalog.ts';

const CREATED = '2026-01-01T00:00:00.000Z';

function store(id: number, name: string): Store {
  return { id, name, color: 'red', createdAt: CREATED };
}

function item(id: number, name: string, storeIds: number[] = []): CatalogItem {
  return {
    id,
    name,
    stores: storeIds.map((storeId, index) => ({ storeId, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: index === 0 })),
    createdAt: CREATED,
  };
}

const names = (items: readonly CatalogItem[]) => items.map((entry) => entry.name);

const STORES = [store(1, 'Costco'), store(2, "Trader Joe's"), store(3, 'Farmers market')];
const ITEMS = [
  item(1, 'Almond milk', [1]),
  item(2, 'Bananas', [2, 1]),
  item(3, 'Crème fraîche', [3]),
  item(4, 'Oat milk', [2]),
  item(5, 'Zucchini'),
];

test('itemLetter uses the first letter, uppercase', () => {
  assert.equal(itemLetter('milk'), 'M');
  assert.equal(itemLetter('  oat milk'), 'O');
  assert.equal(itemLetter('Zucchini'), 'Z');
});

test('itemLetter drops the accent so accented names join the plain letter', () => {
  assert.equal(itemLetter('Éclairs'), 'E');
  assert.equal(itemLetter('ñoquis'), 'N');
});

test('itemLetter keeps letters outside A to Z and uses # for the rest', () => {
  assert.equal(itemLetter('Ωmega 3'), 'Ω');
  assert.equal(itemLetter('7 Up'), '#');
  assert.equal(itemLetter('"Quoted"'), '#');
  assert.equal(itemLetter(''), '#');
});

test('filterItems returns everything, in order, for an empty query', () => {
  assert.deepEqual(filterItems(ITEMS, STORES, ''), ITEMS);
  assert.deepEqual(filterItems(ITEMS, STORES, '   '), ITEMS);
  assert.notEqual(filterItems(ITEMS, STORES, ''), ITEMS);
});

test('filterItems matches the item name, ignoring case and extra spaces', () => {
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'MILK')), ['Almond milk', 'Oat milk']);
  assert.deepEqual(names(filterItems(ITEMS, STORES, '  oat   milk ')), ['Oat milk']);
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'nan')), ['Bananas']);
});

test('filterItems matches the name of a store the item is sold at', () => {
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'costco')), ['Almond milk', 'Bananas']);
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'trader joe')), ['Bananas', 'Oat milk']);
});

test('filterItems needs every word, in the item name or a store name', () => {
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'costco milk')), ['Almond milk']);
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'milk costco')), ['Almond milk']);
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'costco zucchini')), []);
});

test('filterItems ignores accents on both sides', () => {
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'creme')), ['Crème fraîche']);
  assert.deepEqual(names(filterItems(ITEMS, STORES, 'FRAÎCHE')), ['Crème fraîche']);
});

test('filterItems skips associations whose store is unknown', () => {
  const orphan = [item(9, 'Rice', [42])];
  assert.deepEqual(filterItems(orphan, STORES, 'costco'), []);
  assert.deepEqual(names(filterItems(orphan, STORES, 'rice')), ['Rice']);
});

test('groupItemsByLetter keeps the given order of groups and of items', () => {
  const groups = groupItemsByLetter([
    item(1, 'apples'),
    item(2, 'Avocado'),
    item(3, 'Bread'),
    item(4, 'Zucchini'),
  ]);
  assert.deepEqual(
    groups.map((group) => [group.letter, names(group.items)]),
    [
      ['A', ['apples', 'Avocado']],
      ['B', ['Bread']],
      ['Z', ['Zucchini']],
    ],
  );
});

test('groupItemsByLetter puts every name without a leading letter under one # group', () => {
  const groups = groupItemsByLetter([
    item(1, '2% milk'),
    item(2, '7 Up'),
    item(3, 'Eggs'),
    item(4, '_Misc'),
  ]);
  assert.deepEqual(
    groups.map((group) => [group.letter, names(group.items)]),
    [
      ['#', ['2% milk', '7 Up', '_Misc']],
      ['E', ['Eggs']],
    ],
  );
});

test('groupItemsByLetter merges an accented name into its letter even when it sorts later', () => {
  const groups = groupItemsByLetter([item(1, 'Eggs'), item(2, 'Flour'), item(3, 'Éclairs')]);
  assert.deepEqual(
    groups.map((group) => [group.letter, names(group.items)]),
    [
      ['E', ['Eggs', 'Éclairs']],
      ['F', ['Flour']],
    ],
  );
});

test('groupItemsByLetter returns no groups for no items', () => {
  assert.deepEqual(groupItemsByLetter([]), []);
});

test('itemsCountLabel counts items and shows how many a search left', () => {
  assert.equal(itemsCountLabel(42), '42 items');
  assert.equal(itemsCountLabel(1), '1 item');
  assert.equal(itemsCountLabel(0), '0 items');
  assert.equal(itemsCountLabel(42, 3), '3 of 42 items');
  assert.equal(itemsCountLabel(1, 0), '0 of 1 item');
  assert.equal(itemsCountLabel(42, 42), '42 items');
});

test('itemsNameError accepts 1 to 80 characters after trimming', () => {
  assert.equal(itemsNameError('Milk'), null);
  assert.equal(itemsNameError('  Milk  '), null);
  assert.equal(itemsNameError('x'.repeat(80)), null);
  assert.equal(itemsNameError(` ${'x'.repeat(80)} `), null);
});

test('itemsNameError rejects empty and too long names', () => {
  assert.equal(itemsNameError(''), 'Enter a name.');
  assert.equal(itemsNameError('   '), 'Enter a name.');
  assert.equal(itemsNameError('x'.repeat(81)), 'Use 80 characters or fewer.');
});
