import assert from 'node:assert/strict';
import test from 'node:test';
import { matchTier, rankSuggestions } from '../src/lib/suggest.ts';

const text = (value: string) => value;

test('matchTier tells prefix, word-start and substring matches apart', () => {
  assert.equal(matchTier('Milk', 'mi'), 0);
  assert.equal(matchTier('Oat milk', 'mi'), 1);
  assert.equal(matchTier('Half-milk', 'mi'), 1);
  assert.equal(matchTier('Hummus', 'mu'), 2);
  assert.equal(matchTier('Bread', 'mi'), -1);
  assert.equal(matchTier('Milk', ''), -1);
});

test('matchTier ignores case and extra spaces', () => {
  assert.equal(matchTier('OAT   Milk', '  oat  MI '), 0);
  assert.equal(matchTier('Crème fraîche', 'FRA'), 1);
});

test('matchTier finds a later word start even after a mid-word hit', () => {
  assert.equal(matchTier('Banana nan bread', 'nan'), 1);
});

test('rankSuggestions orders prefix, then word start, then substring', () => {
  const names = ['Almond milk', 'Hummus', 'Milk', 'Mushrooms', 'Oat milk', 'Salami'];
  assert.deepEqual(rankSuggestions(names, 'm', text), [
    'Milk',
    'Mushrooms',
    'Almond milk',
    'Oat milk',
    'Hummus',
    'Salami',
  ]);
});

test('rankSuggestions keeps the input order inside each group', () => {
  const names = ['Butter', 'Bagels', 'Brown butter', 'Peanut butter'];
  assert.deepEqual(rankSuggestions(names, 'b', text), [
    'Butter',
    'Bagels',
    'Brown butter',
    'Peanut butter',
  ]);
});

test('rankSuggestions caps the result, 8 by default', () => {
  const names = Array.from({ length: 20 }, (_, index) => `Apple ${index}`);
  assert.equal(rankSuggestions(names, 'app', text).length, 8);
  assert.equal(rankSuggestions(names, 'app', text, 3).length, 3);
  assert.deepEqual(rankSuggestions(names, 'app', text, 0), []);
  assert.equal(rankSuggestions(names, 'app', text, Number.POSITIVE_INFINITY).length, 20);
});

test('rankSuggestions returns nothing for an empty query or no match', () => {
  assert.deepEqual(rankSuggestions(['Milk'], '', text), []);
  assert.deepEqual(rankSuggestions(['Milk'], '   ', text), []);
  assert.deepEqual(rankSuggestions(['Milk'], 'zzz', text), []);
});

test('rankSuggestions works on objects through getText', () => {
  const items = [
    { id: 1, name: 'Soy milk' },
    { id: 2, name: 'Milk' },
  ];
  assert.deepEqual(
    rankSuggestions(items, 'MILK', (item) => item.name).map((item) => item.id),
    [2, 1],
  );
});
