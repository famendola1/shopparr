import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogItem, Store } from '../../shared/types.js';
import {
  cheapestStoreHint,
  cheapestStoreIds,
  formatCheapestHint,
  itemStorePrices,
} from '../src/lib/listPrices.ts';

const CREATED = '2026-01-01T00:00:00.000Z';

const costco: Store = { id: 1, name: 'Costco', color: 'red', createdAt: CREATED };
const target: Store = { id: 2, name: 'Target', color: 'pink', createdAt: CREATED };
const tj: Store = { id: 3, name: "Trader Joe's", color: 'orange', createdAt: CREATED };
const stores = [costco, target, tj];

function item(links: Array<[number, number | null]>): CatalogItem {
  return {
    id: 10,
    name: 'Oat milk',
    stores: links.map(([storeId, priceCents], i) => ({
      storeId,
      priceCents,
      sizeValue: null,
      sizeUnit: null,
      isDefault: i === 0,
    })),
    createdAt: CREATED,
  };
}

test('itemStorePrices collects only non-null remembered prices', () => {
  const prices = itemStorePrices(
    item([
      [1, 499],
      [2, null],
      [3, 399],
    ]),
  );
  assert.deepEqual(
    prices,
    new Map([
      [1, 499],
      [3, 399],
    ]),
  );
  assert.equal(itemStorePrices(undefined).size, 0);
});

test('cheapestStoreIds needs at least two differing prices', () => {
  assert.equal(cheapestStoreIds(undefined).size, 0);
  assert.equal(cheapestStoreIds(item([[1, 399]])).size, 0);
  assert.equal(
    cheapestStoreIds(
      item([
        [1, 399],
        [2, null],
      ]),
    ).size,
    0,
  );
  assert.equal(
    cheapestStoreIds(
      item([
        [1, 399],
        [2, 399],
      ]),
    ).size,
    0,
  );
  assert.deepEqual(
    cheapestStoreIds(
      item([
        [1, 549],
        [2, 399],
        [3, 399],
      ]),
    ),
    new Set([2, 3]),
  );
});

test('cheapestStoreHint suggests a cheaper store with savings and stays quiet when already cheapest', () => {
  const oatMilk = item([
    [1, 549],
    [3, 399],
  ]);

  // Currently at Costco ($5.49): suggests Trader Joe's ($3.99, saves $1.50).
  const fromCostco = cheapestStoreHint(oatMilk, stores, costco.id);
  assert.ok(fromCostco);
  assert.equal(fromCostco.store.id, tj.id);
  assert.equal(fromCostco.priceCents, 399);
  assert.equal(fromCostco.savingsCents, 150);
  assert.equal(formatCheapestHint(fromCostco), "Cheapest at Trader Joe's ($3.99, saves $1.50).");

  // Currently at Anywhere (no current price): suggests Trader Joe's without savings.
  const fromAnywhere = cheapestStoreHint(oatMilk, stores, null);
  assert.ok(fromAnywhere);
  assert.equal(fromAnywhere.savingsCents, null);
  assert.equal(formatCheapestHint(fromAnywhere), "Cheapest at Trader Joe's ($3.99).");

  // Already at Trader Joe's: no hint needed.
  assert.equal(cheapestStoreHint(oatMilk, stores, tj.id), null);
});
