import assert from 'node:assert/strict';
import test from 'node:test';
import { NAME_MAX_LENGTH } from '../../shared/types.js';
import { buildStorePatch, storeInitial, validateStoreName } from '../src/lib/storesForm.ts';

test('validateStoreName accepts a normal name', () => {
  assert.equal(validateStoreName('Costco'), null);
  assert.equal(validateStoreName("  Trader   Joe's "), null);
  assert.equal(validateStoreName('Anywhere else'), null);
});

test('validateStoreName requires a name', () => {
  assert.match(validateStoreName('') ?? '', /Enter a name/);
  assert.match(validateStoreName('   \t ') ?? '', /Enter a name/);
});

test('validateStoreName enforces the shared length limit after trimming', () => {
  assert.equal(validateStoreName('a'.repeat(NAME_MAX_LENGTH)), null);
  assert.equal(validateStoreName(`  ${'a'.repeat(NAME_MAX_LENGTH)}  `), null);
  assert.match(validateStoreName('a'.repeat(NAME_MAX_LENGTH + 1)) ?? '', /80 characters or fewer/);
});

test('validateStoreName counts an emoji as one character, like the server', () => {
  assert.equal(validateStoreName('🛒'.repeat(NAME_MAX_LENGTH)), null);
  assert.notEqual(validateStoreName('🛒'.repeat(NAME_MAX_LENGTH + 1)), null);
});

test('validateStoreName rejects the reserved name in any case and spacing', () => {
  for (const name of ['Anywhere', 'anywhere', 'ANYWHERE', '  AnyWhere  ']) {
    assert.match(validateStoreName(name) ?? '', /built-in group/, name);
  }
});

test('buildStorePatch returns null when nothing changed', () => {
  const store = { name: 'Costco', color: 'red' } as const;
  assert.equal(buildStorePatch(store, 'Costco', 'red'), null);
  assert.equal(buildStorePatch(store, '  Costco ', 'red'), null);
});

test('buildStorePatch holds only the fields that changed', () => {
  const store = { name: 'Costco', color: 'red' } as const;
  assert.deepEqual(buildStorePatch(store, 'Costco Wholesale', 'red'), { name: 'Costco Wholesale' });
  assert.deepEqual(buildStorePatch(store, 'Costco', 'teal'), { color: 'teal' });
  assert.deepEqual(buildStorePatch(store, ' Big   Costco ', 'sky'), {
    name: 'Big Costco',
    color: 'sky',
  });
});

test('buildStorePatch treats a change of case as a rename', () => {
  assert.deepEqual(buildStorePatch({ name: 'costco', color: 'red' }, 'Costco', 'red'), {
    name: 'Costco',
  });
});

test('storeInitial is the first character in upper case', () => {
  assert.equal(storeInitial('costco'), 'C');
  assert.equal(storeInitial('  whole foods'), 'W');
  assert.equal(storeInitial('7-Eleven'), '7');
  assert.equal(storeInitial('🛒 Market'), '🛒');
  assert.equal(storeInitial(''), '?');
});
