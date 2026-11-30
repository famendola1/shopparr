import assert from 'node:assert/strict';
import test from 'node:test';
import { STORE_COLORS } from '../../shared/types.js';
import type { StoreColor } from '../../shared/types.js';
import { pickStoreColor } from '../src/lib/storeColor.ts';
import { colorLabel, storeToneClass, toneClass } from '../src/lib/tone.ts';

const stores = (...colors: StoreColor[]) => colors.map((color) => ({ color }));

test('pickStoreColor starts with the first token', () => {
  assert.equal(pickStoreColor([]), STORE_COLORS[0]);
});

test('pickStoreColor returns the first unused token in STORE_COLORS order', () => {
  assert.equal(pickStoreColor(stores('red')), 'orange');
  assert.equal(pickStoreColor(stores('orange', 'red')), 'amber');
  assert.equal(pickStoreColor(stores('red', 'amber')), 'orange');
  assert.equal(pickStoreColor(stores('red', 'red', 'orange')), 'amber');
});

test('pickStoreColor falls back to the least used token, earliest on a tie', () => {
  const all = [...STORE_COLORS];
  assert.equal(pickStoreColor(stores(...all)), 'red');
  assert.equal(pickStoreColor(stores(...all, 'red')), 'orange');
  assert.equal(pickStoreColor(stores(...all, ...all.filter((color) => color !== 'teal'))), 'teal');
});

test('tone helpers map stores and colors to classes and labels', () => {
  assert.equal(toneClass('sky'), 'tone-sky');
  assert.equal(storeToneClass({ color: 'pink' }), 'tone-pink');
  assert.equal(storeToneClass(null), 'tone-neutral');
  assert.equal(storeToneClass(undefined), 'tone-neutral');
  assert.equal(colorLabel('indigo'), 'Indigo');
});
