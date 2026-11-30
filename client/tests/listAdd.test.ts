import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogItem, ItemStoreLink } from '../../shared/types.js';
import {
  AUTO_CHOICE,
  buildAddRequest,
  choiceAfterSuggestion,
  defaultStoreLink,
  landingStoreId,
  type StoreChoice,
} from '../src/lib/listAdd.ts';

function item(name: string, stores: ItemStoreLink[] = []): CatalogItem {
  return { id: 1, name, stores, createdAt: '2026-01-01T00:00:00.000Z' };
}

const costco: ItemStoreLink = { storeId: 2, priceCents: 389, sizeValue: null, sizeUnit: null, isDefault: true };
const target: ItemStoreLink = { storeId: 5, priceCents: null, sizeValue: null, sizeUnit: null, isDefault: false };
const milk = item('Milk', [costco, target]);
const salt = item('Salt');

const AT_TARGET: StoreChoice = { kind: 'store', storeId: 5 };
const ANYWHERE: StoreChoice = { kind: 'anywhere' };

test('defaultStoreLink finds the default association', () => {
  assert.equal(defaultStoreLink(milk), costco);
  assert.equal(defaultStoreLink(item('Milk', [target, costco])), costco);
  assert.equal(defaultStoreLink(salt), undefined);
  assert.equal(defaultStoreLink(undefined), undefined);
});

test('buildAddRequest omits storeId for the automatic choice', () => {
  const body = buildAddRequest('Milk', AUTO_CHOICE);
  assert.deepEqual(body, { name: 'Milk' });
  assert.equal(body !== null && 'storeId' in body, false);
});

test('buildAddRequest sends the store id, or null for Anywhere', () => {
  assert.deepEqual(buildAddRequest('Milk', AT_TARGET), { name: 'Milk', storeId: 5 });
  assert.deepEqual(buildAddRequest('Milk', ANYWHERE), { name: 'Milk', storeId: null });
});

test('buildAddRequest tidies the name and refuses an empty one', () => {
  assert.deepEqual(buildAddRequest('  oat   milk ', AUTO_CHOICE), { name: 'oat milk' });
  assert.equal(buildAddRequest('', AUTO_CHOICE), null);
  assert.equal(buildAddRequest('   ', AT_TARGET), null);
});

test('picking a suggestion with a default store makes that store the choice', () => {
  assert.deepEqual(choiceAfterSuggestion(AUTO_CHOICE, milk), { kind: 'store', storeId: 2 });
  assert.deepEqual(choiceAfterSuggestion(ANYWHERE, milk), { kind: 'store', storeId: 2 });
  assert.deepEqual(choiceAfterSuggestion(AT_TARGET, milk), { kind: 'store', storeId: 2 });
});

test('picking a suggestion without a default store keeps the choice', () => {
  assert.equal(choiceAfterSuggestion(AUTO_CHOICE, salt), AUTO_CHOICE);
  assert.equal(choiceAfterSuggestion(AT_TARGET, salt), AT_TARGET);
  assert.equal(choiceAfterSuggestion(ANYWHERE, salt), ANYWHERE);
});

test('landingStoreId says where the entry will go', () => {
  assert.equal(landingStoreId(AUTO_CHOICE, milk), 2);
  assert.equal(landingStoreId(AUTO_CHOICE, salt), null);
  assert.equal(landingStoreId(AUTO_CHOICE, undefined), null);
  assert.equal(landingStoreId(AT_TARGET, milk), 5);
  assert.equal(landingStoreId(AT_TARGET, undefined), 5);
  assert.equal(landingStoreId(ANYWHERE, milk), null);
});
